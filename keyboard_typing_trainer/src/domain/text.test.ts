import { describe, expect, it } from 'vitest'
import {
  buildPracticeTextDocument,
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
  it('combines selected character groups with OR semantics', () => {
    expect(
      buildPracticeTarget('Hello, Trail 7!', {
        practiceLowercase: true,
        practiceUppercase: true,
        practiceNumbers: false,
        practiceSymbols: false,
        practiceWhitespace: false,
      }),
    ).toBe('HelloTrail')
  })

  it('can combine letters and numbers while skipping punctuation', () => {
    expect(
      buildPracticeTarget('Room #7!', {
        practiceLowercase: true,
        practiceUppercase: true,
        practiceNumbers: true,
        practiceSymbols: false,
        practiceWhitespace: false,
      }),
    ).toBe('Room7')
  })

  it('keeps the full source while mapping only practiced characters', () => {
    const document = buildPracticeTextDocument('A-1 b!', {
      practiceLowercase: true,
      practiceUppercase: false,
      practiceNumbers: true,
      practiceSymbols: false,
      practiceWhitespace: false,
    })

    expect(document.source).toBe('A-1 b!')
    expect(document.target).toBe('1b')
    expect(document.targetSourceIndices).toEqual([2, 4])
  })
})

describe('getWordAtCursor', () => {
  it('returns the full word while the cursor is inside it', () => {
    expect(getWordAtCursor('steady hands', 2)).toBe('steady')
  })

  it('does not announce a word while the cursor is on a separator', () => {
    expect(getWordAtCursor('steady hands', 6)).toBe('')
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

  it('treats punctuation as a boundary without including it', () => {
    expect(getCompletedWordBeforeCursor('wonders, next', 7)).toBe('wonders')
    expect(getCompletedWordBeforeCursor('hello.', 5)).toBe('hello')
    expect(getCompletedWordBeforeCursor('wonders, next', 8)).toBe('')
  })

  it('keeps internal apostrophes and hyphens inside a word', () => {
    expect(getCompletedWordBeforeCursor("can't wait", 5)).toBe("can't")
    expect(
      getCompletedWordBeforeCursor('child-friendly text', 14),
    ).toBe('child-friendly')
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
