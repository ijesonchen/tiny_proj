import { createHash, webcrypto } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const PRACTICE_TEXT = 'Hello, world.'
const SUPPORT = {
  schemaVersion: 1,
  materialId: 'children-example',
  sourcePracticeSha256: 'practice-hash',
  sourceLanguage: 'en',
  supportLanguage: 'zh-CN',
  vocabularyBaselineId: 'cn-primary-grade-6-approx-v1',
  generation: {
    method: 'offline-agent',
    generatedAt: '2026-07-19',
  },
  segments: [
    {
      id: 's1',
      en: PRACTICE_TEXT,
      zh: '你好，世界。',
      vocabulary: [],
    },
  ],
}
const SUPPORT_BODY = JSON.stringify(SUPPORT)
const SUPPORT_SHA256 = createHash('sha256')
  .update(SUPPORT_BODY)
  .digest('hex')

function manifest(supportSha256: string) {
  return [
    {
      id: 'children-example',
      title: 'Example',
      difficulty: 'starter',
      attribution: 'Example attribution',
      sourceUrl: 'https://example.com',
      licenseName: 'CC-BY-4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
      practiceSha256: 'practice-hash',
      retrievedAt: '2026-07-19',
      relativePath: 'children/open-readers/example.txt',
      contentWarnings: [],
      reviewStatus: 'approved',
      learningSupport: {
        language: 'zh-CN',
        relativePath: 'support/zh-CN/example.json',
        sha256: supportSha256,
        vocabularyBaselineId: 'cn-primary-grade-6-approx-v1',
        licenseName: 'CC-BY-4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
        attribution: 'Example translation attribution',
        generatedBy: 'offline-agent',
        generatedAt: '2026-07-19',
        reviewedBy: ['reviewer-a', 'reviewer-b'],
        reviewStatus: 'approved',
      },
    },
  ]
}

function installFetch(supportSha256: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request) => {
      const url = String(input)
      if (url.endsWith('/materials/manifest.json')) {
        return new Response(JSON.stringify(manifest(supportSha256)), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      if (url.endsWith('/materials/support/zh-CN/example.json')) {
        return new Response(SUPPORT_BODY, { status: 200 })
      }
      if (url.endsWith('/materials/children/open-readers/example.txt')) {
        return new Response(PRACTICE_TEXT, { status: 200 })
      }
      return new Response('', { status: 404 })
    }),
  )
}

describe('loadBuiltinMaterials learning support integrity', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubGlobal('crypto', webcrypto)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads approved learning support when its SHA-256 matches', async () => {
    installFetch(SUPPORT_SHA256)
    const { loadBuiltinMaterials } = await import('./builtinMaterials')

    const materials = await loadBuiltinMaterials()

    expect(materials[0]?.learningSupport?.materialId).toBe('children-example')
  })

  it('fails closed when the learning support bytes do not match the manifest', async () => {
    installFetch('0'.repeat(64))
    const { loadBuiltinMaterials } = await import('./builtinMaterials')

    const materials = await loadBuiltinMaterials()

    expect(materials[0]?.normalizedText).toBe(PRACTICE_TEXT)
    expect(materials[0]?.learningSupport).toBeUndefined()
  })
})
