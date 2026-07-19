import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

interface ManifestEntry {
  id: string
  title: string
  relativePath: string
  licenseName: string
  licenseUrl: string
  learningSupport?: {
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
    reviewStatus: 'pending' | 'approved'
  }
}

function sha256(content: Buffer): string {
  return createHash('sha256').update(content).digest('hex')
}

const root = process.cwd()
const manifestPath = path.join(root, 'public/materials/manifest.json')
const manifest = JSON.parse(
  await readFile(manifestPath, 'utf8'),
) as ManifestEntry[]

for (const entry of manifest) {
  const slug = path.basename(entry.relativePath, '.txt')
  const relativePath = `support/zh-CN/${slug}.json`
  const content = await readFile(
    path.join(root, 'public/materials', relativePath),
  )
  const supportSha256 = sha256(content)
  const existingReviewers = entry.learningSupport?.reviewedBy ?? []
  const reviewIsCurrent =
    entry.learningSupport?.sha256 === supportSha256 &&
    entry.learningSupport.reviewStatus === 'approved'
  entry.learningSupport = {
    language: 'zh-CN',
    relativePath,
    sha256: supportSha256,
    vocabularyBaselineId: 'cn-primary-grade-6-approx-v1',
    licenseName: entry.licenseName,
    licenseUrl: entry.licenseUrl,
    attribution:
      `Chinese translation and vocabulary notes for "${entry.title}" ` +
      'generated offline by Key Trail contributors; derivative of the ' +
      'attributed source.',
    generatedBy: 'offline-agent',
    generatedAt: '2026-07-19',
    reviewedBy: reviewIsCurrent ? existingReviewers : [],
    reviewStatus: reviewIsCurrent ? 'approved' : 'pending',
  }
}

await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
