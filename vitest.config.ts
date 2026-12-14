import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'test_jwt_secret',
      JWT_REFRESH_SECRET: 'test_jwt_refresh_secret',
    },
  },
});
