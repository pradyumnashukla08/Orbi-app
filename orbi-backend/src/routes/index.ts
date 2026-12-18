import { Router } from "express";
import { authRoutes } from "../modules/auth/auth.routes.js";
import { healthRoutes } from "../modules/health/health.routes.js";
import { fileRoutes } from "../modules/file/file.routes.js";
import { searchRoutes } from "../modules/search/search.routes.js";
import { jobRoutes } from "../modules/jobs/job.routes.js";
import { assistantRoutes } from "../modules/assistant/assistant.routes.js";
import { deviceIndexRoutes } from "../modules/device-index/deviceIndex.routes.js";

export const router = Router();

router.use("/health", healthRoutes);
router.use("/auth", authRoutes);
// `/files` is the new canonical route; `/images` stays as an alias for existing clients.
router.use("/files", fileRoutes);
router.use("/images", fileRoutes);
router.use("/search", searchRoutes);
router.use("/jobs", jobRoutes);
router.use("/assistant", assistantRoutes);
router.use("/device-index", deviceIndexRoutes);
