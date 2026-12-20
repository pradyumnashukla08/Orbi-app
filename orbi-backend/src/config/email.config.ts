import 'dotenv/config';
import nodemailer from 'nodemailer';
import { env } from './env.js';

const config = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: env.EMAIL_USER,
    pass: env.EMAIL_PASS,
  },
});

export default config;
