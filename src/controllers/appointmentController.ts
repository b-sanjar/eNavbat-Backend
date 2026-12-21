import type { Request, Response } from 'express';
import { AppointmentModel, AppointmentStatus } from '../models/Appointment';
import {
  BOOKING_CONFLICT_MESSAGES,
  SLOT_HOLDING_STATUSES,
  findBookingConflict,
} from '../services/bookingConflicts';
import { bookingLockKeys, withBookingLock } from '../services/bookingLock';
import type { z } from 'zod';
import type { appointmentListQuerySchema } from '../validators/appointmentValidator';

type AppointmentListQuery = z.infer<typeof appointmentListQuerySchema>;
import { UserModel } from '../models/User';
import { DoctorModel } from '../models/Doctor';
import { DepartmentModel } from '../models/Department';
import { NotificationModel } from '../models/Notification';
import { successResponse } from '../utils/apiResponse';
import { objectIdsOnly } from '../utils/objectIds';
import {
  INITIAL_STATUSES,
  canChangeStatus,
  cancelOverdueAppointments,
  statusChangeError,
} from '../utils/appointmentStatus';
import type { AuthRequest } from '../middleware/auth';
import {
  canAccessAppointment,
  findDoctorProfileIdForUser,
  type RequestUser,
} from '../services/appointmentAccess';

const getToday = () => new Date().toISOString().slice(0, 10);

const forbidden = (res: Response) =>
  res.status(403).json({ success: false, data: null, message: 'Forbidden' });

const conflict = (res: Response, message: string) =>
  res.status(409).json({ success: false, data: null, message });

// Routes that use these handlers run `authenticate` first, so the user is always set.
const requestUser = (req: Request): RequestUser => (req as AuthRequest).user as RequestUser;

const doctorProfileIdFor = (user: RequestUser) =>
  user.role === 'doctor' ? findDoctorProfileIdForUser(user.userId) : Promise.resolve(null);

const enrichAppointments = async (appointments: any[]) => {
  if (appointments.length === 0) {
    return [];
  }

  // Doctors without a department point at "unassigned", which is not an id.
  const patientIds = objectIdsOnly(appointments.map((item) => item.patientId));
  const doctorIds = objectIdsOnly(appointments.map((item) => item.doctorId));
  const departmentIds = objectIdsOnly(appointments.map((item) => item.departmentId));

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
    page: pageNumber,
    pageSize: pageSizeNumber,
  } = req.query as unknown as AppointmentListQuery;

  const user = requestUser(req);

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

  // Patients and doctors only ever see their own appointments, whatever filters they send.
  if (user.role === 'patient') {
    filter.patientId = user.userId;
  } else if (user.role === 'doctor') {
    const doctorProfileId = await findDoctorProfileIdForUser(user.userId);
    if (!doctorProfileId) {
      return res.json(
        successResponse({ items: [], total: 0, page: pageNumber, pageSize: pageSizeNumber, totalPages: 0 })
      );
    }
    filter.doctorId = doctorProfileId;
  }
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
  const user = requestUser(req);
  if (user.role === 'patient' && user.userId !== req.params.id) {
    return forbidden(res);
  }
  const appointments = await AppointmentModel.find({ patientId: req.params.id });
  await cancelOverdueAppointments(appointments as any[]);
  const enriched = await enrichAppointments(appointments as any[]);
  return res.json(successResponse(enriched));
};

export const getDoctorAppointments = async (req: Request, res: Response) => {
  const user = requestUser(req);
  if (user.role === 'doctor' && (await findDoctorProfileIdForUser(user.userId)) !== req.params.id) {
    return forbidden(res);
  }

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
  const user = requestUser(req);
  if (!canAccessAppointment(user, appointment, await doctorProfileIdFor(user))) {
    return forbidden(res);
  }
  await cancelOverdueAppointments([appointment as any]);
  const [enriched] = await enrichAppointments([appointment as any]);
  return res.json(successResponse(enriched));
};

export const createAppointment = async (req: Request, res: Response) => {
  const user = requestUser(req);
  const payload = { ...req.body };
  if (user.role === 'patient') {
    // Patients book for themselves, and their bookings wait for confirmation.
    payload.patientId = user.userId;
    payload.status = 'pending';
  } else if (payload.status && !INITIAL_STATUSES.includes(payload.status)) {
    return res.status(400).json({
      success: false,
      data: null,
      message: `A new appointment can only be ${INITIAL_STATUSES.join(' or ')}`,
    });
  }
  if (!payload.price) {
    const doctor = await DoctorModel.findById(payload.doctorId);
    if (doctor?.price) {
      payload.price = doctor.price;
    }
  }

  // The check and the insert run under one lock, so two bookings sent at the
  // same moment cannot both take the slot.
  const result = await withBookingLock(bookingLockKeys(payload), async (session) => {
    const conflict = await findBookingConflict(payload, session);
    if (conflict) {
      return { conflict };
    }
    const [created] = await AppointmentModel.create([payload], { session });
    return { appointment: created };
  });
  if (result.conflict) {
    return res.status(409).json({ success: false, data: null, message: BOOKING_CONFLICT_MESSAGES[result.conflict] });
  }

  const appointment = result.appointment!;
  const [enriched] = await enrichAppointments([appointment as any]);
  await createAppointmentNotifications(appointment, 'created');
  return res.status(201).json(successResponse(enriched));
};

