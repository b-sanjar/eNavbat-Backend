import type { WorkingHours } from '../models/Doctor';
import { slotsOverlap, type TimeSlot } from './bookingConflicts';

/** Hours used for a doctor who has not set their own yet. */
export const DEFAULT_WORKING_HOURS: Omit<WorkingHours, 'dayOfWeek'> = {
  startTime: '09:00',
  endTime: '18:00',
  breakStart: '13:00',
  breakEnd: '14:00',
};

/** Monday to Saturday, the clinic's usual week. */
const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5, 6];

export const SLOT_MINUTES = 30;

export interface ScheduleSlot {
  time: string;
  isAvailable: boolean;
}

export interface DaySchedule {
  date: string;
  isWorkingDay: boolean;
  hours: Omit<WorkingHours, 'dayOfWeek'> | null;
  slots: ScheduleSlot[];
}

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

const toTime = (minutes: number) =>
  `${Math.floor(minutes / 60).toString().padStart(2, '0')}:${(minutes % 60).toString().padStart(2, '0')}`;

/** The calendar date and clock time right now in a time zone, e.g. 2026-12-21 and 14:05. */
export const nowInTimeZone = (timeZone: string, now = new Date()) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value])
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
};

/** Day of the week for a YYYY-MM-DD date, 0 = Sunday, as stored in working hours. */
export const dayOfWeek = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** The doctor's hours for that weekday, the default week if they set none, or null for a day off. */
export const hoursForDay = (workingHours: WorkingHours[], weekday: number) => {
  if (workingHours.length === 0) {
    return DEFAULT_WORKING_DAYS.includes(weekday) ? DEFAULT_WORKING_HOURS : null;
  }
  const day = workingHours.find((entry) => entry.dayOfWeek === weekday);
  if (!day) {
    return null;
  }
  const { startTime, endTime, breakStart, breakEnd } = day;
  return { startTime, endTime, breakStart, breakEnd };
};

/**
 * Builds a doctor's bookable slots for one day: every slot inside their working
 * hours that misses the break. A slot is free when no active appointment
 * overlaps it and it has not started yet in the clinic's time zone.
 */
export const buildDaySchedule = (options: {
  date: string;
  workingHours: WorkingHours[];
  booked: TimeSlot[];
  now: { date: string; time: string };
  slotMinutes?: number;
}): DaySchedule => {
  const { date, workingHours, booked, now, slotMinutes = SLOT_MINUTES } = options;
  const hours = hoursForDay(workingHours, dayOfWeek(date));
  if (!hours) {
    return { date, isWorkingDay: false, hours: null, slots: [] };
  }

  const end = toMinutes(hours.endTime);
  const breakSlot =
    hours.breakStart && hours.breakEnd
      ? { time: hours.breakStart, duration: toMinutes(hours.breakEnd) - toMinutes(hours.breakStart) }
      : null;
  const isPastDay = date < now.date;
  const nowMinutes = date === now.date ? toMinutes(now.time) : -1;

  const slots: ScheduleSlot[] = [];
  for (let start = toMinutes(hours.startTime); start + slotMinutes <= end; start += slotMinutes) {
    const slot = { time: toTime(start), duration: slotMinutes };
    if (breakSlot && slotsOverlap(slot, breakSlot)) {
      continue;
    }
    const hasStarted = isPastDay || start <= nowMinutes;
    const isBooked = booked.some((appointment) => slotsOverlap(slot, appointment));
    slots.push({ time: slot.time, isAvailable: !hasStarted && !isBooked });
  }

  return { date, isWorkingDay: true, hours, slots };
};
