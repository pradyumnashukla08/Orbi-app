export type FileProcessingStatus = "pending" | "processing" | "ready" | "failed";

export type SavedFile = {
  id: string;
  clientId: string | null;
  title: string;
  collection: string;
  mimeType: string;
  url: string;
  size: number;
  processingStatus: FileProcessingStatus;
  summary: string | null;
  originalText?: string;
  tags: string[];
  createdAt: string;
};

export type SavedFilesResponse = {
  success: boolean;
  message: string;
  data: {
    files: SavedFile[];
    total: number;
  };
};

export type SearchResponse = {
  success: boolean;
  message: string;
  data: {
    files: SavedFile[];
    total: number;
    mode: "vector" | "text";
  };
};

export type DeviceFileCategory =
  | "image"
  | "video"
  | "audio"
  | "document"
  | "archive"
  | "other";

export type DeviceFileSource = "media" | "folder" | "shared";

export type DeviceFileItem = {
  id?: string;
  deviceFileId: string;
  name: string;
  uri: string;
  folderPath: string;
  category: DeviceFileCategory;
  mimeType: string;
  size: number;
  modifiedAt: string;
  source: DeviceFileSource;
};

export type GrantedFolder = {
  uri: string;
  name: string;
  addedAt: string;
  itemCount?: number;
};

export type AssistantResponse = {
  success: boolean;
  message: string;
  data: {
    transcript: string;
    answer: string;
    intent: "search" | "capture" | "answer";
    searchQuery: string;
    mode: "vector" | "text";
    files: SavedFile[];
    deviceFiles?: DeviceFileItem[];
  };
};
