import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { AppointmentModel } from '../src/models/Appointment';
import { tokenFor } from './helpers';

const app = createApp();

afterEach(() => {
  vi.restoreAllMocks();
});

describe('appointment reads need a token', () => {
  it.each(['/api/appointments', '/api/appointments/today', '/api/appointments/patient/p1', '/api/appointments/doctor/d1', '/api/appointments/abc'])(
    'GET %s without a token answers 401',
    async (path) => {
      const res = await request(app).get(path);

      expect(res.status).toBe(401);
    }
  );
});

describe('appointment reads are scoped by role', () => {
  it("keeps patients out of the clinic's daily queue", async () => {
    const res = await request(app)
      .get('/api/appointments/today')
      .set('Authorization', `Bearer ${tokenFor('patient')}`);

    expect(res.status).toBe(403);
  });

  it("keeps patients out of a doctor's appointment list", async () => {
    const res = await request(app)
      .get('/api/appointments/doctor/d1')
      .set('Authorization', `Bearer ${tokenFor('patient')}`);

    expect(res.status).toBe(403);
  });

  it("stops a patient from reading another patient's appointments", async () => {
    const find = vi.spyOn(AppointmentModel, 'find');

    const res = await request(app)
      .get('/api/appointments/patient/someone-else')
      .set('Authorization', `Bearer ${tokenFor('patient', 'patient-1')}`);

    expect(res.status).toBe(403);
    expect(find).not.toHaveBeenCalled();
  });

  it("forces a patient's list to their own appointments, whatever filter they send", async () => {
    const countDocuments = vi.spyOn(AppointmentModel, 'countDocuments').mockResolvedValue(0 as never);
    const query = { sort: () => query, skip: () => query, limit: () => Promise.resolve([]) };
    const find = vi.spyOn(AppointmentModel, 'find').mockReturnValue(query as never);

    const res = await request(app)
      .get('/api/appointments?patientId=64b7f0c2a1b2c3d4e5f60718')
      .set('Authorization', `Bearer ${tokenFor('patient', 'patient-1')}`);

    expect(res.status).toBe(200);
    expect(countDocuments).toHaveBeenCalledWith({ patientId: 'patient-1' });
    expect(find).toHaveBeenCalledWith({ patientId: 'patient-1' });
  });

  it("forbids a patient from opening another patient's appointment", async () => {
    vi.spyOn(AppointmentModel, 'findById').mockResolvedValue({
      patientId: 'patient-2',
      doctorId: 'doctor-profile-1',
    } as never);

    const res = await request(app)
      .get('/api/appointments/appt-1')
      .set('Authorization', `Bearer ${tokenFor('patient', 'patient-1')}`);

    expect(res.status).toBe(403);
  });
});
