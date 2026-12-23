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

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProduction,
  port: Number(process.env.PORT ?? 5000),
  mongoUri: requiredInProduction('MONGO_URI', 'mongodb://localhost:27017/enavbat'),
  jwtSecret: requiredInProduction('JWT_SECRET', 'change_me'),
  jwtRefreshSecret: requiredInProduction('JWT_REFRESH_SECRET', 'change_me_refresh'),
  // Access tokens are short-lived; the web app refreshes them on its own.
  tokenExpiresIn: process.env.TOKEN_EXPIRES_IN ?? '15m',
  refreshTokenExpiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN ?? '7d',
  corsOrigins,
  // Free slots and "today" are worked out in the clinic's own time zone.
  clinicTimeZone: process.env.CLINIC_TIME_ZONE ?? 'Asia/Tashkent',
};
