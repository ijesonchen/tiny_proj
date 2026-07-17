import { getKeyboardHint, KEYBOARD_ROWS, type Finger } from '../domain/keyboard'
import type { UiLanguage } from '../domain/types'
import { getTranslations } from '../i18n'

interface VirtualKeyboardProps {
  targetCharacter: string
  lastCode?: string | null
  visible: boolean
  language?: UiLanguage
}

export function VirtualKeyboard({
  targetCharacter,
  lastCode,
  visible,
  language = 'en',
}: VirtualKeyboardProps) {
  const text = getTranslations(language)
  if (!visible) {
    return null
  }

  const hint = getKeyboardHint(targetCharacter)
  const fingerLabels: Record<Finger, string> = {
    'left-pinky': '左小指',
    'left-ring': '左无名指',
    'left-middle': '左中指',
    'left-index': '左食指',
    thumb: '拇指',
    'right-index': '右食指',
    'right-middle': '右中指',
    'right-ring': '右无名指',
    'right-pinky': '右小指',
  }
  const fingerLabel =
    hint === null
      ? ''
      : language === 'zh'
        ? fingerLabels[hint.finger]
        : hint.fingerLabel
  return (
    <section className="keyboard-guide" aria-label={text.keyboard.guideLabel}>
      <div className="finger-callout" aria-live="polite">
        <span className="finger-dot" data-finger={hint?.finger ?? 'thumb'} />
        <span>
          {hint === null ? (
            text.keyboard.relaxed
          ) : (
            <>
              {text.keyboard.useYour} <strong>{fingerLabel}</strong>
              {hint.needsShift && (
                <>
                  {' '}
                  {text.keyboard.andThe} <strong>{text.keyboard.oppositeShift}</strong>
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
