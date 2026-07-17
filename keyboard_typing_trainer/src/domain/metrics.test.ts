import { describe, expect, it } from 'vitest'
import { calculateMetrics, formatDuration } from './metrics'
import { createPracticeState } from './practiceEngine'

describe('calculateMetrics', () => {
  it('uses the approved WPM, CPM, accuracy, and star formulas', () => {
    const state = {
      ...createPracticeState('a'.repeat(100)),
      status: 'completed' as const,
      correctAttempts: 90,
      errorAttempts: 10,
      activeElapsedMs: 60_000,
    }

    const metrics = calculateMetrics(state)

    expect(metrics.wpm).toBe(18)
    expect(metrics.cpm).toBe(90)
    expect(metrics.accuracy).toBe(0.9)
    expect(metrics.stars).toBe(2)
  })

  it('awards three stars at 96 percent and one star below 90 percent', () => {
    const threeStars = calculateMetrics({
      ...createPracticeState('a'),
      correctAttempts: 96,
      errorAttempts: 4,
      activeElapsedMs: 60_000,
    })
    const oneStar = calculateMetrics({
      ...createPracticeState('a'),
      correctAttempts: 89,
      errorAttempts: 11,
      activeElapsedMs: 60_000,
    })

    expect(threeStars.stars).toBe(3)
    expect(oneStar.stars).toBe(1)
  })

  it('avoids division by zero for very short practices', () => {
    const metrics = calculateMetrics(createPracticeState('a'))
    expect(metrics.wpm).toBe(0)
    expect(metrics.accuracy).toBe(0)
    expect(Number.isFinite(metrics.cpm)).toBe(true)
  })
})

describe('formatDuration', () => {
  it('formats minutes and zero-padded seconds', () => {
    expect(formatDuration(65_000)).toBe('1:05')
  })
})
