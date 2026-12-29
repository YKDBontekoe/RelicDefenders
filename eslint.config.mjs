import { defineConfig, globalIgnores } from 'eslint/config';
import js from '@eslint/js';
import globals from 'globals';
import hooks from 'eslint-plugin-react-hooks';
import { limits, processor } from './scripts/quality/budgets.mjs';
import { catalogIds } from './scripts/quality/catalog-ids.mjs';
import typed from './scripts/quality/lint.mjs';

export default defineConfig(
  globalIgnores([
    '**/dist/**',
    '**/node_modules/**',
    '**/coverage/**',
    '.data/**',
    '.artifacts/**',
    'playwright-report/**',
    'test-results/**',
    'docs/design/**',
  ]),
  {
    linterOptions: { reportUnusedDisableDirectives: 'error', reportUnusedInlineConfigs: 'error' },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['**/*.{ts,tsx,mts,cts}'],
    extends: [js.configs.recommended, typed],
  },
  {
    files: ['{apps,packages}/**/*.{ts,tsx}'],
    processor,
    plugins: { relic: { rules: { 'catalog-ids': catalogIds } } },
    rules: { ...limits, 'relic/catalog-ids': 'error' },
  },
  {
    files: ['apps/client/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': hooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
);
