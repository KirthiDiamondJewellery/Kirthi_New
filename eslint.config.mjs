import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

const eslintConfig = [
  { ignores: ['.next/', '.claude/', 'node_modules/', 'src/payload-types.ts', 'src/payload-generated-schema.ts', 'src/migrations/', 'src/app/(payload)/', 'prototypes/', 'docs/', 'media/', 'verify-report/', 'next-env.d.ts'] },
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // The consultation links are plain anchors on purpose: they work without JavaScript, and with it they open the enquiry sheet instead of leaving the page.
      '@next/next/no-html-link-for-pages': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^(_|ignore)' }],
    },
  },
  {
    // What the server does after saving, such as making the pages anew, has to be waited for: the host stops a function as soon as it has answered, and no run on one machine would show it. Whoever means it writes `void`.
    files: ['src/**/*.ts'],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: { '@typescript-eslint/no-floating-promises': 'error' },
  },
]

export default eslintConfig
