import { describe, expect, it } from 'vitest';
import { objectIdsOnly } from '../src/utils/objectIds';

describe('objectIdsOnly', () => {
  it('drops words that are not ids, empty values and duplicates', () => {
    const id = '64b7f0c2a1b2c3d4e5f60718';
    expect(objectIdsOnly([id, 'unassigned', 'system-admin', undefined, null, '', id])).toEqual([id]);
  });
});
