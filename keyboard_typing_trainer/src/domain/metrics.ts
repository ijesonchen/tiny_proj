import type { PracticeState, SessionMetrics } from './types'

const MIN_DURATION_MS = 1_000

export function calculateMetrics(state: PracticeState): SessionMetrics {
  const activeDurationMs = Math.max(state.activeElapsedMs, MIN_DURATION_MS)
  const minutes = activeDurationMs / 60_000
  const validAttempts = state.correctAttempts + state.errorAttempts
  const accuracy =
    validAttempts === 0 ? 0 : state.correctAttempts / validAttempts
  const stars: 1 | 2 | 3 =
    accuracy >= 0.96 ? 3 : accuracy >= 0.9 ? 2 : 1

  return {
    correctCharacters: state.correctAttempts,
    validAttempts,
    errors: state.errorAttempts,
    activeDurationMs,
    wpm: state.correctAttempts / 5 / minutes,
    cpm: state.correctAttempts / minutes,
    accuracy,
    stars,
  }
}

export function formatDuration(durationMs: number): string {
  const seconds = Math.max(0, Math.round(durationMs / 1_000))
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return `${minutes}:${remainder.toString().padStart(2, '0')}`
}

export function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`
}
