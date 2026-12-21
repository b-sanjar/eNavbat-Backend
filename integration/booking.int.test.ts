import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { AppointmentModel } from '../src/models/Appointment';
import { tokenFor } from '../tests/helpers';

const app = createApp();
const api = () => request(app);
const MONDAY = '2030-12-23';

const adminToken = () => tokenFor('admin', 'system-admin');
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

let patientCount = 0;
const registerPatient = async () => {
  patientCount += 1;
  const res = await api()
    .post('/api/auth/register')
    .send({
      firstName: 'Bemor',
      lastName: `Test${patientCount}`,
      email: `patient${patientCount}@example.com`,
      phone: '+998901112233',
      password: 'secret123',
      role: 'patient',
    });
  expect(res.status).toBe(201);
  return { id: res.body.data.user.id as string, token: res.body.data.token as string };
};

const createDoctor = async (email: string) => {
  const res = await api()
    .post('/api/doctors')
    .set(auth(adminToken()))
    .send({
      firstName: 'Shifokor',
      lastName: 'Test',
      email,
      phone: '+998907778899',
      password: 'doctor123',
      specialization: 'Terapevt',
      price: 100000,
    });
  expect(res.status).toBe(201);
  const login = await api().post('/api/auth/login').send({ email, password: 'doctor123' });
  expect(login.status).toBe(200);
  return { profileId: res.body.data.id as string, token: login.body.data.token as string };
};

const book = (token: string, body: Record<string, unknown>) =>
  api().post('/api/appointments').set(auth(token)).send(body);

let doctor: Awaited<ReturnType<typeof createDoctor>>;
let alice: Awaited<ReturnType<typeof registerPatient>>;
let bob: Awaited<ReturnType<typeof registerPatient>>;

const slot = (patient: { id: string }, time: string, doctorId = doctor.profileId) => ({
  patientId: patient.id,
  doctorId,
  departmentId: 'unassigned',
  date: MONDAY,
  time,
  duration: 30,
});

beforeEach(async () => {
  doctor = await createDoctor('doctor@example.com');
  alice = await registerPatient();
  bob = await registerPatient();
});

describe('booking a visit', () => {
  // The doctor has no department, so the booking points at "unassigned". Building the answer
  // used to query that as an id and fail with 400 after the visit was already saved.
  it("books a free slot at the doctor's price and keeps the slot for one patient", async () => {
    const first = await book(alice.token, slot(alice, '10:00'));
    expect({ status: first.status, message: first.body.message }).toEqual({ status: 201, message: undefined });
    expect(first.body.data).toMatchObject({ status: 'pending', price: 100000, patientId: alice.id });

    const second = await book(bob.token, slot(bob, '10:15'));
    expect(second.status).toBe(409);
    expect(second.body.message).toBe('The doctor already has an appointment at this time');

    const schedule = await api().get(`/api/doctors/${doctor.profileId}/schedule?date=${MONDAY}`);
    const tenOClock = schedule.body.data.slots.find((s: { time: string }) => s.time === '10:00');
    expect(tenOClock.isAvailable).toBe(false);
  });

  it('does not let the same patient be in two places at once', async () => {
    const otherDoctor = await createDoctor('doctor2@example.com');
    expect((await book(alice.token, slot(alice, '11:00'))).status).toBe(201);

    const res = await book(alice.token, slot(alice, '11:00', otherDoctor.profileId));
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('The patient already has an appointment at this time');
  });

  it('lets only one of two bookings sent at the same moment take the slot', async () => {
    const results = await Promise.all([book(alice.token, slot(alice, '12:00')), book(bob.token, slot(bob, '12:00'))]);

    expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
    expect(await AppointmentModel.countDocuments({ doctorId: doctor.profileId, time: '12:00' })).toBe(1);
  });
});

describe('a visit from booking to rating', () => {
  it('moves through confirm, complete and rate, and stays final', async () => {
    const booked = await book(alice.token, slot(alice, '14:00'));
    const id = booked.body.data.id as string;

    const confirm = await api().patch(`/api/appointments/${id}/status`).set(auth(doctor.token)).send({ status: 'confirmed' });
    expect(confirm.status).toBe(200);

    const tooEarly = await api().patch(`/api/appointments/${id}/rate`).set(auth(alice.token)).send({ rating: 5 });
    expect(tooEarly.status).toBe(409);

    const complete = await api().patch(`/api/appointments/${id}/status`).set(auth(doctor.token)).send({ status: 'completed' });
    expect(complete.status).toBe(200);

    const rate = await api().patch(`/api/appointments/${id}/rate`).set(auth(alice.token)).send({ rating: 5, review: 'Rahmat' });
    expect(rate.status).toBe(200);
    expect(rate.body.data).toMatchObject({ rating: 5, review: 'Rahmat' });

    const reopen = await api().patch(`/api/appointments/${id}/status`).set(auth(doctor.token)).send({ status: 'pending' });
    expect(reopen.status).toBe(409);
  });

  it('frees the slot when the patient cancels', async () => {
    const booked = await book(alice.token, slot(alice, '15:00'));
    const id = booked.body.data.id as string;

    const cancel = await api().patch(`/api/appointments/${id}/cancel`).set(auth(alice.token)).send({ reason: 'Ishim chiqdi' });
    expect(cancel.status).toBe(200);
    expect(cancel.body.data.status).toBe('cancelled');

    expect((await book(bob.token, slot(bob, '15:00'))).status).toBe(201);
  });

  it("keeps patients out of each other's visits", async () => {
    const booked = await book(alice.token, slot(alice, '16:00'));
    const id = booked.body.data.id as string;

    expect((await api().get(`/api/appointments/${id}`).set(auth(bob.token))).status).toBe(403);
    expect((await api().patch(`/api/appointments/${id}/cancel`).set(auth(bob.token)).send({})).status).toBe(403);

    const list = await api().get('/api/appointments').set(auth(bob.token));
    expect(list.status).toBe(200);
    expect(list.body.data.items).toEqual([]);
  });
});

describe('moving a visit', () => {
  it('refuses to move onto a taken slot and leaves the visit where it was', async () => {
    const reception = tokenFor('reception', 'system-reception');
    await book(alice.token, slot(alice, '09:00'));
    const bobs = await book(bob.token, slot(bob, '09:30'));
    const id = bobs.body.data.id as string;

    const move = await api().put(`/api/appointments/${id}`).set(auth(reception)).send({ time: '09:00' });
    expect(move.status).toBe(409);
    expect((await AppointmentModel.findById(id))!.time).toBe('09:30');

    const free = await api().put(`/api/appointments/${id}`).set(auth(reception)).send({ time: '10:30' });
    expect(free.status).toBe(200);
    expect((await AppointmentModel.findById(id))!.time).toBe('10:30');
  });
});
