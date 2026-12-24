import { isDatabaseConnected } from '../../config/database.js';
import { isEmailConfigured } from '../../config/email.config.js';
import { env } from '../../config/env.js';
import type { HealthStatus } from './health.interface.js';

export const getHealthStatus = (): HealthStatus => {
  const database = isDatabaseConnected();

  return {
    status: database ? 'ok' : 'degraded',
    database: database ? 'connected' : 'disconnected',
    email: {
      configured: isEmailConfigured,
      user: isEmailConfigured ? env.PROJECT_NAME || 'orbi-email' : null,
    },
    uptime: Number(process.uptime().toFixed(3)),
    timestamp: new Date().toISOString(),
  };
};
