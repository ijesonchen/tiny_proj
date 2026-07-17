import { describe, expect, it } from 'vitest'
import { getKeyboardHint } from './keyboard'

describe('getKeyboardHint', () => {
  it('maps letters to the expected US QWERTY finger', () => {
    expect(getKeyboardHint('f')).toMatchObject({
      code: 'KeyF',
      finger: 'left-index',
      needsShift: false,
    })
    expect(getKeyboardHint('j')).toMatchObject({
      code: 'KeyJ',
      finger: 'right-index',
      needsShift: false,
    })
  })

  it('uses the opposite Shift hand for capitals and symbols', () => {
    expect(getKeyboardHint('A')).toMatchObject({
      code: 'KeyA',
      shiftCode: 'ShiftRight',
      needsShift: true,
    })
    expect(getKeyboardHint('?')).toMatchObject({
      code: 'Slash',
      shiftCode: 'ShiftLeft',
      needsShift: true,
    })
  })

  it('maps spaces to either thumb', () => {
    expect(getKeyboardHint(' ')).toMatchObject({
      code: 'Space',
      finger: 'thumb',
    })
  })
})
