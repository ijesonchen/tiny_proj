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
        practiceLowercase: true,
        practiceUppercase: true,
        practiceNumbers: true,
        practiceSymbols: true,
        practiceWhitespace: false,
      },
    )

    expect(document.source).toBe('Hello, world.\n\nA second line!')
    expect(document.target).toBe('Hello,world.Asecondline!')
    expect(document.target).not.toMatch(/[\u3400-\u9fff]/)
    expect(findCurrentLearningSegment(document.ranges, 0)?.id).toBe('s1')
    expect(findCurrentLearningSegment(document.ranges, 15)?.id).toBe('s2')
  })

  it('keeps source segment ranges aligned when punctuation is not practiced', () => {
    const document = buildPracticeDocument(
      'Hello, world.\n\nA second line!',
      SUPPORT,
      {
        practiceLowercase: true,
        practiceUppercase: true,
        practiceNumbers: true,
        practiceSymbols: false,
        practiceWhitespace: false,
      },
    )

    expect(document.target).toBe('HelloworldAsecondline')
    expect(findCurrentLearningSegment(document.ranges, 15)?.id).toBe('s2')
    expect(document.targetSourceIndices[10]).toBe(15)
  })
})
