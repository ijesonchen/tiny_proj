export interface SpeechAdapter {
  isAvailable(): boolean
  getEnglishVoices(): SpeechSynthesisVoice[]
  speak(text: string, rate?: number): Promise<void>
  cancel(): void
}

class BrowserSpeechAdapter implements SpeechAdapter {
  private active:
    | {
        utterance: SpeechSynthesisUtterance
        resolve: () => void
      }
    | undefined

  isAvailable(): boolean {
    return (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    )
  }

  getEnglishVoices(): SpeechSynthesisVoice[] {
    if (!this.isAvailable()) {
      return []
    }
    return window.speechSynthesis
      .getVoices()
      .filter((voice) => voice.lang.toLocaleLowerCase('en-US').startsWith('en'))
      .sort((left, right) => {
        const score = (voice: SpeechSynthesisVoice) =>
          voice.lang.toLocaleLowerCase('en-US') === 'en-us'
            ? 0
            : voice.lang.toLocaleLowerCase('en-US') === 'en-gb'
              ? 1
              : 2
        return score(left) - score(right)
      })
  }

  speak(text: string, rate = 0.85): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.isAvailable()) {
        reject(new Error('Speech is not available on this device.'))
        return
      }
      this.cancel()
      const utterance = new SpeechSynthesisUtterance(text)
      this.active = { utterance, resolve }
      utterance.rate = rate
      utterance.lang = 'en-US'
      const voice = this.getEnglishVoices()[0]
      if (voice !== undefined) {
        utterance.voice = voice
        utterance.lang = voice.lang
      }
      utterance.onend = () => {
        if (this.active?.utterance === utterance) {
          this.active = undefined
          resolve()
        }
      }
      utterance.onerror = () => {
        if (this.active?.utterance === utterance) {
          this.active = undefined
          reject(new Error('Speech playback failed.'))
        }
      }
      window.speechSynthesis.speak(utterance)
    })
  }

  cancel(): void {
    const active = this.active
    this.active = undefined
    if (this.isAvailable()) {
      window.speechSynthesis.cancel()
    }
    active?.resolve()
  }
}

export const speech = new BrowserSpeechAdapter()
