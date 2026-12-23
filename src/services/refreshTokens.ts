import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { RefreshTokenModel } from '../models/RefreshToken';

/**
 * A rotated token used again within this window is treated as a race between
 * two tabs or two requests, not as theft, and only that request is refused.
 */
export const REUSE_GRACE_MS = 30_000;

interface RefreshClaims {
  userId: string;
  role: string;
  jti: string;
  family: string;
}

export class InvalidRefreshTokenError extends Error {
  constructor() {
    super('Invalid refresh token');
  }
}

const decode = (token: string): RefreshClaims => {
  try {
    const claims = jwt.verify(token, env.jwtRefreshSecret) as Partial<RefreshClaims>;
    if (typeof claims.userId !== 'string' || typeof claims.role !== 'string' || typeof claims.jti !== 'string' || typeof claims.family !== 'string') {
      throw new InvalidRefreshTokenError();
    }
    return claims as RefreshClaims;
  } catch {
    // Older tokens without an id, wrong signatures and expired tokens all end here.
    throw new InvalidRefreshTokenError();
  }
};

/** Signs a new refresh token and records it, starting a new family unless one is given. */
export const issueRefreshToken = async (user: { id: string; role: string }, family: string = crypto.randomUUID()) => {
  const jti = crypto.randomUUID();
  const token = jwt.sign({ userId: user.id, role: user.role, jti, family }, env.jwtRefreshSecret as jwt.Secret, {
    expiresIn: env.refreshTokenExpiresIn,
  } as jwt.SignOptions);
  const { exp } = jwt.decode(token) as { exp: number };
  await RefreshTokenModel.create({ _id: jti, userId: user.id, role: user.role, family, expiresAt: new Date(exp * 1000) });
  return token;
};

/**
 * Swaps a refresh token for a new one; the old one stops working. Using a
 * token that was already swapped (after the grace window) means it was
 * copied, so every token from that sign-in is revoked.
 */
export const rotateRefreshToken = async (token: string, now = new Date()) => {
  const claims = decode(token);

  // Only one request can win the swap, even when two arrive together.
  const current = await RefreshTokenModel.findOneAndUpdate(
    { _id: claims.jti, revokedAt: { $exists: false } },
    { $set: { revokedAt: now, rotatedAt: now } }
  );

  if (!current) {
    const stored = await RefreshTokenModel.findById(claims.jti);
    const reusedLate =
      stored?.rotatedAt !== undefined && now.getTime() - stored.rotatedAt.getTime() > REUSE_GRACE_MS;
    if (reusedLate) {
      await RefreshTokenModel.updateMany(
        { family: claims.family, revokedAt: { $exists: false } },
        { $set: { revokedAt: now } }
      );
    }
    throw new InvalidRefreshTokenError();
  }

  const refreshToken = await issueRefreshToken({ id: current.userId, role: current.role }, current.family);
  return { userId: current.userId, role: current.role, refreshToken };
};

/** Signs out one device: its refresh token stops working. Unknown tokens are ignored. */
export const revokeRefreshToken = async (token: string, now = new Date()) => {
  let claims: RefreshClaims;
  try {
    claims = decode(token);
  } catch {
    return;
  }
  await RefreshTokenModel.updateOne({ _id: claims.jti, revokedAt: { $exists: false } }, { $set: { revokedAt: now } });
};
