import type { Request, Response } from 'express';
import { NotificationModel } from '../models/Notification';
import { successResponse } from '../utils/apiResponse';
import type { AuthRequest } from '../middleware/auth';

export const listNotifications = async (req: Request, res: Response) => {
  const authReq = req as AuthRequest;
  const { userId, role, isRead } = req.query as { userId?: string; role?: string; isRead?: string };
  const filter: Record<string, any> = {};

  if (authReq.user?.role === 'admin') {
    if (userId) filter.userId = userId;
    if (role) filter.role = role;
  } else if (authReq.user?.role === 'reception') {
    filter.$or = [{ role: 'reception' }, { userId: authReq.user?.userId }];
  } else {
    filter.userId = authReq.user?.userId;
  }

  if (typeof isRead !== 'undefined') filter.isRead = isRead === 'true';

  const notifications = await NotificationModel.find(filter).sort({ createdAt: -1 });
  return res.json(successResponse(notifications.map((item: any) => item.toJSON())));
};

export const createNotification = async (req: Request, res: Response) => {
  const notification = await NotificationModel.create(req.body);
  return res.status(201).json(successResponse(notification.toJSON()));
};

export const markNotificationRead = async (req: Request, res: Response) => {
  const authReq = req as AuthRequest;
  const notification = await NotificationModel.findById(req.params.id);
  if (!notification) {
    return res.status(404).json({ success: false, data: null, message: 'Notification not found' });
  }

  const canAccess = authReq.user?.role === 'admin'
    || (authReq.user?.role === 'reception'
      ? notification.role === 'reception' || notification.userId === authReq.user?.userId
      : notification.userId === authReq.user?.userId);

  if (!canAccess) {
    return res.status(403).json({ success: false, data: null, message: 'Forbidden' });
  }

  notification.isRead = true;
  await notification.save();
  return res.json(successResponse(notification.toJSON()));
};

export const markAllRead = async (req: Request, res: Response) => {
  const authReq = req as AuthRequest;
  const { userId, role } = req.body as { userId?: string; role?: string };
  const filter: Record<string, any> = {};

  if (authReq.user?.role === 'admin') {
    if (userId) filter.userId = userId;
    if (role) filter.role = role;
  } else if (authReq.user?.role === 'reception') {
    filter.$or = [{ role: 'reception' }, { userId: authReq.user?.userId }];
  } else {
    filter.userId = authReq.user?.userId;
  }

  await NotificationModel.updateMany(filter, { $set: { isRead: true } });
  return res.json(successResponse({ ok: true }));
};
