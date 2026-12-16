import { Router } from "express";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { getJob } from "./job.service.js";

export const jobRoutes = Router();
jobRoutes.get("/:jobId", authenticate, getJob);
