import { describe, expect, it } from 'vitest';
import { canAccessAppointment } from '../src/services/appointmentAccess';

const appointment = { patientId: 'patient-1', doctorId: 'doctor-profile-1' };

describe('canAccessAppointment', () => {
  it('lets admins and receptionists see any appointment', () => {
    expect(canAccessAppointment({ userId: 'a', role: 'admin' }, appointment, null)).toBe(true);
    expect(canAccessAppointment({ userId: 'r', role: 'reception' }, appointment, null)).toBe(true);
  });

  it('lets a patient see only their own appointment', () => {
    expect(canAccessAppointment({ userId: 'patient-1', role: 'patient' }, appointment, null)).toBe(true);
    expect(canAccessAppointment({ userId: 'patient-2', role: 'patient' }, appointment, null)).toBe(false);
  });

  it('lets a doctor see only appointments booked with their profile', () => {
    const doctor = { userId: 'doctor-user-1', role: 'doctor' };

    expect(canAccessAppointment(doctor, appointment, 'doctor-profile-1')).toBe(true);
    expect(canAccessAppointment(doctor, appointment, 'doctor-profile-2')).toBe(false);
    expect(canAccessAppointment(doctor, appointment, null)).toBe(false);
  });

  it('denies unknown roles', () => {
    expect(canAccessAppointment({ userId: 'x', role: 'guest' }, appointment, null)).toBe(false);
  });
});
