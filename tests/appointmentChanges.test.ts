import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { AppointmentModel } from '../src/models/Appointment';
import { DepartmentModel } from '../src/models/Department';
import { DoctorModel } from '../src/models/Doctor';
import { NotificationModel } from '../src/models/Notification';
import { UserModel } from '../src/models/User';
import { tokenFor } from './helpers';

const app = createApp();

const fakeAppointment = (overrides: Record<string, unknown> = {}) => {
  const doc = {
    id: 'appt-1',
    patientId: 'patient-1',
    doctorId: 'doctor-profile-1',
    departmentId: 'dept-1',
    date: '2026-12-20',
    time: '10:00',
    status: 'pending',
    notes: undefined as string | undefined,
    rating: undefined as number | undefined,
    review: undefined as string | undefined,
    ...overrides,
    save: vi.fn().mockResolvedValue(undefined),
    toJSON() {
      return { id: doc.id, patientId: doc.patientId, status: doc.status, rating: doc.rating };
    },
  };
  return doc;
};

beforeEach(() => {
  // Lookups made while building the response and the notifications.
  vi.spyOn(UserModel, 'find').mockResolvedValue([] as never);
  vi.spyOn(DoctorModel, 'find').mockResolvedValue([] as never);
  vi.spyOn(DepartmentModel, 'find').mockResolvedValue([] as never);
  vi.spyOn(DoctorModel, 'findById').mockResolvedValue(null as never);
  vi.spyOn(NotificationModel, 'create').mockResolvedValue({} as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PATCH /api/appointments/:id/cancel', () => {
  it("does not let a patient cancel another patient's appointment", async () => {
    const appointment = fakeAppointment({ patientId: 'patient-2' });
    vi.spyOn(AppointmentModel, 'findById').mockResolvedValue(appointment as never);

    const res = await request(app)
      .patch('/api/appointments/appt-1/cancel')
      .set('Authorization', `Bearer ${tokenFor('patient', 'patient-1')}`)
      .send({ reason: 'busy' });

    expect(res.status).toBe(403);
    expect(appointment.save).not.toHaveBeenCalled();
  });

  it('lets a patient cancel their own appointment and keeps the reason', async () => {
    const appointment = fakeAppointment();
    vi.spyOn(AppointmentModel, 'findById').mockResolvedValue(appointment as never);

    const res = await request(app)
      .patch('/api/appointments/appt-1/cancel')
      .set('Authorization', `Bearer ${tokenFor('patient', 'patient-1')}`)
      .send({ reason: 'busy' });

    expect(res.status).toBe(200);
    expect(appointment.status).toBe('cancelled');
    expect(appointment.notes).toBe('busy');
    expect(appointment.save).toHaveBeenCalledOnce();
  });

  it('answers 404 for an unknown appointment', async () => {
    vi.spyOn(AppointmentModel, 'findById').mockResolvedValue(null as never);

    const res = await request(app)
      .patch('/api/appointments/missing/cancel')
      .set('Authorization', `Bearer ${tokenFor('reception')}`)
      .send({});

    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/appointments/:id/status', () => {
  it("does not let a doctor change another doctor's appointment", async () => {
    const appointment = fakeAppointment({ doctorId: 'doctor-profile-2' });
    vi.spyOn(AppointmentModel, 'findById').mockResolvedValue(appointment as never);
    vi.spyOn(UserModel, 'findById').mockResolvedValue({ email: 'doc@enavbat.uz' } as never);
    vi.spyOn(DoctorModel, 'findOne').mockResolvedValue({ id: 'doctor-profile-1' } as never);

    const res = await request(app)
      .patch('/api/appointments/appt-1/status')
      .set('Authorization', `Bearer ${tokenFor('doctor', 'doctor-user-1')}`)
      .send({ status: 'confirmed' });

    expect(res.status).toBe(403);
    expect(appointment.save).not.toHaveBeenCalled();
  });

  it('lets a doctor confirm an appointment booked with them', async () => {
    const appointment = fakeAppointment();
    vi.spyOn(AppointmentModel, 'findById').mockResolvedValue(appointment as never);
    vi.spyOn(UserModel, 'findById').mockResolvedValue({ email: 'doc@enavbat.uz' } as never);
    vi.spyOn(DoctorModel, 'findOne').mockResolvedValue({ id: 'doctor-profile-1' } as never);

    const res = await request(app)
      .patch('/api/appointments/appt-1/status')
      .set('Authorization', `Bearer ${tokenFor('doctor', 'doctor-user-1')}`)
      .send({ status: 'confirmed' });

    expect(res.status).toBe(200);
    expect(appointment.status).toBe('confirmed');
  });
});

describe('PATCH /api/appointments/:id/rate', () => {
  it("does not let a patient rate another patient's visit", async () => {
    const appointment = fakeAppointment({ patientId: 'patient-2', status: 'completed' });
    vi.spyOn(AppointmentModel, 'findById').mockResolvedValue(appointment as never);

    const res = await request(app)
      .patch('/api/appointments/appt-1/rate')
      .set('Authorization', `Bearer ${tokenFor('patient', 'patient-1')}`)
      .send({ rating: 1 });

    expect(res.status).toBe(403);
  });

  it('only accepts ratings for completed visits', async () => {
    const appointment = fakeAppointment({ status: 'pending' });
    vi.spyOn(AppointmentModel, 'findById').mockResolvedValue(appointment as never);

    const res = await request(app)
      .patch('/api/appointments/appt-1/rate')
      .set('Authorization', `Bearer ${tokenFor('patient', 'patient-1')}`)
      .send({ rating: 5 });

    expect(res.status).toBe(409);
    expect(appointment.save).not.toHaveBeenCalled();
  });

  it('saves the rating of a completed visit', async () => {
    const appointment = fakeAppointment({ status: 'completed' });
    vi.spyOn(AppointmentModel, 'findById').mockResolvedValue(appointment as never);

    const res = await request(app)
      .patch('/api/appointments/appt-1/rate')
      .set('Authorization', `Bearer ${tokenFor('patient', 'patient-1')}`)
      .send({ rating: 5, review: 'Thank you' });

    expect(res.status).toBe(200);
    expect(appointment.rating).toBe(5);
    expect(appointment.review).toBe('Thank you');
  });
});
