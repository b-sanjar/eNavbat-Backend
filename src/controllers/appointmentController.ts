import type { Request, Response } from 'express';
import { AppointmentModel, AppointmentStatus } from '../models/Appointment';
import { UserModel } from '../models/User';
import { DoctorModel } from '../models/Doctor';
import { DepartmentModel } from '../models/Department';
import { NotificationModel } from '../models/Notification';
import { successResponse } from '../utils/apiResponse';
import { cancelOverdueAppointments } from '../utils/appointmentStatus';
import type { AuthRequest } from '../middleware/auth';

const getToday = () => new Date().toISOString().slice(0, 10);

const enrichAppointments = async (appointments: any[]) => {
  const patientIds = Array.from(new Set(appointments.map((item) => item.patientId).filter(Boolean)));
  const doctorIds = Array.from(new Set(appointments.map((item) => item.doctorId).filter(Boolean)));
  const departmentIds = Array.from(new Set(appointments.map((item) => item.departmentId).filter(Boolean)));

  const [patients, doctors, departments] = await Promise.all([
    UserModel.find({ _id: { $in: patientIds } }),
    DoctorModel.find({ _id: { $in: doctorIds } }),
    DepartmentModel.find({ _id: { $in: departmentIds } }),
  ]);

  const patientMap = new Map(patients.map((item: any) => [item.id, item.toJSON()]));
  const doctorMap = new Map(doctors.map((item: any) => [item.id, item.toJSON()]));
  const departmentMap = new Map(departments.map((item: any) => [item.id, item.toJSON()]));

  return appointments.map((item) => {
    const json = item.toJSON();
    return {
      ...json,
      patient: patientMap.get(json.patientId),
      doctor: doctorMap.get(json.doctorId),
      department: departmentMap.get(json.departmentId),
    };
  });
};

const createAppointmentNotifications = async (appointment: any, type: 'created' | 'status') => {
  const patientTitle = type === 'created' ? 'Yangi navbat yaratildi' : 'Navbat holati yangilandi';
  const patientMessage = type === 'created'
    ? `Siz uchun ${appointment.date} ${appointment.time} ga navbat yaratildi.`
    : `Navbatingiz holati: ${appointment.status}.`;

  await NotificationModel.create({
    userId: appointment.patientId,
    role: 'patient',
    title: patientTitle,
    message: patientMessage,
    data: { appointmentId: appointment.id, status: appointment.status },
  });

  const doctorProfile = await DoctorModel.findById(appointment.doctorId);
  if (doctorProfile) {
    const doctorUser = await UserModel.findOne({ email: doctorProfile.email, role: 'doctor' });
    if (doctorUser) {
      await NotificationModel.create({
        userId: doctorUser.id,
        role: 'doctor',
        title: patientTitle,
        message: `Sizga ${appointment.date} ${appointment.time} ga navbat biriktirildi.`,
        data: { appointmentId: appointment.id, status: appointment.status },
      });
    }
  }

  await NotificationModel.create({
    role: 'admin',
    title: patientTitle,
    message: `Yangi navbat: ${appointment.date} ${appointment.time}.`,
    data: { appointmentId: appointment.id, status: appointment.status },
  });

  await NotificationModel.create({
    role: 'reception',
    title: patientTitle,
    message: `Navbat yaratildi: ${appointment.date} ${appointment.time}.`,
    data: { appointmentId: appointment.id, status: appointment.status },
  });
};

export const listAppointments = async (req: Request, res: Response) => {
  const {
    status,
    doctorId,
    patientId,
    departmentId,
    dateFrom,
    dateTo,
    page = '1',
    pageSize = '10',
  } = req.query as Record<string, string>;

  const filter: Record<string, any> = {};
  if (status) filter.status = status;
  if (doctorId) filter.doctorId = doctorId;
  if (patientId) filter.patientId = patientId;
  if (departmentId) filter.departmentId = departmentId;
  if (dateFrom || dateTo) {
    filter.date = {} as Record<string, string>;
    if (dateFrom) filter.date.$gte = dateFrom;
    if (dateTo) filter.date.$lte = dateTo;
  }

  const pageNumber = Number(page);
  const pageSizeNumber = Number(pageSize);
  const total = await AppointmentModel.countDocuments(filter);
  const items = await AppointmentModel.find(filter)
    .sort({ date: -1 })
    .skip((pageNumber - 1) * pageSizeNumber)
    .limit(pageSizeNumber);

  await cancelOverdueAppointments(items as any[]);
  const enriched = await enrichAppointments(items as any[]);

  return res.json(
    successResponse({
      items: enriched,
      total,
      page: pageNumber,
      pageSize: pageSizeNumber,
      totalPages: Math.ceil(total / pageSizeNumber),
    })
  );
};

