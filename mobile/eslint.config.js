// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'coverage/*', '.expo/*'],
  },
  {
    rules: {
      // McCabe hedefi (NFR-06): fonksiyon başına karmaşıklık en fazla 10.
      complexity: ['error', { max: 10 }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
]);
