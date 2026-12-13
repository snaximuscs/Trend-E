// Only these two processes belong to Trend Shop. Never `pm2 kill` or `pm2 delete all` on a shared server.
const cwd = process.env.APP_DIR || require('node:path').resolve(__dirname, '../..')
const shared = { cwd, instances: 1, autorestart: true, max_memory_restart: '600M', time: true, env: { NODE_ENV: 'production', TZ: 'Asia/Ulaanbaatar' } }

module.exports = {
  apps: [
    { ...shared, name: 'trend-e-shop', script: 'node_modules/next/dist/bin/next', args: `start -H 127.0.0.1 -p ${process.env.PORT || 3000}` },
    { ...shared, name: 'trend-e-shop-worker', script: 'node_modules/tsx/dist/cli.mjs', args: '--env-file-if-exists=.env src/workers/index.ts' },
  ],
}
