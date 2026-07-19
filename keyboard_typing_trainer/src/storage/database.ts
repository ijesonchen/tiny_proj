import {
  deleteDB,
  openDB,
  type DBSchema,
  type IDBPDatabase,
} from 'idb'
import { COURSES } from '../data/courses'
import { EMPTY_REWARDS, updateRewards } from '../domain/rewards'
import { clearAllPracticeDrafts } from '../services/practiceDraft'
import type {
  AppSettings,
  CourseProgress,
  Material,
  RewardSummary,
  SessionRecord,
} from '../domain/types'

const DATABASE_NAME = 'keyboard-typing-trainer'
const DATABASE_VERSION = 1

interface KeyTrailDatabase extends DBSchema {
  materials: {
    key: string
    value: Material
    indexes: {
      'by-content-hash': string
      'by-relative-path': string
      'by-imported-at': string
    }
  }
  sessions: {
    key: string
    value: SessionRecord
    indexes: {
      'by-completed-at': string
      'by-material': string
      'by-course': string
    }
  }
  progress: {
    key: string
    value: CourseProgress
    indexes: { 'by-updated-at': string }
  }
  settings: {
    key: string
    value: { key: string; value: AppSettings }
  }
  rewards: {
    key: string
    value: RewardSummary
  }
}

let databasePromise: Promise<IDBPDatabase<KeyTrailDatabase>> | null = null
const dataClearedListeners = new Set<() => void>()
const databaseChannel =
  typeof BroadcastChannel === 'undefined'
    ? null
    : new BroadcastChannel('key-trail-database')

async function closeDatabaseConnection(): Promise<void> {
  const pendingDatabase = databasePromise
  databasePromise = null
  if (pendingDatabase !== null) {
    try {
      const database = await pendingDatabase
      database.close()
    } catch {
      // A failed open has no live connection to close.
    }
  }
}

databaseChannel?.addEventListener('message', (event: MessageEvent<string>) => {
  if (event.data === 'close-database') {
    void closeDatabaseConnection()
  } else if (event.data === 'data-cleared') {
    void closeDatabaseConnection()
    dataClearedListeners.forEach((listener) => listener())
  }
})

export function subscribeToLocalDataCleared(
  listener: () => void,
): () => void {
  dataClearedListeners.add(listener)
  return () => dataClearedListeners.delete(listener)
}

function getDatabase(): Promise<IDBPDatabase<KeyTrailDatabase>> {
  if (databasePromise === null) {
    databasePromise = openDB<KeyTrailDatabase>(
      DATABASE_NAME,
      DATABASE_VERSION,
      {
        upgrade(database) {
          const materials = database.createObjectStore('materials', {
            keyPath: 'id',
          })
          materials.createIndex('by-content-hash', 'contentHash', {
            unique: true,
          })
          materials.createIndex('by-relative-path', 'relativePath')
          materials.createIndex('by-imported-at', 'importedAt')

          const sessions = database.createObjectStore('sessions', {
            keyPath: 'id',
          })
          sessions.createIndex('by-completed-at', 'completedAt')
          sessions.createIndex('by-material', 'materialId')
          sessions.createIndex('by-course', 'courseId')

          const progress = database.createObjectStore('progress', {
            keyPath: 'courseId',
          })
          progress.createIndex('by-updated-at', 'updatedAt')

          database.createObjectStore('settings', { keyPath: 'key' })
          database.createObjectStore('rewards', { keyPath: 'id' })
        },
        blocking() {
          void closeDatabaseConnection()
        },
        terminated() {
          databasePromise = null
        },
      },
    )
  }
  return databasePromise
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (navigator.storage?.persist === undefined) {
    return false
  }
  return navigator.storage.persist()
}

export function createInitialCourseProgress(): CourseProgress[] {
  return COURSES.map((course) => ({
    courseId: course.id,
    unlocked: course.order === 1,
    completed: false,
    bestStars: 0,
    updatedAt: new Date(0).toISOString(),
  }))
}

export async function getCourseProgress(): Promise<CourseProgress[]> {
  const database = await getDatabase()
  const existing = await database.getAll('progress')
  const byCourse = new Map(existing.map((entry) => [entry.courseId, entry]))
  return createInitialCourseProgress().map((initial) => {
    return byCourse.get(initial.courseId) ?? initial
  })
}

export async function getRewards(): Promise<RewardSummary> {
  const database = await getDatabase()
  return (await database.get('rewards', 'summary')) ?? EMPTY_REWARDS
}

export async function getSessions(): Promise<SessionRecord[]> {
  const database = await getDatabase()
  const sessions = await database.getAllFromIndex(
    'sessions',
    'by-completed-at',
  )
  return sessions.reverse()
}

