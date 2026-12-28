package expo.modules.orbistorage

import android.content.ActivityNotFoundException
import android.content.Intent
import androidx.core.content.FileProvider
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.storage.StorageManager
import android.provider.Settings
import android.system.Os
import android.system.OsConstants
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.nio.file.Files
import android.media.MediaScannerConnection
import android.content.ClipData

class OrbiFileProvider : FileProvider()

class OrbiStorageModule : Module() {
  private var cursor: Iterator<File>? = null

  private fun allowed() = Build.VERSION.SDK_INT >= 30 && Environment.isExternalStorageManager()

  override fun definition() = ModuleDefinition {
    Name("OrbiStorage")

    Function("hasAccess") { allowed() }

    AsyncFunction("openSettings") {
      check(Build.VERSION.SDK_INT >= 30)
      val context = requireNotNull(appContext.reactContext)
      val intent = Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
        Uri.fromParts("package", context.packageName, null))
      try {
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      } catch (_: ActivityNotFoundException) {
        context.startActivity(Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }

    AsyncFunction("sendFile") { uri: String, mime: String, share: Boolean ->
      val context = requireNotNull(appContext.reactContext)
      val file = sourceFile(uri)
      val shared = FileProvider.getUriForFile(context, context.packageName + ".orbi.shared", file)
      val action = if (share) {
        Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, shared)
      } else {
        Intent(Intent.ACTION_VIEW).setDataAndType(shared, mime)
      }
      action.clipData = ClipData.newRawUri(file.name, shared)
      action.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      context.startActivity(Intent.createChooser(action, if (share) "Share with" else "Open with")
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    AsyncFunction("folders") { path: String ->
      val root = Environment.getExternalStorageDirectory().canonicalFile
      val folder = checked(if (path.isEmpty()) root else File(path))
      require(folder.isDirectory && folder.canRead())
      val children = requireNotNull(folder.listFiles()).filter {
        it.isDirectory && it.canRead() && !isSymlink(it) && !restricted(it, root)
      }.map { it.name }.sortedBy { it.lowercase() }
      mapOf("path" to folder.path, "parent" to (if (folder == root) "" else folder.parent.orEmpty()),
        "children" to children)
    }

    AsyncFunction("makeFolder") { path: String, name: String ->
      val folder = checked(File(path))
      check(File(folder, safeName(name)).mkdir()) { "Cannot create folder. Check its name and permissions." }
    }

    AsyncFunction("changeFile") { uri: String, path: String, name: String, operation: String ->
      val source = sourceFile(uri)
      val folder = if (operation == "rename") requireNotNull(source.parentFile) else checked(File(path))
      require(folder.isDirectory && folder.canWrite())
      val target = File(folder, safeName(name))
      check(!target.exists() && !Files.isSymbolicLink(target.toPath())) { "NAME_IN_USE" }
      // The default NIO operations do not replace an existing destination.
      when (operation) {
        "copy" -> Files.copy(source.toPath(), target.toPath())
        "move", "rename" -> Files.move(source.toPath(), target.toPath())
        else -> throw IllegalArgumentException("Unknown file action")
      }
      MediaScannerConnection.scanFile(requireNotNull(appContext.reactContext),
        arrayOf(source.path, target.path), null, null)
      Uri.fromFile(target).toString()
    }

    // Traverse off the UI thread. Only file metadata crosses the bridge, in bounded pages.
    AsyncFunction("nextPage") { reset: Boolean ->
      check(Build.VERSION.SDK_INT >= 30 && allowed())
      if (reset) {
        val manager = requireNotNull(appContext.reactContext).getSystemService(StorageManager::class.java)
        val roots = manager.storageVolumes.mapNotNull { it.directory }.distinct()
        cursor = roots.asSequence().flatMap { root ->
          root.walkTopDown().onEnter { dir ->
            val restricted = dir.parentFile?.name == "Android" && dir.name in setOf("data", "obb")
            !restricted && dir.canRead() && !isSymlink(dir)
          }.filter { it.isFile && it.canRead() && !isSymlink(it) }
        }.iterator()
      }
      val files = requireNotNull(cursor)
      val page = mutableListOf<Map<String, Any>>()
      while (page.size < 300 && files.hasNext()) {
        val file = files.next()
        page.add(mapOf("uri" to Uri.fromFile(file).toString(), "name" to file.name,
          "folderPath" to file.parent.orEmpty(), "size" to file.length().toDouble(),
          "modified" to file.lastModified().toDouble()))
      }
      if (page.isEmpty()) cursor = null
      page
    }
  }

  private fun restricted(file: File, root: File) =
    file.startsWith(File(root, "Android/data")) || file.startsWith(File(root, "Android/obb"))

  private fun checked(input: File): File {
    check(allowed())
    val root = Environment.getExternalStorageDirectory().canonicalFile
    val file = input.canonicalFile
    require(file.startsWith(root) && !restricted(file, root))
    return file
  }

  private fun sourceFile(uri: String): File {
    val source = Uri.parse(uri)
    require(source.scheme == "file")
    val raw = File(requireNotNull(source.path))
    require(!isSymlink(raw))
    return checked(raw).also { require(it.isFile && it.canRead()) }
  }

  private fun safeName(name: String): String {
    require(name.isNotBlank() && name !in setOf(".", "..") && name == File(name).name &&
      name.none { it.code < 32 || it in "/\\:*?<>|\"" })
    return name
  }

  private fun isSymlink(file: File): Boolean = try {
    OsConstants.S_ISLNK(Os.lstat(file.path).st_mode)
  } catch (_: Exception) {
    true
  }
}
