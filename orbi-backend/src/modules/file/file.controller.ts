import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { isObjectIdOrHexString } from "mongoose";
import type { Request, Response } from "express";
import { env } from "../../config/env.js";
import { filesDir } from "../../config/uploads.js";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { toFileDto } from "./file.mapper.js";
import { File } from "./file.model.js";
import {
  createFileFromDataUrl,
  createFileFromUpload,
  deleteFile as deleteFileService,
  getFile as getFileService,
  listFiles as listFilesService,
} from "./file.service.js";
import type { CreateFileBody, UploadFieldsBody } from "./file.validation.js";
import { listFilesQuerySchema } from "./file.validation.js";
import { queueCaptureJob } from "../jobs/job.service.js";

const getPublicBaseUrl = (req: Request): string => {
  const host = req.get("host");
  return host ? `${req.protocol}://${host}` : "";
};

export const createFile = asyncHandler(async (req: Request, res: Response) => {
  if (!req.auth) {
    throw ApiError.unauthorized("Authentication required");
  }

  const baseUrl = getPublicBaseUrl(req);

  if (req.file) {
    const result = await createFileFromUpload(req.auth.userId, req.body as UploadFieldsBody, {
      filename: req.file.filename,
      mimetype: req.file.mimetype,
      size: req.file.size,
    });

    const jobId = `job_${result.file._id.toString()}_${randomUUID().slice(0, 8)}`;
    const job = await queueCaptureJob({
      jobId,
      userId: req.auth.userId,
      type: "image.uploaded",
      fileId: result.file._id.toString(),
      filePath: result.file.filename,
      fileUrl: result.file.urlPath,
      mimeType: result.file.mimeType,
      originalName: req.file.originalname,
      collection: result.file.collection,
      title: result.file.title,
    });

    return ApiResponse.created(
      res,
      { jobId: job.jobId, status: job.status, file: toFileDto(result.file, baseUrl) },
      result.deduped ? "File already saved. Job queued." : "File accepted. Processing queued.",
    );
  }

  const result = await createFileFromDataUrl(req.auth.userId, req.body as CreateFileBody);
  const jobId = `job_${result.file._id.toString()}_${randomUUID().slice(0, 8)}`;
  const job = await queueCaptureJob({
    jobId,
    userId: req.auth.userId,
    type: "image.uploaded",
    fileId: result.file._id.toString(),
    filePath: result.file.filename,
    fileUrl: result.file.urlPath,
    mimeType: result.file.mimeType,
    originalName: result.file.title,
    collection: result.file.collection,
    title: result.file.title,
  });

  return ApiResponse.ok(
    res,
    { jobId: job.jobId, status: job.status, file: toFileDto(result.file, baseUrl) },
    result.deduped ? "File already saved. Job queued." : "File accepted. Processing queued.",
    202,
  );
});

export const listFiles = asyncHandler(async (req: Request, res: Response) => {
  if (!req.auth) {
    throw ApiError.unauthorized("Authentication required");
  }

  const parsedQuery = listFilesQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    throw ApiError.badRequest("Invalid query parameters");
  }

  const files = await listFilesService(req.auth.userId, parsedQuery.data.since);
  const baseUrl = getPublicBaseUrl(req);

  return ApiResponse.ok(
    res,
    { files: files.map((file) => toFileDto(file, baseUrl)), total: files.length },
    "Files fetched successfully.",
  );
});

export const getFile = asyncHandler(async (req: Request, res: Response) => {
  if (!req.auth) {
    throw ApiError.unauthorized("Authentication required");
  }

  const { id } = req.params;
  if (typeof id !== "string" || !isObjectIdOrHexString(id)) throw ApiError.notFound();

  const file = await getFileService(req.auth.userId, id);
  return ApiResponse.ok(res, toFileDto(file, getPublicBaseUrl(req)), "File fetched successfully.");
});

export const deleteFile = asyncHandler(async (req: Request, res: Response) => {
  if (!req.auth) {
    throw ApiError.unauthorized("Authentication required");
  }

  const { id } = req.params;
  if (typeof id !== "string" || !isObjectIdOrHexString(id)) throw ApiError.notFound();

  await deleteFileService(req.auth.userId, id);
  return ApiResponse.noContent(res);
});

const ATTACHMENT_EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "text/plain": "txt",
  "text/csv": "csv",
  "application/json": "json",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/webm": "webm",
  "audio/wav": "wav",
};

const safeAttachmentName = (title: string, mimeType: string): string => {
  const cleaned = title.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "file";
  const ext = ATTACHMENT_EXTENSIONS[mimeType];
  if (ext && !cleaned.toLowerCase().endsWith(`.${ext}`)) {
    return `${cleaned}.${ext}`;
  }
  return cleaned;
};

export const getContent = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (typeof id !== "string" || !isObjectIdOrHexString(id)) throw ApiError.notFound();
  try {
    const ticket = jwt.verify(String(req.query.ticket ?? ""), env.HASH_SECRET, { audience: "upload-content", algorithms: ["HS256"] });
    if (typeof ticket === "string" || ticket.sub !== id) throw new Error();
  } catch {
    throw ApiError.unauthorized();
  }
  const file = await File.findOne({ _id: id, deletedAt: null }).select("+dataUrl");
  if (!file) throw ApiError.notFound();
  res.set("Cache-Control", "private, no-store");
  res.set("Cross-Origin-Resource-Policy", "cross-origin");
  const preview = ["image/jpeg", "image/png", "image/webp"].includes(file.mimeType);
  res.type(preview ? file.mimeType : "application/octet-stream");
  if (!preview) {
    res.set("Content-Disposition", `attachment; filename="${safeAttachmentName(file.title, file.mimeType)}"`);
  }
  if (file.filename) return res.sendFile(file.filename, { root: filesDir, cacheControl: false });
  if (!file.dataUrl) throw ApiError.notFound();
  return res.send(Buffer.from(file.dataUrl.slice(file.dataUrl.indexOf(",") + 1), "base64"));
});