export const updateAppointment = async (req: Request, res: Response) => {
  const changes = req.body as Partial<{ status: AppointmentStatus }> & Record<string, unknown>;
  const appointment = await AppointmentModel.findById(req.params.id);
  if (!appointment) {
    return res.status(404).json({ success: false, data: null, message: 'Appointment not found' });
  }

  const previousStatus = appointment.status;
  const statusChanged = changes.status !== undefined && changes.status !== previousStatus;
  if (statusChanged && !canChangeStatus(previousStatus, changes.status!)) {
    return conflict(res, statusChangeError(previousStatus, changes.status!));
  }

  appointment.set(changes);

  const slotChanged = ['doctorId', 'patientId', 'date', 'time', 'duration'].some((field) => field in changes);
  const holdsSlot = (SLOT_HOLDING_STATUSES as readonly string[]).includes(appointment.status);
  if (slotChanged && holdsSlot) {
    const booking = {
      doctorId: appointment.doctorId,
      patientId: appointment.patientId,
      date: appointment.date,
      time: appointment.time,
      duration: appointment.duration,
      excludeId: appointment.id,
    };
    const conflict = await withBookingLock(bookingLockKeys(booking), async (session) => {
      const found = await findBookingConflict(booking, session);
      if (!found) {
        await appointment.save({ session });
      }
      return found;
    });
    if (conflict) {
      return res.status(409).json({ success: false, data: null, message: BOOKING_CONFLICT_MESSAGES[conflict] });
    }
  } else {
    await appointment.save();
  }

  const [enriched] = await enrichAppointments([appointment as any]);
  if (statusChanged) {
    await createAppointmentNotifications(appointment, 'status');
  }
  return res.json(successResponse(enriched));
};

/**
 * Loads the appointment in the route and checks that the caller may act on it.
 * Answers 404 or 403 itself and returns null in that case.
 */
const loadAccessibleAppointment = async (req: Request, res: Response) => {
  const appointment = await AppointmentModel.findById(req.params.id);
  if (!appointment) {
    res.status(404).json({ success: false, data: null, message: 'Appointment not found' });
    return null;
  }
  const user = requestUser(req);
  if (!canAccessAppointment(user, appointment, await doctorProfileIdFor(user))) {
    forbidden(res);
    return null;
  }
  return appointment;
};

export const updateAppointmentStatus = async (req: Request, res: Response) => {
  const { status } = req.body as { status: AppointmentStatus };
  const appointment = await loadAccessibleAppointment(req, res);
  if (!appointment) {
    return res;
  }
  if (!canChangeStatus(appointment.status, status)) {
    return conflict(res, statusChangeError(appointment.status, status));
  }
  appointment.status = status;
  await appointment.save();
  const [enriched] = await enrichAppointments([appointment as any]);
  await createAppointmentNotifications(appointment, 'status');
  return res.json(successResponse(enriched));
};

export const cancelAppointment = async (req: Request, res: Response) => {
  const { reason } = req.body as { reason?: string };
  const appointment = await loadAccessibleAppointment(req, res);
  if (!appointment) {
    return res;
  }
  if (!canChangeStatus(appointment.status, 'cancelled')) {
    return conflict(res, statusChangeError(appointment.status, 'cancelled'));
  }
  appointment.status = 'cancelled';
  if (reason) {
    appointment.notes = reason;
  }
  await appointment.save();
  const [enriched] = await enrichAppointments([appointment as any]);
  await createAppointmentNotifications(appointment, 'status');
  return res.json(successResponse(enriched));
};

export const rateAppointment = async (req: Request, res: Response) => {
  const { rating, review } = req.body as { rating?: number; review?: string };
  const appointment = await loadAccessibleAppointment(req, res);
  if (!appointment) {
    return res;
  }
  if (appointment.status !== 'completed') {
    return res
      .status(409)
      .json({ success: false, data: null, message: 'Only completed visits can be rated' });
  }
  appointment.rating = rating;
  appointment.review = review;
  await appointment.save();
  const [enriched] = await enrichAppointments([appointment as any]);
  return res.json(successResponse(enriched));
};

export const deleteAppointment = async (req: Request, res: Response) => {
  const appointment = await loadAccessibleAppointment(req, res);
  if (!appointment) {
    return res;
  }

  await AppointmentModel.findByIdAndDelete(req.params.id);
  return res.json(successResponse({ ok: true }));
};
