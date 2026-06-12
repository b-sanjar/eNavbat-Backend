import type { Request, Response } from 'express';
import { AppointmentModel } from '../models/Appointment';
import { DoctorModel } from '../models/Doctor';
import { UserModel } from '../models/User';
import { successResponse } from '../utils/apiResponse';
import type { AuthRequest } from '../middleware/auth';
import { cancelOverdueAppointments } from '../utils/appointmentStatus';

const getToday = () => new Date().toISOString().slice(0, 10);

const getMonthRange = () => {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
};

export const getAdminStats = async (_req: Request, res: Response) => {
  await cancelOverdueAppointments();
  const today = getToday();
  const { start, end } = getMonthRange();

  const [
    totalPatients,
    totalDoctors,
    todayAppointments,
    totalAppointments,
    completedAppointments,
    cancelledAppointments,
    monthlyRevenueAgg,
  ] = await Promise.all([
    UserModel.countDocuments({ role: 'patient' }),
    DoctorModel.countDocuments(),
    AppointmentModel.countDocuments({ date: today }),
    AppointmentModel.countDocuments(),
    AppointmentModel.countDocuments({ status: 'completed' }),
    AppointmentModel.countDocuments({ status: 'cancelled' }),
    AppointmentModel.aggregate([
      { $match: { date: { $gte: start, $lte: end }, status: { $in: ['confirmed', 'completed'] } } },
      { $group: { _id: null, total: { $sum: '$price' } } },
    ]),
  ]);

  const monthlyRevenue = monthlyRevenueAgg?.[0]?.total ?? 0;

  return res.json(
    successResponse({
      totalPatients,
      totalDoctors,
      todayAppointments,
      totalAppointments,
      completedAppointments,
      cancelledAppointments,
      monthlyRevenue,
    })
  );
};

export const getDoctorStats = async (req: Request, res: Response) => {
  const authReq = req as AuthRequest;
  const { userId } = req.params;
  if (authReq.user?.role === 'doctor' && authReq.user.userId !== userId) {
    return res.status(403).json({ success: false, data: null, message: 'Forbidden' });
  }

  await cancelOverdueAppointments();
  const user = await UserModel.findById(userId);
  if (!user) {
    return res.status(404).json({ success: false, data: null, message: 'User not found' });
  }

  const doctorProfile = await DoctorModel.findOne({ email: user.email });
  if (!doctorProfile) {
    return res.json(successResponse({ todayAppointments: 0, totalPatients: 0, completedAppointments: 0, cancelledAppointments: 0 }));
  }

  const today = getToday();
  const [todayAppointments, completedAppointments, cancelledAppointments, totalPatientsAgg] = await Promise.all([
    AppointmentModel.countDocuments({ doctorId: doctorProfile.id, date: today }),
    AppointmentModel.countDocuments({ doctorId: doctorProfile.id, status: 'completed' }),
    AppointmentModel.countDocuments({ doctorId: doctorProfile.id, status: 'cancelled' }),
    AppointmentModel.aggregate([
      { $match: { doctorId: doctorProfile.id } },
      { $group: { _id: '$patientId' } },
      { $count: 'total' },
    ]),
  ]);

  const totalPatients = totalPatientsAgg?.[0]?.total ?? 0;

  return res.json(
    successResponse({
      todayAppointments,
      totalPatients,
      completedAppointments,
      cancelledAppointments,
    })
  );
};

export const getPatientStats = async (req: Request, res: Response) => {
  const authReq = req as AuthRequest;
  const { userId } = req.params;
  if (authReq.user?.role === 'patient' && authReq.user.userId !== userId) {
    return res.status(403).json({ success: false, data: null, message: 'Forbidden' });
  }

  await cancelOverdueAppointments();
  const today = getToday();
  const [todayAppointments, totalAppointments, pendingAppointments] = await Promise.all([
    AppointmentModel.countDocuments({ patientId: userId, date: today }),
    AppointmentModel.countDocuments({ patientId: userId }),
    AppointmentModel.countDocuments({ patientId: userId, status: 'pending' }),
  ]);

  return res.json(successResponse({ todayAppointments, totalAppointments, pendingAppointments }));
};

export const getReceptionStats = async (_req: Request, res: Response) => {
  await cancelOverdueAppointments();
  const today = getToday();
  const [todayAppointments, pendingAppointments, completedAppointments] = await Promise.all([
    AppointmentModel.countDocuments({ date: today }),
    AppointmentModel.countDocuments({ date: today, status: 'pending' }),
    AppointmentModel.countDocuments({ date: today, status: 'completed' }),
  ]);

  return res.json(successResponse({ todayAppointments, pendingAppointments, completedAppointments }));
};
