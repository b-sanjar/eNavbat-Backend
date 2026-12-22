import type { AppointmentDocument, AppointmentStatus } from '../models/Appointment';

/**
 * Where an appointment may go from each status. Completed, cancelled and
 * no-show visits are final.
 */
export const STATUS_TRANSITIONS: Record<AppointmentStatus, readonly AppointmentStatus[]> = {
  pending: ['confirmed', 'cancelled', 'no_show'],
  confirmed: ['completed', 'cancelled', 'no_show'],
  completed: [],
  cancelled: [],
  no_show: [],
};

/** Statuses a new booking may start in. */
export const INITIAL_STATUSES: readonly AppointmentStatus[] = ['pending', 'confirmed'];

export const canChangeStatus = (from: AppointmentStatus, to: AppointmentStatus) =>
  STATUS_TRANSITIONS[from].includes(to);

export const statusChangeError = (from: AppointmentStatus, to: AppointmentStatus) =>
  from === to ? `Appointment is already ${from}` : `Cannot change status from ${from} to ${to}`;

type AppointmentTiming = Pick<AppointmentDocument, 'date' | 'time' | 'duration' | 'status'>;

/** Minutes after a visit ends before it counts as missed, so a doctor can still finish it. */
export const MISSED_GRACE_MINUTES = 60;

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/**
 * True when a pending or confirmed visit ended more than the grace period ago.
 * Dates and times are compared as the clinic's local calendar and clock.
 */
export const isMissed = (
  appointment: AppointmentTiming,
  now: { date: string; time: string },
  graceMinutes = MISSED_GRACE_MINUTES
) => {
  if (appointment.status !== 'pending' && appointment.status !== 'confirmed') {
    return false;
  }
  if (appointment.date > now.date) {
    return false;
  }
  const deadline = toMinutes(appointment.time) + (appointment.duration ?? 30) + graceMinutes;
  const minutesSinceDayStart = daysBetween(appointment.date, now.date) * 1440 + toMinutes(now.time);
  return minutesSinceDayStart >= deadline;
};

/**
 * What a missed visit becomes: a confirmed patient who did not come is a
 * no-show; a booking the clinic never confirmed is cancelled.
 */
export const missedOutcome = (status: AppointmentStatus): AppointmentStatus =>
  status === 'confirmed' ? 'no_show' : 'cancelled';
