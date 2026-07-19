import type {
  LearningSegment,
  LearningSupport,
  PracticeConfig,
} from './types'
import {
  buildPracticeTextDocument,
  normalizeAsciiText,
} from './text'

export interface PracticeSegmentRange {
  start: number
  end: number
  segment: LearningSegment
}

export interface PracticeDocument {
  source: string
  target: string
  targetSourceIndices: number[]
  ranges: PracticeSegmentRange[]
}

type TextConfig = Pick<
  PracticeConfig,
  | 'practiceLowercase'
  | 'practiceUppercase'
  | 'practiceNumbers'
  | 'practiceSymbols'
  | 'practiceWhitespace'
>

export function buildPracticeDocument(
  content: string,
  support: LearningSupport | undefined,
  config: TextConfig,
): PracticeDocument {
  const document = buildPracticeTextDocument(content, config)
  const ranges: PracticeSegmentRange[] = []
  if (support === undefined) {
    return { ...document, ranges }
  }

  let searchStart = 0
  for (const segment of support.segments) {
    const segmentSource = normalizeAsciiText(segment.en).text
    const start = document.source.indexOf(segmentSource, searchStart)
    if (start < 0) {
      return { ...document, ranges: [] }
    }
    const end = start + segmentSource.length
    ranges.push({ start, end, segment })
    searchStart = end
  }

  const reconstructed = support.segments
    .map((segment) => normalizeAsciiText(segment.en).text)
    .join(' ')
    .replace(/\s+/g, ' ')
  const sourceForComparison = document.source.replace(/\s+/g, ' ')
  return reconstructed === sourceForComparison
    ? { ...document, ranges }
    : { ...document, ranges: [] }
}

export function findCurrentLearningSegment(
  ranges: PracticeSegmentRange[],
  sourceCursor: number,
): LearningSegment | undefined {
  return ranges.find((range, index) => {
    const nextStart = ranges[index + 1]?.start ?? range.end
    return sourceCursor >= range.start && sourceCursor < nextStart
  })?.segment
}

export function getSourceCursor(
  document: Pick<PracticeDocument, 'source' | 'targetSourceIndices'>,
  targetCursor: number,
): number {
  return document.targetSourceIndices[targetCursor] ?? document.source.length
}

export function findTargetCursorAtSourceOffset(
  document: Pick<PracticeDocument, 'target' | 'targetSourceIndices'>,
  sourceOffset: number,
): number {
  if (document.target.length === 0) {
    return 0
  }
  let lower = 0
  let upper = document.targetSourceIndices.length
  while (lower < upper) {
    const middle = Math.floor((lower + upper) / 2)
    if (document.targetSourceIndices[middle] < sourceOffset) {
      lower = middle + 1
    } else {
      upper = middle
    }
  }
  return lower < document.target.length
    ? lower
    : document.target.length - 1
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
