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
