import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rateLimit, resetRateLimits } from '../src/middleware/rateLimit';

const appWith = (limiter: express.RequestHandler) => {
  const app = express();
  app.use(express.json());
  app.post('/try', limiter, (_req, res) => res.json({ ok: true }));
  return app;
};

afterEach(() => {
  resetRateLimits();
  vi.useRealTimers();
});

describe('rateLimit', () => {
  it('answers 429 with Retry-After once the limit is used up', async () => {
    const app = appWith(rateLimit({ windowMs: 60_000, max: 2, message: 'slow down' }));

    expect((await request(app).post('/try')).status).toBe(200);
    expect((await request(app).post('/try')).status).toBe(200);
    const blocked = await request(app).post('/try');

    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toBe('slow down');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('counts each key on its own', async () => {
    const app = appWith(rateLimit({ windowMs: 60_000, max: 1, key: (req) => String(req.body.email) }));

    expect((await request(app).post('/try').send({ email: 'a@x.uz' })).status).toBe(200);
    expect((await request(app).post('/try').send({ email: 'b@x.uz' })).status).toBe(200);
    expect((await request(app).post('/try').send({ email: 'a@x.uz' })).status).toBe(429);
  });

  it('starts counting again after the window', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const app = appWith(rateLimit({ windowMs: 1000, max: 1 }));

    expect((await request(app).post('/try')).status).toBe(200);
    expect((await request(app).post('/try')).status).toBe(429);
    vi.setSystemTime(Date.now() + 1001);
    expect((await request(app).post('/try')).status).toBe(200);
  });
});
