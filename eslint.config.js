import js from '@eslint/js'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'public', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  { files: ['scripts/**'], languageOptions: { globals: { console: 'readonly', fetch: 'readonly', Buffer: 'readonly', URL: 'readonly' } } },
)
