import { z } from 'zod';

export const departmentCreateSchema = z.object({
  name: z.string().min(2),
  description: z.string().min(5),
  icon: z.string().optional(),
  isActive: z.boolean().optional(),
});

export const departmentUpdateSchema = departmentCreateSchema.partial();
