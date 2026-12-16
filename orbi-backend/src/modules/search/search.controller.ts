import type { Request, Response } from "express";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { toFileDto } from "../file/file.mapper.js";
import { searchFilesCached } from "./search.cache.js";
import { searchQuerySchema } from "./search.validation.js";

const getPublicBaseUrl = (req: Request): string => {
  const host = req.get("host");
  return host ? `${req.protocol}://${host}` : "";
};

export const search = asyncHandler(async (req: Request, res: Response) => {
  if (!req.auth) {
    throw ApiError.unauthorized("Authentication required");
  }

  const parsed = searchQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      field: issue.path.join(".") || "query",
      message: issue.message,
    }));
    throw ApiError.unprocessable("Validation failed", details);
  }

  const result = await searchFilesCached(req.auth.userId, parsed.data.q);
  const baseUrl = getPublicBaseUrl(req);

  return ApiResponse.ok(
    res,
    {
      files: result.files.map((file) => toFileDto(file, baseUrl)),
      total: result.files.length,
      mode: result.mode,
      cached: result.cached,
    },
    "Search completed successfully.",
  );
});
