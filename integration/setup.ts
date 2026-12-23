import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, inject } from 'vitest';
import { resetRateLimits } from '../src/middleware/rateLimit';

// Each test file gets its own database, so files can run side by side.
beforeAll(async () => {
  const dbName = `enavbat_${process.env.VITEST_POOL_ID ?? '0'}_${Date.now()}`;
  await mongoose.connect(inject('mongoUri'), { dbName });
  await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));
});

beforeEach(async () => {
  // Tests sign up many accounts from one address; start each with fresh limits.
  resetRateLimits();
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
