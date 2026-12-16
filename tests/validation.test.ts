import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { AppointmentModel } from '../src/models/Appointment';
import { clockTime, isoDate, objectId } from '../src/validators/common';
import { workingHoursSchema } from '../src/validators/doctorValidator';
import { tokenFor } from './helpers';

const app = createApp();

afterEach(() => {
  vi.restoreAllMocks();
});

describe('shared field rules', () => {
  it('accepts only real YYYY-MM-DD dates', () => {
    expect(isoDate.safeParse('2026-12-20').success).toBe(true);
    expect(isoDate.safeParse('2026-02-30').success).toBe(false);
    expect(isoDate.safeParse('20.12.2026').success).toBe(false);
  });

  it('accepts only HH:mm times', () => {
    expect(clockTime.safeParse('09:30').success).toBe(true);
    expect(clockTime.safeParse('24:00').success).toBe(false);
    expect(clockTime.safeParse('9:30').success).toBe(false);
  });

  it('accepts only MongoDB ids', () => {
    expect(objectId.safeParse('64b7f0c2a1b2c3d4e5f60718').success).toBe(true);
    expect(objectId.safeParse('patient-1').success).toBe(false);
  });
});

describe('working hours', () => {
  const day = { dayOfWeek: 1, startTime: '09:00', endTime: '17:00' };

  it('accepts a normal day with a lunch break', () => {
    const result = workingHoursSchema.safeParse({ workingHours: [{ ...day, breakStart: '13:00', breakEnd: '14:00' }] });
    expect(result.success).toBe(true);
  });

  it('rejects a day that ends before it starts', () => {
    expect(workingHoursSchema.safeParse({ workingHours: [{ ...day, endTime: '08:00' }] }).success).toBe(false);
  });

  it('rejects a break outside the working hours or without an end', () => {
    expect(
      workingHoursSchema.safeParse({ workingHours: [{ ...day, breakStart: '18:00', breakEnd: '19:00' }] }).success
    ).toBe(false);
    expect(workingHoursSchema.safeParse({ workingHours: [{ ...day, breakStart: '13:00' }] }).success).toBe(false);
  });

  it('rejects the same day twice', () => {
    expect(workingHoursSchema.safeParse({ workingHours: [day, day] }).success).toBe(false);
  });
});

describe('GET /api/appointments query', () => {
  const asAdmin = () => `Bearer ${tokenFor('admin', 'admin-1')}`;

  it('reads page and pageSize as numbers', async () => {
    const query = { sort: () => query, skip: vi.fn(() => query), limit: vi.fn(() => Promise.resolve([])) };
    vi.spyOn(AppointmentModel, 'find').mockReturnValue(query as never);
    vi.spyOn(AppointmentModel, 'countDocuments').mockResolvedValue(0 as never);

    const res = await request(app).get('/api/appointments?page=3&pageSize=20').set('Authorization', asAdmin());

    expect(res.status).toBe(200);
    expect(query.skip).toHaveBeenCalledWith(40);
    expect(query.limit).toHaveBeenCalledWith(20);
    expect(res.body.data).toMatchObject({ page: 3, pageSize: 20 });
  });

  it('caps the page size at 100', async () => {
    const res = await request(app).get('/api/appointments?pageSize=100000').set('Authorization', asAdmin());

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('pageSize: must be at most 100');
  });

  it('names the field that is wrong', async () => {
    const res = await request(app).get('/api/appointments?dateFrom=yesterday').set('Authorization', asAdmin());

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('dateFrom: must be a date in YYYY-MM-DD format');
  });

  it('rejects an unknown status instead of returning nothing', async () => {
    const res = await request(app).get('/api/appointments?status=done').set('Authorization', asAdmin());

    expect(res.status).toBe(400);
  });
});

describe('POST /api/appointments', () => {
  it('rejects a booking with a badly written time', async () => {
    const create = vi.spyOn(AppointmentModel, 'create');

    const res = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${tokenFor('reception', 'reception-1')}`)
      .send({
        patientId: '64b7f0c2a1b2c3d4e5f60718',
        doctorId: '64b7f0c2a1b2c3d4e5f60719',
        departmentId: 'dept-1',
        date: '2026-12-20',
        time: '10 am',
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('time: must be a time in HH:mm format');
    expect(create).not.toHaveBeenCalled();
  });
});

describe('GET /api/doctors/:id/schedule', () => {
  it('needs a real date', async () => {
    const res = await request(app).get('/api/doctors/64b7f0c2a1b2c3d4e5f60719/schedule?date=2026-13-01');

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('date: must be a real calendar date');
  });
});
