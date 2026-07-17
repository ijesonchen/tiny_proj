import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('.', import.meta.url))

function readGit(args: string[]): string {
  try {
    return execFileSync('git', args, {
      cwd: projectRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return ''
  }
}

function readPackageVersion(): string {
  const packageJson = JSON.parse(
    readFileSync(resolve(projectRoot, 'package.json'), 'utf8'),
  ) as { version?: string }
  return packageJson.version ?? '0.0.0'
}

function getBuildInfo() {
  const commit = readGit(['rev-parse', 'HEAD'])
  return {
    version: readPackageVersion(),
    commit,
    commitShort: readGit(['rev-parse', '--short=7', 'HEAD']),
    commitTime: readGit(['log', '-1', '--format=%cI']),
    buildTime: new Date().toISOString(),
  }
}

export default defineConfig({
  define: {
    __KEY_TRAIL_BUILD_INFO__: JSON.stringify(getBuildInfo()),
  },
  build: {
    sourcemap: false,
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Key Trail - Keyboard Practice',
        short_name: 'Key Trail',
        description: 'A calm, local-first touch typing guide for young learners.',
        theme_color: '#17324d',
        background_color: '#fff8e7',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: 'favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        cacheId: 'key-trail',
        globPatterns: ['**/*.{js,css,html,svg,json,txt,woff2}'],
        navigateFallback: 'index.html',
      },
    }),
  ],
})
