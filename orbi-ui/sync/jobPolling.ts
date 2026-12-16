import api from "../config/api";
import { useUserStore } from "../stores/user/useUserStore";
import type { JobStatus } from "../stores/user/useUserStore";

type JobApiStatus = "QUEUED" | "PROCESSING" | "DONE" | "FAILED";

type JobResponse = {
  data?: {
    status?: JobApiStatus;
    error?: string | null;
    resultId?: string | null;
    jobId?: string;
  };
};

type PollEntry = {
  timer: ReturnType<typeof setTimeout> | null;
  running: boolean;
  stopped: boolean;
  paused: boolean;
  attempts: number;
  startedAt: number;
};

const POLL_INTERVAL_MS = 2000;
const MAX_POLL_MS = 60000;
const MAX_NETWORK_RETRIES = 3;

const pollers = new Map<string, PollEntry>();

const terminal = (status?: string) => status === "DONE" || status === "FAILED" || status === "TIMEOUT";

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const getToken = () => useUserStore.getState().accessToken;

const applyStatus = (jobId: string, status: JobStatus, error?: string | null) => {
  const patch: { jobStatus: JobStatus; jobError?: string; snippet?: string } = { jobStatus: status };
  if (error) patch.jobError = error;
  if (status === "FAILED" && error) patch.snippet = `Processing failed: ${error}`;
  if (status === "TIMEOUT") patch.snippet = "Still processing. Pull to refresh or open later.";
  if (status === "DONE") patch.snippet = "Saved and processed.";
  useUserStore.getState().updateItemByJobId(jobId, patch);
};

const clearTimer = (entry: PollEntry) => {
  if (entry.timer) {
    clearTimeout(entry.timer);
    entry.timer = null;
  }
};

const schedule = (jobId: string, ms: number) => {
  const entry = pollers.get(jobId);
  if (!entry || entry.stopped || entry.paused) return;
  clearTimer(entry);
  entry.timer = setTimeout(() => {
    void tick(jobId);
  }, ms);
};

const stop = (jobId: string) => {
  const entry = pollers.get(jobId);
  if (!entry) return;
  entry.stopped = true;
  clearTimer(entry);
  pollers.delete(jobId);
};

async function tick(jobId: string): Promise<void> {
  const entry = pollers.get(jobId);
  if (!entry || entry.stopped || entry.paused || entry.running) return;

  const item = useUserStore.getState().items.find((it) => it.jobId === jobId);
  if (!item || terminal(item.jobStatus)) {
    stop(jobId);
    return;
  }

  if (Date.now() - entry.startedAt > MAX_POLL_MS) {
    applyStatus(jobId, "TIMEOUT");
    stop(jobId);
    return;
  }

  const token = getToken();
  if (!token) {
    stop(jobId);
    return;
  }

  entry.running = true;
  try {
    const res = await api.get<JobResponse>(`/jobs/${encodeURIComponent(jobId)}`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 10000,
    });
    const status = res.data?.data?.status;
    const error = res.data?.data?.error ?? undefined;
    if (status === "QUEUED" || status === "PROCESSING" || status === "DONE" || status === "FAILED") {
      applyStatus(jobId, status, error);
      if (terminal(status)) {
        stop(jobId);
        return;
      }
    }
    entry.attempts = 0;
    schedule(jobId, POLL_INTERVAL_MS);
  } catch (err: any) {
    const statusCode = err?.response?.status;
    if (statusCode === 401) {
      stop(jobId);
      return;
    }
    if (statusCode === 404) {
      entry.attempts += 1;
      if (entry.attempts >= MAX_NETWORK_RETRIES) {
        applyStatus(jobId, "TIMEOUT", "Job status not found yet.");
        stop(jobId);
        return;
      }
      schedule(jobId, 2000 * entry.attempts);
      return;
    }
    entry.attempts += 1;
    if (entry.attempts >= MAX_NETWORK_RETRIES) {
      applyStatus(jobId, "TIMEOUT");
      stop(jobId);
      return;
    }
    await delay(Math.min(1000 * entry.attempts, 3000));
    schedule(jobId, POLL_INTERVAL_MS);
  } finally {
    entry.running = false;
  }
}

export function startJobPolling(jobId: string): void {
  if (!jobId) return;
  const existing = pollers.get(jobId);
  if (existing && !existing.stopped) return;

  const item = useUserStore.getState().items.find((it) => it.jobId === jobId);
  if (item && terminal(item.jobStatus)) return;

  pollers.set(jobId, {
    timer: null,
    running: false,
    stopped: false,
    paused: false,
    attempts: 0,
    startedAt: Date.now(),
  });
  schedule(jobId, 0);
}

export function stopJobPolling(jobId: string): void {
  stop(jobId);
}

export function pauseAllJobPolling(): void {
  for (const [jobId, entry] of pollers.entries()) {
    entry.paused = true;
    clearTimer(entry);
    // keep entry so we can resume
    pollers.set(jobId, entry);
  }
}

export function resumeAllJobPolling(): void {
  for (const [jobId, entry] of pollers.entries()) {
    if (entry.stopped) continue;
    const item = useUserStore.getState().items.find((it) => it.jobId === jobId);
    if (!item || terminal(item.jobStatus)) {
      stop(jobId);
      continue;
    }
    if (Date.now() - entry.startedAt > MAX_POLL_MS) {
      applyStatus(jobId, "TIMEOUT");
      stop(jobId);
      continue;
    }
    entry.paused = false;
    schedule(jobId, 0);
  }
}

export function syncJobPollingFromStore(): void {
  const items = useUserStore.getState().items;
  for (const item of items) {
    if (item.jobId && !terminal(item.jobStatus)) {
      startJobPolling(item.jobId);
    }
  }
}