export async function getSession(
  sessionId: string,
): Promise<SessionRecord | undefined> {
  const database = await getDatabase()
  return database.get('sessions', sessionId)
}

export async function saveCompletedSession(
  session: SessionRecord,
): Promise<void> {
  const database = await getDatabase()
  const transaction = database.transaction(
    ['sessions', 'progress', 'rewards'],
    'readwrite',
  )

  const existingSession = await transaction
    .objectStore('sessions')
    .get(session.id)
  if (existingSession !== undefined) {
    await transaction.done
    return
  }

  if (session.courseId !== undefined) {
    const course = COURSES.find((entry) => entry.id === session.courseId)
    if (course === undefined) {
      transaction.abort()
      await transaction.done.catch(() => undefined)
      throw new Error('This course does not exist.')
    }
    if (course.order > 1) {
      const previousCourse = COURSES.find(
        (entry) => entry.order === course.order - 1,
      )
      const previousProgress = previousCourse
        ? await transaction
            .objectStore('progress')
            .get(previousCourse.id)
        : undefined
      if (!previousProgress?.completed) {
        transaction.abort()
        await transaction.done.catch(() => undefined)
        throw new Error('Complete the previous course before this one.')
      }
    }
  }

  await transaction.objectStore('sessions').put(session)

  if (session.courseId !== undefined) {
    const course = COURSES.find((entry) => entry.id === session.courseId)
    const existing = await transaction
      .objectStore('progress')
      .get(session.courseId)
    await transaction.objectStore('progress').put({
      courseId: session.courseId,
      unlocked: true,
      completed: true,
      bestStars: Math.max(existing?.bestStars ?? 0, session.stars),
      updatedAt: session.completedAt,
    })

    const nextCourse = COURSES.find(
      (entry) => entry.order === (course?.order ?? 0) + 1,
    )
    if (nextCourse !== undefined) {
      const nextProgress = await transaction
        .objectStore('progress')
        .get(nextCourse.id)
      await transaction.objectStore('progress').put({
        courseId: nextCourse.id,
        unlocked: true,
        completed: nextProgress?.completed ?? false,
        bestStars: nextProgress?.bestStars ?? 0,
        updatedAt: session.completedAt,
      })
    }
  }

  const currentRewards =
    (await transaction.objectStore('rewards').get('summary')) ?? EMPTY_REWARDS
  await transaction
    .objectStore('rewards')
    .put(updateRewards(currentRewards, session.stars, new Date(session.completedAt)))
  await transaction.done
}

export async function getMaterials(): Promise<Material[]> {
  const database = await getDatabase()
  const materials = await database.getAllFromIndex(
    'materials',
    'by-imported-at',
  )
  return materials.reverse()
}

export async function saveMaterials(materials: Material[]): Promise<number> {
  const database = await getDatabase()
  const transaction = database.transaction('materials', 'readwrite')
  let saved = 0

  for (const material of materials) {
    const duplicate = await transaction.store.index('by-content-hash').getKey(
      material.contentHash,
    )
    if (duplicate === undefined) {
      await transaction.store.add(material)
      saved += 1
    }
  }

  await transaction.done
  return saved
}

export async function deleteMaterial(materialId: string): Promise<void> {
  const database = await getDatabase()
  await database.delete('materials', materialId)
}

export async function getSettings(): Promise<AppSettings | undefined> {
  const database = await getDatabase()
  return (await database.get('settings', 'app'))?.value
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const database = await getDatabase()
  await database.put('settings', { key: 'app', value: settings })
}

export async function clearHistory(): Promise<void> {
  const database = await getDatabase()
  const transaction = database.transaction(
    ['sessions', 'progress', 'rewards'],
    'readwrite',
  )
  await Promise.all([
    transaction.objectStore('sessions').clear(),
    transaction.objectStore('progress').clear(),
    transaction.objectStore('rewards').clear(),
  ])
  await transaction.done
  clearAllPracticeDrafts()
}

export async function clearAllLocalData(): Promise<void> {
  databaseChannel?.postMessage('close-database')
  await closeDatabaseConnection()
  if (databaseChannel !== null) {
    await new Promise((resolve) => window.setTimeout(resolve, 50))
  }
  await deleteDB(DATABASE_NAME, {
    blocked() {
      databaseChannel?.postMessage('close-database')
    },
  })
  try {
    if ('caches' in window) {
      const keys = await caches.keys()
      const keyTrailCaches = keys.filter((key) => key.includes('key-trail'))
      await Promise.all(keyTrailCaches.map((key) => caches.delete(key)))
    }
  } finally {
    clearAllPracticeDrafts()
    databaseChannel?.postMessage('data-cleared')
  }
}
