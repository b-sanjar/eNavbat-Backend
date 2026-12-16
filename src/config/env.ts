import dotenv from 'dotenv';

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';

const requiredInProduction = (key: string, fallback?: string): string => {
  const value = process.env[key] ?? fallback;

  if (isProduction && (!value || value.startsWith('change_me'))) {
    throw new Error(`${key} must be set in production`);
  }

  return value ?? '';
};

const parseCorsOrigins = (value?: string): string[] => {
  if (!value) {
    return [];
  }

  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
};

const corsOrigins = parseCorsOrigins(requiredInProduction('CORS_ORIGIN'));

const smtpPort = Number(process.env.SMTP_PORT ?? 587);

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProduction,
  port: Number(process.env.PORT ?? 5000),
  mongoUri: requiredInProduction('MONGO_URI', 'mongodb://localhost:27017/enavbat'),
  jwtSecret: requiredInProduction('JWT_SECRET', 'change_me'),
  jwtRefreshSecret: requiredInProduction('JWT_REFRESH_SECRET', 'change_me_refresh'),
  tokenExpiresIn: process.env.TOKEN_EXPIRES_IN ?? '1d',
  refreshTokenExpiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN ?? '7d',
  corsOrigins,
  // Base URL of the web app, used to build links in emails.
  frontendUrl: process.env.FRONTEND_URL ?? corsOrigins[0] ?? 'http://localhost:5173',
  passwordResetTtlMinutes: Number(process.env.PASSWORD_RESET_TTL_MINUTES) || 30,
  smtp: {
    host: process.env.SMTP_HOST ?? '',
    port: smtpPort,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : smtpPort === 465,
    user: process.env.SMTP_USER ?? '',
    pass: process.env.SMTP_PASS ?? '',
    from: process.env.MAIL_FROM ?? process.env.SMTP_USER ?? 'eNavbat <no-reply@enavbat.uz>',
  },
};
