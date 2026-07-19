import type {
  PracticeAction,
  PracticeConfig,
  PracticeState,
} from './types'

export const DEFAULT_PRACTICE_CONFIG: PracticeConfig = {
  caseSensitive: false,
  practiceLowercase: true,
  practiceUppercase: true,
  practiceNumbers: true,
  practiceSymbols: true,
  practiceWhitespace: true,
  fingerHints: true,
  speechMode: 'off',
  speakCharacters: true,
}

export function createPracticeState(
  target: string,
  config: Partial<PracticeConfig> = {},
): PracticeState {
  return {
    status: 'ready',
    target,
    cursor: 0,
    correctAttempts: 0,
    errorAttempts: 0,
    backspaceCount: 0,
    activeElapsedMs: 0,
    activeStartedAt: null,
    currentError: null,
    lastCode: null,
    perKey: {},
    errorPairs: {},
    config: { ...DEFAULT_PRACTICE_CONFIG, ...config },
  }
}

function isMatchingInput(
  actual: string,
  expected: string,
  caseSensitive: boolean,
): boolean {
  if (caseSensitive) {
    return actual === expected
  }
  return actual.toLocaleLowerCase('en-US') === expected.toLocaleLowerCase('en-US')
}

function addActiveTime(state: PracticeState, at: number): number {
  if (state.activeStartedAt === null) {
    return state.activeElapsedMs
  }
  return state.activeElapsedMs + Math.max(0, at - state.activeStartedAt)
}

export function practiceReducer(
  state: PracticeState,
  action: PracticeAction,
): PracticeState {
  switch (action.type) {
    case 'LOAD_TARGET':
      if (state.status !== 'ready' || state.cursor !== 0) {
        return state
      }
      return createPracticeState(action.target, action.config)
    case 'INPUT': {
      if (
        state.status === 'paused' ||
        state.status === 'completed' ||
        state.status === 'abandoned' ||
        action.value.length !== 1
      ) {
        return state
      }

      const expected = state.target[state.cursor]
      if (expected === undefined) {
        return state
      }

      const startedAt =
        state.status === 'ready' ? action.at : state.activeStartedAt
      const keyStats = state.perKey[expected] ?? { attempts: 0, errors: 0 }
      const isCorrect = isMatchingInput(
        action.value,
        expected,
        state.config.caseSensitive,
      )

      if (!isCorrect) {
        const pair = `${expected} -> ${action.value}`
        return {
          ...state,
          status: 'running',
          activeStartedAt: startedAt,
          errorAttempts: state.errorAttempts + 1,
          currentError: action.value,
          lastCode: action.code ?? null,
          perKey: {
            ...state.perKey,
            [expected]: {
              attempts: keyStats.attempts + 1,
              errors: keyStats.errors + 1,
            },
          },
          errorPairs: {
            ...state.errorPairs,
            [pair]: (state.errorPairs[pair] ?? 0) + 1,
          },
        }
      }

      const nextCursor = state.cursor + 1
      const completed = nextCursor >= state.target.length
      return {
        ...state,
        status: completed ? 'completed' : 'running',
        cursor: nextCursor,
        correctAttempts: state.correctAttempts + 1,
        currentError: null,
        lastCode: action.code ?? null,
        activeElapsedMs: completed ? addActiveTime(
          { ...state, activeStartedAt: startedAt },
          action.at,
        ) : state.activeElapsedMs,
        activeStartedAt: completed ? null : startedAt,
        perKey: {
          ...state.perKey,
          [expected]: {
            attempts: keyStats.attempts + 1,
            errors: keyStats.errors,
          },
        },
      }
    }
    case 'BACKSPACE':
      if (state.status !== 'running' || state.currentError === null) {
        return state
      }
      return {
        ...state,
        backspaceCount: state.backspaceCount + 1,
        currentError: null,
      }
    case 'PAUSE':
      if (state.status !== 'running') {
        return state
      }
      return {
        ...state,
        status: 'paused',
        activeElapsedMs: addActiveTime(state, action.at),
        activeStartedAt: null,
      }
    case 'RESUME':
      if (state.status !== 'paused') {
        return state
      }
      return {
        ...state,
        status: 'running',
        activeStartedAt: action.at,
      }
    case 'ABANDON':
      if (state.status === 'completed' || state.status === 'abandoned') {
        return state
      }
      return {
        ...state,
        status: 'abandoned',
        activeElapsedMs:
          state.status === 'running'
            ? addActiveTime(state, action.at)
            : state.activeElapsedMs,
        activeStartedAt: null,
      }
    case 'RESTART':
      return createPracticeState(state.target, state.config)
    case 'SEEK': {
      const nextState = createPracticeState(state.target, state.config)
      return {
        ...nextState,
        cursor:
          state.target.length === 0
            ? 0
            : Math.min(Math.max(action.cursor, 0), state.target.length - 1),
      }
    }
    default:
      return state
  }
}
