import { env } from '../config/env.js';
import { isMailConfigured, mailFrom, mailTransporter } from '../config/nodemailer.config.js';

export interface SendMailOptions {
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
}

export const sendMail = async (options: SendMailOptions): Promise<void> => {
  const { to, subject, html, text } = options;

  if (!subject) {
    throw new Error('Email subject is required');
  }

  if (!html && !text) {
    throw new Error('Email body is required; provide html or text');
  }

  if (!isMailConfigured || !mailTransporter || !mailFrom) {
    if (env.NODE_ENV !== 'production') {
      console.log(`[mail] (dev) To: ${Array.isArray(to) ? to.join(', ') : to}, Subject: ${subject}`);
      if (text) {
        console.log(`[mail] (dev) Body:\n${text}`);
      }
      return;
    }
    throw new Error('Email service is not configured');
  }

  const info = await mailTransporter.sendMail({
    from: { name: env.MAIL_FROM_NAME, address: mailFrom },
    to,
    subject,
    html,
    text,
  });
  console.log(`[mail] Accepted: ${info.accepted.join(', ') || 'none'}, Rejected: ${info.rejected.join(', ') || 'none'}, messageId: ${info.messageId}`);
};