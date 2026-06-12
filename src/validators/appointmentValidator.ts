import { z } from 'zod';
import { APPOINTMENT_STATUSES } from '../models/Appointment';

export const appointmentCreateSchema = z.object({
  patientId: z.string().min(1),
  doctorId: z.string().min(1),
  departmentId: z.string().min(1),
  date: z.string().min(8),
  time: z.string().min(4),
  duration: z.number().int().positive().optional(),
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  symptoms: z.string().optional(),
  diagnosis: z.string().optional(),
  prescription: z.string().optional(),
  notes: z.string().optional(),
  price: z.number().min(0).optional(),
  isPaid: z.boolean().optional(),
});

export const appointmentUpdateSchema = appointmentCreateSchema.partial();

export const appointmentStatusSchema = z.object({
  status: z.enum(APPOINTMENT_STATUSES),
});

export const appointmentCancelSchema = z.object({
  reason: z.string().optional(),
});

export const appointmentRateSchema = z.object({
  rating: z.number().min(1).max(5),
  review: z.string().optional(),
});
