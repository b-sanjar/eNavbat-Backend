import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, authorizeRoles } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { listNotifications, createNotification, markNotificationRead, markAllRead } from '../controllers/notificationController';
import { notificationCreateSchema, notificationReadAllSchema } from '../validators/notificationValidator';

const router = Router();

router.get('/', authenticate, asyncHandler(listNotifications));
router.post('/', authenticate, authorizeRoles('admin', 'reception'), validate(notificationCreateSchema), asyncHandler(createNotification));
router.patch('/:id/read', authenticate, asyncHandler(markNotificationRead));
router.patch('/read-all', authenticate, validate(notificationReadAllSchema), asyncHandler(markAllRead));

export default router;
