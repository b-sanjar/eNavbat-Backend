import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, authorizeRoles } from '../middleware/auth';
import { getAdminStats, getDoctorStats, getPatientStats, getReceptionStats } from '../controllers/statsController';

const router = Router();

router.get('/admin', authenticate, authorizeRoles('admin'), asyncHandler(getAdminStats));
router.get('/doctor/:userId', authenticate, authorizeRoles('doctor', 'admin'), asyncHandler(getDoctorStats));
router.get('/patient/:userId', authenticate, authorizeRoles('patient', 'admin'), asyncHandler(getPatientStats));
router.get('/reception', authenticate, authorizeRoles('reception', 'admin'), asyncHandler(getReceptionStats));

export default router;
