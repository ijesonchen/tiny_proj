import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

interface ManifestEntry {
  id: string
  title: string
  audience: 'children' | 'advanced'
  difficulty: 'starter' | 'intermediate' | 'challenge'
  authors: string[]
  translators?: string[]
  illustrators?: string[]
  attribution: string
  licenseName: string
  licenseUrl: string
  sourceUrl: string
  sourceSnapshotUrl: string
  licenseEvidenceUrl: string
  originalSha256: string
  practiceSha256: string
  adaptationNotes: string[]
  wordCount: number
  contentWarnings: string[]
  reviewedAt: string
  reviewedBy: string[]
  reviewStatus: string
  relativePath: string
  sourceSnapshotPath: string
  learningSupport: {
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
    reviewStatus: string
  }
}

interface LearningSupportFile {
  schemaVersion: number
  materialId: string
  sourcePracticeSha256: string
  sourceLanguage: string
  supportLanguage: string
  vocabularyBaselineId: string
  generation: {
    method: string
    generatedAt: string
  }
  segments: Array<{
    id: string
    en: string
    zh: string
    vocabulary: Array<{
      term: string
      lemma: string
      partOfSpeech: string
      meaningZh: string
      selectionReason: string
    }>
  }>
}

interface VocabularyBaseline {
  id: string
  sourceUrl: string
  words: string[]
}

const ACCEPTED_LICENSES = new Map([
  ['CC0-1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
  ['CC-BY-3.0', 'https://creativecommons.org/licenses/by/3.0/'],
  ['CC-BY-4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ['CC-BY-SA-4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'],
  ['Public-Domain', 'https://creativecommons.org/publicdomain/mark/1.0/'],
])
const GLOBAL_ASP_COMMIT = 'b5c3d5b2266ad936e5f20fa878e839b32b02b4ba'
const DIFFICULTY_RANGES = {
  starter: { minimum: 50, maximum: 100 },
  intermediate: { minimum: 100, maximum: 200 },
  challenge: { minimum: 200, maximum: 350 },
} as const

function sha256(content: Buffer): string {
  return createHash('sha256').update(content).digest('hex')
}

function countWords(content: string): number {
  return content.trim().split(/\s+/).filter(Boolean).length
}

async function listTextFiles(directory: string, prefix = ''): Promise<string[]> {
  const files: string[] = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      files.push(
        ...(await listTextFiles(path.join(directory, entry.name), relativePath)),
      )
    } else if (entry.name.endsWith('.txt')) {
      files.push(relativePath)
    }
  }
  return files
}

async function listJsonFiles(directory: string, prefix = ''): Promise<string[]> {
  const files: string[] = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      files.push(
        ...(await listJsonFiles(path.join(directory, entry.name), relativePath)),
      )
    } else if (entry.name.endsWith('.json')) {
      files.push(relativePath)
    }
  }
  return files
}

function normalizeWhitespace(content: string): string {
  return content.replace(/\s+/g, ' ').trim()
}

