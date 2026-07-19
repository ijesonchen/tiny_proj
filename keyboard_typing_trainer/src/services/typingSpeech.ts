import { speech } from './speech'

export type TypingSpeechPriority = 'word' | 'character'

export interface TypingSpeechPrompt {
  text: string
  priority: TypingSpeechPriority
}

export const TYPING_WORD_SPEECH_RATE = 0.95
export const TYPING_CHARACTER_SPEECH_RATE = 0.8
export const TYPING_CHARACTER_SPEECH_DELAY_MS = 140

export function buildTypingSpeechPrompts({
  word,
  character,
  speakCharacters,
}: {
  word: string | undefined
  character: string | undefined
  speakCharacters: boolean
}): TypingSpeechPrompt[] {
  const prompts: TypingSpeechPrompt[] = []
  if (word !== undefined && word.length > 0) {
    prompts.push({ text: word, priority: 'word' })
  }
  if (
    speakCharacters &&
    character !== undefined &&
    character.length > 0
  ) {
    prompts.push({ text: character, priority: 'character' })
  }
  return prompts
}

export function speakTypingSpeechPrompt(
  prompt: TypingSpeechPrompt,
): Promise<void> {
  return speech.speak(
    prompt.text,
    prompt.priority === 'word'
      ? TYPING_WORD_SPEECH_RATE
      : TYPING_CHARACTER_SPEECH_RATE,
  )
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

export async function playTypingSpeechPrompts(
  prompts: TypingSpeechPrompt[],
): Promise<void> {
  for (const [index, prompt] of prompts.entries()) {
    if (index > 0 && prompt.priority === 'character') {
      await wait(TYPING_CHARACTER_SPEECH_DELAY_MS)
    }
    await speakTypingSpeechPrompt(prompt)
  }
}
