import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Request, Response } from 'express';
import { UserModel, USER_ROLES } from '../models/User';
import { env } from '../config/env';
import { successResponse } from '../utils/apiResponse';
import { mailer } from '../services/mailer';
import {
  buildResetEmail,
  buildResetLink,
  createResetToken,
  hashResetToken,
  resetTokenExpiry,
} from '../services/passwordReset';

const signToken = (payload: object, secret: string, expiresIn: string) =>
  jwt.sign(payload, secret as jwt.Secret, { expiresIn } as jwt.SignOptions);

const systemUsers = [
  {
    id: 'system-admin',
    firstName: 'Admin',
    lastName: 'Operator',
    email: 'sanjarpuls18@gmail.com',
    phone: '+998900000001',
    role: 'admin',
    passwordHash: bcrypt.hashSync('Admin_001', 10),
  },
  {
    id: 'system-reception',
    firstName: 'Registrator',
    lastName: 'Operator',
    email: 'reception@enavbat.uz',
    phone: '+998900000002',
    role: 'reception',
    passwordHash: bcrypt.hashSync('Reception_001', 10),
  },
] as const;

export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body as { email: string; password: string };

  const systemUser = systemUsers.find((user) => user.email === email);
  if (systemUser) {
    const isValid = await bcrypt.compare(password, systemUser.passwordHash);
    if (!isValid) {
      return res.status(401).json({ success: false, data: null, message: 'Invalid credentials' });
    }

    const token = signToken({ userId: systemUser.id, role: systemUser.role }, env.jwtSecret, env.tokenExpiresIn);
    const refreshToken = signToken(
      { userId: systemUser.id, role: systemUser.role },
      env.jwtRefreshSecret,
      env.refreshTokenExpiresIn
    );

    return res.json(
      successResponse({
        user: {
          id: systemUser.id,
          firstName: systemUser.firstName,
          lastName: systemUser.lastName,
          email: systemUser.email,
          phone: systemUser.phone,
          role: systemUser.role,
          createdAt: new Date().toISOString(),
        },
        token,
        refreshToken,
      })
    );
  }

  const user = await UserModel.findOne({ email });
  if (!user) {
    return res.status(401).json({ success: false, data: null, message: 'Invalid credentials' });
  }

  const isValid = await bcrypt.compare(password, user.passwordHash);
  if (!isValid) {
    return res.status(401).json({ success: false, data: null, message: 'Invalid credentials' });
  }

  const token = signToken({ userId: user.id, role: user.role }, env.jwtSecret, env.tokenExpiresIn);
  const refreshToken = signToken({ userId: user.id, role: user.role }, env.jwtRefreshSecret, env.refreshTokenExpiresIn);

  return res.json(successResponse({ user: user.toJSON(), token, refreshToken }));
};

export const register = async (req: Request, res: Response) => {
  const { firstName, lastName, email, phone, password, role, dateOfBirth, gender } = req.body as {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    password: string;
    role: string;
    dateOfBirth?: string;
    gender?: 'male' | 'female';
  };

  if (!Object.values(USER_ROLES).includes(role as any)) {
    return res.status(400).json({ success: false, data: null, message: 'Invalid role' });
  }

  if (role === 'admin' || role === 'reception') {
    return res.status(403).json({ success: false, data: null, message: 'Role is reserved' });
  }

  const existing = await UserModel.findOne({ email });
  if (existing) {
    return res.status(409).json({ success: false, data: null, message: 'Email already registered' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await UserModel.create({
    firstName,
    lastName,
    email,
    phone,
    role,
    passwordHash,
    dateOfBirth,
    gender,
  });

  const token = signToken({ userId: user.id, role: user.role }, env.jwtSecret, env.tokenExpiresIn);
  const refreshToken = signToken({ userId: user.id, role: user.role }, env.jwtRefreshSecret, env.refreshTokenExpiresIn);

  return res.status(201).json(successResponse({ user: user.toJSON(), token, refreshToken }));
};

export const refresh = async (req: Request, res: Response) => {
  const { refreshToken } = req.body as { refreshToken?: string };
  if (!refreshToken) {
    return res.status(400).json({ success: false, data: null, message: 'Refresh token required' });
  }

  try {
    const decoded = jwt.verify(refreshToken, env.jwtRefreshSecret) as { userId: string; role: string };
    const token = signToken({ userId: decoded.userId, role: decoded.role }, env.jwtSecret, env.tokenExpiresIn);
    return res.json(successResponse({ token }));
  } catch {
    return res.status(401).json({ success: false, data: null, message: 'Invalid refresh token' });
  }
};

export const logout = async (_req: Request, res: Response) => {
  return res.json(successResponse({ ok: true }));
};

const RESET_REQUESTED_MESSAGE = 'If an account exists for this email, a password reset link has been sent';

export const forgotPassword = async (req: Request, res: Response) => {
  const { email } = req.body as { email: string };

  if (env.isProduction && !mailer.isConfigured()) {
    // Answer the same way for every email, so this does not reveal which accounts exist.
    console.error('Password reset requested, but SMTP is not configured');
    return res
      .status(503)
      .json({ success: false, data: null, message: 'Password reset by email is not available right now' });
  }

  const user = await UserModel.findOne({ email });
  if (!user) {
    return res.json(successResponse({ message: RESET_REQUESTED_MESSAGE }));
  }

  const { token, tokenHash } = createResetToken();
  user.resetPasswordTokenHash = tokenHash;
  user.resetPasswordExpiresAt = resetTokenExpiry();
  await user.save();

  try {
    await mailer.send(buildResetEmail(user.email, user.firstName, buildResetLink(token)));
  } catch (error) {
    // Same answer as for an unknown email; the failure is in the server logs.
    console.error('Could not send the password reset email', error);
  }

  return res.json(successResponse({ message: RESET_REQUESTED_MESSAGE }));
};

export const resetPassword = async (req: Request, res: Response) => {
  const { token, password } = req.body as { token: string; password: string };

  const user = await UserModel.findOne({
    resetPasswordTokenHash: hashResetToken(token),
    resetPasswordExpiresAt: { $gt: new Date() },
  });
  if (!user) {
    return res
      .status(400)
      .json({ success: false, data: null, message: 'The reset link is invalid or has expired' });
  }

  user.passwordHash = await bcrypt.hash(password, 10);
  // The link works once.
  user.resetPasswordTokenHash = undefined;
  user.resetPasswordExpiresAt = undefined;
  await user.save();

  return res.json(successResponse({ ok: true }));
};
