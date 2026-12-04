import { defineConfig } from '@lobehub/oxlint-config';

export default defineConfig(
  { react: true },
  {
    files: ['**/*.{jsx,tsx}'],
    rules: {
      '@eslint-react/no-use-context': 'error',
    },
  },
);
