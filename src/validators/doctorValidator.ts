import { clockTime, isoDate } from './common';
import { z } from 'zod';

export const doctorUpdateSchema = z.object({
  firstName: z.string().min(2).optional(),
  lastName: z.string().min(2).optional(),
  email: z.string().email().optional(),
  phone: z.string().min(7).optional(),
  specialization: z.string().min(2).optional(),
  departmentId: z.string().min(1).optional(),
  experience: z.number().int().nonnegative().optional(),
  education: z.array(z.string().min(2)).optional(),
  rating: z.number().min(0).max(5).optional(),
  price: z.number().min(0).optional(),
  avatar: z.string().optional(),
});

export const doctorCreateSchema = z.object({
  firstName: z.string().min(2),
  lastName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(7),
  password: z.string().min(6),
  specialization: z.string().min(2),
  departmentId: z.string().min(1).optional(),
  experience: z.number().int().nonnegative().optional(),
  education: z.array(z.string().min(2)).optional(),
  rating: z.number().min(0).max(5).optional(),
  price: z.number().min(0).optional(),
  avatar: z.string().optional(),
});

export const workingHoursSchema = z.object({
  workingHours: z.array(
    z.object({
      dayOfWeek: z.number().int().min(0).max(6),
      startTime: clockTime,
      endTime: clockTime,
      breakStart: clockTime.optional(),
      breakEnd: clockTime.optional(),
    })
    // HH:mm strings compare correctly as text.
    .refine((day) => day.startTime < day.endTime, { message: 'startTime must be before endTime' })
    .refine((day) => !day.breakStart === !day.breakEnd, { message: 'breakStart and breakEnd go together' })
    .refine(
      (day) =>
        !day.breakStart ||
        (day.startTime <= day.breakStart && day.breakStart < day.breakEnd! && day.breakEnd! <= day.endTime),
      { message: 'the break must fit inside the working hours' }
    )
  )
  .refine((days) => new Set(days.map((day) => day.dayOfWeek)).size === days.length, {
    message: 'each day of the week can appear only once',
  }),
});

export const scheduleQuerySchema = z.object({
  date: isoDate,
});
