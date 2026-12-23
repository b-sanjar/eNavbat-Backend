import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Request, Response } from 'express';
import { UserModel, USER_ROLES } from '../models/User';
import { env } from '../config/env';
import { successResponse } from '../utils/apiResponse';
import { InvalidRefreshTokenError, issueRefreshToken, revokeRefreshToken, rotateRefreshToken } from '../services/refreshTokens';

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
    const refreshToken = await issueRefreshToken(systemUser);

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
  const refreshToken = await issueRefreshToken({ id: user.id as string, role: user.role });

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
  const refreshToken = await issueRefreshToken({ id: user.id as string, role: user.role });

  return res.status(201).json(successResponse({ user: user.toJSON(), token, refreshToken }));
};

export const refresh = async (req: Request, res: Response) => {
  const { refreshToken } = req.body as { refreshToken: string };
  try {
    // Each refresh token works once: the answer carries the next one.
    const rotated = await rotateRefreshToken(refreshToken);
    const token = signToken({ userId: rotated.userId, role: rotated.role }, env.jwtSecret, env.tokenExpiresIn);
    return res.json(successResponse({ token, refreshToken: rotated.refreshToken }));
  } catch (error) {
    if (error instanceof InvalidRefreshTokenError) {
      return res.status(401).json({ success: false, data: null, message: 'Invalid refresh token' });
    }
    throw error;
  }
};

export const logout = async (req: Request, res: Response) => {
  const { refreshToken } = req.body as { refreshToken?: string };
  if (refreshToken) {
    await revokeRefreshToken(refreshToken);
  }
  return res.json(successResponse({ ok: true }));
};

