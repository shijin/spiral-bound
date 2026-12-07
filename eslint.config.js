import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
    {
    // core holds the screenplay rules, file format and pagination. Keeping it
    // free of React, browser storage and outer folders means it can be tested
    // on its own and reused by the PDF export and the layout worker.
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['react', 'react-dom', 'react/*', 'react-dom/*'], message: 'core must not depend on React.' },
          { group: ['dexie', 'dexie-*'], message: 'core must not touch browser storage. Use platform/storage instead.' },
          { group: ['**/platform/**', '**/editor/**', '**/features/**', '**/ui/**', '**/app/**', '**/workers/**'], message: 'core must not import from outer folders.' },
        ],
      }],
    },
  },
])