async function validate() {
  const root = process.cwd()
  const materialsRoot = path.join(root, 'public/materials')
  const manifestPath = path.join(materialsRoot, 'manifest.json')
  const manifest = JSON.parse(
    await readFile(manifestPath, 'utf8'),
  ) as ManifestEntry[]
  const licenseEvidence = await readFile(
    path.join(materialsRoot, 'source/LICENSE_EVIDENCE.md'),
    'utf8',
  )
  const vocabularyBaseline = JSON.parse(
    await readFile(
      path.join(
        materialsRoot,
        'source/vocabulary/cn-primary-grade-6-approx-v1.json',
      ),
      'utf8',
    ),
  ) as VocabularyBaseline
  const knownVocabulary = new Set(
    vocabularyBaseline.words.map((word) => word.toLocaleLowerCase('en-US')),
  )
  const ids = new Set<string>()
  const practicePaths = new Set<string>()
  const sourcePaths = new Set<string>()
  const supportPaths = new Set<string>()
  const storyIds = new Set<string>()
  const errors: string[] = []

  if (
    vocabularyBaseline.id !== 'cn-primary-grade-6-approx-v1' ||
    !vocabularyBaseline.sourceUrl.startsWith('http') ||
    knownVocabulary.size < 500 ||
    knownVocabulary.size !== vocabularyBaseline.words.length ||
    !knownVocabulary.has('baby') ||
    !knownVocabulary.has('cut')
  ) {
    errors.push('vocabulary baseline metadata or word list is invalid')
  }

  for (const entry of manifest) {
    const prefix = `${entry.id}:`
    if (ids.has(entry.id)) {
      errors.push(`${prefix} duplicate id`)
    }
    ids.add(entry.id)
    if (practicePaths.has(entry.relativePath)) {
      errors.push(`${prefix} duplicate practice path`)
    }
    practicePaths.add(entry.relativePath)
    if (sourcePaths.has(entry.sourceSnapshotPath)) {
      errors.push(`${prefix} duplicate source path`)
    }
    sourcePaths.add(entry.sourceSnapshotPath)
    if (supportPaths.has(entry.learningSupport.relativePath)) {
      errors.push(`${prefix} duplicate learning support path`)
    }
    supportPaths.add(entry.learningSupport.relativePath)

    if (!entry.title || !entry.sourceUrl || !entry.licenseUrl) {
      errors.push(`${prefix} missing title, source, or license URL`)
    }
    if (
      entry.audience !== 'children' &&
      entry.audience !== 'advanced'
    ) {
      errors.push(`${prefix} invalid audience`)
    }
    if (!['starter', 'intermediate', 'challenge'].includes(entry.difficulty)) {
      errors.push(`${prefix} invalid difficulty`)
    }
    if (
      entry.authors.length === 0 ||
      !entry.attribution ||
      entry.adaptationNotes.length === 0 ||
      entry.contentWarnings.length === 0
    ) {
      errors.push(`${prefix} attribution, adaptation, or review metadata missing`)
    }
    if (
      !entry.sourceUrl.startsWith('https://') ||
      !entry.sourceSnapshotUrl.startsWith('https://') ||
      !entry.licenseEvidenceUrl.startsWith('https://') ||
      /\/(main|master)\//.test(entry.sourceSnapshotUrl)
    ) {
      errors.push(`${prefix} sources and evidence must be HTTPS and commit-pinned`)
    }
    const storyMatch = entry.sourceSnapshotUrl.match(
      new RegExp(`/global-asp/asp-source/${GLOBAL_ASP_COMMIT}/en/(\\d{4})_`),
    )
    const evidenceCommitPath =
      `/global-asp/asp-source/blob/${GLOBAL_ASP_COMMIT}/en/README.md#L`
    if (
      storyMatch === null ||
      !entry.licenseEvidenceUrl.includes(evidenceCommitPath)
    ) {
      errors.push(`${prefix} source and license evidence must use the approved upstream commit`)
    } else {
      const storyId = storyMatch[1]
      if (storyIds.has(storyId)) {
        errors.push(`${prefix} duplicate upstream story id ${storyId}`)
      }
      storyIds.add(storyId)
      const evidenceLine = licenseEvidence
        .split(/\r?\n/)
        .find((line) => line.startsWith(`${storyId} |`))
      if (
        evidenceLine === undefined ||
        !evidenceLine.includes(entry.licenseUrl)
      ) {
        errors.push(`${prefix} local upstream license evidence does not match`)
      }
    }
    const approvedLicenseUrl = ACCEPTED_LICENSES.get(entry.licenseName)
    if (approvedLicenseUrl === undefined) {
      errors.push(`${prefix} unapproved license ${entry.licenseName}`)
    } else if (entry.licenseUrl !== approvedLicenseUrl) {
      errors.push(`${prefix} license name and URL do not match`)
    }
    if (entry.licenseName.startsWith('CC-BY')) {
      const requiredAttributionLabel = entry.licenseName
        .replace('CC-BY-SA-', 'CC BY-SA ')
        .replace('CC-BY-', 'CC BY ')
      if (!entry.attribution.includes(requiredAttributionLabel)) {
        errors.push(`${prefix} CC BY attribution text is incomplete`)
      }
    }
    if (
      entry.reviewStatus !== 'approved' ||
      !entry.reviewedAt ||
      Number.isNaN(Date.parse(entry.reviewedAt)) ||
      entry.reviewedBy.length < 2 ||
      new Set(entry.reviewedBy).size < 2
    ) {
      errors.push(`${prefix} content review is incomplete`)
    }
    if (
      entry.learningSupport.language !== 'zh-CN' ||
      entry.learningSupport.vocabularyBaselineId !== vocabularyBaseline.id ||
      entry.learningSupport.licenseName !== entry.licenseName ||
      entry.learningSupport.licenseUrl !== entry.licenseUrl ||
      entry.learningSupport.generatedBy !== 'offline-agent' ||
      entry.learningSupport.reviewStatus !== 'approved' ||
      entry.learningSupport.reviewedBy.length < 2 ||
      new Set(entry.learningSupport.reviewedBy).size < 2 ||
      !entry.learningSupport.attribution
    ) {
      errors.push(`${prefix} learning support metadata is incomplete`)
    }
    if (
      !entry.learningSupport.relativePath.startsWith('support/zh-CN/') ||
      !entry.learningSupport.relativePath.endsWith('.json')
    ) {
      errors.push(`${prefix} learning support path is invalid`)
    }
    if (
      entry.relativePath === entry.sourceSnapshotPath ||
      !entry.sourceSnapshotPath.startsWith('source/')
    ) {
      errors.push(`${prefix} source and practice paths must be independent`)
    }

    const practicePath = path.join(
      root,
      'public/materials',
      entry.relativePath,
    )
    const sourcePath = path.join(
      root,
      'public/materials',
      entry.sourceSnapshotPath,
    )

    try {
      const supportPath = path.join(
        materialsRoot,
        entry.learningSupport.relativePath,
      )
      const [practiceBuffer, sourceBuffer, supportBuffer] = await Promise.all([
        readFile(practicePath),
        readFile(sourcePath),
        readFile(supportPath),
      ])
      const practiceText = practiceBuffer.toString('utf8')

      if (sha256(practiceBuffer) !== entry.practiceSha256) {
        errors.push(`${prefix} practice SHA-256 mismatch`)
      }
      if (sha256(sourceBuffer) !== entry.originalSha256) {
        errors.push(`${prefix} source SHA-256 mismatch`)
      }
      const hasNonAscii = Array.from(practiceText).some((character) => {
        const code = character.charCodeAt(0)
        return code !== 9 && code !== 10 && code !== 13 && (code < 32 || code > 126)
      })
      if (hasNonAscii) {
        errors.push(`${prefix} practice text contains non-ASCII characters`)
      }
      if (countWords(practiceText) !== entry.wordCount) {
        errors.push(`${prefix} word count mismatch`)
      }
      const range = DIFFICULTY_RANGES[entry.difficulty]
      if (
        entry.wordCount < range.minimum ||
        entry.wordCount > range.maximum
      ) {
        errors.push(
          `${prefix} ${entry.wordCount} words do not fit ${entry.difficulty} range`,
        )
      }
      if (practiceText.trim().length === 0) {
        errors.push(`${prefix} practice text is empty`)
      }
      if (sha256(supportBuffer) !== entry.learningSupport.sha256) {
        errors.push(`${prefix} learning support SHA-256 mismatch`)
      }
      const support = JSON.parse(
        supportBuffer.toString('utf8'),
      ) as LearningSupportFile
      if (
        support.schemaVersion !== 1 ||
        support.materialId !== entry.id ||
        support.sourcePracticeSha256 !== entry.practiceSha256 ||
        support.sourceLanguage !== 'en' ||
        support.supportLanguage !== 'zh-CN' ||
        support.vocabularyBaselineId !== vocabularyBaseline.id ||
        support.generation.method !== 'offline-agent'
      ) {
        errors.push(`${prefix} learning support identity does not match`)
      }
      if (
        normalizeWhitespace(
          support.segments.map((segment) => segment.en).join(' '),
        ) !== normalizeWhitespace(practiceText)
      ) {
        errors.push(`${prefix} learning support does not reconstruct practice text`)
      }
      const segmentIds = new Set<string>()
      for (const segment of support.segments) {
        if (
          !segment.id ||
          segmentIds.has(segment.id) ||
          !segment.en.trim() ||
          !segment.zh.trim() ||
          !/[\u3400-\u9fff]/u.test(segment.zh) ||
          /<[^>]+>/.test(segment.zh)
        ) {
          errors.push(`${prefix} invalid learning segment ${segment.id}`)
        }
        segmentIds.add(segment.id)
        for (const vocabulary of segment.vocabulary) {
          if (
            !vocabulary.term ||
            !vocabulary.lemma ||
            !vocabulary.partOfSpeech ||
            !vocabulary.meaningZh ||
            vocabulary.selectionReason !== 'outside-baseline' ||
            !segment.en
              .toLocaleLowerCase('en-US')
              .includes(vocabulary.term.toLocaleLowerCase('en-US')) ||
            knownVocabulary.has(
              vocabulary.lemma.toLocaleLowerCase('en-US'),
            )
          ) {
            errors.push(
              `${prefix} invalid outside-baseline word ${vocabulary.term}`,
            )
          }
        }
      }
    } catch (reason) {
      errors.push(
        `${prefix} could not read content files: ${
          reason instanceof Error ? reason.message : String(reason)
        }`,
      )
    }
  }

  if (manifest.length === 0) {
    errors.push('manifest has no approved materials')
  }
  const [practiceFiles, sourceFiles, supportFiles] = await Promise.all([
    listTextFiles(path.join(materialsRoot, 'children/open-readers')).then(
      (files) => files.map((file) => `children/open-readers/${file}`),
    ),
    listTextFiles(path.join(materialsRoot, 'source/children/open-readers')).then(
      (files) => files.map((file) => `source/children/open-readers/${file}`),
    ),
    listJsonFiles(path.join(materialsRoot, 'support/zh-CN')).then(
      (files) => files.map((file) => `support/zh-CN/${file}`),
    ),
  ])
  for (const file of practiceFiles) {
    if (!practicePaths.has(file)) {
      errors.push(`unregistered practice text: ${file}`)
    }
  }
  for (const file of sourceFiles) {
    if (!sourcePaths.has(file)) {
      errors.push(`unregistered source text: ${file}`)
    }
  }
  for (const file of supportFiles) {
    if (!supportPaths.has(file)) {
      errors.push(`unregistered learning support: ${file}`)
    }
  }
  for (const file of practicePaths) {
    if (!practiceFiles.includes(file)) {
      errors.push(`manifest references missing practice text: ${file}`)
    }
  }
  for (const file of sourcePaths) {
    if (!sourceFiles.includes(file)) {
      errors.push(`manifest references missing source text: ${file}`)
    }
  }
  for (const file of supportPaths) {
    if (!supportFiles.includes(file)) {
      errors.push(`manifest references missing learning support: ${file}`)
    }
  }
  for (const difficulty of Object.keys(
    DIFFICULTY_RANGES,
  ) as Array<keyof typeof DIFFICULTY_RANGES>) {
    const count = manifest.filter(
      (entry) =>
        entry.audience === 'children' && entry.difficulty === difficulty,
    ).length
    if (count < 4) {
      errors.push(`children need at least four ${difficulty} materials`)
    }
  }
  if (errors.length > 0) {
    throw new Error(`Material validation failed:\n- ${errors.join('\n- ')}`)
  }

  console.log(`Validated ${manifest.length} licensed materials.`)
}

await validate()
