import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { UserModel } from '../src/models/User';
import { tokenFor } from './helpers';

const app = createApp();
const secret = process.env.JWT_SECRET as string;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('authenticate', () => {
  it('rejects a password reset token used as an access token', async () => {
    const resetToken = jwt.sign({ userId: 'user-1', scope: 'password_reset' }, secret, { expiresIn: '15m' });

    const res = await request(app).get('/api/appointments').set('Authorization', `Bearer ${resetToken}`);

    expect(res.status).toBe(401);
  });

  it('rejects a token with an unknown role', async () => {
    const token = jwt.sign({ userId: 'user-1', role: 'superuser' }, secret, { expiresIn: '5m' });

    const res = await request(app).get('/api/appointments').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(401);
  });
});

describe('PUT /api/users/:id', () => {
  it('does not let a patient promote their own account', async () => {
    const find = vi.spyOn(UserModel, 'findById');

    const res = await request(app)
      .put('/api/users/patient-1')
      .set('Authorization', `Bearer ${tokenFor('patient', 'patient-1')}`)
      .send({ role: 'admin' });

    expect(res.status).toBe(403);
    expect(find).not.toHaveBeenCalled();
  });

  it('still lets a patient edit their own profile fields', async () => {
    const user = {
      email: 'ali@example.com',
      role: 'patient',
      firstName: 'Vali',
      set(changes: Record<string, unknown>) {
        Object.assign(user, changes);
      },
      save: vi.fn().mockResolvedValue(undefined),
      toJSON: () => ({ id: 'patient-1', firstName: user.firstName }),
    };
    vi.spyOn(UserModel, 'findById').mockResolvedValue(user as never);

    const res = await request(app)
      .put('/api/users/patient-1')
      .set('Authorization', `Bearer ${tokenFor('patient', 'patient-1')}`)
      .send({ firstName: 'Ali' });

    expect(res.status).toBe(200);
    expect(user.firstName).toBe('Ali');
    expect(user.save).toHaveBeenCalledOnce();
  });
});
