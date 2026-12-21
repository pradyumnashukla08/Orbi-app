import 'dotenv/config';
import nodemailer from 'nodemailer';
import { env } from './env.js';

export const isEmailConfigured = Boolean(
  env.RESEND_API_KEY || (env.EMAIL_USER && env.EMAIL_PASS),
);

if (env.RESEND_API_KEY) {
  console.log('[mail] Resend HTTPS email configured');
} else if (env.EMAIL_USER && env.EMAIL_PASS) {
  console.log(`[mail] Gmail SMTP configured for ${env.EMAIL_USER}`);
} else {
  console.warn(
    `[mail] WARNING: email env missing — RESEND_API_KEY=${env.RESEND_API_KEY ? 'set' : 'missing'}, EMAIL_USER=${env.EMAIL_USER ? 'set' : 'missing'}, EMAIL_PASS=${env.EMAIL_PASS ? 'set' : 'missing'}`,
  );
}

const config = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: env.EMAIL_USER,
    pass: env.EMAIL_PASS,
  },
  connectionTimeout: 8000,
  greetingTimeout: 8000,
  socketTimeout: 10000,
});

export default config;
