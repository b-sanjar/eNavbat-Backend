import { AppointmentModel } from '../models/Appointment';
import { env } from '../config/env';
import { isMissed, missedOutcome } from '../utils/appointmentStatus';
import { nowInTimeZone } from './schedule';

export const MISSED_CHECK_INTERVAL_MS = 10 * 60_000;

/**
 * Closes pending and confirmed visits whose time has passed: confirmed ones
 * become no-shows and unconfirmed ones are cancelled. Returns how many of
 * each were changed.
 */
export const markMissedAppointments = async (now = nowInTimeZone(env.clinicTimeZone)) => {
  const candidates = await AppointmentModel.find({
    status: { $in: ['pending', 'confirmed'] },
    date: { $lte: now.date },
  });
  const missed = candidates.filter((appointment) => isMissed(appointment, now));

  const result = { noShow: 0, cancelled: 0 };
  for (const from of ['confirmed', 'pending'] as const) {
    const ids = missed.filter((appointment) => appointment.status === from).map((appointment) => appointment.id);
    if (ids.length === 0) {
      continue;
    }
    // Matching on the old status too leaves alone any visit someone changed meanwhile.
    const { modifiedCount } = await AppointmentModel.updateMany(
      { _id: { $in: ids }, status: from },
      { $set: { status: missedOutcome(from) } }
    );
    if (from === 'confirmed') {
      result.noShow = modifiedCount;
    } else {
      result.cancelled = modifiedCount;
    }
  }
  return result;
};

/**
 * Runs the check now and then every ten minutes. Read requests no longer
 * change data; this job is the one place that closes missed visits.
 * Returns a function that stops it.
 */
export const startMissedAppointmentsJob = (intervalMs = MISSED_CHECK_INTERVAL_MS) => {
  const run = async () => {
    try {
      const { noShow, cancelled } = await markMissedAppointments();
      if (noShow + cancelled > 0) {
        console.info(`Closed missed appointments: ${noShow} no-show, ${cancelled} cancelled`);
      }
    } catch (error) {
      console.error('Could not close missed appointments', error);
    }
  };

  void run();
  const timer = setInterval(() => void run(), intervalMs);
  timer.unref();
  return () => clearInterval(timer);
};
