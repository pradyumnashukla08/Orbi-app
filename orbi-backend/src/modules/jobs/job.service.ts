import { createHash } from "node:crypto";
import type { Request, Response } from "express";
import { isObjectIdOrHexString } from "mongoose";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { Job } from "./job.model.js";
import { publishCaptureJob } from "../../queue/publisher.js";

export type CaptureJobMessage = {
  jobId: string;
  userId: string;
  type: "image.uploaded" | "note.created" | "event.created";
  fileId?: string;
  filePath?: string;
  fileUrl?: string;
  mimeType?: string;
  originalName?: string;
  collection?: string;
  title?: string;
  createdAt: string;
  retryCount: number;
};

export const createJobId = (seed: string): string =>
  createHash("sha256").update(seed).digest("hex").slice(0, 24);

export const queueCaptureJob = async (input: Omit<CaptureJobMessage, "jobId" | "createdAt" | "retryCount"> & { jobId: string; createdAt?: string }) => {
  const createdAt = input.createdAt ?? new Date().toISOString();
  const payload: CaptureJobMessage = { ...input, createdAt, retryCount: 0 };
  const existing = await Job.findOne({ jobId: input.jobId });
  if (existing) return existing;

  const job = await Job.create({
    jobId: input.jobId,
    userId: input.userId,
    type: input.type,
    fileId: input.fileId,
    status: "QUEUED",
    payload,
  });

  try {
    await publishCaptureJob(payload);
  } catch (error) {
    // Job row exists; worker/poller can recover or user can retry via requeue endpoint later.
    console.error("[queue] publish failed, job stays QUEUED for recovery:", error);
  }
  return job;
};

export const getJob = asyncHandler(async (req: Request, res: Response) => {
  if (!req.auth) throw ApiError.unauthorized("Authentication required");
  const { jobId } = req.params;
  if (typeof jobId !== "string" || !/^[A-Za-z0-9_-]{4,120}$/.test(jobId)) {
    throw ApiError.badRequest("Invalid job ID");
  }
  const job = await Job.findOne({ jobId, userId: req.auth.userId });
  if (!job) {
    // Backward compat: allow fileId lookup
    if (isObjectIdOrHexString(jobId)) {
      const byFile = await Job.findOne({ fileId: jobId, userId: req.auth.userId }).sort({ createdAt: -1 });
      if (byFile) return ApiResponse.ok(res, byFile, "Job fetched successfully.");
    }
    throw ApiError.notFound("Job not found");
  }
  return ApiResponse.ok(res, job, "Job fetched successfully.");
});
