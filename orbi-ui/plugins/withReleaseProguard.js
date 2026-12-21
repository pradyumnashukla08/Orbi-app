const { withDangerousMod } = require("expo/config-plugins");
const fs = require("node:fs/promises");
const path = require("node:path");

const MARKER = "# Orbi WorkManager / RoomDatabase / AndroidX R8 keep rules";
const PROGUARD_RULES = `
${MARKER}
-keep class * extends androidx.room.RoomDatabase { *; }
-keep class androidx.room.** { *; }
-keep class androidx.sqlite.** { *; }
-keep class androidx.work.** { *; }
-keepclassmembers class * extends androidx.work.ListenableWorker { public <init>(android.content.Context, androidx.work.WorkerParameters); }
-keep class * extends androidx.startup.Initializer { *; }
-keep class androidx.startup.** { *; }
-keep class com.reactnativegooglesignin.** { *; }
-keep class expo.modules.** { *; }
`;

module.exports = (config) =>
  withDangerousMod(config, [
    "android",
    async (mod) => {
      const proguardPath = path.join(
        mod.modRequest.platformProjectRoot,
        "app",
        "proguard-rules.pro",
      );
      let existing = "";
      try {
        existing = await fs.readFile(proguardPath, "utf8");
      } catch {
        existing = "";
      }
      if (!existing.includes(MARKER)) {
        await fs.writeFile(proguardPath, `${existing.trimEnd()}\n${PROGUARD_RULES}`, "utf8");
      }
      return mod;
    },
  ]);
