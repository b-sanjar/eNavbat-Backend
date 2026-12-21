import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { AppointmentModel } from '../src/models/Appointment';
import { DepartmentModel } from '../src/models/Department';
import { DoctorModel } from '../src/models/Doctor';
import { NotificationModel } from '../src/models/Notification';
import { UserModel } from '../src/models/User';
import { slotsOverlap } from '../src/services/bookingConflicts';
import { tokenFor } from './helpers';

const app = createApp();

const PATIENT = '64b7f0c2a1b2c3d4e5f60718';
const OTHER_PATIENT = '64b7f0c2a1b2c3d4e5f60720';
const DOCTOR = '64b7f0c2a1b2c3d4e5f60719';
const OTHER_DOCTOR = '64b7f0c2a1b2c3d4e5f60721';

const booking = { patientId: PATIENT, doctorId: DOCTOR, departmentId: 'dept-1', date: '2026-12-21', time: '10:00' };
const asReception = () => `Bearer ${tokenFor('reception', 'reception-1')}`;

beforeEach(() => {
  vi.spyOn(UserModel, 'find').mockResolvedValue([] as never);
  vi.spyOn(DoctorModel, 'find').mockResolvedValue([] as never);
  vi.spyOn(DepartmentModel, 'find').mockResolvedValue([] as never);
  vi.spyOn(DoctorModel, 'findById').mockResolvedValue(null as never);
  vi.spyOn(NotificationModel, 'create').mockResolvedValue({} as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('slotsOverlap', () => {
  it('treats back-to-back visits as free', () => {
    expect(slotsOverlap({ time: '10:00', duration: 30 }, { time: '10:30', duration: 30 })).toBe(false);
  });

  it('catches a visit that starts inside another', () => {
    expect(slotsOverlap({ time: '10:00', duration: 60 }, { time: '10:30', duration: 30 })).toBe(true);
    expect(slotsOverlap({ time: '10:15' }, { time: '10:00' })).toBe(true);
  });
});

describe('POST /api/appointments', () => {
  it("refuses a slot that overlaps the doctor's active appointment", async () => {
    const find = vi
      .spyOn(AppointmentModel, 'find')
      .mockResolvedValue([{ doctorId: DOCTOR, patientId: OTHER_PATIENT, time: '09:45', duration: 30 }] as never);
    const create = vi.spyOn(AppointmentModel, 'create');

    const res = await request(app).post('/api/appointments').set('Authorization', asReception()).send(booking);

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('The doctor already has an appointment at this time');
    expect(create).not.toHaveBeenCalled();
    expect((find.mock.calls[0] as unknown[])[0]).toMatchObject({ date: '2026-12-21', status: { $in: ['pending', 'confirmed'] } });
  });

  it('refuses a second visit for the same patient at the same time', async () => {
    vi.spyOn(AppointmentModel, 'find').mockResolvedValue([
      { doctorId: OTHER_DOCTOR, patientId: PATIENT, time: '10:00', duration: 30 },
    ] as never);

    const res = await request(app).post('/api/appointments').set('Authorization', asReception()).send(booking);

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('The patient already has an appointment at this time');
  });

  it('books the slot right after another visit', async () => {
    vi.spyOn(AppointmentModel, 'find').mockResolvedValue([
      { doctorId: DOCTOR, patientId: OTHER_PATIENT, time: '09:30', duration: 30 },
    ] as never);
    vi.spyOn(AppointmentModel, 'create').mockResolvedValue([{ id: 'new', ...booking, toJSON: () => booking }] as never);

    const res = await request(app).post('/api/appointments').set('Authorization', asReception()).send(booking);

    expect(res.status).toBe(201);
  });
});

describe('PUT /api/appointments/:id', () => {
  const existing = () => {
    const doc = {
      id: 'appt-1',
      ...booking,
      duration: 30,
      status: 'confirmed',
      set(changes: Record<string, unknown>) {
        Object.assign(doc, changes);
      },
      save: vi.fn().mockResolvedValue(undefined),
      toJSON: () => ({ id: doc.id, time: doc.time }),
    };
    return doc;
  };

  it('refuses to move a visit onto a taken slot and leaves it unchanged in the database', async () => {
    const appointment = existing();
    vi.spyOn(AppointmentModel, 'findById').mockResolvedValue(appointment as never);
    const find = vi
      .spyOn(AppointmentModel, 'find')
      .mockResolvedValue([{ doctorId: DOCTOR, patientId: OTHER_PATIENT, time: '11:00', duration: 30 }] as never);

    const res = await request(app)
      .put('/api/appointments/appt-1')
      .set('Authorization', asReception())
      .send({ time: '11:00' });

    expect(res.status).toBe(409);
    expect(appointment.save).not.toHaveBeenCalled();
    // The visit being moved is not counted against itself.
    expect((find.mock.calls[0] as unknown[])[0]).toMatchObject({ _id: { $ne: 'appt-1' } });
  });

  it('does not check the calendar for a change that keeps the slot', async () => {
    const appointment = existing();
    vi.spyOn(AppointmentModel, 'findById').mockResolvedValue(appointment as never);
    const find = vi.spyOn(AppointmentModel, 'find');

    const res = await request(app)
      .put('/api/appointments/appt-1')
      .set('Authorization', asReception())
      .send({ notes: 'bring test results' });

    expect(res.status).toBe(200);
    expect(find).not.toHaveBeenCalled();
  });
});

describe('GET /api/doctors/:id/schedule', () => {
  it('frees slots of cancelled visits and blocks every slot a long visit covers', async () => {
    vi.spyOn(DoctorModel, 'findById').mockResolvedValue({ workingHours: [] } as never);
    const find = vi
      .spyOn(AppointmentModel, 'find')
      .mockResolvedValue([{ time: '10:00', duration: 60 }] as never);

    const res = await request(app).get(`/api/doctors/${DOCTOR}/schedule?date=2030-12-23`);

    expect(res.status).toBe(200);
    expect((find.mock.calls[0] as unknown[])[0]).toMatchObject({ status: { $in: ['pending', 'confirmed'] } });
    const free = Object.fromEntries(
      res.body.data.slots.map((slot: { time: string; isAvailable: boolean }) => [slot.time, slot.isAvailable])
    );
    expect(free['09:30']).toBe(true);
    expect(free['10:00']).toBe(false);
    expect(free['10:30']).toBe(false);
    expect(free['11:00']).toBe(true);
  });
});
