import { defineProject } from 'vitest/config';

// Resolve workspace packages to their TypeScript source (see "@kosgames/source" exports).
const conditions = ['@kosgames/source', 'module', 'node', 'development|production'];

export default defineProject({
  resolve: { conditions },
  ssr: { resolve: { conditions } },
  test: {
    name: 'server',
    include: ['test/**/*.test.ts'],
    environment: 'node',
    globalSetup: ['test/global-setup.ts'],
    hookTimeout: 120_000,
    testTimeout: 30_000,
  },
});
