import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { tokenFor } from './helpers';

const app = createApp();

describe('GET /api/health', () => {
  it('reports that the API is up', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { status: 'ok' } });
  });
});

describe('unknown routes', () => {
  it('answer 404 in the standard response shape', async () => {
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      data: null,
      message: 'Route GET /api/does-not-exist not found',
    });
  });
});

describe('request body parsing', () => {
  it('answers 400 instead of 500 for malformed JSON', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": "a@b.uz",');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, data: null, message: 'Malformed JSON body' });
  });

  it('rejects a login body that fails validation', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'not-an-email', password: '1' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});

describe('POST /api/appointments access control', () => {
  it('needs a token', async () => {
    const res = await request(app).post('/api/appointments').send({});

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Unauthorized');
  });

  it('rejects an invalid token', async () => {
    const res = await request(app)
      .post('/api/appointments')
      .set('Authorization', 'Bearer not-a-real-token')
      .send({});

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid token');
  });

  it('forbids roles that cannot book', async () => {
    const res = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${tokenFor('doctor')}`)
      .send({});

    expect(res.status).toBe(403);
  });

  it('validates the body before touching the database', async () => {
    const res = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${tokenFor('patient')}`)
      .send({ doctorId: 'd1' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});
