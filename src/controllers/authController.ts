import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Request, Response } from 'express';
import { UserModel, USER_ROLES } from '../models/User';
import { env } from '../config/env';
import { successResponse } from '../utils/apiResponse';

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

export const forgotPassword = async (req: Request, res: Response) => {
  const { email } = req.body as { email: string };
  const user = await UserModel.findOne({ email });
  if (!user) {
    // Keep response shape to avoid exposing user existence.
    return res.json(successResponse({ message: 'If account exists, reset instructions sent' }));
  }

  const token = signToken({ userId: user.id, scope: 'password_reset' }, env.jwtSecret, '15m');
  // Placeholder for email integration; token returned now for existing frontend flow.
  return res.json(successResponse({ message: 'Reset token generated', token }));
};

export const resetPassword = async (req: Request, res: Response) => {
  const { token, password } = req.body as { token: string; password: string };
  try {
    const decoded = jwt.verify(token, env.jwtSecret) as { userId: string; scope?: string };
    if (decoded.scope !== 'password_reset') {
      return res.status(400).json({ success: false, data: null, message: 'Invalid reset token' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await UserModel.findByIdAndUpdate(decoded.userId, { $set: { passwordHash } }, { new: true });
    if (!user) {
      return res.status(404).json({ success: false, data: null, message: 'User not found' });
    }
    return res.json(successResponse({ ok: true }));
  } catch {
    return res.status(401).json({ success: false, data: null, message: 'Invalid reset token' });
  }
};
