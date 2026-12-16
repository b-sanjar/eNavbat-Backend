import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import { UserModel } from '../models/User';
import { successResponse } from '../utils/apiResponse';
import type { AuthRequest } from '../middleware/auth';
import { syncDoctorProfileFromUser } from '../services/doctorProfile';

export const listUsers = async (req: Request, res: Response) => {
  const { role } = req.query as { role?: string };
  const filter = role ? { role } : {};
  const users = await UserModel.find(filter).sort({ createdAt: -1 });
  return res.json(successResponse(users.map((user: any) => user.toJSON())));
};

export const getUser = async (req: Request, res: Response) => {
  const authReq = req as AuthRequest;
  if (authReq.user?.role !== 'admin' && authReq.user?.userId !== req.params.id) {
    return res.status(403).json({ success: false, data: null, message: 'Forbidden' });
  }

  const user = await UserModel.findById(req.params.id);
  if (!user) {
    return res.status(404).json({ success: false, data: null, message: 'User not found' });
  }
  return res.json(successResponse(user.toJSON()));
};

export const updateUser = async (req: Request, res: Response) => {
  const authReq = req as AuthRequest;
  if (authReq.user?.role !== 'admin' && authReq.user?.userId !== req.params.id) {
    return res.status(403).json({ success: false, data: null, message: 'Forbidden' });
  }
  if (authReq.user?.role !== 'admin' && req.body.role !== undefined) {
    return res.status(403).json({ success: false, data: null, message: 'Only admins can change roles' });
  }

  const user = await UserModel.findById(req.params.id);
  if (!user) {
    return res.status(404).json({ success: false, data: null, message: 'User not found' });
  }

  const previousEmail = user.email;
  user.set(req.body);
  await user.save();
  if (user.role === 'doctor') {
    await syncDoctorProfileFromUser(previousEmail, req.body);
  }
  return res.json(successResponse(user.toJSON()));
};

/** Admins set a new password for a user who has forgotten theirs. */
export const setUserPassword = async (req: Request, res: Response) => {
  const { password } = req.body as { password: string };

  const user = await UserModel.findById(req.params.id);
  if (!user) {
    return res.status(404).json({ success: false, data: null, message: 'User not found' });
  }

  user.passwordHash = await bcrypt.hash(password, 10);
  await user.save();
  return res.json(successResponse({ ok: true }));
};
