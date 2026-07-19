import { isLearningSupport } from '../domain/learningSupport'
import type { LearningSupport, Material } from '../domain/types'

interface ManifestLearningSupport {
  language: 'zh-CN'
  relativePath: string
  sha256: string
  vocabularyBaselineId: string
  licenseName: string
  licenseUrl: string
  attribution: string
  generatedBy: 'offline-agent'
  generatedAt: string
  reviewedBy: string[]
  reviewStatus: 'approved'
}

interface ManifestEntry {
  id: string
  title: string
  difficulty: 'starter' | 'intermediate' | 'challenge'
  attribution: string
  sourceUrl: string
  licenseName: string
  licenseUrl: string
  practiceSha256: string
  retrievedAt: string
  relativePath: string
  contentWarnings: string[]
  reviewStatus: 'approved'
  learningSupport?: ManifestLearningSupport
}

let builtinsPromise: Promise<Material[]> | null = null

async function matchesSha256(
  content: ArrayBuffer,
  expected: string,
): Promise<boolean> {
  const subtle = globalThis.crypto?.subtle
  if (subtle === undefined) {
    return false
  }
  const digest = await subtle.digest('SHA-256', content)
  const actual = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
  return actual === expected
}

async function loadLearningSupport(
  entry: ManifestEntry,
): Promise<LearningSupport | undefined> {
  if (
    entry.learningSupport === undefined ||
    entry.learningSupport.reviewStatus !== 'approved'
  ) {
    return undefined
  }
  try {
    const response = await fetch(
      `/materials/${entry.learningSupport.relativePath}`,
    )
    if (!response.ok) {
      return undefined
    }
    const content = await response.arrayBuffer()
    if (!(await matchesSha256(content, entry.learningSupport.sha256))) {
      return undefined
    }
    const value: unknown = JSON.parse(new TextDecoder().decode(content))
    return isLearningSupport(value) &&
      value.materialId === entry.id &&
      value.sourcePracticeSha256 === entry.practiceSha256
      ? value
      : undefined
  } catch {
    return undefined
  }
}

export function loadBuiltinMaterials(): Promise<Material[]> {
  if (builtinsPromise === null) {
    builtinsPromise = fetch('/materials/manifest.json')
      .then(async (response) => {
        if (!response.ok) {
          throw new Error('Built-in material manifest could not be loaded.')
        }
        return (await response.json()) as ManifestEntry[]
      })
      .then(async (manifest) =>
        Promise.all(
          manifest
            .filter((entry) => entry.reviewStatus === 'approved')
            .map(async (entry): Promise<Material> => {
              const [response, learningSupport] = await Promise.all([
                fetch(`/materials/${entry.relativePath}`),
                loadLearningSupport(entry),
              ])
              if (!response.ok) {
                throw new Error(`Built-in material ${entry.id} is missing.`)
              }
              return {
                id: entry.id,
                origin: 'builtin',
                relativePath: entry.relativePath,
                title: entry.title,
                normalizedText: await response.text(),
                contentHash: entry.practiceSha256,
                importedAt: entry.retrievedAt,
                difficulty: entry.difficulty,
                attribution: entry.attribution,
                sourceUrl: entry.sourceUrl,
                licenseName: entry.licenseName,
                licenseUrl: entry.licenseUrl,
                contentWarnings: entry.contentWarnings,
                learningSupport,
              }
            }),
        ),
      )
      .catch((reason) => {
        builtinsPromise = null
        throw reason
      })
  }
  return builtinsPromise
}
