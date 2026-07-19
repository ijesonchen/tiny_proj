import { describe, expect, it } from 'vitest'
import type { LearningSupport } from './types'
import {
  buildPracticeDocument,
  findCurrentLearningSegment,
} from './learningSupport'

const SUPPORT: LearningSupport = {
  schemaVersion: 1,
  materialId: 'example',
  sourcePracticeSha256: 'hash',
  sourceLanguage: 'en',
  supportLanguage: 'zh-CN',
  vocabularyBaselineId: 'baseline',
  generation: {
    method: 'offline-agent',
    generatedAt: '2026-07-19',
  },
  segments: [
    {
      id: 's1',
      en: 'Hello, world.',
      zh: '你好，世界。',
      vocabulary: [],
    },
    {
      id: 's2',
      en: 'A second line!',
      zh: '第二行！',
      vocabulary: [],
    },
  ],
}

describe('buildPracticeDocument', () => {
  it('keeps Chinese support outside the English practice target', () => {
    const document = buildPracticeDocument(
      'Hello, world.\n\nA second line!',
      SUPPORT,
      {
        caseSensitive: false,
        skipNonLetters: false,
        skipPunctuation: false,
      },
    )

    expect(document.target).toBe('Hello, world. A second line!')
    expect(document.target).not.toMatch(/[\u3400-\u9fff]/)
    expect(findCurrentLearningSegment(document.ranges, 0)?.id).toBe('s1')
    expect(findCurrentLearningSegment(document.ranges, 14)?.id).toBe('s2')
  })

  it('keeps segment ranges aligned after punctuation is skipped', () => {
    const document = buildPracticeDocument(
      'Hello, world.\n\nA second line!',
      SUPPORT,
      {
        caseSensitive: false,
        skipNonLetters: false,
        skipPunctuation: true,
      },
    )

    expect(document.target).toBe('Hello world A second line')
    expect(findCurrentLearningSegment(document.ranges, 12)?.id).toBe('s2')
  })
})
