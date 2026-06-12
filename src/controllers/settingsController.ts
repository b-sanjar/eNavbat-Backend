import type { Request, Response } from 'express';
import { SettingsModel } from '../models/Settings';
import { successResponse } from '../utils/apiResponse';
import { NotificationModel } from '../models/Notification';
import type { AuthRequest } from '../middleware/auth';

const DEFAULT_SETTINGS = {
  clinicName: 'eNavbat-Puls Medical',
  phone: '+998 71 123 45 67',
  email: 'info@enavbat-puls.uz',
  address: 'Toshkent shahri',
};

export const getSettings = async (_req: Request, res: Response) => {
  let settings = await SettingsModel.findOne();
  if (!settings) {
    settings = await SettingsModel.create(DEFAULT_SETTINGS);
  }
  return res.json(successResponse(settings.toJSON()));
};

export const updateSettings = async (req: Request, res: Response) => {
  const authReq = req as AuthRequest;
  const existing = await SettingsModel.findOne();
  const payload = {
    clinicName: req.body.clinicName,
    phone: req.body.phone,
    email: req.body.email,
    address: req.body.address,
  };
  const settings = existing
    ? await SettingsModel.findByIdAndUpdate(existing.id, { $set: payload }, { new: true })
    : await SettingsModel.create({ ...DEFAULT_SETTINGS, ...payload });

  await NotificationModel.create({
    role: 'admin',
    ...(authReq.user?.userId ? { userId: authReq.user.userId } : {}),
    title: 'Sozlamalar yangilandi',
    message: 'Klinika sozlamalari yangilandi.',
  });

  await NotificationModel.create({
    role: 'reception',
    title: 'Sozlamalar yangilandi',
    message: 'Klinika sozlamalari yangilandi.',
  });

  return res.json(successResponse(settings?.toJSON()));
};
