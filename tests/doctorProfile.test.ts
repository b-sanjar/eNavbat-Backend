import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { DoctorModel } from '../src/models/Doctor';
import { UserModel } from '../src/models/User';
import { tokenFor } from './helpers';

const app = createApp();

const fakeDoctor = (overrides: Record<string, unknown> = {}) => {
  const doc = {
    id: 'doctor-profile-1',
    email: 'dr.karimov@example.com',
    specialization: 'Kardiolog',
    price: 150000,
    workingHours: [] as unknown[],
    ...overrides,
    set(changes: Record<string, unknown>) {
      Object.assign(doc, changes);
    },
    save: vi.fn().mockResolvedValue(undefined),
    toJSON() {
      return { id: doc.id, email: doc.email, specialization: doc.specialization, price: doc.price };
    },
  };
  return doc;
};

/** The doctor account `doctor-1` owns the profile `doctor-profile-1`. */
const signInAsOwner = () => {
  vi.spyOn(UserModel, 'findById').mockResolvedValue({ email: 'dr.karimov@example.com' } as never);
  vi.spyOn(DoctorModel, 'findOne').mockResolvedValue({ id: 'doctor-profile-1' } as never);
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PUT /api/doctors/:id', () => {
  it('lets a doctor save their own specialization', async () => {
    signInAsOwner();
    const doctor = fakeDoctor();
    vi.spyOn(DoctorModel, 'findById').mockResolvedValue(doctor as never);

    const res = await request(app)
      .put('/api/doctors/doctor-profile-1')
      .set('Authorization', `Bearer ${tokenFor('doctor', 'doctor-1')}`)
      .send({ specialization: 'Kardiolog-aritmolog' });

    expect(res.status).toBe(200);
    expect(doctor.specialization).toBe('Kardiolog-aritmolog');
    expect(doctor.save).toHaveBeenCalledOnce();
  });

  it("does not let a doctor change another doctor's profile", async () => {
    signInAsOwner();
    const findById = vi.spyOn(DoctorModel, 'findById');

    const res = await request(app)
      .put('/api/doctors/doctor-profile-2')
      .set('Authorization', `Bearer ${tokenFor('doctor', 'doctor-1')}`)
      .send({ specialization: 'Jarroh' });

    expect(res.status).toBe(403);
    expect(findById).not.toHaveBeenCalled();
  });

  it('keeps price and rating for admins', async () => {
    signInAsOwner();
    const findById = vi.spyOn(DoctorModel, 'findById');

    const res = await request(app)
      .put('/api/doctors/doctor-profile-1')
      .set('Authorization', `Bearer ${tokenFor('doctor', 'doctor-1')}`)
      .send({ price: 1, rating: 5 });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/^Only admins can change (price, rating|rating, price)$/);
    expect(findById).not.toHaveBeenCalled();
  });

  it("copies an admin's email change to the doctor's login account", async () => {
    const doctor = fakeDoctor();
    vi.spyOn(DoctorModel, 'findById').mockResolvedValue(doctor as never);
    const updateUser = vi.spyOn(UserModel, 'updateOne').mockResolvedValue({} as never);

    const res = await request(app)
      .put('/api/doctors/doctor-profile-1')
      .set('Authorization', `Bearer ${tokenFor('admin', 'admin-1')}`)
      .send({ email: 'karimov@clinic.uz', price: 180000 });

    expect(res.status).toBe(200);
    expect(updateUser).toHaveBeenCalledWith(
      { email: 'dr.karimov@example.com', role: 'doctor' },
      { $set: { email: 'karimov@clinic.uz' } }
    );
  });
});

describe('PATCH /api/doctors/:id/working-hours', () => {
  const hours = { workingHours: [{ dayOfWeek: 1, startTime: '09:00', endTime: '17:00' }] };

  it('lets a doctor set their own hours', async () => {
    signInAsOwner();
    const update = vi.spyOn(DoctorModel, 'findByIdAndUpdate').mockResolvedValue(fakeDoctor() as never);

    const res = await request(app)
      .patch('/api/doctors/doctor-profile-1/working-hours')
      .set('Authorization', `Bearer ${tokenFor('doctor', 'doctor-1')}`)
      .send(hours);

    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalledOnce();
  });

  it("does not let a doctor change another doctor's hours", async () => {
    signInAsOwner();
    const update = vi.spyOn(DoctorModel, 'findByIdAndUpdate');

    const res = await request(app)
      .patch('/api/doctors/doctor-profile-2/working-hours')
      .set('Authorization', `Bearer ${tokenFor('doctor', 'doctor-1')}`)
      .send(hours);

    expect(res.status).toBe(403);
    expect(update).not.toHaveBeenCalled();
  });
});

describe('PUT /api/users/:id for a doctor', () => {
  it('moves the doctor profile along with a new email', async () => {
    const user = {
      email: 'dr.karimov@example.com',
      role: 'doctor',
      set(changes: Record<string, unknown>) {
        Object.assign(user, changes);
      },
      save: vi.fn().mockResolvedValue(undefined),
      toJSON: () => ({ id: 'doctor-1', email: user.email }),
    };
    vi.spyOn(UserModel, 'findById').mockResolvedValue(user as never);
    const updateProfile = vi.spyOn(DoctorModel, 'updateOne').mockResolvedValue({} as never);

    const res = await request(app)
      .put('/api/users/doctor-1')
      .set('Authorization', `Bearer ${tokenFor('doctor', 'doctor-1')}`)
      .send({ email: 'karimov@clinic.uz', phone: '+998901234567' });

    expect(res.status).toBe(200);
    expect(updateProfile).toHaveBeenCalledWith(
      { email: 'dr.karimov@example.com' },
      { $set: { email: 'karimov@clinic.uz', phone: '+998901234567' } }
    );
  });
});
