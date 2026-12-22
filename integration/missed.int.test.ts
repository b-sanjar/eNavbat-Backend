import { describe, expect, it } from 'vitest';
import { AppointmentModel } from '../src/models/Appointment';
import { markMissedAppointments } from '../src/services/missedAppointments';

const base = {
  patientId: '64b7f0c2a1b2c3d4e5f60718',
  doctorId: '64b7f0c2a1b2c3d4e5f60719',
  departmentId: 'unassigned',
  duration: 30,
};

describe('closing missed visits', () => {
  it('turns past confirmed visits into no-shows, cancels unconfirmed ones and leaves the rest', async () => {
    const [confirmed, pending, upcoming, done] = await AppointmentModel.create([
      { ...base, date: '2030-12-22', time: '10:00', status: 'confirmed' },
      { ...base, date: '2030-12-22', time: '11:00', status: 'pending' },
      { ...base, date: '2030-12-23', time: '15:00', status: 'confirmed' },
      { ...base, date: '2030-12-22', time: '12:00', status: 'completed' },
    ]);

    const result = await markMissedAppointments({ date: '2030-12-23', time: '09:00' });

    expect(result).toEqual({ noShow: 1, cancelled: 1 });
    const status = async (id: string) => (await AppointmentModel.findById(id))!.status;
    expect(await status(confirmed.id)).toBe('no_show');
    expect(await status(pending.id)).toBe('cancelled');
    expect(await status(upcoming.id)).toBe('confirmed');
    expect(await status(done.id)).toBe('completed');
  });
});
