import type { RewardSummary } from './types'

const DAY_MS = 24 * 60 * 60 * 1_000

function parseLocalDate(value: string): number {
  return new Date(`${value}T00:00:00`).getTime()
}

export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getDisplayStreak(
  current: RewardSummary,
  now = new Date(),
): number {
  if (current.lastPracticeDate === null) {
    return 0
  }
  const gap = Math.round(
    (parseLocalDate(toLocalDateKey(now)) -
      parseLocalDate(current.lastPracticeDate)) /
      DAY_MS,
  )
  return gap <= 1 ? current.currentStreak : 0
}

export function updateRewards(
  current: RewardSummary,
  stars: number,
  completedAt: Date,
): RewardSummary {
  const today = toLocalDateKey(completedAt)
  if (current.lastPracticeDate === today) {
    return {
      ...current,
      totalStars: current.totalStars + stars,
    }
  }

  const gap =
    current.lastPracticeDate === null
      ? Number.POSITIVE_INFINITY
      : Math.round(
          (parseLocalDate(today) - parseLocalDate(current.lastPracticeDate)) /
            DAY_MS,
        )

  return {
    id: 'summary',
    currentStreak: gap === 1 ? current.currentStreak + 1 : 1,
    lastPracticeDate: today,
    totalStars: current.totalStars + stars,
  }
}

export const EMPTY_REWARDS: RewardSummary = {
  id: 'summary',
  currentStreak: 0,
  lastPracticeDate: null,
  totalStars: 0,
}