export const getTodayAppointments = async (_req: Request, res: Response) => {
  const date = getToday();
  const appointments = await AppointmentModel.find({ date });
  await cancelOverdueAppointments(appointments as any[]);
  const enriched = await enrichAppointments(appointments as any[]);
  return res.json(successResponse(enriched));
};

export const getPatientAppointments = async (req: Request, res: Response) => {
  const appointments = await AppointmentModel.find({ patientId: req.params.id });
  await cancelOverdueAppointments(appointments as any[]);
  const enriched = await enrichAppointments(appointments as any[]);
  return res.json(successResponse(enriched));
};

export const getDoctorAppointments = async (req: Request, res: Response) => {
  const { date } = req.query as { date?: string };
  const filter: Record<string, string> = { doctorId: req.params.id };
  if (date) filter.date = date;
  const appointments = await AppointmentModel.find(filter);
  await cancelOverdueAppointments(appointments as any[]);
  const enriched = await enrichAppointments(appointments as any[]);
  return res.json(successResponse(enriched));
};

export const getAppointment = async (req: Request, res: Response) => {
  const appointment = await AppointmentModel.findById(req.params.id);
  if (!appointment) {
    return res.status(404).json({ success: false, data: null, message: 'Appointment not found' });
  }
  await cancelOverdueAppointments([appointment as any]);
  const [enriched] = await enrichAppointments([appointment as any]);
  return res.json(successResponse(enriched));
};

export const createAppointment = async (req: Request, res: Response) => {
  const payload = { ...req.body };
  if (!payload.price) {
    const doctor = await DoctorModel.findById(payload.doctorId);
    if (doctor?.price) {
      payload.price = doctor.price;
    }
  }

  const appointment = await AppointmentModel.create(payload);
  const [enriched] = await enrichAppointments([appointment as any]);
  await createAppointmentNotifications(appointment, 'created');
  return res.status(201).json(successResponse(enriched));
};

export const updateAppointment = async (req: Request, res: Response) => {
  const appointment = await AppointmentModel.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
  if (!appointment) {
    return res.status(404).json({ success: false, data: null, message: 'Appointment not found' });
  }
  const [enriched] = await enrichAppointments([appointment as any]);
  return res.json(successResponse(enriched));
};

export const updateAppointmentStatus = async (req: Request, res: Response) => {
  const { status } = req.body as { status: AppointmentStatus };
  const appointment = await AppointmentModel.findByIdAndUpdate(
    req.params.id,
    { $set: { status } },
    { new: true }
  );
  if (!appointment) {
    return res.status(404).json({ success: false, data: null, message: 'Appointment not found' });
  }
  const [enriched] = await enrichAppointments([appointment as any]);
  await createAppointmentNotifications(appointment, 'status');
  return res.json(successResponse(enriched));
};

export const cancelAppointment = async (req: Request, res: Response) => {
  const { reason } = req.body as { reason?: string };
  const appointment = await AppointmentModel.findByIdAndUpdate(
    req.params.id,
    { $set: { status: 'cancelled', notes: reason } },
    { new: true }
  );
  if (!appointment) {
    return res.status(404).json({ success: false, data: null, message: 'Appointment not found' });
  }
  const [enriched] = await enrichAppointments([appointment as any]);
  await createAppointmentNotifications(appointment, 'status');
  return res.json(successResponse(enriched));
};

export const rateAppointment = async (req: Request, res: Response) => {
  const { rating, review } = req.body as { rating?: number; review?: string };
  const appointment = await AppointmentModel.findByIdAndUpdate(
    req.params.id,
    { $set: { rating, review } },
    { new: true }
  );
  if (!appointment) {
    return res.status(404).json({ success: false, data: null, message: 'Appointment not found' });
  }
  const [enriched] = await enrichAppointments([appointment as any]);
  return res.json(successResponse(enriched));
};

export const deleteAppointment = async (req: Request, res: Response) => {
  const authReq = req as AuthRequest;
  const appointment = await AppointmentModel.findById(req.params.id);
  if (!appointment) {
    return res.status(404).json({ success: false, data: null, message: 'Appointment not found' });
  }

  let canDelete = false;
  if (authReq.user?.role === 'admin' || authReq.user?.role === 'reception') {
    canDelete = true;
  } else if (authReq.user?.role === 'patient') {
    canDelete = appointment.patientId === authReq.user.userId;
  } else if (authReq.user?.role === 'doctor') {
    const user = await UserModel.findById(authReq.user.userId);
    if (user) {
      const doctorProfile = await DoctorModel.findOne({ email: user.email });
      canDelete = doctorProfile?.id === appointment.doctorId;
    }
  }

  if (!canDelete) {
    return res.status(403).json({ success: false, data: null, message: 'Forbidden' });
  }

  await AppointmentModel.findByIdAndDelete(req.params.id);
  return res.json(successResponse({ ok: true }));
};
