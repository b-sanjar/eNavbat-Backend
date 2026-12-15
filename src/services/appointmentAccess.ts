import { DoctorModel } from '../models/Doctor';
import { UserModel } from '../models/User';

export interface RequestUser {
  userId: string;
  role: string;
}

export interface AppointmentOwners {
  patientId: string;
  doctorId: string;
}

const STAFF_ROLES = ['admin', 'reception'];

export const isStaff = (user: RequestUser) => STAFF_ROLES.includes(user.role);

/**
 * Doctor accounts and doctor profiles are separate documents linked by email.
 * Returns the profile id that appointments use as `doctorId`, or null.
 */
export const findDoctorProfileIdForUser = async (userId: string): Promise<string | null> => {
  const user = await UserModel.findById(userId);
  if (!user) {
    return null;
  }
  const doctorProfile = await DoctorModel.findOne({ email: user.email });
  return doctorProfile?.id ?? null;
};

/**
 * Admins and receptionists see every appointment, a patient only their own,
 * and a doctor only the ones booked with them.
 */
export const canAccessAppointment = (
  user: RequestUser,
  appointment: AppointmentOwners,
  doctorProfileId: string | null
): boolean => {
  if (isStaff(user)) {
    return true;
  }
  if (user.role === 'patient') {
    return appointment.patientId === user.userId;
  }
  if (user.role === 'doctor') {
    return doctorProfileId !== null && appointment.doctorId === doctorProfileId;
  }
  return false;
};
