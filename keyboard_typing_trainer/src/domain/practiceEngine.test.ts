import { describe, expect, it } from 'vitest'
import {
  createPracticeState,
  practiceReducer,
} from './practiceEngine'

describe('practiceReducer', () => {
  it('loads an asynchronously resolved target before practice starts', () => {
    const initial = createPracticeState('')
    const loaded = practiceReducer(initial, {
      type: 'LOAD_TARGET',
      target: 'reader',
      config: initial.config,
    })

    expect(loaded.target).toBe('reader')
    expect(loaded.status).toBe('ready')
  })

  it('advances only when the expected character is entered', () => {
    let state = createPracticeState('ab')
    state = practiceReducer(state, {
      type: 'INPUT',
      value: 'a',
      code: 'KeyA',
      at: 1_000,
    })
    state = practiceReducer(state, {
      type: 'INPUT',
      value: 'x',
      code: 'KeyX',
      at: 1_500,
    })

    expect(state.status).toBe('running')
    expect(state.cursor).toBe(1)
    expect(state.errorAttempts).toBe(1)
    expect(state.currentError).toBe('x')
    expect(state.perKey.b).toEqual({ attempts: 1, errors: 1 })

    state = practiceReducer(state, {
      type: 'INPUT',
      value: 'b',
      code: 'KeyB',
      at: 2_000,
    })

    expect(state.status).toBe('completed')
    expect(state.cursor).toBe(2)
    expect(state.correctAttempts).toBe(2)
    expect(state.activeElapsedMs).toBe(1_000)
  })

  it('ignores multi-character input and input while paused', () => {
    let state = createPracticeState('a')
    state = practiceReducer(state, {
      type: 'INPUT',
      value: 'paste',
      at: 1_000,
    })
    expect(state.status).toBe('ready')

    state = practiceReducer(state, {
      type: 'INPUT',
      value: 'x',
      at: 1_000,
    })
    state = practiceReducer(state, { type: 'PAUSE', at: 1_500 })
    state = practiceReducer(state, {
      type: 'INPUT',
      value: 'a',
      at: 2_000,
    })

    expect(state.status).toBe('paused')
    expect(state.cursor).toBe(0)
    expect(state.activeElapsedMs).toBe(500)
  })

  it('clears the current error with backspace without removing progress', () => {
    let state = createPracticeState('ab')
    state = practiceReducer(state, {
      type: 'INPUT',
      value: 'a',
      at: 1_000,
    })
    state = practiceReducer(state, {
      type: 'INPUT',
      value: 'x',
      at: 1_100,
    })
    state = practiceReducer(state, { type: 'BACKSPACE' })

    expect(state.cursor).toBe(1)
    expect(state.currentError).toBeNull()
    expect(state.backspaceCount).toBe(1)
    expect(state.errorAttempts).toBe(1)
  })

  it('compares case according to the lesson configuration', () => {
    const relaxed = practiceReducer(createPracticeState('A'), {
      type: 'INPUT',
      value: 'a',
      at: 1_000,
    })
    const strict = practiceReducer(
      createPracticeState('A', { caseSensitive: true }),
      {
        type: 'INPUT',
        value: 'a',
        at: 1_000,
      },
    )

    expect(relaxed.status).toBe('completed')
    expect(strict.status).toBe('running')
    expect(strict.cursor).toBe(0)
  })

  it('starts from a selected position with fresh attempt metrics', () => {
    let state = createPracticeState('abcdef')
    state = practiceReducer(state, {
      type: 'INPUT',
      value: 'a',
      at: 1_000,
    })
    state = practiceReducer(state, { type: 'SEEK', cursor: 4 })

    expect(state.status).toBe('ready')
    expect(state.cursor).toBe(4)
    expect(state.correctAttempts).toBe(0)
    expect(state.errorAttempts).toBe(0)
  })
})
