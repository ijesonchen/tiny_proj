import { createContext, useContext } from 'react'
import type {
  AppSettings,
  CourseProgress,
  Material,
  RewardSummary,
  SessionRecord,
} from '../domain/types'

export const DEFAULT_SETTINGS: AppSettings = {
  fingerHints: true,
  soundEnabled: false,
  reduceMotion: false,
  speechMode: 'off',
  speakCharacters: true,
  language: 'en',
  showChineseSupport: true,
  practiceLowercase: true,
  practiceUppercase: true,
  practiceNumbers: true,
  practiceSymbols: true,
}

export interface AppData {
  loading: boolean
  dataRevision: number
  storagePersistent: boolean
  progress: CourseProgress[]
  rewards: RewardSummary
  sessions: SessionRecord[]
  materials: Material[]
  settings: AppSettings
  completeSession: (session: SessionRecord) => Promise<void>
  importMaterials: (materials: Material[]) => Promise<number>
  removeMaterial: (materialId: string) => Promise<void>
  updateSettings: (settings: AppSettings) => Promise<void>
  resetHistory: () => Promise<void>
  resetEverything: () => Promise<void>
  refresh: () => Promise<void>
}

export const AppDataContext = createContext<AppData | null>(null)

export function useAppData(): AppData {
  const context = useContext(AppDataContext)
  if (context === null) {
    throw new Error('useAppData must be used inside AppDataProvider.')
  }
  return context
}
