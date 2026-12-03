import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Hosted CI runners are several times slower than a dev machine on the fluid tests.
    testTimeout: 30000,
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    exclude: ['**/node_modules/**', '.claude/**'],
  },
});
