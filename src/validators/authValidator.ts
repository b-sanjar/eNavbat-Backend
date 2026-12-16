import { z } from 'zod';
import { USER_ROLES } from '../models/User';

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const registerSchema = z.object({
  firstName: z.string().min(2),
  lastName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(7),
  password: z.string().min(6),
  role: z.enum([USER_ROLES[0], USER_ROLES[1], USER_ROLES[2], USER_ROLES[3]]),
  dateOfBirth: z.string().optional(),
  gender: z.enum(['male', 'female']).optional(),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, 'Invalid reset token'),
  password: z.string().min(6),
});
