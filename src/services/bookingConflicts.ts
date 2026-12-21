import type { ClientSession } from 'mongoose';
import { AppointmentModel } from '../models/Appointment';

/** Statuses that hold a time slot. Cancelled, finished and missed visits free it. */
export const SLOT_HOLDING_STATUSES = ['pending', 'confirmed'] as const;

export const DEFAULT_DURATION_MINUTES = 30;

export interface TimeSlot {
  time: string;
  duration?: number;
}

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

/** True when two slots on the same day share at least one minute. */
export const slotsOverlap = (a: TimeSlot, b: TimeSlot) => {
  const startA = toMinutes(a.time);
  const startB = toMinutes(b.time);
  const endA = startA + (a.duration ?? DEFAULT_DURATION_MINUTES);
  const endB = startB + (b.duration ?? DEFAULT_DURATION_MINUTES);
  return startA < endB && startB < endA;
};

export interface BookingRequest extends TimeSlot {
  doctorId: string;
  patientId: string;
  date: string;
  /** The appointment being moved, so it does not clash with itself. */
  excludeId?: string;
}

export type BookingConflict = 'doctor' | 'patient';

export const BOOKING_CONFLICT_MESSAGES: Record<BookingConflict, string> = {
  doctor: 'The doctor already has an appointment at this time',
  patient: 'The patient already has an appointment at this time',
};

/**
 * Finds whether the doctor or the patient already has an active appointment
 * that overlaps the requested slot. Returns who is busy, or null.
 */
export const findBookingConflict = async (
  request: BookingRequest,
  session?: ClientSession
): Promise<BookingConflict | null> => {
  const sameDay = await AppointmentModel.find(
    {
    date: request.date,
    status: { $in: SLOT_HOLDING_STATUSES },
    $or: [{ doctorId: request.doctorId }, { patientId: request.patientId }],
    ...(request.excludeId ? { _id: { $ne: request.excludeId } } : {}),
    },
    null,
    { session }
  );

  const clash = sameDay.find((existing) => slotsOverlap(request, existing));
  if (!clash) {
    return null;
  }
  return clash.doctorId === request.doctorId ? 'doctor' : 'patient';
};
