import { useEffect, useRef } from 'react'

const WINDOW_SIZE = 1200
const WINDOW_STEP = 800
const WINDOW_CONTEXT = 200

interface PracticeTextProps {
  target: string
  cursor: number
  currentError: string | null
  progressLabel: (cursor: number, total: number) => string
}

export function PracticeText({
  target,
  cursor,
  currentError,
  progressLabel,
}: PracticeTextProps) {
  const currentCharacterRef = useRef<HTMLSpanElement>(null)
  const windowPage = Math.floor(cursor / WINDOW_STEP)
  const windowStart = Math.max(0, windowPage * WINDOW_STEP - WINDOW_CONTEXT)
  const windowEnd = Math.min(target.length, windowStart + WINDOW_SIZE)
  const visibleTarget = target.slice(windowStart, windowEnd)

  useEffect(() => {
    if (typeof currentCharacterRef.current?.scrollIntoView === 'function') {
      currentCharacterRef.current.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
      })
    }
  }, [cursor])

  return (
    <section
      className={`practice-copy${currentError ? ' practice-copy-error' : ''}`}
      aria-label="Text to type"
    >
      <div
        className="source-text"
        aria-live="off"
        data-cursor={cursor}
        data-target-length={target.length}
        data-window-start={windowStart}
        data-window-end={windowEnd}
      >
        {windowStart > 0 && (
          <span className="source-window-marker" aria-hidden="true">
            ...
          </span>
        )}
        {Array.from(visibleTarget).map((character, visibleIndex) => {
          const index = windowStart + visibleIndex
          const state =
            index < cursor
              ? 'source-done'
              : index === cursor
                ? 'source-current'
                : 'source-upcoming'
          return (
            <span
              className={state}
              ref={index === cursor ? currentCharacterRef : undefined}
              key={index}
              aria-current={index === cursor ? 'true' : undefined}
            >
              {character}
            </span>
          )
        })}
        {windowEnd < target.length && (
          <span className="source-window-marker" aria-hidden="true">
            ...
          </span>
        )}
      </div>

      <small className="practice-character-progress">
        {progressLabel(cursor, target.length)}
      </small>

      {currentError && (
        <span className="error-chip">
          Try <strong>{target[cursor] === ' ' ? 'space' : target[cursor]}</strong>{' '}
          again
        </span>
      )}
    </section>
  )
}
