import type { PracticeConfig } from './types'

const ASCII_REPLACEMENTS: Record<string, string> = {
  '\u2018': "'",
  '\u2019': "'",
  '\u201c': '"',
  '\u201d': '"',
  '\u2013': '-',
  '\u2014': '--',
  '\u2026': '...',
  '\u00a0': ' ',
}

export interface NormalizedText {
  text: string
  replacements: number
  removedCharacters: number
}

export interface PracticeTextDocument {
  source: string
  target: string
  targetSourceIndices: number[]
}

export function normalizeAsciiText(input: string): NormalizedText {
  let replacements = 0
  let removedCharacters = 0
  let normalized = ''

  for (const character of input.replace(/\r\n?/g, '\n')) {
    const replacement = ASCII_REPLACEMENTS[character]
    if (replacement !== undefined) {
      normalized += replacement
      replacements += 1
      continue
    }

    const codePoint = character.codePointAt(0) ?? 0
    if (
      character === '\n' ||
      character === '\t' ||
      (codePoint >= 32 && codePoint <= 126)
    ) {
      normalized += character
    } else {
      normalized += ' '
      removedCharacters += 1
    }
  }

  return {
    text: normalized
      .replace(/[ \t]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
    replacements,
    removedCharacters,
  }
}

function shouldPracticeCharacter(
  character: string,
  config: Pick<
    PracticeConfig,
    | 'practiceLowercase'
    | 'practiceUppercase'
    | 'practiceNumbers'
    | 'practiceSymbols'
    | 'practiceWhitespace'
  >,
): boolean {
  if (/[a-z]/.test(character)) {
    return config.practiceLowercase
  }
  if (/[A-Z]/.test(character)) {
    return config.practiceUppercase
  }
  if (/[0-9]/.test(character)) {
    return config.practiceNumbers
  }
  if (/\s/.test(character)) {
    return config.practiceWhitespace
  }
  return config.practiceSymbols
}

export function buildPracticeTextDocument(
  input: string,
  config: Pick<
    PracticeConfig,
    | 'practiceLowercase'
    | 'practiceUppercase'
    | 'practiceNumbers'
    | 'practiceSymbols'
    | 'practiceWhitespace'
  >,
): PracticeTextDocument {
  const source = normalizeAsciiText(input).text
  const target: string[] = []
  const targetSourceIndices: number[] = []

  for (let sourceIndex = 0; sourceIndex < source.length; sourceIndex += 1) {
    const character = source[sourceIndex]
    if (shouldPracticeCharacter(character, config)) {
      target.push(/\s/.test(character) ? ' ' : character)
      targetSourceIndices.push(sourceIndex)
    }
  }

  return {
    source,
    target: target.join(''),
    targetSourceIndices,
  }
}

export function buildPracticeTarget(
  input: string,
  config: Pick<
    PracticeConfig,
    | 'practiceLowercase'
    | 'practiceUppercase'
    | 'practiceNumbers'
    | 'practiceSymbols'
    | 'practiceWhitespace'
  >,
): string {
  return buildPracticeTextDocument(input, config).target
}

export function getWordAtCursor(text: string, cursor: number): string {
  return getWordRangeAtCursor(text, cursor)?.word ?? ''
}

export interface WordRange {
  start: number
  end: number
  word: string
}

export function getWordRangeAtCursor(
  text: string,
  cursor: number,
): WordRange | undefined {
  const position = Math.min(Math.max(cursor, 0), text.length)
  if (
    position >= text.length ||
    (!isAsciiLetterOrDigit(text[position]) &&
      !isInternalWordConnector(text, position))
  ) {
    return undefined
  }

  let start = position
  let end = position + 1
  while (
    start > 0 &&
    (isAsciiLetterOrDigit(text[start - 1]) ||
      isInternalWordConnector(text, start - 1))
  ) {
    start -= 1
  }
  while (
    end < text.length &&
    (isAsciiLetterOrDigit(text[end]) ||
      isInternalWordConnector(text, end))
  ) {
    end += 1
  }
  return { start, end, word: text.slice(start, end) }
}

export function getCompletedWordBeforeCursor(
  text: string,
  cursor: number,
): string {
  const completedIndex = cursor - 1
  if (
    completedIndex < 0 ||
    completedIndex >= text.length ||
    !isAsciiLetterOrDigit(text[completedIndex])
  ) {
    return ''
  }

  if (
    cursor < text.length &&
    (isAsciiLetterOrDigit(text[cursor]) ||
      isInternalWordConnector(text, cursor))
  ) {
    return ''
  }

  let start = completedIndex
  while (start > 0) {
    const previousIndex = start - 1
    if (
      isAsciiLetterOrDigit(text[previousIndex]) ||
      isInternalWordConnector(text, previousIndex)
    ) {
      start = previousIndex
    } else {
      break
    }
  }
  return text.slice(start, cursor)
}

function isAsciiLetterOrDigit(character: string | undefined): boolean {
  return character !== undefined && /[A-Za-z0-9]/.test(character)
}

function isInternalWordConnector(text: string, index: number): boolean {
  return (
    (text[index] === "'" || text[index] === '-') &&
    isAsciiLetterOrDigit(text[index - 1]) &&
    isAsciiLetterOrDigit(text[index + 1])
  )
}

const CHARACTER_SPEECH_LABELS: Record<string, string> = {
  ' ': 'space',
  '.': 'period',
  ',': 'comma',
  ';': 'semicolon',
  ':': 'colon',
  '!': 'exclamation mark',
  '?': 'question mark',
  "'": 'apostrophe',
  '"': 'quote',
  '-': 'hyphen',
  '+': 'plus',
  '=': 'equals',
  '/': 'slash',
  '\\': 'backslash',
  '@': 'at sign',
  '#': 'hash',
  '$': 'dollar sign',
  '%': 'percent',
  '&': 'ampersand',
  '*': 'asterisk',
  '(': 'left parenthesis',
  ')': 'right parenthesis',
}

export function getCharacterSpeechLabel(character: string): string {
  return CHARACTER_SPEECH_LABELS[character] ?? character
}
