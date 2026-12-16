import request from 'supertest';
import bcrypt from 'bcryptjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { UserModel } from '../src/models/User';
import { tokenFor } from './helpers';

const app = createApp();

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PUT /api/users/:id/password', () => {
  it('lets an admin set a new password', async () => {
    const user = { id: 'user-2', passwordHash: 'old', save: vi.fn().mockResolvedValue(undefined) };
    vi.spyOn(UserModel, 'findById').mockResolvedValue(user as never);

    const res = await request(app)
      .put('/api/users/user-2/password')
      .set('Authorization', `Bearer ${tokenFor('admin', 'admin-1')}`)
      .send({ password: 'new-secret' });

    expect(res.status).toBe(200);
    expect(await bcrypt.compare('new-secret', user.passwordHash)).toBe(true);
    expect(user.save).toHaveBeenCalledOnce();
  });

  it.each(['patient', 'doctor', 'reception'] as const)('refuses a %s, even for their own account', async (role) => {
    const findById = vi.spyOn(UserModel, 'findById');

    const res = await request(app)
      .put('/api/users/user-2/password')
      .set('Authorization', `Bearer ${tokenFor(role, 'user-2')}`)
      .send({ password: 'new-secret' });

    expect(res.status).toBe(403);
    expect(findById).not.toHaveBeenCalled();
  });

  it('rejects a short password', async () => {
    const res = await request(app)
      .put('/api/users/user-2/password')
      .set('Authorization', `Bearer ${tokenFor('admin', 'admin-1')}`)
      .send({ password: '123' });

    expect(res.status).toBe(400);
  });

  it('answers 404 for an unknown user', async () => {
    vi.spyOn(UserModel, 'findById').mockResolvedValue(null as never);

    const res = await request(app)
      .put('/api/users/missing/password')
      .set('Authorization', `Bearer ${tokenFor('admin', 'admin-1')}`)
      .send({ password: 'new-secret' });

    expect(res.status).toBe(404);
  });
});

describe('self-service password reset', () => {
  it('is no longer offered', async () => {
    const res = await request(app).post('/api/auth/forgot-password').send({ email: 'ali@example.com' });
    expect(res.status).toBe(404);
  });
});
