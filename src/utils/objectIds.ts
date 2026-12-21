const OBJECT_ID = /^[a-f\d]{24}$/i;

/**
 * Keeps only values that can be MongoDB ids, without duplicates. Some stored
 * references are plain words, such as the `unassigned` department or the
 * built-in `system-admin` account, and an `_id` query with them fails.
 */
export const objectIdsOnly = (values: Array<string | undefined | null>): string[] =>
  Array.from(new Set(values.filter((value): value is string => typeof value === 'string' && OBJECT_ID.test(value))));
