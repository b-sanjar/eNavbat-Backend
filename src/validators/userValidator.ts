import { z } from 'zod';
import { USER_ROLES } from '../models/User';

export const userUpdateSchema = z.object({
  firstName: z.string().min(2).optional(),
  lastName: z.string().min(2).optional(),
  email: z.string().email().optional(),
  phone: z.string().min(7).optional(),
  role: z.enum([USER_ROLES[0], USER_ROLES[1], USER_ROLES[2], USER_ROLES[3]]).optional(),
  avatar: z.string().optional(),
  dateOfBirth: z.string().optional(),
  gender: z.enum(['male', 'female']).optional(),
});

export const userPasswordSchema = z.object({
  password: z.string().min(6, 'Password must be at least 6 characters'),
});
