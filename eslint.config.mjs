import next from 'eslint-config-next/core-web-vitals'
import ts from 'eslint-config-next/typescript'

const config = [
  ...next,
  ...ts,
  { ignores: ['.next/**', '.tmp/**', 'next-env.d.ts'] },
  {
    rules: {
      '@next/next/no-img-element': 'off', // uploads are already resized WebP
      '@next/next/no-html-link-for-pages': 'off', // <a> to /api/... exports are file downloads, not pages
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { varsIgnorePattern: '^_', argsIgnorePattern: '^_' }],
      'react-hooks/set-state-in-effect': 'off', // localStorage is read after mount to avoid hydration mismatches
      'react-hooks/purity': 'off', // async server components read the clock; the toast key is intentionally fresh
    },
  },
]
export default config
