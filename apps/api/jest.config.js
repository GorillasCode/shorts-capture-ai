/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/**/*.test.ts'],
  // Map workspace packages to their TypeScript source so tests don't need a prior build
  moduleNameMapper: {
    '^@shorts-capture/shared$': '<rootDir>/../../packages/shared/src/index.ts',
    '^@shorts-capture/config$': '<rootDir>/../../packages/config/src/index.ts',
  },
  // ts-jest needs to know which tsconfig to use
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.json' }],
  },
  // Silence Fastify's pino output during tests
  setupFiles: ['<rootDir>/src/tests/setup.ts'],
};
