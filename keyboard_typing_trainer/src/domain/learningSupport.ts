import type {
  LearningSegment,
  LearningSupport,
  PracticeConfig,
} from './types'
import { buildPracticeTarget } from './text'

export interface PracticeSegmentRange {
  start: number
  end: number
  segment: LearningSegment
}

export interface PracticeDocument {
  target: string
  ranges: PracticeSegmentRange[]
}

type TextConfig = Pick<
  PracticeConfig,
  'caseSensitive' | 'skipNonLetters' | 'skipPunctuation'
>

export function buildPracticeDocument(
  content: string,
  support: LearningSupport | undefined,
  config: TextConfig,
): PracticeDocument {
  if (support === undefined) {
    return {
      target: buildPracticeTarget(content, config),
      ranges: [],
    }
  }

  const targetParts: string[] = []
  const ranges: PracticeSegmentRange[] = []
  let cursor = 0

  for (const segment of support.segments) {
    const segmentTarget = buildPracticeTarget(segment.en, config)
    if (!segmentTarget) {
      continue
    }
    if (targetParts.length > 0) {
      targetParts.push(' ')
      cursor += 1
    }
    const start = cursor
    targetParts.push(segmentTarget)
    cursor += segmentTarget.length
    ranges.push({ start, end: cursor, segment })
  }

  const target = targetParts.join('')
  const fallbackTarget = buildPracticeTarget(content, config)
  return target === fallbackTarget
    ? { target, ranges }
    : { target: fallbackTarget, ranges: [] }
}

export function findCurrentLearningSegment(
  ranges: PracticeSegmentRange[],
  cursor: number,
): LearningSegment | undefined {
  return ranges.find((range, index) => {
    const nextStart = ranges[index + 1]?.start ?? range.end
    return cursor >= range.start && cursor < nextStart
  })?.segment
}

export function isLearningSupport(value: unknown): value is LearningSupport {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const candidate = value as Partial<LearningSupport>
  return (
    candidate.schemaVersion === 1 &&
    typeof candidate.materialId === 'string' &&
    typeof candidate.sourcePracticeSha256 === 'string' &&
    candidate.sourceLanguage === 'en' &&
    candidate.supportLanguage === 'zh-CN' &&
    typeof candidate.vocabularyBaselineId === 'string' &&
    Array.isArray(candidate.segments) &&
    candidate.segments.every(
      (segment) =>
        typeof segment.id === 'string' &&
        typeof segment.en === 'string' &&
        typeof segment.zh === 'string' &&
        Array.isArray(segment.vocabulary),
    )
  )
}
