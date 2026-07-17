import { useEffect, useRef } from 'react'

interface PracticeTextProps {
  target: string
  cursor: number
  currentError: string | null
}

export function PracticeText({
  target,
  cursor,
  currentError,
}: PracticeTextProps) {
  const typed = target.slice(0, cursor)
  const visibleTyped = typed.slice(-56)
  const currentCharacterRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    currentCharacterRef.current?.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
    })
  }, [cursor])

  return (
    <section className="practice-copy" aria-label="Text to type">
      <div className="source-text" aria-live="off">
        {Array.from(target).map((character, index) => {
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
              key={`${index}-${character}`}
              aria-current={index === cursor ? 'true' : undefined}
            >
              {character}
            </span>
          )
        })}
      </div>

      <div
        className={`typing-line${currentError ? ' typing-line-error' : ''}`}
      >
        <span className="typed-preview">
          {visibleTyped || 'Start typing here'}
        </span>
        <span className="typing-caret" aria-hidden="true" />
        {currentError && (
          <span className="error-chip">
            Try <strong>{target[cursor] === ' ' ? 'space' : target[cursor]}</strong>{' '}
            again
          </span>
        )}
      </div>
    </section>
  )
}
