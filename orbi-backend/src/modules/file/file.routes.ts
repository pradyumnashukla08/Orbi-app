import { Router } from "express";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { uploadRateLimit } from "../../middlewares/uploadRateLimit.middleware.js";
import { createFile, deleteFile, getContent, getFile, listFiles } from "./file.controller.js";
import { uploadFile, validateFileCreate } from "./file.middleware.js";

export const fileRoutes = Router();

fileRoutes.post("/", authenticate, uploadRateLimit, uploadFile, validateFileCreate, createFile);
fileRoutes.get("/", authenticate, listFiles);
fileRoutes.get("/:id", authenticate, getFile);
fileRoutes.delete("/:id", authenticate, deleteFile);

fileRoutes.get("/:id/content", getContent);
