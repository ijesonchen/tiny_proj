import { describe, expect, it } from 'vitest'
import {
  EMPTY_REWARDS,
  getDisplayStreak,
  updateRewards,
} from './rewards'

describe('updateRewards', () => {
  it('starts a streak and adds stars', () => {
    const result = updateRewards(
      EMPTY_REWARDS,
      2,
      new Date('2026-07-17T10:00:00'),
    )

    expect(result.currentStreak).toBe(1)
    expect(result.totalStars).toBe(2)
    expect(result.lastPracticeDate).toBe('2026-07-17')
  })

  it('increments on the next day and does not inflate streaks on the same day', () => {
    const first = updateRewards(
      EMPTY_REWARDS,
      3,
      new Date('2026-07-17T10:00:00'),
    )
    const sameDay = updateRewards(
      first,
      2,
      new Date('2026-07-17T18:00:00'),
    )
    const nextDay = updateRewards(
      sameDay,
      1,
      new Date('2026-07-18T08:00:00'),
    )

    expect(sameDay.currentStreak).toBe(1)
    expect(nextDay.currentStreak).toBe(2)
    expect(nextDay.totalStars).toBe(6)
  })

  it('restarts without negative language or penalties after a gap', () => {
    const result = updateRewards(
      {
        id: 'summary',
        currentStreak: 8,
        lastPracticeDate: '2026-07-10',
        totalStars: 20,
      },
      1,
      new Date('2026-07-17T10:00:00'),
    )

    expect(result.currentStreak).toBe(1)
    expect(result.totalStars).toBe(21)
  })

  it('shows an expired streak neutrally until the next practice', () => {
    const rewards = {
      id: 'summary' as const,
      currentStreak: 8,
      lastPracticeDate: '2026-07-10',
      totalStars: 20,
    }

    expect(getDisplayStreak(rewards, new Date('2026-07-11T10:00:00'))).toBe(8)
    expect(getDisplayStreak(rewards, new Date('2026-07-12T10:00:00'))).toBe(0)
  })
})
