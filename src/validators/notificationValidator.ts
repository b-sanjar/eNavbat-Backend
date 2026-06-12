import { z } from 'zod';
import { USER_ROLES } from '../models/User';

export const notificationCreateSchema = z.object({
  userId: z.string().optional(),
  role: z.enum([USER_ROLES[0], USER_ROLES[1], USER_ROLES[2], USER_ROLES[3]]),
  title: z.string().min(2),
  message: z.string().min(2),
  data: z.record(z.string(), z.unknown()).optional(),
});

export const notificationReadAllSchema = z.object({
  userId: z.string().optional(),
  role: z.enum([USER_ROLES[0], USER_ROLES[1], USER_ROLES[2], USER_ROLES[3]]).optional(),
});
