import config from '../config/email.config.js';
import { env } from '../config/env.js';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const DEFAULT_RESEND_FROM = 'Orbi <onboarding@resend.dev>';

const sendViaResend = async (
  to: string,
  subject: string,
  html: string,
): Promise<void> => {
  const from = env.RESEND_FROM || DEFAULT_RESEND_FROM;

  const response = await fetch(RESEND_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      html,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Resend API failed (${response.status}): ${body.slice(0, 300)}`);
  }
};

const sendMail = async (email: string, subject: string, message: string) => {
  try {
    if (!env.EMAIL_USER || !env.EMAIL_PASS) {
      if (env.RESEND_API_KEY) {
        await sendViaResend(email, subject, message);
        return;
      }
      throw new Error('No email provider configured (set EMAIL_USER/EMAIL_PASS or RESEND_API_KEY)');
    }

    return await config.sendMail({
      from: env.EMAIL_USER,
      to: email,
      subject,
      html: message,
    });
  } catch (error: unknown) {
    if (error instanceof Error) {
      console.error('SendMail Error:', error.message);
      throw error;
    }

    console.error('Unknown Error:', error);
    throw new Error('Unexpected error in sendMail', { cause: error });
  }
};

export default sendMail;
