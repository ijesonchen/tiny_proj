const DRAFT_PREFIX = 'key-trail-practice-draft:'

export interface PracticeDraft {
  schemaVersion: 1
  practiceId: string
  contentFingerprint: string
  sourceOffset: number
  updatedAt: string
}

function keyFor(practiceId: string): string {
  return `${DRAFT_PREFIX}${practiceId}`
}

function removeDraftKey(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    // Draft persistence is optional and must not interrupt practice.
  }
}

export function loadPracticeDraft(
  practiceId: string,
  contentFingerprint: string,
): PracticeDraft | undefined {
  const key = keyFor(practiceId)
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) {
      return undefined
    }
    const value = JSON.parse(raw) as Partial<PracticeDraft>
    if (
      value.schemaVersion !== 1 ||
      value.practiceId !== practiceId ||
      value.contentFingerprint !== contentFingerprint ||
      typeof value.sourceOffset !== 'number' ||
      !Number.isInteger(value.sourceOffset) ||
      value.sourceOffset < 0 ||
      typeof value.updatedAt !== 'string'
    ) {
      removeDraftKey(key)
      return undefined
    }
    return value as PracticeDraft
  } catch {
    removeDraftKey(key)
    return undefined
  }
}

export function savePracticeDraft(
  practiceId: string,
  contentFingerprint: string,
  sourceOffset: number,
): void {
  const draft: PracticeDraft = {
    schemaVersion: 1,
    practiceId,
    contentFingerprint,
    sourceOffset: Math.max(0, Math.floor(sourceOffset)),
    updatedAt: new Date().toISOString(),
  }
  try {
    localStorage.setItem(keyFor(practiceId), JSON.stringify(draft))
  } catch {
    // The practice remains usable when storage is full or unavailable.
  }
}

export function clearPracticeDraft(practiceId: string): void {
  removeDraftKey(keyFor(practiceId))
}

export function clearAllPracticeDrafts(): void {
  try {
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index)
      if (key?.startsWith(DRAFT_PREFIX)) {
        removeDraftKey(key)
      }
    }
  } catch {
    // Clearing optional draft metadata must not block core data cleanup.
  }
}
