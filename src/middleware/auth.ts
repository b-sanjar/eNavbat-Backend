import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { USER_ROLES } from '../models/User';

export interface AuthRequest extends Request {
  user?: { userId: string; role: string };
}

export const authorizeRoles = (...roles: string[]) =>
  (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, data: null, message: 'Unauthorized' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, data: null, message: 'Forbidden' });
    }
    return next();
  };

export const authenticate = (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({ success: false, data: null, message: 'Unauthorized' });
  }

  const token = authHeader.replace('Bearer ', '');
  try {
    const decoded = jwt.verify(token, env.jwtSecret) as { userId?: unknown; role?: unknown; scope?: unknown };
    // Password reset tokens are signed with the same secret; only plain access tokens
    // with a known role may reach the API.
    const isAccessToken =
      typeof decoded.userId === 'string' &&
      typeof decoded.role === 'string' &&
      (USER_ROLES as readonly string[]).includes(decoded.role) &&
      decoded.scope === undefined;
    if (!isAccessToken) {
      return res.status(401).json({ success: false, data: null, message: 'Invalid token' });
    }
    req.user = { userId: decoded.userId as string, role: decoded.role as string };
    return next();
  } catch {
    return res.status(401).json({ success: false, data: null, message: 'Invalid token' });
  }
};
