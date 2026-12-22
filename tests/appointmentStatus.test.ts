import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppointmentModel } from '../src/models/Appointment';
import { markMissedAppointments, startMissedAppointmentsJob } from '../src/services/missedAppointments';
import { isMissed, missedOutcome } from '../src/utils/appointmentStatus';

const visit = { date: '2030-12-23', time: '10:00', duration: 30, status: 'confirmed' as const };

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('isMissed', () => {
  it('waits an hour after the visit ends', () => {
    expect(isMissed(visit, { date: '2030-12-23', time: '11:29' })).toBe(false);
    expect(isMissed(visit, { date: '2030-12-23', time: '11:30' })).toBe(true);
  });

  it('counts a visit from an earlier day as missed', () => {
    expect(isMissed(visit, { date: '2030-12-24', time: '00:05' })).toBe(true);
  });

  it('handles a late visit whose grace period runs past midnight', () => {
    const late = { ...visit, time: '23:30' };
    expect(isMissed(late, { date: '2030-12-24', time: '00:30' })).toBe(false);
    expect(isMissed(late, { date: '2030-12-24', time: '01:00' })).toBe(true);
  });

  it('never touches future, finished or cancelled visits', () => {
    expect(isMissed(visit, { date: '2030-12-22', time: '23:59' })).toBe(false);
    for (const status of ['completed', 'cancelled', 'no_show'] as const) {
      expect(isMissed({ ...visit, status }, { date: '2031-01-01', time: '00:00' })).toBe(false);
    }
  });
});

describe('missedOutcome', () => {
  it('makes a confirmed visit a no-show and cancels an unconfirmed one', () => {
    expect(missedOutcome('confirmed')).toBe('no_show');
    expect(missedOutcome('pending')).toBe('cancelled');
  });
});

describe('markMissedAppointments', () => {
  it('closes only the visits whose time has passed', async () => {
    const find = vi.spyOn(AppointmentModel, 'find').mockResolvedValue([
      { id: 'a', ...visit },
      { id: 'b', ...visit, status: 'pending' },
      { id: 'c', ...visit, time: '16:00' },
    ] as never);
    const updateMany = vi
      .spyOn(AppointmentModel, 'updateMany')
      .mockResolvedValue({ modifiedCount: 1 } as never);

    const result = await markMissedAppointments({ date: '2030-12-23', time: '12:00' });

    expect(find).toHaveBeenCalledWith({ status: { $in: ['pending', 'confirmed'] }, date: { $lte: '2030-12-23' } });
    expect(updateMany).toHaveBeenCalledWith({ _id: { $in: ['a'] }, status: 'confirmed' }, { $set: { status: 'no_show' } });
    expect(updateMany).toHaveBeenCalledWith({ _id: { $in: ['b'] }, status: 'pending' }, { $set: { status: 'cancelled' } });
    expect(updateMany).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ noShow: 1, cancelled: 1 });
  });

  it('writes nothing when no visit is missed', async () => {
    vi.spyOn(AppointmentModel, 'find').mockResolvedValue([{ id: 'c', ...visit, time: '16:00' }] as never);
    const updateMany = vi.spyOn(AppointmentModel, 'updateMany');

    expect(await markMissedAppointments({ date: '2030-12-23', time: '12:00' })).toEqual({ noShow: 0, cancelled: 0 });
    expect(updateMany).not.toHaveBeenCalled();
  });
});

describe('startMissedAppointmentsJob', () => {
  it('runs at once and then on every interval until stopped', async () => {
    vi.useFakeTimers();
    const find = vi.spyOn(AppointmentModel, 'find').mockResolvedValue([] as never);

    const stop = startMissedAppointmentsJob(1000);
    await vi.advanceTimersByTimeAsync(0);
    expect(find).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(2000);
    expect(find).toHaveBeenCalledTimes(3);

    stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(find).toHaveBeenCalledTimes(3);
  });

  it('keeps running after a failed check', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const find = vi.spyOn(AppointmentModel, 'find').mockRejectedValueOnce(new Error('db down')).mockResolvedValue([] as never);

    const stop = startMissedAppointmentsJob(1000);
    await vi.advanceTimersByTimeAsync(1000);
    stop();

    expect(find).toHaveBeenCalledTimes(2);
    expect(console.error).toHaveBeenCalledOnce();
  });
});
