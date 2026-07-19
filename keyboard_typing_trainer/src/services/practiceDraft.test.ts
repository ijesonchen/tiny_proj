import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearAllPracticeDrafts,
  loadPracticeDraft,
  savePracticeDraft,
} from './practiceDraft'

describe('practice drafts', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('restores only a draft for the same content fingerprint', () => {
    savePracticeDraft('material:one', 'hash-one', 420)

    expect(
      loadPracticeDraft('material:one', 'hash-one')?.sourceOffset,
    ).toBe(420)
    expect(
      loadPracticeDraft('material:one', 'changed-hash'),
    ).toBeUndefined()
  })

  it('clears all draft keys without removing unrelated local data', () => {
    savePracticeDraft('material:one', 'hash-one', 10)
    savePracticeDraft('course:home-row', 'course:home-row', 2)
    localStorage.setItem('unrelated', 'keep')

    clearAllPracticeDrafts()

    expect(loadPracticeDraft('material:one', 'hash-one')).toBeUndefined()
    expect(localStorage.getItem('unrelated')).toBe('keep')
  })

  it('does not interrupt practice when local storage rejects writes', () => {
    const setItem = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new DOMException('Storage full', 'QuotaExceededError')
      })

    expect(() =>
      savePracticeDraft('material:one', 'hash-one', 10),
    ).not.toThrow()

    setItem.mockRestore()
  })
})
