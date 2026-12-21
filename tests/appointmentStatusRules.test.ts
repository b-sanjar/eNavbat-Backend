import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { AppointmentModel, APPOINTMENT_STATUSES } from '../src/models/Appointment';
import { DepartmentModel } from '../src/models/Department';
import { DoctorModel } from '../src/models/Doctor';
import { NotificationModel } from '../src/models/Notification';
import { UserModel } from '../src/models/User';
import { canChangeStatus, STATUS_TRANSITIONS } from '../src/utils/appointmentStatus';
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
    ...overrides,
    save: vi.fn().mockResolvedValue(undefined),
    set(changes: Record<string, unknown>) {
      Object.assign(doc, changes);
    },
    toJSON() {
      return { id: doc.id, patientId: doc.patientId, status: doc.status, notes: doc.notes };
    },
  };
  return doc;
};

const staff = () => `Bearer ${tokenFor('reception', 'reception-1')}`;

beforeEach(() => {
  vi.spyOn(UserModel, 'find').mockResolvedValue([] as never);
  vi.spyOn(DoctorModel, 'find').mockResolvedValue([] as never);
  vi.spyOn(DepartmentModel, 'find').mockResolvedValue([] as never);
  vi.spyOn(DoctorModel, 'findById').mockResolvedValue(null as never);
  vi.spyOn(NotificationModel, 'create').mockResolvedValue({} as never);
  // No other bookings on that day.
  vi.spyOn(AppointmentModel, 'find').mockResolvedValue([] as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('status transitions', () => {
  it('follows the visit lifecycle', () => {
    expect(canChangeStatus('pending', 'confirmed')).toBe(true);
    expect(canChangeStatus('confirmed', 'completed')).toBe(true);
    expect(canChangeStatus('pending', 'completed')).toBe(false);
    expect(canChangeStatus('confirmed', 'pending')).toBe(false);
  });

  it('treats completed, cancelled and no-show as final', () => {
    for (const status of ['completed', 'cancelled', 'no_show'] as const) {
      expect(STATUS_TRANSITIONS[status]).toEqual([]);
    }
  });

  it('covers every status', () => {
    expect(Object.keys(STATUS_TRANSITIONS).sort()).toEqual([...APPOINTMENT_STATUSES].sort());
  });
});

describe('PATCH /api/appointments/:id/status', () => {
  it('confirms a pending appointment', async () => {
    const appointment = fakeAppointment();
    vi.spyOn(AppointmentModel, 'findById').mockResolvedValue(appointment as never);

    const res = await request(app)
      .patch('/api/appointments/appt-1/status')
      .set('Authorization', staff())
      .send({ status: 'confirmed' });

    expect(res.status).toBe(200);
    expect(appointment.status).toBe('confirmed');
    expect(appointment.save).toHaveBeenCalledOnce();
  });

  it('does not reopen a completed visit', async () => {
    const appointment = fakeAppointment({ status: 'completed' });
    vi.spyOn(AppointmentModel, 'findById').mockResolvedValue(appointment as never);

    const res = await request(app)
      .patch('/api/appointments/appt-1/status')
      .set('Authorization', staff())
      .send({ status: 'confirmed' });

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Cannot change status from completed to confirmed');
    expect(appointment.save).not.toHaveBeenCalled();
  });

  it('says when the status is already set', async () => {
    vi.spyOn(AppointmentModel, 'findById').mockResolvedValue(fakeAppointment({ status: 'confirmed' }) as never);

    const res = await request(app)
      .patch('/api/appointments/appt-1/status')
      .set('Authorization', staff())
      .send({ status: 'confirmed' });

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Appointment is already confirmed');
  });
});

describe('PATCH /api/appointments/:id/cancel', () => {
  it('does not cancel a completed visit', async () => {
    const appointment = fakeAppointment({ status: 'completed' });
    vi.spyOn(AppointmentModel, 'findById').mockResolvedValue(appointment as never);

    const res = await request(app)
      .patch('/api/appointments/appt-1/cancel')
      .set('Authorization', `Bearer ${tokenFor('patient', 'patient-1')}`)
      .send({});

    expect(res.status).toBe(409);
    expect(appointment.save).not.toHaveBeenCalled();
  });
});

describe('POST /api/appointments', () => {
  const otherPatientId = '64b7f0c2a1b2c3d4e5f60718';
  const booking = {
    patientId: otherPatientId,
    doctorId: '64b7f0c2a1b2c3d4e5f60719',
    departmentId: 'dept-1',
    date: '2026-12-20',
    time: '10:00',
  };

  it('books a patient for themselves and waits for confirmation', async () => {
    const create = vi.spyOn(AppointmentModel, 'create').mockResolvedValue([fakeAppointment()] as never);

    const res = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${tokenFor('patient', 'patient-1')}`)
      .send({ ...booking, status: 'completed' });

    expect(res.status).toBe(201);
    expect((create.mock.calls[0] as unknown[][])[0][0]).toMatchObject({ patientId: 'patient-1', status: 'pending' });
  });

  it('lets reception book a confirmed visit for any patient', async () => {
    const create = vi.spyOn(AppointmentModel, 'create').mockResolvedValue([fakeAppointment()] as never);

    const res = await request(app)
      .post('/api/appointments')
      .set('Authorization', staff())
      .send({ ...booking, status: 'confirmed' });

    expect(res.status).toBe(201);
    expect((create.mock.calls[0] as unknown[][])[0][0]).toMatchObject({ patientId: otherPatientId, status: 'confirmed' });
  });

  it('does not create a visit that is already finished', async () => {
    const create = vi.spyOn(AppointmentModel, 'create');

    const res = await request(app)
      .post('/api/appointments')
      .set('Authorization', staff())
      .send({ ...booking, status: 'completed' });

    expect(res.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });
});

describe('PUT /api/appointments/:id', () => {
  it('applies the same status rules', async () => {
    const appointment = fakeAppointment({ status: 'cancelled' });
    vi.spyOn(AppointmentModel, 'findById').mockResolvedValue(appointment as never);

    const res = await request(app)
      .put('/api/appointments/appt-1')
      .set('Authorization', staff())
      .send({ status: 'confirmed', notes: 'call first' });

    expect(res.status).toBe(409);
    expect(appointment.save).not.toHaveBeenCalled();
  });

  it('still edits other fields of a finished visit', async () => {
    const appointment = fakeAppointment({ status: 'completed' });
    vi.spyOn(AppointmentModel, 'findById').mockResolvedValue(appointment as never);

    const res = await request(app)
      .put('/api/appointments/appt-1')
      .set('Authorization', staff())
      .send({ notes: 'paid in cash' });

    expect(res.status).toBe(200);
    expect(appointment.notes).toBe('paid in cash');
    expect(appointment.save).toHaveBeenCalledOnce();
  });
});
