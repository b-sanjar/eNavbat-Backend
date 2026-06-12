import { z } from 'zod';

export const settingsUpdateSchema = z.object({
  clinicName: z.string().min(2),
  phone: z.string().min(7),
  email: z.string().email(),
  address: z.string().min(3),
});
