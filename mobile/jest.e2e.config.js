/**
 * Tests de bout en bout du client mobile contre un vrai backend (Nest ou site
 * Next) : `npm run test:e2e` (voir docs/mobile.md). Le backend doit tourner.
 */
// Le preset Babel d'Expo est une dépendance d'expo : résolu depuis son dossier.
const babelPresetExpo = require.resolve('babel-preset-expo', { paths: [require.resolve('expo/package.json')] });

module.exports = {
  testEnvironment: 'node',
  rootDir: __dirname,
  testMatch: ['<rootDir>/__tests__/e2e/**/*.e2e.test.ts'],
  setupFiles: ['<rootDir>/__tests__/e2e/setup.js'],
  transform: { '^.+\\.[jt]sx?$': ['babel-jest', { presets: [babelPresetExpo] }] },
  testTimeout: 240000,
};
