import { describe, expect, it } from 'vitest'
import {
  buildPracticeTarget,
  getCharacterSpeechLabel,
  getCompletedWordBeforeCursor,
  getWordAtCursor,
  normalizeAsciiText,
} from './text'

describe('normalizeAsciiText', () => {
  it('normalizes common punctuation and prevents words from joining', () => {
    const result = normalizeAsciiText('“Calm”—café… now')

    expect(result.text).toBe('"Calm"--caf ... now')
    expect(result.replacements).toBe(4)
    expect(result.removedCharacters).toBe(1)
  })

  it('collapses repeated whitespace while preserving paragraph breaks', () => {
    expect(normalizeAsciiText('one   two\n\n\nthree').text).toBe(
      'one two\n\nthree',
    )
  })
})

describe('buildPracticeTarget', () => {
  it('preserves source case while producing a letters-only target', () => {
    expect(
      buildPracticeTarget('Hello, Trail 7!', {
        caseSensitive: false,
        skipNonLetters: true,
        skipPunctuation: false,
      }),
    ).toBe('Hello Trail')
  })

  it('can keep numbers while skipping punctuation', () => {
    expect(
      buildPracticeTarget('Room #7!', {
        caseSensitive: true,
        skipNonLetters: false,
        skipPunctuation: true,
      }),
    ).toBe('Room 7')
  })
})

describe('getWordAtCursor', () => {
  it('returns the full word while the cursor is inside it', () => {
    expect(getWordAtCursor('steady hands', 2)).toBe('steady')
  })

  it('moves from whitespace to the next word', () => {
    expect(getWordAtCursor('steady hands', 6)).toBe('hands')
  })
})

describe('getCompletedWordBeforeCursor', () => {
  it('returns a word when the cursor reaches its trailing space', () => {
    expect(getCompletedWordBeforeCursor('steady hands', 6)).toBe('steady')
  })

  it('returns the final word at the end of the target', () => {
    expect(getCompletedWordBeforeCursor('steady hands', 12)).toBe('hands')
  })

  it('does not return a partial word', () => {
    expect(getCompletedWordBeforeCursor('steady hands', 3)).toBe('')
  })
})

describe('getCharacterSpeechLabel', () => {
  it('uses spoken labels for whitespace and punctuation', () => {
    expect(getCharacterSpeechLabel(' ')).toBe('space')
    expect(getCharacterSpeechLabel('?')).toBe('question mark')
  })

  it('keeps letters as their own prompt', () => {
    expect(getCharacterSpeechLabel('a')).toBe('a')
  })
})
