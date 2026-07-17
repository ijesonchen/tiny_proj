export type Hand = 'left' | 'right' | 'thumb'
export type Finger =
  | 'left-pinky'
  | 'left-ring'
  | 'left-middle'
  | 'left-index'
  | 'thumb'
  | 'right-index'
  | 'right-middle'
  | 'right-ring'
  | 'right-pinky'

export interface KeyboardKey {
  code: string
  label: string
  shifted?: string
  finger: Finger
  hand: Hand
  width?: 'wide' | 'space'
}

export interface KeyboardHint {
  code: string
  label: string
  finger: Finger
  fingerLabel: string
  hand: Hand
  needsShift: boolean
  shiftCode?: 'ShiftLeft' | 'ShiftRight'
}

const key = (
  code: string,
  label: string,
  shifted: string | undefined,
  finger: Finger,
  hand: Hand,
): KeyboardKey => ({ code, label, shifted, finger, hand })

export const KEYBOARD_ROWS: KeyboardKey[][] = [
  [
    key('Backquote', '`', '~', 'left-pinky', 'left'),
    key('Digit1', '1', '!', 'left-pinky', 'left'),
    key('Digit2', '2', '@', 'left-ring', 'left'),
    key('Digit3', '3', '#', 'left-middle', 'left'),
    key('Digit4', '4', '$', 'left-index', 'left'),
    key('Digit5', '5', '%', 'left-index', 'left'),
    key('Digit6', '6', '^', 'right-index', 'right'),
    key('Digit7', '7', '&', 'right-index', 'right'),
    key('Digit8', '8', '*', 'right-middle', 'right'),
    key('Digit9', '9', '(', 'right-ring', 'right'),
    key('Digit0', '0', ')', 'right-pinky', 'right'),
    key('Minus', '-', '_', 'right-pinky', 'right'),
    key('Equal', '=', '+', 'right-pinky', 'right'),
  ],
  [
    key('KeyQ', 'q', 'Q', 'left-pinky', 'left'),
    key('KeyW', 'w', 'W', 'left-ring', 'left'),
    key('KeyE', 'e', 'E', 'left-middle', 'left'),
    key('KeyR', 'r', 'R', 'left-index', 'left'),
    key('KeyT', 't', 'T', 'left-index', 'left'),
    key('KeyY', 'y', 'Y', 'right-index', 'right'),
    key('KeyU', 'u', 'U', 'right-index', 'right'),
    key('KeyI', 'i', 'I', 'right-middle', 'right'),
    key('KeyO', 'o', 'O', 'right-ring', 'right'),
    key('KeyP', 'p', 'P', 'right-pinky', 'right'),
    key('BracketLeft', '[', '{', 'right-pinky', 'right'),
    key('BracketRight', ']', '}', 'right-pinky', 'right'),
    key('Backslash', '\\', '|', 'right-pinky', 'right'),
  ],
  [
    key('KeyA', 'a', 'A', 'left-pinky', 'left'),
    key('KeyS', 's', 'S', 'left-ring', 'left'),
    key('KeyD', 'd', 'D', 'left-middle', 'left'),
    key('KeyF', 'f', 'F', 'left-index', 'left'),
    key('KeyG', 'g', 'G', 'left-index', 'left'),
    key('KeyH', 'h', 'H', 'right-index', 'right'),
    key('KeyJ', 'j', 'J', 'right-index', 'right'),
    key('KeyK', 'k', 'K', 'right-middle', 'right'),
    key('KeyL', 'l', 'L', 'right-ring', 'right'),
    key('Semicolon', ';', ':', 'right-pinky', 'right'),
    key('Quote', "'", '"', 'right-pinky', 'right'),
  ],
  [
    key('KeyZ', 'z', 'Z', 'left-pinky', 'left'),
    key('KeyX', 'x', 'X', 'left-ring', 'left'),
    key('KeyC', 'c', 'C', 'left-middle', 'left'),
    key('KeyV', 'v', 'V', 'left-index', 'left'),
    key('KeyB', 'b', 'B', 'left-index', 'left'),
    key('KeyN', 'n', 'N', 'right-index', 'right'),
    key('KeyM', 'm', 'M', 'right-index', 'right'),
    key('Comma', ',', '<', 'right-middle', 'right'),
    key('Period', '.', '>', 'right-ring', 'right'),
    key('Slash', '/', '?', 'right-pinky', 'right'),
  ],
  [
    {
      code: 'ShiftLeft',
      label: 'shift',
      finger: 'left-pinky',
      hand: 'left',
      width: 'wide',
    },
    {
      code: 'Space',
      label: 'space',
      finger: 'thumb',
      hand: 'thumb',
      width: 'space',
    },
    {
      code: 'ShiftRight',
      label: 'shift',
      finger: 'right-pinky',
      hand: 'right',
      width: 'wide',
    },
  ],
]

const FINGER_LABELS: Record<Finger, string> = {
  'left-pinky': 'left pinky',
  'left-ring': 'left ring finger',
  'left-middle': 'left middle finger',
  'left-index': 'left index finger',
  thumb: 'either thumb',
  'right-index': 'right index finger',
  'right-middle': 'right middle finger',
  'right-ring': 'right ring finger',
  'right-pinky': 'right pinky',
}

export function getKeyboardHint(character: string): KeyboardHint | null {
  if (character === ' ') {
    return {
      code: 'Space',
      label: 'space',
      finger: 'thumb',
      fingerLabel: FINGER_LABELS.thumb,
      hand: 'thumb',
      needsShift: false,
    }
  }

  for (const row of KEYBOARD_ROWS) {
    for (const keyboardKey of row) {
      const isShifted = keyboardKey.shifted === character
      if (keyboardKey.label === character || isShifted) {
        const shiftCode =
          isShifted && keyboardKey.hand !== 'thumb'
            ? keyboardKey.hand === 'left'
              ? 'ShiftRight'
              : 'ShiftLeft'
            : undefined
        return {
          code: keyboardKey.code,
          label: character,
          finger: keyboardKey.finger,
          fingerLabel: FINGER_LABELS[keyboardKey.finger],
          hand: keyboardKey.hand,
          needsShift: isShifted,
          shiftCode,
        }
      }
    }
  }

  return null
}
