import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { DoctorModel } from '../models/Doctor';
import { UserModel } from '../models/User';
import { AppointmentModel } from '../models/Appointment';
import { successResponse } from '../utils/apiResponse';
import { NotificationModel } from '../models/Notification';
import { DepartmentModel } from '../models/Department';
import type { AuthRequest } from '../middleware/auth';
import { SLOT_HOLDING_STATUSES, slotsOverlap } from '../services/bookingConflicts';
import { findDoctorProfileIdForUser, type RequestUser } from '../services/appointmentAccess';
import { DOCTOR_EDITABLE_FIELDS, sharedProfileChanges } from '../services/doctorProfile';

const forbidden = (res: Response, message = 'Forbidden') =>
  res.status(403).json({ success: false, data: null, message });

/** Admins may change any doctor profile, a doctor only their own. */
const canEditDoctorProfile = async (req: Request) => {
  const user = (req as AuthRequest).user as RequestUser;
  if (user.role === 'admin') {
    return true;
  }
  return user.role === 'doctor' && (await findDoctorProfileIdForUser(user.userId)) === req.params.id;
};

export const listDoctors = async (req: Request, res: Response) => {
  const { departmentId } = req.query as { departmentId?: string };
  const filter = departmentId ? { departmentId } : {};
  const doctors = await DoctorModel.find(filter).sort({ createdAt: -1 });
  return res.json(successResponse(doctors.map((d: any) => d.toJSON())));
};

export const getDoctor = async (req: Request, res: Response) => {
  const doctor = await DoctorModel.findById(req.params.id);
  if (!doctor) {
    return res.status(404).json({ success: false, data: null, message: 'Doctor not found' });
  }
  return res.json(successResponse(doctor.toJSON()));
};

export const getDoctorByUser = async (req: Request, res: Response) => {
  const user = await UserModel.findById(req.params.userId);
  if (!user) {
    return res.status(404).json({ success: false, data: null, message: 'User not found' });
  }

  const doctor = await DoctorModel.findOne({ email: user.email });
  if (!doctor) {
    return res.status(404).json({ success: false, data: null, message: 'Doctor profile not found' });
  }
  return res.json(successResponse(doctor.toJSON()));
};

export const getDoctorSchedule = async (req: Request, res: Response) => {
  const { date } = req.query as { date?: string };
  if (!date) {
    return res.status(400).json({ success: false, data: null, message: 'date is required' });
  }

  // Cancelled, finished and missed visits do not block a slot.
  const booked = await AppointmentModel.find({
    doctorId: req.params.id,
    date,
    status: { $in: SLOT_HOLDING_STATUSES },
  });

  const slots = Array.from({ length: 18 }).map((_, index) => {
    const hour = 9 + Math.floor(index / 2);
    const minute = index % 2 === 0 ? '00' : '30';
    const time = `${hour.toString().padStart(2, '0')}:${minute}`;
    const slot = { time, duration: 30 };
    return { time, isAvailable: !booked.some((appointment) => slotsOverlap(slot, appointment)) };
  });

  return res.json(successResponse({ date, slots }));
};

export const createDoctor = async (req: Request, res: Response) => {
  const authReq = req as AuthRequest;
  const {
    firstName,
    lastName,
    email,
    phone,
    password,
    specialization,
    departmentId,
    experience,
    education,
    rating,
    price,
    avatar,
  } = req.body as {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    password: string;
    specialization: string;
    departmentId?: string;
    experience?: number;
    education?: string[];
    rating?: number;
    price?: number;
    avatar?: string;
  };

  const existingUser = await UserModel.findOne({ email });
  if (existingUser) {
    return res.status(409).json({ success: false, data: null, message: 'Email already exists' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await UserModel.create({
    firstName,
    lastName,
    email,
    phone,
    role: 'doctor',
    passwordHash,
  });

  const doctor = await DoctorModel.create({
    firstName,
    lastName,
    email,
    phone,
    specialization,
    departmentId: departmentId ?? 'unassigned',
    experience,
    education,
    rating,
    price,
    avatar,
  });

  const department = departmentId ? await DepartmentModel.findById(departmentId) : null;
  const departmentName = department?.name;
  const doctorLabel = `${firstName} ${lastName}`.trim();
  const adminMessage = `Yangi shifokor qo‘shildi: ${doctorLabel}${departmentName ? ` (${departmentName})` : ''}.`;

  await NotificationModel.create({
    role: 'doctor',
    userId: user.id,
    title: 'Hisob yaratildi',
    message: `Siz uchun shifokor profili yaratildi.${departmentName ? ` Bo‘lim: ${departmentName}.` : ''}`,
    data: { doctorId: doctor.id },
  });

  await NotificationModel.create({
    role: 'admin',
    ...(authReq.user?.userId ? { userId: authReq.user.userId } : {}),
    title: 'Yangi shifokor',
    message: adminMessage,
    data: { doctorId: doctor.id },
  });

  await NotificationModel.create({
    role: 'reception',
    title: 'Yangi shifokor',
    message: adminMessage,
    data: { doctorId: doctor.id },
  });

  return res.status(201).json(successResponse(doctor.toJSON()));
};

export const updateDoctor = async (req: Request, res: Response) => {
  const user = (req as AuthRequest).user as RequestUser;
  const changes = req.body as Record<string, unknown>;

  if (!(await canEditDoctorProfile(req))) {
    return forbidden(res);
  }
  if (user.role !== 'admin') {
    const adminOnly = Object.keys(changes).filter(
      (field) => !(DOCTOR_EDITABLE_FIELDS as readonly string[]).includes(field)
    );
    if (adminOnly.length > 0) {
      return forbidden(res, `Only admins can change ${adminOnly.join(', ')}`);
    }
  }

  const doctor = await DoctorModel.findById(req.params.id);
  if (!doctor) {
    return res.status(404).json({ success: false, data: null, message: 'Doctor not found' });
  }

  const previousEmail = doctor.email;
  doctor.set(changes);
  await doctor.save();

  // Keep the doctor's login account in step with the profile.
  const shared = sharedProfileChanges(changes);
  if (Object.keys(shared).length > 0) {
    await UserModel.updateOne({ email: previousEmail, role: 'doctor' }, { $set: shared });
  }
  return res.json(successResponse(doctor.toJSON()));
};

export const updateWorkingHours = async (req: Request, res: Response) => {
  if (!(await canEditDoctorProfile(req))) {
    return forbidden(res);
  }
  const doctor = await DoctorModel.findByIdAndUpdate(
    req.params.id,
    { $set: { workingHours: req.body.workingHours ?? [] } },
    { new: true }
  );
  if (!doctor) {
    return res.status(404).json({ success: false, data: null, message: 'Doctor not found' });
  }
  return res.json(successResponse(doctor.toJSON()));
};
