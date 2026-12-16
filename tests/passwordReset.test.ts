import request from 'supertest';
import bcrypt from 'bcryptjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { UserModel } from '../src/models/User';
import { mailer } from '../src/services/mailer';
import { buildResetLink, hashResetToken } from '../src/services/passwordReset';

const app = createApp();

const fakeUser = (overrides: Record<string, unknown> = {}) => ({
  id: 'user-1',
  email: 'ali@example.com',
  firstName: 'Ali',
  passwordHash: 'old-hash',
  resetPasswordTokenHash: undefined as string | undefined,
  resetPasswordExpiresAt: undefined as Date | undefined,
  ...overrides,
  save: vi.fn().mockResolvedValue(undefined),
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('POST /api/auth/forgot-password', () => {
  it('emails a single-use link and never returns the token', async () => {
    const user = fakeUser();
    vi.spyOn(UserModel, 'findOne').mockResolvedValue(user as never);
    const send = vi.spyOn(mailer, 'send').mockResolvedValue();

    const res = await request(app).post('/api/auth/forgot-password').send({ email: 'ali@example.com' });

    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toMatch(/[a-f0-9]{64}/);
    expect(res.body.data.token).toBeUndefined();
    expect(user.save).toHaveBeenCalledOnce();
    expect(user.resetPasswordExpiresAt!.getTime()).toBeGreaterThan(Date.now());

    expect(send).toHaveBeenCalledOnce();
    const message = send.mock.calls[0][0];
    expect(message.to).toBe('ali@example.com');
    const token = message.text.match(/token=([a-f0-9]{64})/)?.[1];
    expect(token).toBeDefined();
    // Only the hash is stored, never the token itself.
    expect(user.resetPasswordTokenHash).toBe(hashResetToken(token!));
    expect(user.resetPasswordTokenHash).not.toBe(token);
  });

  it('answers the same way for an unknown email', async () => {
    vi.spyOn(UserModel, 'findOne').mockResolvedValue(null as never);
    const send = vi.spyOn(mailer, 'send').mockResolvedValue();

    const known = fakeUser();
    const unknownRes = await request(app).post('/api/auth/forgot-password').send({ email: 'nobody@example.com' });
    vi.spyOn(UserModel, 'findOne').mockResolvedValue(known as never);
    const knownRes = await request(app).post('/api/auth/forgot-password').send({ email: 'ali@example.com' });

    expect(unknownRes.status).toBe(200);
    expect(unknownRes.body).toEqual(knownRes.body);
    expect(send).toHaveBeenCalledOnce();
  });

  it('keeps the same answer when the email fails to send', async () => {
    vi.spyOn(UserModel, 'findOne').mockResolvedValue(fakeUser() as never);
    vi.spyOn(mailer, 'send').mockRejectedValue(new Error('smtp down'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = await request(app).post('/api/auth/forgot-password').send({ email: 'ali@example.com' });

    expect(res.status).toBe(200);
  });
});

describe('POST /api/auth/reset-password', () => {
  const token = 'a'.repeat(64);

  it('sets the new password and makes the link unusable', async () => {
    const user = fakeUser({ resetPasswordTokenHash: hashResetToken(token), resetPasswordExpiresAt: new Date(Date.now() + 60_000) });
    const findOne = vi.spyOn(UserModel, 'findOne').mockResolvedValue(user as never);

    const res = await request(app).post('/api/auth/reset-password').send({ token, password: 'new-secret' });

    expect(res.status).toBe(200);
    const query = findOne.mock.calls[0][0] as Record<string, unknown>;
    expect(query.resetPasswordTokenHash).toBe(hashResetToken(token));
    expect(query.resetPasswordExpiresAt).toEqual({ $gt: expect.any(Date) });
    expect(await bcrypt.compare('new-secret', user.passwordHash)).toBe(true);
    expect(user.resetPasswordTokenHash).toBeUndefined();
    expect(user.resetPasswordExpiresAt).toBeUndefined();
    expect(user.save).toHaveBeenCalledOnce();
  });

  it('rejects an unknown, used or expired link', async () => {
    vi.spyOn(UserModel, 'findOne').mockResolvedValue(null as never);

    const res = await request(app).post('/api/auth/reset-password').send({ token, password: 'new-secret' });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('The reset link is invalid or has expired');
  });

  it('rejects a token in the wrong format before touching the database', async () => {
    const findOne = vi.spyOn(UserModel, 'findOne');

    const res = await request(app).post('/api/auth/reset-password').send({ token: 'eyJhbGciOi.jwt.token', password: 'new-secret' });

    expect(res.status).toBe(400);
    expect(findOne).not.toHaveBeenCalled();
  });
});

describe('buildResetLink', () => {
  it('points at the web app reset page', () => {
    const link = new URL(buildResetLink('abc'));
    expect(link.pathname).toBe('/reset-password');
    expect(link.searchParams.get('token')).toBe('abc');
  });
});
