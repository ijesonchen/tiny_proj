import { getKeyboardHint, KEYBOARD_ROWS } from '../domain/keyboard'

interface VirtualKeyboardProps {
  targetCharacter: string
  lastCode?: string | null
  visible: boolean
}

export function VirtualKeyboard({
  targetCharacter,
  lastCode,
  visible,
}: VirtualKeyboardProps) {
  if (!visible) {
    return null
  }

  const hint = getKeyboardHint(targetCharacter)
  return (
    <section className="keyboard-guide" aria-label="Keyboard and finger guide">
      <div className="finger-callout" aria-live="polite">
        <span className="finger-dot" data-finger={hint?.finger ?? 'thumb'} />
        <span>
          {hint === null ? (
            'Keep your hands relaxed.'
          ) : (
            <>
              Use your <strong>{hint.fingerLabel}</strong>
              {hint.needsShift && (
                <>
                  {' '}
                  and the <strong>opposite Shift</strong>
                </>
              )}
              .
            </>
          )}
        </span>
      </div>

      <div className="keyboard-board" aria-hidden="true">
        {KEYBOARD_ROWS.map((row, rowIndex) => (
          <div className="keyboard-row" key={rowIndex}>
            {row.map((keyboardKey) => {
              const isTarget =
                hint?.code === keyboardKey.code ||
                hint?.shiftCode === keyboardKey.code
              const isPressed = lastCode === keyboardKey.code
              return (
                <span
                  key={keyboardKey.code}
                  className={[
                    'keycap',
                    `finger-${keyboardKey.finger}`,
                    keyboardKey.width ? `keycap-${keyboardKey.width}` : '',
                    isTarget ? 'keycap-target' : '',
                    isPressed ? 'keycap-pressed' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {keyboardKey.shifted && (
                    <small>{keyboardKey.shifted}</small>
                  )}
                  <span>{keyboardKey.label}</span>
                </span>
              )
            })}
          </div>
        ))}
      </div>
    </section>
  )
}
