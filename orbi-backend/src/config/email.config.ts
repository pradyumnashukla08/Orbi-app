import 'dotenv/config';
import nodemailer from 'nodemailer';
import { env } from './env.js';

export const isEmailConfigured = Boolean(env.EMAIL_USER && env.EMAIL_PASS);

if (isEmailConfigured) {
  console.log(`[mail] Gmail configured for ${env.EMAIL_USER}`);
} else {
  console.warn(
    `[mail] WARNING: email env missing — EMAIL_USER=${env.EMAIL_USER ? 'set' : 'missing'}, EMAIL_PASS=${env.EMAIL_PASS ? 'set' : 'missing'}`,
  );
}

const config = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: env.EMAIL_USER,
    pass: env.EMAIL_PASS,
  },
});

export default config;
