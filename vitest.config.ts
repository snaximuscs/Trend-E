import { defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: {
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    env: {
      SESSION_SECRET: 'test-session-secret-0123456789abcdef',
      ENCRYPTION_KEY: 'test-encryption-key-0123456789abcdef',
      UPLOAD_DIRECTORY: './.tmp/uploads/public',
      PRIVATE_UPLOAD_DIRECTORY: './.tmp/uploads/private',
      REDIS_URL: '',
    },
  },
})
