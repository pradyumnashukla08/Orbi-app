import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";

const UPLOAD_DIRECTORY = "orbi-uploads";

const sanitizeName = (name?: string): string => {
  const base = (name ?? `capture-${Date.now()}`)
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .slice(-80);
  return base || `capture-${Date.now()}`;
};

export type LocalMedia = {
  uri: string;
  size: number;
};

export const persistToLocal = async (
  sourceUri: string,
  fileName?: string,
): Promise<LocalMedia> => {
  if (Platform.OS === "web") {
    try {
      const response = await fetch(sourceUri);
      const blob = await response.blob();
      return { uri: sourceUri, size: blob.size };
    } catch {
      return { uri: sourceUri, size: 0 };
    }
  }

  try {
    const directory = new Directory(Paths.document, UPLOAD_DIRECTORY);
    if (!directory.exists) {
      directory.create({ intermediates: true, idempotent: true });
    }

    const destination = new File(directory, `${Date.now()}-${sanitizeName(fileName)}`);
    const source = new File(sourceUri);
    await source.copy(destination, { overwrite: true });

    return { uri: destination.uri, size: destination.size };
  } catch {
    return { uri: sourceUri, size: 0 };
  }
};
