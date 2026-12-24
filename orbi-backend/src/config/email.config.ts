import { env } from './env.js';

export const isEmailConfigured = Boolean(env.EMAIL_SERVICE_SECRET);

if (env.EMAIL_SERVICE_SECRET) {
  console.log(`[mail] Centralized email service configured (${env.PROJECT_NAME || 'Orbi'})`);
} else {
  console.warn(
    '[mail] WARNING: EMAIL_SERVICE_SECRET missing — OTP emails will fail until it is set',
  );
}
