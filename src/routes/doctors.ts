import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, authorizeRoles } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { doctorCreateSchema, doctorUpdateSchema, scheduleQuerySchema, workingHoursSchema } from '../validators/doctorValidator';
import {
  listDoctors,
  createDoctor,
  getDoctor,
  getDoctorByUser,
  getDoctorSchedule,
  updateDoctor,
  updateWorkingHours,
} from '../controllers/doctorController';

const router = Router();

router.get('/', asyncHandler(listDoctors));
router.post('/', authenticate, authorizeRoles('admin'), validate(doctorCreateSchema), asyncHandler(createDoctor));
router.get('/by-user/:userId', asyncHandler(getDoctorByUser));
router.get('/:id', asyncHandler(getDoctor));
router.get('/:id/schedule', validate(scheduleQuerySchema, 'query'), asyncHandler(getDoctorSchedule));
router.put('/:id', authenticate, authorizeRoles('doctor', 'admin'), validate(doctorUpdateSchema), asyncHandler(updateDoctor));
router.patch('/:id/working-hours', authenticate, authorizeRoles('doctor', 'admin'), validate(workingHoursSchema), asyncHandler(updateWorkingHours));

export default router;
