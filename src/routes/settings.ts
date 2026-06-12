import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, authorizeRoles } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { getSettings, updateSettings } from '../controllers/settingsController';
import { settingsUpdateSchema } from '../validators/settingsValidator';

const router = Router();

router.get('/', authenticate, authorizeRoles('admin', 'reception'), asyncHandler(getSettings));
router.put('/', authenticate, authorizeRoles('admin'), validate(settingsUpdateSchema), asyncHandler(updateSettings));

export default router;
