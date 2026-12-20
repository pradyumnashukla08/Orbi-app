export type HealthState = 'ok' | 'degraded';
export type DatabaseState = 'connected' | 'disconnected';

export interface EmailHealth {
  configured: boolean;
  user: string | null;
}

export interface HealthStatus {
  status: HealthState;
  database: DatabaseState;
  email: EmailHealth;
  uptime: number;
  timestamp: string;
}
