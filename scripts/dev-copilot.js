import { spawnSync } from 'node:child_process'

// Start the Vercel gateway with the local credentials already in its environment.
const cli = spawnSync(process.execPath, [
  process.env.npm_execpath, 'exec', '--prefer-offline', '--', 'vercel', 'dev', '--listen', '127.0.0.1:3000'
], {
  env: { ...process.env, FREIGHTWISE_COPILOT_DEV: '1' },
  stdio: 'inherit'
})

if (cli.error) console.error('Could not start Vercel Dev.')
process.exitCode = cli.status ?? 1
