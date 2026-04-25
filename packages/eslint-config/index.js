/** @type {import("eslint").Linter.Config} */
module.exports = {
  parser: '@typescript-eslint/parser',
  plugins: ['@typescript-eslint', 'import'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:@typescript-eslint/recommended-requiring-type-checking',
  ],
  rules: {
    // Enforce explicit return types on functions at module boundaries
    '@typescript-eslint/explicit-module-boundary-types': 'warn',

    // Disallow any usage — prefer unknown or explicit types
    '@typescript-eslint/no-explicit-any': 'error',

    // Non-null assertions are almost always a mistake
    '@typescript-eslint/no-non-null-assertion': 'warn',

    // Unused variables are dead code
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],

    // Require await in async functions — prevents accidental sync behavior
    '@typescript-eslint/require-await': 'error',

    // Force consistent import ordering
    'import/order': [
      'warn',
      {
        groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
        'newlines-between': 'always',
      },
    ],

    // No var — use const/let
    'no-var': 'error',

    // Prefer const
    'prefer-const': 'error',

    // No console.log in production code — use a structured logger
    'no-console': 'warn',
  },
  ignorePatterns: ['dist/', 'node_modules/', '*.js', '*.cjs', '*.mjs'],
};
