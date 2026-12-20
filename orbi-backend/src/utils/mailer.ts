import config from '../config/email.config.js';
import { env } from '../config/env.js';

const sendMail = async (email: string, subject: string, message: string) => {
  try {
    return await config.sendMail({
      from: `Orbi <${env.EMAIL_USER}>`,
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
