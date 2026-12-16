import mongoose, { Schema, type HydratedDocument } from "mongoose";

export type JobStatus = "QUEUED" | "PROCESSING" | "DONE" | "FAILED";

export interface IJob {
  jobId: string;
  userId: string;
  type: "image.uploaded" | "note.created" | "event.created";
  fileId?: string;
  status: JobStatus;
  attempts: number;
  error?: string | null;
  resultId?: string | null;
  payload: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export type JobDocument = HydratedDocument<IJob>;

const jobSchema = new Schema<IJob>(
  {
    jobId: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    type: { type: String, required: true },
    fileId: { type: String },
    status: { type: String, enum: ["QUEUED", "PROCESSING", "DONE", "FAILED"], default: "QUEUED", index: true },
    attempts: { type: Number, default: 0 },
    error: { type: String, default: null },
    resultId: { type: String, default: null },
    payload: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, versionKey: false },
);

jobSchema.index({ userId: 1, createdAt: -1 });
export const Job = mongoose.model<IJob>("Job", jobSchema);
