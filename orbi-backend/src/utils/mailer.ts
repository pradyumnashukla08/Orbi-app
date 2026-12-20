import { env } from '../config/env.js';
import config, { isMailConfigured, mailFrom } from '../config/email.config.js';

const sendMail = async (email: string, subject: string, message: string): Promise<void> => {
  if (!subject) {
    throw new Error('Email subject is required');
  }

  if (!message) {
    throw new Error('Email body is required');
  }

  if (!isMailConfigured || !config || !mailFrom) {
    if (env.NODE_ENV !== 'production') {
      console.log(`[mail] (dev) To: ${email}, Subject: ${subject}`);
      console.log(`[mail] (dev) Body:\n${message}`);
      return;
    }
    throw new Error('Email service is not configured');
  }

  try {
    const info = await config.sendMail({
      from: `${env.MAIL_FROM_NAME} <${mailFrom}>`,
      to: email,
      subject,
      html: message,
    });
    console.log(`[mail] Accepted: ${info.accepted.join(', ') || 'none'}, Rejected: ${info.rejected.join(', ') || 'none'}, messageId: ${info.messageId}`);
  } catch (error: unknown) {
    if (error instanceof Error) {
      console.error('SendMail Error:', error.message);
      throw error;
    }
    console.error('Unknown Error:', error);
    throw new Error('Unexpected error in sendMail');
  }
};

export default sendMail;
