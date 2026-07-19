import { useEffect, useRef } from 'react'

const WINDOW_SIZE = 1200
const WINDOW_STEP = 800
const WINDOW_CONTEXT = 200

interface PracticeTextProps {
  source: string
  sourceCursor: number
  targetCursor: number
  targetLength: number
  currentCharacter: string
  currentError: string | null
  progressLabel: (cursor: number, total: number) => string
}

export function PracticeText({
  source,
  sourceCursor,
  targetCursor,
  targetLength,
  currentCharacter,
  currentError,
  progressLabel,
}: PracticeTextProps) {
  const currentCharacterRef = useRef<HTMLSpanElement>(null)
  const windowPage = Math.floor(sourceCursor / WINDOW_STEP)
  const windowStart = Math.max(0, windowPage * WINDOW_STEP - WINDOW_CONTEXT)
  const windowEnd = Math.min(source.length, windowStart + WINDOW_SIZE)
  const visibleSource = source.slice(windowStart, windowEnd)

  useEffect(() => {
    if (typeof currentCharacterRef.current?.scrollIntoView === 'function') {
      currentCharacterRef.current.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
      })
    }
  }, [sourceCursor])

  return (
    <section
      className={`practice-copy${currentError ? ' practice-copy-error' : ''}`}
      aria-label="Text to type"
    >
      <div
        className="source-text"
        aria-live="off"
        data-cursor={targetCursor}
        data-source-cursor={sourceCursor}
        data-source-length={source.length}
        data-target-length={targetLength}
        data-window-start={windowStart}
        data-window-end={windowEnd}
      >
        {windowStart > 0 && (
          <span className="source-window-marker" aria-hidden="true">
            ...
          </span>
        )}
        {Array.from(visibleSource).map((character, visibleIndex) => {
          const index = windowStart + visibleIndex
          const state =
            index < sourceCursor
              ? 'source-done'
              : index === sourceCursor
                ? 'source-current'
                : 'source-upcoming'
          return (
            <span
              className={state}
              ref={index === sourceCursor ? currentCharacterRef : undefined}
              key={index}
              aria-current={index === sourceCursor ? 'true' : undefined}
            >
              {character}
            </span>
          )
        })}
        {windowEnd < source.length && (
          <span className="source-window-marker" aria-hidden="true">
            ...
          </span>
        )}
      </div>

      <small className="practice-character-progress">
        {progressLabel(targetCursor, targetLength)}
      </small>

      {currentError && (
        <span className="error-chip">
          Try <strong>{currentCharacter === ' ' ? 'space' : currentCharacter}</strong>{' '}
          again
        </span>
      )}
    </section>
  )
}
