import { describe, expect, it } from 'vitest'
import { generateMarkdownReport } from './report'
import type { SessionRecord } from './types'

const SESSION: SessionRecord = {
  id: 'session-1',
  title: 'Trail | `One`',
  courseId: 'home-row',
  completedAt: '2026-07-17T10:00:00.000Z',
  correctCharacters: 50,
  validAttempts: 52,
  errors: 2,
  activeDurationMs: 60_000,
  wpm: 10,
  cpm: 50,
  accuracy: 50 / 52,
  stars: 3,
  perKey: {
    a: { attempts: 10, errors: 2 },
  },
  errorPairs: {
    'a -> s': 2,
  },
}

describe('generateMarkdownReport', () => {
  it('uses a stable private report shape and escapes markdown table characters', () => {
    const report = generateMarkdownReport(SESSION)

    expect(report).toContain('# Key Trail Practice Report')
    expect(report).toContain('Trail \\| \\`One\\`')
    expect(report).toContain('10 WPM / 50 CPM')
    expect(report).toContain('`a` (2)')
    expect(report).not.toContain('correctCharacters')
    expect(report).toContain('contains no learner name or practice text')
  })

  it('hides imported filenames from downloaded reports', () => {
    const report = generateMarkdownReport({
      ...SESSION,
      title: 'Alex-private-homework.txt',
      materialId: 'import-123',
      materialOrigin: 'imported',
    })

    expect(report).toContain('My imported practice')
    expect(report).not.toContain('Alex-private-homework')
  })
})
