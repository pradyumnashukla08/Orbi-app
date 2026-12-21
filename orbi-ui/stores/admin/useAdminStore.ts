import { create } from "zustand";

export type AuditLogEntry = {
  id: string;
  action: string;
  actor: string;
  target: string;
  timestamp: string;
  severity: "info" | "warning" | "error";
  ipAddress: string;
};

type AdminMetrics = {
  activeUsers: number;
  cpuUsagePercent: number;
  memoryUsagePercent: number;
  apiRequestsPerMin: number;
  systemHealth: "Optimal" | "Degraded" | "Maintenance";
};

type AdminState = {
  metrics: AdminMetrics;
  auditLogs: AuditLogEntry[];
  selectedSeverity: "all" | "info" | "warning" | "error";
  setSelectedSeverity: (severity: "all" | "info" | "warning" | "error") => void;
  setSystemHealth: (health: AdminMetrics["systemHealth"]) => void;
  prependLog: (entry: AuditLogEntry) => void;
};

const INITIAL_LOGS: AuditLogEntry[] = [
  {
    id: "log-1",
    action: "API Gateway Initialized",
    actor: "orbi-backend",
    target: "/api/v1/health",
    timestamp: "Just now",
    severity: "info",
    ipAddress: "orbi-app.onrender.com",
  },
];

export const useAdminStore = create<AdminState>((set) => ({
  metrics: {
    activeUsers: 1,
    cpuUsagePercent: 18,
    memoryUsagePercent: 42,
    apiRequestsPerMin: 120,
    systemHealth: "Optimal",
  },
  auditLogs: INITIAL_LOGS,
  selectedSeverity: "all",
  setSelectedSeverity: (severity) => set({ selectedSeverity: severity }),
  setSystemHealth: (systemHealth) =>
    set((state) => ({ metrics: { ...state.metrics, systemHealth } })),
  prependLog: (entry) =>
    set((state) => ({ auditLogs: [entry, ...state.auditLogs].slice(0, 25) })),
}));
