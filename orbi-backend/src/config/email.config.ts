import nodemailer from 'nodemailer';
import { env } from './env.js';

const mailTransporter =
  env.EMAIL_USER && env.EMAIL_PASS
    ? nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: env.EMAIL_USER,
          pass: env.EMAIL_PASS,
        },
      })
    : null;

export const mailFrom = env.MAIL_FROM ?? env.EMAIL_USER;

export const isMailConfigured = Boolean(mailTransporter && mailFrom);

export default mailTransporter;
