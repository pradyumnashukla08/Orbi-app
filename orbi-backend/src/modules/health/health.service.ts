import { isDatabaseConnected } from '../../config/database.js';
import { isEmailConfigured } from '../../config/email.config.js';
import { env } from '../../config/env.js';
import type { HealthStatus } from './health.interface.js';

const maskEmail = (value?: string): string | null => {
  if (!value) return null;
  const [local = '', domain] = value.split('@');
  if (!domain) return '***';
  return `${local.slice(0, 2)}***@${domain}`;
};

export const getHealthStatus = (): HealthStatus => {
  const database = isDatabaseConnected();

  return {
    status: database ? 'ok' : 'degraded',
    database: database ? 'connected' : 'disconnected',
    email: {
      configured: isEmailConfigured,
      user: maskEmail(env.EMAIL_USER) ?? (env.RESEND_API_KEY ? 'resend' : null),
    },
    uptime: Number(process.uptime().toFixed(3)),
    timestamp: new Date().toISOString(),
  };
};
