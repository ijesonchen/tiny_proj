import type { Material } from '../domain/types'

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
}

let builtinsPromise: Promise<Material[]> | null = null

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
              const response = await fetch(`/materials/${entry.relativePath}`)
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
