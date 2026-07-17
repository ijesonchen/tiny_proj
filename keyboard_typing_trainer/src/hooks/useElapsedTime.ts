import { useEffect, useState } from 'react'
import type { PracticeState } from '../domain/types'

export function useElapsedTime(state: PracticeState): number {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (state.status !== 'running') {
      return
    }
    const timer = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(timer)
  }, [state.status])

  if (state.status !== 'running' || state.activeStartedAt === null) {
    return state.activeElapsedMs
  }
  return state.activeElapsedMs + Math.max(0, now - state.activeStartedAt)
}
