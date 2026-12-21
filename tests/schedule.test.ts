import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { AppointmentModel } from '../src/models/Appointment';
import { DoctorModel } from '../src/models/Doctor';
import { buildDaySchedule, dayOfWeek, nowInTimeZone } from '../src/services/schedule';

const app = createApp();
const MONDAY = '2030-12-23';
const SUNDAY = '2030-12-29';
const EARLIER = { date: '2030-01-01', time: '08:00' };

const times = (schedule: { slots: Array<{ time: string }> }) => schedule.slots.map((slot) => slot.time);
const free = (schedule: { slots: Array<{ time: string; isAvailable: boolean }> }) =>
  schedule.slots.filter((slot) => slot.isAvailable).map((slot) => slot.time);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('buildDaySchedule', () => {
  it("follows the doctor's own hours and skips the break", () => {
    const schedule = buildDaySchedule({
      date: MONDAY,
      workingHours: [{ dayOfWeek: 1, startTime: '14:00', endTime: '17:00', breakStart: '15:00', breakEnd: '15:30' }],
      booked: [],
      now: EARLIER,
    });

    expect(schedule.isWorkingDay).toBe(true);
    expect(times(schedule)).toEqual(['14:00', '14:30', '15:30', '16:00', '16:30']);
  });

  it('gives no slots on a day the doctor does not work', () => {
    const schedule = buildDaySchedule({
      date: SUNDAY,
      workingHours: [{ dayOfWeek: 1, startTime: '09:00', endTime: '12:00' }],
      booked: [],
      now: EARLIER,
    });

    expect(schedule).toMatchObject({ isWorkingDay: false, hours: null, slots: [] });
  });

  it('uses the clinic week of 09:00 to 18:00 with a 13:00 break when no hours are set', () => {
    const monday = buildDaySchedule({ date: MONDAY, workingHours: [], booked: [], now: EARLIER });
    const sunday = buildDaySchedule({ date: SUNDAY, workingHours: [], booked: [], now: EARLIER });

    expect(times(monday)[0]).toBe('09:00');
    expect(times(monday).at(-1)).toBe('17:30');
    expect(times(monday)).not.toContain('13:00');
    expect(times(monday)).not.toContain('13:30');
    expect(sunday.isWorkingDay).toBe(false);
  });

  it('does not end a slot after closing time', () => {
    const schedule = buildDaySchedule({
      date: MONDAY,
      workingHours: [{ dayOfWeek: 1, startTime: '09:00', endTime: '10:15' }],
      booked: [],
      now: EARLIER,
    });

    expect(times(schedule)).toEqual(['09:00', '09:30']);
  });

  it('closes slots that have already started today', () => {
    const schedule = buildDaySchedule({
      date: MONDAY,
      workingHours: [{ dayOfWeek: 1, startTime: '09:00', endTime: '12:00' }],
      booked: [],
      now: { date: MONDAY, time: '10:10' },
    });

    expect(free(schedule)).toEqual(['10:30', '11:00', '11:30']);
  });

  it('closes every slot of a past day', () => {
    const schedule = buildDaySchedule({
      date: MONDAY,
      workingHours: [],
      booked: [],
      now: { date: '2030-12-24', time: '08:00' },
    });

    expect(free(schedule)).toEqual([]);
    expect(schedule.slots.length).toBeGreaterThan(0);
  });
});

describe('time helpers', () => {
  it('reads the weekday of a date', () => {
    expect(dayOfWeek(MONDAY)).toBe(1);
    expect(dayOfWeek(SUNDAY)).toBe(0);
  });

  it("gives today's date and time in the clinic's time zone", () => {
    // 20:30 UTC is already the next day in Tashkent (UTC+5).
    expect(nowInTimeZone('Asia/Tashkent', new Date('2030-12-23T20:30:00Z'))).toEqual({
      date: '2030-12-24',
      time: '01:30',
    });
  });
});

describe('GET /api/doctors/:id/schedule', () => {
  const DOCTOR = '64b7f0c2a1b2c3d4e5f60719';

  it("returns the day's hours with the slots", async () => {
    vi.spyOn(DoctorModel, 'findById').mockResolvedValue({
      workingHours: [{ dayOfWeek: 1, startTime: '10:00', endTime: '12:00' }],
    } as never);
    vi.spyOn(AppointmentModel, 'find').mockResolvedValue([{ time: '10:30', duration: 30 }] as never);

    const res = await request(app).get(`/api/doctors/${DOCTOR}/schedule?date=${MONDAY}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      date: MONDAY,
      isWorkingDay: true,
      hours: { startTime: '10:00', endTime: '12:00' },
      slots: [
        { time: '10:00', isAvailable: true },
        { time: '10:30', isAvailable: false },
        { time: '11:00', isAvailable: true },
        { time: '11:30', isAvailable: true },
      ],
    });
  });

  it('answers 404 for an unknown doctor', async () => {
    vi.spyOn(DoctorModel, 'findById').mockResolvedValue(null as never);

    const res = await request(app).get(`/api/doctors/${DOCTOR}/schedule?date=${MONDAY}`);

    expect(res.status).toBe(404);
  });
});
