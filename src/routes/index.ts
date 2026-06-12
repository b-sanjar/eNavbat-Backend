import { Router, Request, Response } from 'express';
import authRoutes from './auth';
import departmentRoutes from './departments';
import doctorRoutes from './doctors';
import appointmentRoutes from './appointments';
import statsRoutes from './stats';
import userRoutes from './users';
import notificationRoutes from './notifications';
import settingsRoutes from './settings';

const router = Router();

router.use('/auth', authRoutes);
router.use('/departments', departmentRoutes);
router.use('/doctors', doctorRoutes);
router.use('/appointments', appointmentRoutes);
router.use('/stats', statsRoutes);
router.use('/users', userRoutes);
router.use('/notifications', notificationRoutes);
router.use('/settings', settingsRoutes);

router.get('/health', (_req: Request, res: Response) => {
  res.json({ success: true, data: { status: 'ok' } });
});

export default router;
