export type PracticeStatus =
  | 'ready'
  | 'running'
  | 'paused'
  | 'completed'
  | 'abandoned'

export type SpeechMode = 'off' | 'automatic' | 'manual' | 'delayed-error'
export type UiLanguage = 'en' | 'zh'

export interface PracticeCharacterSet {
  practiceLowercase: boolean
  practiceUppercase: boolean
  practiceNumbers: boolean
  practiceSymbols: boolean
}

export interface PracticeConfig {
  caseSensitive: boolean
  practiceLowercase: boolean
  practiceUppercase: boolean
  practiceNumbers: boolean
  practiceSymbols: boolean
  practiceWhitespace: boolean
  fingerHints: boolean
  speechMode: SpeechMode
  speakCharacters: boolean
}

export interface KeyStats {
  attempts: number
  errors: number
}

export interface PracticeState {
  status: PracticeStatus
  target: string
  cursor: number
  correctAttempts: number
  errorAttempts: number
  backspaceCount: number
  activeElapsedMs: number
  activeStartedAt: number | null
  currentError: string | null
  lastCode: string | null
  perKey: Record<string, KeyStats>
  errorPairs: Record<string, number>
  config: PracticeConfig
}

export type PracticeAction =
  | {
      type: 'LOAD_TARGET'
      target: string
      config: PracticeConfig
    }
  | { type: 'INPUT'; value: string; code?: string; at: number }
  | { type: 'BACKSPACE' }
  | { type: 'PAUSE'; at: number }
  | { type: 'RESUME'; at: number }
  | { type: 'ABANDON'; at: number }
  | { type: 'RESTART'; at: number }
  | { type: 'SEEK'; cursor: number }

export interface SessionMetrics {
  correctCharacters: number
  validAttempts: number
  errors: number
  activeDurationMs: number
  wpm: number
  cpm: number
  accuracy: number
  stars: 1 | 2 | 3
}

export type CourseStage =
  | 'home'
  | 'top'
  | 'bottom'
  | 'shift'
  | 'numbers'
  | 'symbols'
  | 'passage'

export interface Course {
  id: string
  order: number
  stage: CourseStage
  title: string
  shortTitle: string
  description: string
  target: string
  caseSensitive: boolean
  accent: string
}

export interface CourseProgress {
  courseId: string
  unlocked: boolean
  completed: boolean
  bestStars: number
  updatedAt: string
}

export interface Material {
  id: string
  origin: 'imported' | 'builtin'
  relativePath: string
  title: string
  normalizedText: string
  contentHash: string
  importedAt: string
  difficulty?: 'starter' | 'intermediate' | 'challenge'
  attribution?: string
  sourceUrl?: string
  licenseName?: string
  licenseUrl?: string
  contentWarnings?: string[]
  learningSupport?: LearningSupport
}

export interface VocabularyGloss {
  term: string
  lemma: string
  partOfSpeech: string
  meaningZh: string
  selectionReason: 'outside-baseline'
}

export interface LearningSegment {
  id: string
  en: string
  zh: string
  vocabulary: VocabularyGloss[]
}

export interface LearningSupport {
  schemaVersion: 1
  materialId: string
  sourcePracticeSha256: string
  sourceLanguage: 'en'
  supportLanguage: 'zh-CN'
  vocabularyBaselineId: string
  generation: {
    method: 'offline-agent'
    generatedAt: string
  }
  segments: LearningSegment[]
}

export interface SessionRecord extends SessionMetrics {
  id: string
  title: string
  courseId?: string
  materialId?: string
  materialOrigin?: 'imported' | 'builtin'
  completedAt: string
  perKey: Record<string, KeyStats>
  errorPairs: Record<string, number>
}

export interface RewardSummary {
  id: 'summary'
  currentStreak: number
  lastPracticeDate: string | null
  totalStars: number
}

export interface AppSettings {
  fingerHints: boolean
  soundEnabled: boolean
  reduceMotion: boolean
  speechMode: SpeechMode
  speakCharacters: boolean
  language: UiLanguage
  showChineseSupport: boolean
  practiceLowercase: boolean
  practiceUppercase: boolean
  practiceNumbers: boolean
  practiceSymbols: boolean
}
