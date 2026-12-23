import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { UserModel } from '../src/models/User';
import { tokenFor } from '../tests/helpers';

const app = createApp();

const patient = {
  firstName: 'Ali',
  lastName: 'Valiyev',
  email: 'ali@example.com',
  phone: '+998901234567',
  password: 'secret123',
  role: 'patient',
};

describe('accounts', () => {
  it('registers, signs in and refreshes the token', async () => {
    const register = await request(app).post('/api/auth/register').send(patient);
    expect(register.status).toBe(201);
    expect(register.body.data.user.passwordHash).toBeUndefined();

    expect((await request(app).post('/api/auth/register').send(patient)).status).toBe(409);
    expect((await request(app).post('/api/auth/login').send({ ...patient, password: 'wrong-pass' })).status).toBe(401);

    const login = await request(app).post('/api/auth/login').send({ email: patient.email, password: patient.password });
    expect(login.status).toBe(200);

    const refresh = await request(app).post('/api/auth/refresh').send({ refreshToken: login.body.data.refreshToken });
    expect(refresh.status).toBe(200);
    expect(typeof refresh.body.data.token).toBe('string');
  });

  it('lets each refresh token work once and stops it on logout', async () => {
    await request(app).post('/api/auth/register').send(patient);
    const login = await request(app).post('/api/auth/login').send({ email: patient.email, password: patient.password });
    const first = login.body.data.refreshToken as string;

    const rotated = await request(app).post('/api/auth/refresh').send({ refreshToken: first });
    expect(rotated.status).toBe(200);
    const second = rotated.body.data.refreshToken as string;
    expect(second).not.toBe(first);

    // The old one is spent; a quick retry is refused but does not sign the device out.
    expect((await request(app).post('/api/auth/refresh').send({ refreshToken: first })).status).toBe(401);

    expect((await request(app).post('/api/auth/logout').send({ refreshToken: second })).status).toBe(200);
    expect((await request(app).post('/api/auth/refresh').send({ refreshToken: second })).status).toBe(401);
  });

  it('does not let a patient make themselves admin', async () => {
    const register = await request(app).post('/api/auth/register').send(patient);
    const { id } = register.body.data.user;

    const res = await request(app)
      .put(`/api/users/${id}`)
      .set('Authorization', `Bearer ${register.body.data.token}`)
      .send({ role: 'admin' });

    expect(res.status).toBe(403);
    expect((await UserModel.findById(id))!.role).toBe('patient');
  });

  it('lets an admin set a new password that then works for sign-in', async () => {
    const register = await request(app).post('/api/auth/register').send(patient);
    const { id } = register.body.data.user;

    const reset = await request(app)
      .put(`/api/users/${id}/password`)
      .set('Authorization', `Bearer ${tokenFor('admin', 'system-admin')}`)
      .send({ password: 'new-secret' });
    expect(reset.status).toBe(200);

    expect((await request(app).post('/api/auth/login').send({ email: patient.email, password: 'secret123' })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: patient.email, password: 'new-secret' })).status).toBe(200);
  });
});
