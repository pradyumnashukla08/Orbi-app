import { env } from '../config/env.js';

type SendEmailArgs = {
  to: string;
  subject: string;
  html: string;
  fromName?: string;
};

type SendEmailResponse = {
  success?: boolean;
  error?: string;
  logId?: string;
  messageId?: string;
};

const DEFAULT_EMAIL_SERVICE_URL = 'https://orbi-email.vercel.app/api/send-email';

export const sendEmail = async ({ to, subject, html, fromName }: SendEmailArgs) => {
  const res = await fetch(env.EMAIL_SERVICE_URL || DEFAULT_EMAIL_SERVICE_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': env.EMAIL_SERVICE_SECRET || '',
    },
    body: JSON.stringify({
      to,
      subject,
      html,
      fromName: fromName || env.PROJECT_NAME || 'Orbi',
      projectName: env.PROJECT_NAME || 'Orbi',
      sourceBackend: process.env.RENDER_EXTERNAL_URL || process.env.BACKEND_URL || 'local',
    }),
    signal: AbortSignal.timeout(30_000),
  });

  const data = (await res.json()) as SendEmailResponse;
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Failed to send email via centralized service');
  }
  return data;
};

export default sendEmail;
