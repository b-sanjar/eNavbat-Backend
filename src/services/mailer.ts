import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

let transporter: Transporter | null = null;

const getTransporter = (): Transporter => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
    });
  }
  return transporter;
};

export const mailer = {
  /** True when SMTP settings are present, so real emails can go out. */
  isConfigured(): boolean {
    return Boolean(env.smtp.host);
  },

  /**
   * Sends an email. Without SMTP settings outside production the message is
   * printed to the console instead, so the flow still works locally.
   */
  async send(message: MailMessage): Promise<void> {
    if (!mailer.isConfigured()) {
      if (env.isProduction) {
        throw new Error('SMTP is not configured');
      }
      if (env.nodeEnv !== 'test') {
        console.info(`[mail] SMTP not configured, printing instead.\nTo: ${message.to}\nSubject: ${message.subject}\n\n${message.text}`);
      }
      return;
    }

    await getTransporter().sendMail({ from: env.smtp.from, ...message });
  },
};
