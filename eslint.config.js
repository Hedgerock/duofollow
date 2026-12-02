import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import tseslint from 'typescript-eslint';

export default [
  {
    ignores: [
      '**/dist/**',
      '**/dist-performance/**',
      '**/dist-firefox/**',
      'web-ext-artifacts/**',
      'firefox-test-results/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['extension/scripts/**/*.mjs'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly' } },
  },
  {
    files: ['**/*.{js,mjs,ts,tsx}'],
    plugins: { 'simple-import-sort': simpleImportSort },
    rules: {
      'simple-import-sort/imports': [
        'error',
        {
          // The sorter prefixes side-effect imports and suffixes type imports with a NUL.
          groups: [
            ['^node:[^\\u0000]+$'],
            ['^(?!node:|@duofollow/)[^\\u0000]+$'],
            ['^@duofollow/[^\\u0000]+$'],
            ['^[^\\u0000]+\\u0000$'],
            ['^\\u0000'],
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ImportExpression[source.value=/^\\.{1,2}(\\/|$)/]',
          message: 'Use @duofollow/ for local dynamic imports.',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { regex: '^\\.{1,2}(/|$)', message: 'Use @duofollow/ for local imports.' },
            {
              regex: '^@duofollow/.*\\.[cm]?[jt]sx?$',
              message: 'Omit the source extension from a @duofollow/ module import.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { fixStyle: 'separate-type-imports', disallowTypeAnnotations: false },
      ],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  // Vite bundles its config before the @duofollow resolver exists. Limit bootstrap imports
  // to these exact extensionless paths; application and test imports retain the alias policy.
  ...[
    ['vite.config.ts', '^\\./scripts/performance-instrumentation$'],
    ['scripts/performance-instrumentation.ts', '^\\./performance-identity$'],
  ].map(([file, allowed]) => ({
    files: [file],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: `(?!(?:${allowed}))^\\.{1,2}(/|$)`,
              message: 'Only the explicit Vite bootstrap import can be relative.',
            },
            {
              regex: '^@duofollow/.*\\.[cm]?[jt]sx?$',
              message: 'Omit the source extension from a @duofollow/ module import.',
            },
          ],
        },
      ],
    },
  })),
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
  prettierConfig,
];
