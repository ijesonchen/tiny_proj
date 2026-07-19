import {
  ArrowLeft,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { LearningSupportPanel } from '../components/LearningSupportPanel'
import { PracticeText } from '../components/PracticeText'
import { VirtualKeyboard } from '../components/VirtualKeyboard'
import { useAppData } from '../context/appData'
import { getCourse } from '../data/courses'
import { formatDuration, formatPercent, calculateMetrics } from '../domain/metrics'
import {
  createPracticeState,
  practiceReducer,
} from '../domain/practiceEngine'
import {
  buildPracticeDocument,
  findCurrentLearningSegment,
} from '../domain/learningSupport'
import {
  getCharacterSpeechLabel,
  getCompletedWordBeforeCursor,
} from '../domain/text'
import type { SessionRecord } from '../domain/types'
import { useElapsedTime } from '../hooks/useElapsedTime'
import { useI18n } from '../i18n'
import { speech } from '../services/speech'

const ACTIVE_PRACTICE_KEY = 'key-trail-active-practice'
const CHARACTER_SPEECH_DELAY_MS = 140

export default function Practice() {
  const { kind, id } = useParams()
  const navigate = useNavigate()
  const {
    materials,
    settings,
    completeSession,
    dataRevision,
    loading,
    progress,
  } = useAppData()
  const { language, text } = useI18n()
  const course = kind === 'course' && id ? getCourse(id) : undefined
  const material =
    kind === 'material'
      ? materials.find((entry) => entry.id === id)
      : undefined
  const content = course?.target ?? material?.normalizedText ?? ''
  const title = course?.title ?? material?.title ?? 'Practice'
  const config = useMemo(
    () => ({
      caseSensitive: course?.caseSensitive ?? settings.caseSensitive,
      skipNonLetters: course ? false : settings.skipNonLetters,
      skipPunctuation: course ? false : settings.skipPunctuation,
      fingerHints: settings.fingerHints,
      speechMode: settings.speechMode,
    }),
    [course, settings],
  )
  const practiceDocument = useMemo(
    () =>
      buildPracticeDocument(
        content,
        material?.learningSupport,
        config,
      ),
    [config, content, material?.learningSupport],
  )
  const target = practiceDocument.target
  const [state, dispatch] = useReducer(
    practiceReducer,
    undefined,
    () => createPracticeState(target, config),
  )
  const [hintsVisible, setHintsVisible] = useState(settings.fingerHints)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [speechError, setSpeechError] = useState<string | null>(null)
  const [saveStatus, setSaveStatus] = useState<
    'idle' | 'saving' | 'failed'
  >('idle')
  const [inputFocused, setInputFocused] = useState(false)
  const [needsPhysicalKeyboardNotice] = useState(() =>
    window.matchMedia('(hover: none) and (pointer: coarse)').matches,
  )
  const [abandonedNotice] = useState(() => {
    return sessionStorage.getItem(ACTIVE_PRACTICE_KEY) === 'true'
  })
  const [sessionId] = useState(() => crypto.randomUUID())
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const continueRef = useRef<HTMLButtonElement>(null)
  const pendingCode = useRef<string | null>(null)
  const compositionActive = useRef(false)
  const ignoreCompositionCommit = useRef(false)
  const lastSpeechCue = useRef('')
  const speechTimer = useRef<number | null>(null)
  const speechBusy = useRef<'character' | 'word' | null>(null)
  const pendingCharacterSpeech = useRef<string | null>(null)
  const pendingWordSpeech = useRef<string[]>([])
  const speechGeneration = useRef(0)
  const completionSpeechPending = useRef(false)
  const pendingResultPath = useRef<string | null>(null)
  const saveInFlight = useRef(false)
  const completedSession = useRef<SessionRecord | null>(null)
  const mounted = useRef(false)
  const initialDataRevision = useRef(dataRevision)
  const elapsedMs = useElapsedTime(state)
  const liveAccuracy =
    state.correctAttempts + state.errorAttempts === 0
      ? 1
      : state.correctAttempts /
        (state.correctAttempts + state.errorAttempts)
  const courseProgress = course
    ? progress.find((entry) => entry.courseId === course.id)
    : undefined
  const courseLocked = course !== undefined && !courseProgress?.unlocked

  const focusInput = useCallback(() => {
    window.setTimeout(() => inputRef.current?.focus(), 0)
  }, [])

  const clearSpeechTimer = useCallback(() => {
    if (speechTimer.current !== null) {
      window.clearTimeout(speechTimer.current)
      speechTimer.current = null
    }
  }, [])

  const flushResultNavigation = useCallback(() => {
    const path = pendingResultPath.current
    if (
      path === null ||
      completionSpeechPending.current ||
      speechBusy.current !== null ||
      pendingWordSpeech.current.length > 0 ||
      pendingCharacterSpeech.current !== null ||
      speechTimer.current !== null
    ) {
      return
    }
    pendingResultPath.current = null
    navigate(path, { replace: true })
  }, [navigate])

  const playPendingSpeech = useCallback(async () => {
    if (speechBusy.current !== null) {
      return
    }
    const generation = speechGeneration.current
    const word = pendingWordSpeech.current.shift() ?? null
    const prompt =
      word ?? pendingCharacterSpeech.current
    if (prompt === null) {
      return
    }
    const priority = word === null ? 'character' : 'word'
    if (priority === 'character') {
      pendingCharacterSpeech.current = null
    }
    speechBusy.current = priority
    setSpeechError(null)

    try {
      await speech.speak(prompt)
    } catch {
      if (speechGeneration.current === generation) {
        setSpeechError(text.practice.speechUnavailable)
      }
    } finally {
      if (speechGeneration.current === generation) {
        speechBusy.current = null
        if (pendingWordSpeech.current.length > 0) {
          void playPendingSpeech()
        } else if (pendingCharacterSpeech.current !== null) {
          clearSpeechTimer()
          speechTimer.current = window.setTimeout(() => {
            speechTimer.current = null
            void playPendingSpeech()
          }, CHARACTER_SPEECH_DELAY_MS)
        } else {
          completionSpeechPending.current = false
          flushResultNavigation()
        }
      }
    }
  }, [
    clearSpeechTimer,
    flushResultNavigation,
    text.practice.speechUnavailable,
  ])

  const cancelSpeechPrompts = useCallback(() => {
    speechGeneration.current += 1
    clearSpeechTimer()
    pendingCharacterSpeech.current = null
    pendingWordSpeech.current = []
    speechBusy.current = null
    speech.cancel()
  }, [clearSpeechTimer])

  const saveCompletedPractice = useCallback(() => {
    if (state.status !== 'completed' || saveInFlight.current) {
      return
    }
    if (completedSession.current === null) {
      const metrics = calculateMetrics(state)
      completionSpeechPending.current =
        settings.speechMode !== 'off' &&
        getCompletedWordBeforeCursor(target, state.cursor) !== ''
      completedSession.current = {
        ...metrics,
        id: sessionId,
        title,
        courseId: course?.id,
        materialId: material?.id,
        materialOrigin: material?.origin,
        completedAt: new Date().toISOString(),
        perKey: state.perKey,
        errorPairs: state.errorPairs,
      }
    }

    const session = completedSession.current
    saveInFlight.current = true
    setSaveStatus('saving')
    setSaveError(null)
    void completeSession(session)
      .then(() => {
        if (mounted.current) {
          pendingResultPath.current = `/result/${session.id}`
          flushResultNavigation()
        }
      })
      .catch((reason) => {
        saveInFlight.current = false
        if (mounted.current) {
          setSaveStatus('failed')
          setSaveError(
            reason instanceof Error
              ? reason.message
              : text.practice.saveUnavailable,
          )
        }
      })
  }, [
    completeSession,
    course?.id,
    flushResultNavigation,
    material?.id,
    material?.origin,
    sessionId,
    settings.speechMode,
    state,
    text.practice.saveUnavailable,
    title,
    target,
  ])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    if (dataRevision !== initialDataRevision.current) {
      mounted.current = false
      dispatch({ type: 'ABANDON', at: Date.now() })
      sessionStorage.removeItem(ACTIVE_PRACTICE_KEY)
      navigate('/library', { replace: true })
    }
  }, [dataRevision, navigate])

  useEffect(() => {
    if (!loading && target && !courseLocked) {
      dispatch({ type: 'LOAD_TARGET', target, config })
      focusInput()
    }
  }, [config, courseLocked, focusInput, loading, target])

  useEffect(() => {
    const pauseOnBlur = () => dispatch({ type: 'PAUSE', at: Date.now() })
    window.addEventListener('blur', pauseOnBlur)
    return () => window.removeEventListener('blur', pauseOnBlur)
  }, [])

  useEffect(() => {
    if (state.status === 'paused') {
      continueRef.current?.focus()
    }
  }, [state.status])

  useEffect(() => {
    if (state.status === 'running' || state.status === 'paused') {
      sessionStorage.setItem(ACTIVE_PRACTICE_KEY, 'true')
    } else {
      sessionStorage.removeItem(ACTIVE_PRACTICE_KEY)
    }
  }, [state.status])

  useEffect(() => {
    if (
      state.status === 'completed' &&
      saveStatus === 'idle' &&
      dataRevision === initialDataRevision.current
    ) {
      saveCompletedPractice()
    }
  }, [
    dataRevision,
    saveCompletedPractice,
    saveStatus,
    state.status,
  ])

  useEffect(() => () => cancelSpeechPrompts(), [cancelSpeechPrompts])

  useEffect(() => {
    if (settings.speechMode === 'off' || state.status === 'paused') {
      lastSpeechCue.current = ''
      cancelSpeechPrompts()
      return
    }

    if (
      !target ||
      state.currentError !== null ||
      !['ready', 'running', 'completed'].includes(state.status)
    ) {
      return
    }

    const cue = `${kind ?? ''}:${id ?? ''}:${state.status}:${state.cursor}`
    if (lastSpeechCue.current === cue) {
      return
    }
    lastSpeechCue.current = cue

    const completedWord = getCompletedWordBeforeCursor(target, state.cursor)
    let nextCharacterPrompt: string | null = null
    if (state.status !== 'completed') {
      const nextCharacter = target[state.cursor]
      if (nextCharacter !== undefined) {
        nextCharacterPrompt = getCharacterSpeechLabel(nextCharacter)
      }
    }

    pendingCharacterSpeech.current = nextCharacterPrompt
    if (completedWord) {
      pendingWordSpeech.current.push(completedWord)
      clearSpeechTimer()
      if (speechBusy.current === 'character') {
        speech.cancel()
      } else if (speechBusy.current === null) {
        void playPendingSpeech()
      }
    } else if (speechBusy.current === null) {
      clearSpeechTimer()
      speechTimer.current = window.setTimeout(() => {
        speechTimer.current = null
        void playPendingSpeech()
      }, CHARACTER_SPEECH_DELAY_MS)
    }
  }, [
    cancelSpeechPrompts,
    clearSpeechTimer,
    id,
    kind,
    playPendingSpeech,
    settings.speechMode,
    state.currentError,
    state.cursor,
    state.status,
    target,
  ])

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.repeat) {
      pendingCode.current = null
      event.preventDefault()
      return
    }
    if (
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229
    ) {
      pendingCode.current = null
      return
    }
    compositionActive.current = false
    ignoreCompositionCommit.current = false
    event.currentTarget.value = ''
    if (event.key === 'Backspace') {
      pendingCode.current = null
      event.preventDefault()
      dispatch({ type: 'BACKSPACE' })
    } else if (event.key === 'Escape') {
      pendingCode.current = null
      event.preventDefault()
      dispatch({ type: 'PAUSE', at: Date.now() })
    } else if (event.key === 'Enter') {
      pendingCode.current = null
      event.preventDefault()
    } else if (
      event.key.length === 1 &&
      /^[\x20-\x7E]$/.test(event.key) &&
      !event.ctrlKey &&
      !event.altKey &&
      !event.metaKey
    ) {
      event.preventDefault()
      sessionStorage.setItem(ACTIVE_PRACTICE_KEY, 'true')
      dispatch({
        type: 'INPUT',
        value: event.key,
        code: event.code,
        at: Date.now(),
      })
      pendingCode.current = null
    } else {
      pendingCode.current = null
    }
  }

  function handleInput(event: FormEvent<HTMLTextAreaElement>) {
    const value = event.currentTarget.value
    event.currentTarget.value = ''
    const inputEvent = event.nativeEvent as InputEvent
    if (
      compositionActive.current ||
      ignoreCompositionCommit.current ||
      inputEvent.isComposing ||
      inputEvent.inputType === 'insertCompositionText' ||
      inputEvent.inputType === 'insertFromComposition'
    ) {
      return
    }
    if (value.length !== 1 || state.status === 'paused') {
      return
    }
    sessionStorage.setItem(ACTIVE_PRACTICE_KEY, 'true')
    dispatch({
      type: 'INPUT',
      value,
      code: pendingCode.current ?? undefined,
      at: Date.now(),
    })
    pendingCode.current = null
  }

  const currentCharacter = target[state.cursor]
  const currentLearningSegment = findCurrentLearningSegment(
    practiceDocument.ranges,
    state.cursor,
  )
  const currentCharacterLabel =
    currentCharacter === ' ' ? text.common.space : currentCharacter
  const practiceAnnouncement =
    state.status === 'completed'
      ? saveStatus === 'failed'
        ? text.practice.completeUnsaved
        : text.practice.completeSaving
      : state.currentError
        ? text.practice.incorrect(currentCharacterLabel)
        : text.practice.nextCharacter(currentCharacterLabel)

  if (loading) {
    return <div className="page-loading">{text.practice.loading}</div>
  }
  if (!course && !material) {
    return (
      <div className="not-found paper-panel">
        <h1>{text.practice.missingTitle}</h1>
        <p>{text.practice.missingBody}</p>
        <Link className="button button-primary" to="/library">
          {text.common.returnToLibrary}
        </Link>
      </div>
    )
  }
  if (courseLocked) {
    return (
      <div className="not-found paper-panel">
        <h1>{text.practice.lockedTitle}</h1>
        <p>{text.practice.lockedBody}</p>
        <Link className="button button-primary" to="/library">
          {text.practice.returnToCoursePath}
        </Link>
      </div>
    )
  }
  if (!target) {
    return (
      <div className="not-found paper-panel">
        <h1>{text.practice.emptyTitle}</h1>
        <p>{text.practice.emptyBody}</p>
        <Link className="button button-primary" to="/library">
          {text.common.returnToLibrary}
        </Link>
      </div>
    )
  }

  return (
    <div
      className={`practice-page${inputFocused ? ' typing-focused' : ''}`}
    >
      <header className="practice-header">
        <Link className="icon-text-link" to="/library">
          <ArrowLeft aria-hidden="true" />
          {text.practice.leaveTrail}
        </Link>
        <div className="practice-title">
          <span className="eyebrow">
            {course ? text.practice.courseOf(course.order) : text.practice.myMaterials}
          </span>
          <h1>{title}</h1>
        </div>
        <div className="practice-live-stats" aria-label={text.practice.liveStats}>
          <span>
            <small>{text.practice.accuracy}</small>
            <strong>{formatPercent(liveAccuracy)}</strong>
          </span>
          <span>
            <small>{text.practice.errors}</small>
            <strong>{state.errorAttempts}</strong>
          </span>
          <span>
            <small>{text.practice.time}</small>
            <strong>{formatDuration(elapsedMs)}</strong>
          </span>
        </div>
      </header>

      {needsPhysicalKeyboardNotice && (
        <div className="inline-notice" role="note">
          {text.practice.physicalKeyboardNotice}
        </div>
      )}

      <div className="practice-toolbar" aria-label={text.practice.controls}>
        <span
          className={`typing-focus-status${
            inputFocused ? ' typing-focus-status-active' : ''
          }`}
          aria-live="polite"
        >
          {inputFocused ? text.practice.typingActive : text.practice.selectContinue}
        </span>
        <button
          className="tool-button"
          type="button"
          onClick={() => {
            setHintsVisible((visible) => !visible)
            focusInput()
          }}
        >
          {hintsVisible ? <EyeOff /> : <Eye />}
          {hintsVisible ? text.practice.hideGuide : text.practice.showGuide}
        </button>
        {settings.speechMode !== 'off' && (
          <span className="tool-status">
            <Volume2 aria-hidden="true" />
            {text.practice.automaticSpeechOn}
          </span>
        )}
        <button
          className="tool-button"
          type="button"
          disabled={
            state.status === 'ready' || state.status === 'completed'
          }
          onClick={() => {
            if (state.status === 'paused') {
              dispatch({ type: 'RESUME', at: Date.now() })
              focusInput()
            } else {
              dispatch({ type: 'PAUSE', at: Date.now() })
            }
          }}
        >
          {state.status === 'paused' ? <Play /> : <Pause />}
          {state.status === 'paused'
            ? text.practice.continue
            : text.practice.pause}
        </button>
        <button
          className="tool-button"
          type="button"
          disabled={state.status === 'completed'}
          onClick={() => {
            const confirmed = window.confirm(text.practice.restartConfirm)
            if (confirmed) {
              lastSpeechCue.current = ''
              dispatch({ type: 'RESTART', at: Date.now() })
              focusInput()
            } else if (state.status === 'paused') {
              window.setTimeout(() => continueRef.current?.focus(), 0)
            } else {
              focusInput()
            }
          }}
        >
          <RotateCcw aria-hidden="true" />
          {text.practice.restart}
        </button>
      </div>

      {abandonedNotice && (
        <div className="inline-notice" role="status">
          {text.practice.abandonedNotice}
        </div>
      )}

      <div
        className="typing-surface"
        onClick={focusInput}
        aria-label={text.practice.typingSurface}
      >
        <PracticeText
          target={target}
          cursor={state.cursor}
          currentError={state.currentError}
          progressLabel={text.practice.characterProgress}
        />
        {settings.showChineseSupport && currentLearningSegment && (
          <LearningSupportPanel
            segment={currentLearningSegment}
            title={text.practice.chineseSupportTitle}
            vocabularyTitle={text.practice.vocabularyTitle}
          />
        )}
      </div>
      <div
        className="visually-hidden"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {practiceAnnouncement}
      </div>

      <textarea
        ref={inputRef}
        className="typing-input-capture"
        aria-label={
          state.status === 'completed'
            ? text.practice.typingCompleteLabel
            : text.practice.typingNextLabel(currentCharacterLabel)
        }
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        disabled={state.status === 'paused' || state.status === 'completed'}
        onBeforeInput={(event) => {
          if (
            event.nativeEvent.inputType === 'insertFromPaste' ||
            event.nativeEvent.inputType === 'insertFromDrop'
          ) {
            event.preventDefault()
          }
        }}
        onCompositionStart={() => {
          compositionActive.current = true
          pendingCode.current = null
        }}
        onCompositionEnd={(event) => {
          compositionActive.current = false
          ignoreCompositionCommit.current = true
          event.currentTarget.value = ''
        }}
        onPaste={(event) => event.preventDefault()}
        onDrop={(event) => event.preventDefault()}
        onFocus={(event) => {
          compositionActive.current = false
          ignoreCompositionCommit.current = false
          pendingCode.current = null
          event.currentTarget.value = ''
          setInputFocused(true)
        }}
        onBlur={(event) => {
          compositionActive.current = false
          ignoreCompositionCommit.current = false
          pendingCode.current = null
          event.currentTarget.value = ''
          setInputFocused(false)
        }}
        onKeyDown={handleKeyDown}
        onInput={handleInput}
      />

      {saveError && (
        <div className="inline-notice inline-notice-error" role="alert">
          <span>{saveError}</span>
          <button
            className="button button-small button-secondary"
            type="button"
            onClick={saveCompletedPractice}
          >
            {text.practice.retrySaving}
          </button>
        </div>
      )}

      {speechError && (
        <div className="inline-notice inline-notice-error" role="alert">
          {speechError}
        </div>
      )}

      {state.status === 'paused' && (
        <section
          className="pause-card"
          role="dialog"
          aria-modal="false"
          aria-labelledby="pause-title"
        >
          <span className="eyebrow">{text.practice.pausedEyebrow}</span>
          <h2 id="pause-title">{text.practice.pausedTitle}</h2>
          <p>{text.practice.pausedBody}</p>
          <button
            ref={continueRef}
            className="button button-primary"
            type="button"
            onClick={() => {
              dispatch({ type: 'RESUME', at: Date.now() })
              focusInput()
            }}
          >
            <Play aria-hidden="true" />
            {text.practice.continuePractice}
          </button>
        </section>
      )}

      <VirtualKeyboard
        targetCharacter={
          state.config.caseSensitive
            ? (target[state.cursor] ?? '')
            : (target[state.cursor] ?? '').toLocaleLowerCase('en-US')
        }
        lastCode={state.lastCode}
        visible={hintsVisible}
        language={language}
      />
    </div>
  )
}
