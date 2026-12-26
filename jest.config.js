/** @type {import('jest').Config} */
export default {
  testMatch: ['**/*.spec.{ts,tsx}'],
  setupFiles: ['<rootDir>/src/__tests__/setup.js'],
  moduleNameMapper: {
    '^@src/(.*)$': ['<rootDir>/src/$1'],
    '^@assets/(.*)$': ['<rootDir>/src/assets/$1'],
    '^react$': 'preact/compat',
    '^react-dom$': 'preact/compat',
    '\\.(css|less|scss)$': '<rootDir>/src/__tests__/styleMock.js',
    '\\.svg(\\?react)?$': '<rootDir>/src/__tests__/svgMock.js',
  },
  transform: {
    '\\.[jt]sx?$': './babel-jest.js',
  },
  testEnvironment: 'jsdom',
  extensionsToTreatAsEsm: ['.ts', '.tsx'],
  testEnvironmentOptions: {
    customExportConditions: ['node', 'node-addons'],
  },
};
