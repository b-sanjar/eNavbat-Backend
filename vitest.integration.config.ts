import { defineConfig } from 'vitest/config';

/** Runs the API against a real (in-memory) MongoDB: `yarn test:integration`. */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['integration/**/*.int.test.ts'],
    globalSetup: ['integration/globalSetup.ts'],
    setupFiles: ['integration/setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 120_000,
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'test_jwt_secret',
      JWT_REFRESH_SECRET: 'test_jwt_refresh_secret',
    },
  },
});
