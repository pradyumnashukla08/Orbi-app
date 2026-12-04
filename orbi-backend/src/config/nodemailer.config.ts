import nodemailer from 'nodemailer';
import { env } from './env.js';

export const mailTransporter =
  (env.SMTP_USER && env.SMTP_PASS) || (env.SMTP_HOST && env.MAIL_FROM)
    ? nodemailer.createTransport({
        ...(env.SMTP_HOST ? { host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_SECURE === 'true' } : { service: 'gmail' }),
        auth: env.SMTP_USER && env.SMTP_PASS ? {
          user: env.SMTP_USER,
          pass: env.SMTP_PASS,
        } : undefined,
      })
    : null;

export const mailFrom = env.MAIL_FROM ?? env.SMTP_USER;

export const isMailConfigured = Boolean(mailTransporter && mailFrom);
