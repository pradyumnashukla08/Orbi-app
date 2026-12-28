export type HealthState = 'ok' | 'degraded';
export type DatabaseState = 'connected' | 'disconnected';

export interface EmailHealth {
  configured: boolean;
  user: string | null;
}

export interface AiHealth {
  provider: string;
  keyConfigured: boolean;
  extractModel: string;
  lastError: string | null;
}

export interface HealthStatus {
  status: HealthState;
  database: DatabaseState;
  email: EmailHealth;
  ai: AiHealth;
  uptime: number;
  timestamp: string;
}
