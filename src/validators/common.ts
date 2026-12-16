import { z } from 'zod';

/** A real calendar day written as YYYY-MM-DD. */
export const isoDate = z.string().superRefine((value, ctx) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'must be a date in YYYY-MM-DD format' });
    return;
  }
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'must be a real calendar date' });
  }
});

/** A time of day written as HH:mm (24-hour clock). */
export const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'must be a time in HH:mm format');

/** A MongoDB document id. */
export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'must be a valid id');

/** Whole number from a query string, e.g. "?page=2". */
export const queryInt = (min: number, max: number, fallback: number) =>
  z.coerce
    .number({ invalid_type_error: 'must be a number' })
    .int('must be a whole number')
    .min(min, `must be at least ${min}`)
    .max(max, `must be at most ${max}`)
    .default(fallback);

export const MAX_PAGE_SIZE = 100;
