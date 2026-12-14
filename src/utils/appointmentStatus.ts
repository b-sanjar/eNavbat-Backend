import { AppointmentModel, type AppointmentDocument } from '../models/Appointment';

type AppointmentTiming = Pick<AppointmentDocument, 'date' | 'time' | 'duration' | 'status'>;

export const getAppointmentEndTime = (appointment: AppointmentTiming) => {
  const start = new Date(`${appointment.date}T${appointment.time}:00`);
  if (Number.isNaN(start.getTime())) {
    return null;
  }
  const durationMinutes = appointment.duration ?? 0;
  return new Date(start.getTime() + durationMinutes * 60_000);
};

export const isOverdue = (appointment: AppointmentTiming, now: Date) => {
  if (!['pending', 'confirmed'].includes(appointment.status)) {
    return false;
  }
  const endTime = getAppointmentEndTime(appointment);
  if (!endTime) {
    return false;
  }
  return now > endTime;
};

export const cancelOverdueAppointments = async (appointments?: AppointmentDocument[]) => {
  const now = new Date();
  const candidates =
    appointments ?? (await AppointmentModel.find({ status: { $in: ['pending', 'confirmed'] } }));
  const overdueIds = candidates
    .filter((item) => isOverdue(item, now))
    .map((item) => item.id);

  if (overdueIds.length > 0) {
    await AppointmentModel.updateMany(
      { _id: { $in: overdueIds } },
      { $set: { status: 'cancelled' } }
    );
    if (appointments) {
      appointments.forEach((item) => {
        if (overdueIds.includes(item.id)) {
          item.status = 'cancelled';
        }
      });
    }
  }
};
