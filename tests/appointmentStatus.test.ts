import { describe, expect, it } from 'vitest';
import { getAppointmentEndTime, isOverdue } from '../src/utils/appointmentStatus';

const appointment = {
  date: '2026-12-14',
  time: '10:00',
  duration: 30,
  status: 'pending' as const,
};

describe('getAppointmentEndTime', () => {
  it('adds the duration to the start time', () => {
    const end = getAppointmentEndTime(appointment);

    expect(end?.getTime()).toBe(new Date('2026-12-14T10:30:00').getTime());
  });

  it('returns null for an unreadable date', () => {
    expect(getAppointmentEndTime({ ...appointment, date: 'tomorrow' })).toBeNull();
  });
});

describe('isOverdue', () => {
  it('is false while the visit has not ended', () => {
    expect(isOverdue(appointment, new Date('2026-12-14T10:29:00'))).toBe(false);
  });

  it('is true for a pending visit after its end time', () => {
    expect(isOverdue(appointment, new Date('2026-12-14T10:31:00'))).toBe(true);
  });

  it('never marks finished or cancelled visits as overdue', () => {
    const later = new Date('2026-12-15T00:00:00');

    expect(isOverdue({ ...appointment, status: 'completed' }, later)).toBe(false);
    expect(isOverdue({ ...appointment, status: 'cancelled' }, later)).toBe(false);
  });
});
