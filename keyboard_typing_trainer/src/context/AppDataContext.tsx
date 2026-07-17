import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  clearAllLocalData,
  clearHistory,
  createInitialCourseProgress,
  deleteMaterial,
  getCourseProgress,
  getMaterials,
  getRewards,
  getSessions,
  getSettings,
  requestPersistentStorage,
  saveCompletedSession,
  saveMaterials,
  saveSettings,
  subscribeToLocalDataCleared,
} from '../storage/database'
import type {
  AppSettings,
  CourseProgress,
  Material,
  RewardSummary,
  SessionRecord,
} from '../domain/types'
import { EMPTY_REWARDS } from '../domain/rewards'
import { loadBuiltinMaterials } from '../services/builtinMaterials'
import {
  AppDataContext,
  DEFAULT_SETTINGS,
  type AppData,
} from './appData'

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [dataRevision, setDataRevision] = useState(0)
  const [storagePersistent, setStoragePersistent] = useState(false)
  const [progress, setProgress] = useState<CourseProgress[]>([])
  const [rewards, setRewards] = useState<RewardSummary>(EMPTY_REWARDS)
  const [sessions, setSessions] = useState<SessionRecord[]>([])
  const [materials, setMaterials] = useState<Material[]>([])
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)

  const applyClearedState = useCallback(() => {
    setProgress(createInitialCourseProgress())
    setRewards(EMPTY_REWARDS)
    setSessions([])
    setMaterials((current) =>
      current.filter((material) => material.origin === 'builtin'),
    )
    setSettings(DEFAULT_SETTINGS)
    setDataRevision((revision) => revision + 1)
  }, [])

  const refresh = useCallback(async () => {
    const [
      nextProgress,
      nextRewards,
      nextSessions,
      importedMaterials,
      savedSettings,
    ] = await Promise.all([
      getCourseProgress(),
      getRewards(),
      getSessions(),
      getMaterials(),
      getSettings(),
    ])
    let builtinMaterials: Material[] = []
    try {
      builtinMaterials = await loadBuiltinMaterials()
    } catch {
      // Licensed readers are optional; local practice data must still load.
    }
    setProgress(nextProgress)
    setRewards(nextRewards)
    setSessions(nextSessions)
    setMaterials([...builtinMaterials, ...importedMaterials])
    setSettings(savedSettings ?? DEFAULT_SETTINGS)
  }, [])

  useEffect(() => {
    let active = true
    refresh()
      .catch(() => {
        // A local database error is recoverable through Settings data reset.
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })
    requestPersistentStorage()
      .then((persistent) => {
        if (active) {
          setStoragePersistent(persistent)
        }
      })
      .catch(() => {
        if (active) {
          setStoragePersistent(false)
        }
      })
    return () => {
      active = false
    }
  }, [refresh])

  useEffect(
    () =>
      subscribeToLocalDataCleared(() => {
        applyClearedState()
        void refresh().catch(() => {
          // The in-memory reset remains authoritative if reopening fails.
        })
      }),
    [applyClearedState, refresh],
  )

  useEffect(() => {
    document.documentElement.dataset.motion = settings.reduceMotion
      ? 'reduced'
      : 'full'
  }, [settings.reduceMotion])

  const completeSession = useCallback(
    async (session: SessionRecord) => {
      await saveCompletedSession(session)
      setSessions((current) =>
        current.some((entry) => entry.id === session.id)
          ? current
          : [session, ...current],
      )
      void refresh().catch(() => {
        // The durable session remains saved even if the UI refresh fails.
      })
    },
    [refresh],
  )

  const importMaterials = useCallback(
    async (entries: Material[]) => {
      const saved = await saveMaterials(entries)
      setMaterials((current) => {
        const known = new Set(current.map((entry) => entry.id))
        return [...current, ...entries.filter((entry) => !known.has(entry.id))]
      })
      void refresh().catch(() => {
        // Imported text remains durable even if the UI refresh fails.
      })
      return saved
    },
    [refresh],
  )

  const removeMaterial = useCallback(
    async (materialId: string) => {
      await deleteMaterial(materialId)
      setMaterials((current) =>
        current.filter((entry) => entry.id !== materialId),
      )
    },
    [],
  )

  const updateSettings = useCallback(async (nextSettings: AppSettings) => {
    setSettings(nextSettings)
    await saveSettings(nextSettings)
  }, [])

  const resetHistory = useCallback(async () => {
    await clearHistory()
    await refresh()
  }, [refresh])

  const resetEverything = useCallback(async () => {
    await clearAllLocalData()
    applyClearedState()
    await refresh()
  }, [applyClearedState, refresh])

  const value = useMemo<AppData>(
    () => ({
      loading,
      dataRevision,
      storagePersistent,
      progress,
      rewards,
      sessions,
      materials,
      settings,
      completeSession,
      importMaterials,
      removeMaterial,
      updateSettings,
      resetHistory,
      resetEverything,
      refresh,
    }),
    [
      loading,
      dataRevision,
      materials,
      completeSession,
      importMaterials,
      progress,
      refresh,
      removeMaterial,
      resetEverything,
      resetHistory,
      rewards,
      sessions,
      settings,
      storagePersistent,
      updateSettings,
    ],
  )

  return (
    <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
  )
}
