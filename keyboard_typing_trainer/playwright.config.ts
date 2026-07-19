import { defineConfig, devices } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'

const runtimeDirectory = path.join(process.cwd(), '.runtime')
const testPort = process.env.KEY_TRAIL_TEST_PORT ?? '5173'
mkdirSync(runtimeDirectory, { recursive: true, mode: 0o700 })

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${testPort}`,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${testPort}`,
    url: `http://127.0.0.1:${testPort}`,
    reuseExistingServer: true,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: {
        ...devices['Desktop Firefox'],
        launchOptions: {
          env: {
            HOME: homedir(),
            XDG_RUNTIME_DIR: runtimeDirectory,
          },
        },
      },
    },
  ],
})
