export type SavedImage = {
  id: string;
  title: string;
  collection: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  url: string;
  size: number;
  createdAt: string;
};

export type SavedImagesResponse = {
  success: boolean;
  message: string;
  data: {
    images: SavedImage[];
    total: number;
  };
};
