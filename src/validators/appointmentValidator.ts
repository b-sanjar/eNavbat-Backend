import { z } from 'zod';
import { APPOINTMENT_STATUSES } from '../models/Appointment';
import { MAX_PAGE_SIZE, clockTime, isoDate, objectId, queryInt } from './common';

export const appointmentCreateSchema = z.object({
  patientId: objectId,
  doctorId: objectId,
  departmentId: z.string().min(1),
  date: isoDate,
  time: clockTime,
  duration: z.number().int().min(5).max(480).optional(),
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

export const appointmentListQuerySchema = z.object({
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  doctorId: objectId.optional(),
  patientId: objectId.optional(),
  departmentId: z.string().min(1).optional(),
  dateFrom: isoDate.optional(),
  dateTo: isoDate.optional(),
  page: queryInt(1, 10_000, 1),
  pageSize: queryInt(1, MAX_PAGE_SIZE, 10),
});
