import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { RefreshTokenModel } from '../src/models/RefreshToken';
import {
  InvalidRefreshTokenError,
  REUSE_GRACE_MS,
  issueRefreshToken,
  revokeRefreshToken,
  rotateRefreshToken,
} from '../src/services/refreshTokens';

const app = createApp();
const user = { id: 'user-1', role: 'patient' };

beforeEach(() => {
  vi.spyOn(RefreshTokenModel, 'create').mockResolvedValue({} as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

const claimsOf = (token: string) => jwt.decode(token) as { jti: string; family: string; userId: string; role: string };

describe('issueRefreshToken', () => {
  it('records each token with its own id, its family and expiry', async () => {
    const token = await issueRefreshToken(user);
    const claims = claimsOf(token);

    expect(claims).toMatchObject({ userId: 'user-1', role: 'patient' });
    expect(RefreshTokenModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ _id: claims.jti, family: claims.family, userId: 'user-1', expiresAt: expect.any(Date) })
    );
  });

  it('keeps the family when one is given', async () => {
    expect(claimsOf(await issueRefreshToken(user, 'family-1')).family).toBe('family-1');
  });
});

describe('rotateRefreshToken', () => {
  it('retires the old token and hands out a new one in the same family', async () => {
    const old = await issueRefreshToken(user, 'family-1');
    const swap = vi
      .spyOn(RefreshTokenModel, 'findOneAndUpdate')
      .mockResolvedValue({ userId: 'user-1', role: 'patient', family: 'family-1' } as never);

    const rotated = await rotateRefreshToken(old);

    expect(swap).toHaveBeenCalledWith(
      { _id: claimsOf(old).jti, revokedAt: { $exists: false } },
      { $set: { revokedAt: expect.any(Date), rotatedAt: expect.any(Date) } }
    );
    expect(rotated.userId).toBe('user-1');
    expect(claimsOf(rotated.refreshToken).family).toBe('family-1');
    expect(claimsOf(rotated.refreshToken).jti).not.toBe(claimsOf(old).jti);
  });

  it('refuses a token reused moments later without signing anyone out', async () => {
    const old = await issueRefreshToken(user, 'family-1');
    const now = new Date();
    vi.spyOn(RefreshTokenModel, 'findOneAndUpdate').mockResolvedValue(null as never);
    vi.spyOn(RefreshTokenModel, 'findById').mockResolvedValue({ rotatedAt: new Date(now.getTime() - 1000) } as never);
    const revokeFamily = vi.spyOn(RefreshTokenModel, 'updateMany');

    await expect(rotateRefreshToken(old, now)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
    expect(revokeFamily).not.toHaveBeenCalled();
  });

  it('signs out the whole family when an old token comes back later', async () => {
    const old = await issueRefreshToken(user, 'family-1');
    const now = new Date();
    vi.spyOn(RefreshTokenModel, 'findOneAndUpdate').mockResolvedValue(null as never);
    vi.spyOn(RefreshTokenModel, 'findById').mockResolvedValue({
      rotatedAt: new Date(now.getTime() - REUSE_GRACE_MS - 1),
    } as never);
    const revokeFamily = vi.spyOn(RefreshTokenModel, 'updateMany').mockResolvedValue({} as never);

    await expect(rotateRefreshToken(old, now)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
    expect(revokeFamily).toHaveBeenCalledWith(
      { family: 'family-1', revokedAt: { $exists: false } },
      { $set: { revokedAt: now } }
    );
  });

  it('refuses a token from before rotation existed or with a bad signature', async () => {
    const legacy = jwt.sign({ userId: 'user-1', role: 'patient' }, process.env.JWT_REFRESH_SECRET as string);
    const forged = jwt.sign({ userId: 'user-1', role: 'patient', jti: 'x', family: 'f' }, 'wrong-secret');

    await expect(rotateRefreshToken(legacy)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
    await expect(rotateRefreshToken(forged)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
  });
});

describe('revokeRefreshToken', () => {
  it('marks the token as signed out and ignores rubbish', async () => {
    const token = await issueRefreshToken(user);
    const update = vi.spyOn(RefreshTokenModel, 'updateOne').mockResolvedValue({} as never);

    await revokeRefreshToken(token);
    await revokeRefreshToken('not-a-token');

    expect(update).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledWith(
      { _id: claimsOf(token).jti, revokedAt: { $exists: false } },
      { $set: { revokedAt: expect.any(Date) } }
    );
  });
});

describe('auth routes', () => {
  it('returns a new access token and a new refresh token on refresh', async () => {
    const old = await issueRefreshToken(user);
    vi.spyOn(RefreshTokenModel, 'findOneAndUpdate').mockResolvedValue({ userId: 'user-1', role: 'patient', family: 'f' } as never);

    const res = await request(app).post('/api/auth/refresh').send({ refreshToken: old });

    expect(res.status).toBe(200);
    expect(typeof res.body.data.token).toBe('string');
    expect(res.body.data.refreshToken).not.toBe(old);
  });

  it('answers 401 for a refresh token that no longer works', async () => {
    const old = await issueRefreshToken(user);
    vi.spyOn(RefreshTokenModel, 'findOneAndUpdate').mockResolvedValue(null as never);
    vi.spyOn(RefreshTokenModel, 'findById').mockResolvedValue(null as never);

    const res = await request(app).post('/api/auth/refresh').send({ refreshToken: old });

    expect(res.status).toBe(401);
  });

  it('revokes the refresh token on logout', async () => {
    const token = await issueRefreshToken(user);
    const update = vi.spyOn(RefreshTokenModel, 'updateOne').mockResolvedValue({} as never);

    const res = await request(app).post('/api/auth/logout').send({ refreshToken: token });

    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalledOnce();
  });
});
