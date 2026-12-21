import mongoose, { Schema, type ClientSession } from 'mongoose';

/**
 * One small document per doctor-day and patient-day. Every booking change
 * bumps the documents it touches inside a transaction, so two bookings for
 * the same doctor or patient on the same day cannot run at the same time:
 * MongoDB aborts one with a write conflict, and the retry then sees the
 * other booking.
 */
const bookingLockSchema = new Schema(
  {
    _id: { type: String, required: true },
    version: { type: Number, default: 0 },
  },
  { versionKey: false, timestamps: { createdAt: false, updatedAt: true } }
);

export const BookingLockModel = mongoose.model('BookingLock', bookingLockSchema);

export const bookingLockKeys = (booking: { doctorId: string; patientId: string; date: string }) => [
  `doctor:${booking.doctorId}:${booking.date}`,
  `patient:${booking.patientId}:${booking.date}`,
];

/** MongoDB refuses transactions on a standalone server, e.g. a local dev database. */
const transactionsUnsupported = (error: unknown) =>
  error instanceof Error &&
  ((error as { code?: number }).code === 20 || /Transaction numbers are only allowed/.test(error.message));

/**
 * Runs a booking change while holding the given doctor-day and patient-day
 * locks. Without a database connection, or on a server without transactions,
 * the work runs on its own, as it did before.
 */
export const withBookingLock = async <T>(
  keys: string[],
  work: (session?: ClientSession) => Promise<T>
): Promise<T> => {
  if (mongoose.connection.readyState !== 1) {
    return work();
  }

  try {
    return await mongoose.connection.transaction(async (session) => {
      // Same order everywhere, so two bookings never wait on each other in a circle.
      for (const key of [...new Set(keys)].sort()) {
        await BookingLockModel.updateOne({ _id: key }, { $inc: { version: 1 } }, { upsert: true, session });
      }
      return work(session);
    });
  } catch (error) {
    if (transactionsUnsupported(error)) {
      return work();
    }
    throw error;
  }
};
