import crypto from 'node:crypto';
import { env } from '../config/env';
import type { MailMessage } from './mailer';

/** Creates a random single-use reset token and the hash stored in the database. */
export const createResetToken = () => {
  const token = crypto.randomBytes(32).toString('hex');
  return { token, tokenHash: hashResetToken(token) };
};

export const hashResetToken = (token: string): string =>
  crypto.createHash('sha256').update(token).digest('hex');

export const resetTokenExpiry = (now = new Date()): Date =>
  new Date(now.getTime() + env.passwordResetTtlMinutes * 60_000);

export const buildResetLink = (token: string): string => {
  const url = new URL('/reset-password', env.frontendUrl);
  url.searchParams.set('token', token);
  return url.toString();
};

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export const buildResetEmail = (to: string, firstName: string, link: string): MailMessage => {
  const minutes = env.passwordResetTtlMinutes;
  const text = [
    `Assalomu alaykum, ${firstName}!`,
    '',
    "eNavbat hisobingiz uchun parolni tiklash so'raldi. Yangi parol o'rnatish uchun quyidagi havolani oching:",
    link,
    '',
    `Havola ${minutes} daqiqa amal qiladi va faqat bir marta ishlaydi.`,
    "Agar buni siz so'ramagan bo'lsangiz, bu xatni e'tiborsiz qoldiring: parolingiz o'zgarmaydi.",
  ].join('\n');

  const html = `
    <p>Assalomu alaykum, ${escapeHtml(firstName)}!</p>
    <p>eNavbat hisobingiz uchun parolni tiklash so'raldi. Yangi parol o'rnatish uchun tugmani bosing:</p>
    <p><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 18px;background:#1976d2;color:#fff;border-radius:6px;text-decoration:none">Yangi parol o'rnatish</a></p>
    <p style="color:#555">Havola ${minutes} daqiqa amal qiladi va faqat bir marta ishlaydi.<br>
    Agar buni siz so'ramagan bo'lsangiz, bu xatni e'tiborsiz qoldiring: parolingiz o'zgarmaydi.</p>`;

  return { to, subject: 'eNavbat: parolni tiklash', text, html };
};
