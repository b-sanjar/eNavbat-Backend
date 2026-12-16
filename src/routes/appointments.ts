import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, authorizeRoles } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  appointmentCreateSchema,
  appointmentUpdateSchema,
  appointmentStatusSchema,
  appointmentListQuerySchema,
  appointmentCancelSchema,
  appointmentRateSchema,
} from '../validators/appointmentValidator';
import {
  listAppointments,
  getTodayAppointments,
  getPatientAppointments,
  getDoctorAppointments,
  getAppointment,
  createAppointment,
  updateAppointment,
  updateAppointmentStatus,
  cancelAppointment,
  rateAppointment,
  deleteAppointment,
} from '../controllers/appointmentController';

const router = Router();

router.get('/', authenticate, validate(appointmentListQuerySchema, 'query'), asyncHandler(listAppointments));
router.get('/today', authenticate, authorizeRoles('reception', 'admin'), asyncHandler(getTodayAppointments));
router.get('/patient/:id', authenticate, authorizeRoles('patient', 'doctor', 'reception', 'admin'), asyncHandler(getPatientAppointments));
router.get('/doctor/:id', authenticate, authorizeRoles('doctor', 'reception', 'admin'), asyncHandler(getDoctorAppointments));
router.get('/:id', authenticate, asyncHandler(getAppointment));
router.post('/', authenticate, authorizeRoles('patient', 'reception', 'admin'), validate(appointmentCreateSchema), asyncHandler(createAppointment));
router.put('/:id', authenticate, authorizeRoles('reception', 'admin'), validate(appointmentUpdateSchema), asyncHandler(updateAppointment));
router.patch('/:id/status', authenticate, authorizeRoles('doctor', 'reception', 'admin'), validate(appointmentStatusSchema), asyncHandler(updateAppointmentStatus));
router.patch('/:id/cancel', authenticate, authorizeRoles('patient', 'reception', 'admin'), validate(appointmentCancelSchema), asyncHandler(cancelAppointment));
router.patch('/:id/rate', authenticate, authorizeRoles('patient', 'admin'), validate(appointmentRateSchema), asyncHandler(rateAppointment));
router.delete('/:id', authenticate, authorizeRoles('patient', 'doctor', 'reception', 'admin'), asyncHandler(deleteAppointment));

export default router;
