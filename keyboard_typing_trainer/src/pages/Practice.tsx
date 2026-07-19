import {
  ArrowLeft,
  Eye,
  EyeOff,
  MapPin,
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
  findTargetCursorAtSourceOffset,
  findCurrentLearningSegment,
  getSourceCursor,
} from '../domain/learningSupport'
import {
  getCharacterSpeechLabel,
  getWordRangeAtCursor,
} from '../domain/text'
import type { SessionRecord } from '../domain/types'
import { useElapsedTime } from '../hooks/useElapsedTime'
import { useI18n } from '../i18n'
import {
  clearPracticeDraft,
  loadPracticeDraft,
  savePracticeDraft,
} from '../services/practiceDraft'
import { speech } from '../services/speech'
import {
  TYPING_CHARACTER_SPEECH_DELAY_MS,
  speakTypingSpeechPrompt,
} from '../services/typingSpeech'

const ACTIVE_PRACTICE_KEY = 'key-trail-active-practice'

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
  const practiceId = `${kind ?? 'unknown'}:${id ?? 'unknown'}`
  const contentFingerprint =
    material?.contentHash ?? `course:${course?.id ?? 'unknown'}`
  const config = useMemo(
    () => ({
      caseSensitive: course?.caseSensitive ?? true,
      practiceLowercase: course ? true : settings.practiceLowercase,
      practiceUppercase: course ? true : settings.practiceUppercase,
      practiceNumbers: course ? true : settings.practiceNumbers,
      practiceSymbols: course ? true : settings.practiceSymbols,
      practiceWhitespace: course !== undefined,
      fingerHints: settings.fingerHints,
      speechMode: settings.speechMode,
      speakCharacters: settings.speakCharacters,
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
  const [restoredDraft, setRestoredDraft] = useState(false)
  const [positionPickerOpen, setPositionPickerOpen] = useState(false)
  const [positionOffset, setPositionOffset] = useState(0)
  const [speechActivationTick, setSpeechActivationTick] = useState(0)
  const [needsPhysicalKeyboardNotice] = useState(() =>
    window.matchMedia('(hover: none) and (pointer: coarse)').matches,
  )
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
  const speechCleanupTimer = useRef<number | null>(null)
  const pendingResultPath = useRef<string | null>(null)
  const lastQueuedWordStart = useRef<number | null>(null)
  const restorationKey = useRef<string | null>(null)
  const speechUserActivated = useRef(false)
  const saveInFlight = useRef(false)
  const completedSession = useRef<SessionRecord | null>(null)
  const mounted = useRef(false)
  const initialDataRevision = useRef(dataRevision)
  const elapsedMs = useElapsedTime(state)
  const sourceCursor = getSourceCursor(practiceDocument, state.cursor)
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

  const activateSpeechFromUserGesture = useCallback(() => {
    if (settings.speechMode === 'off') {
      return
    }
    speechUserActivated.current = true
    setSpeechActivationTick((tick) => tick + 1)
  }, [settings.speechMode])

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
      await speakTypingSpeechPrompt({ text: prompt, priority })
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
          }, TYPING_CHARACTER_SPEECH_DELAY_MS)
        } else {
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
    state,
    text.practice.saveUnavailable,
    title,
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
      const key = `${practiceId}:${contentFingerprint}`
      if (restorationKey.current !== key) {
        restorationKey.current = key
        const draft = loadPracticeDraft(practiceId, contentFingerprint)
        if (draft !== undefined && draft.sourceOffset > 0) {
          const restoredCursor = findTargetCursorAtSourceOffset(
            practiceDocument,
            draft.sourceOffset,
          )
          dispatch({ type: 'SEEK', cursor: restoredCursor })
          setRestoredDraft(true)
        }
      }
      focusInput()
    }
  }, [
    config,
    contentFingerprint,
    courseLocked,
    focusInput,
    loading,
    practiceDocument,
    practiceId,
    target,
  ])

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
    if (state.status === 'completed') {
      clearPracticeDraft(practiceId)
      return
    }
    if (state.cursor > 0) {
      savePracticeDraft(practiceId, contentFingerprint, sourceCursor)
    }
  }, [
    contentFingerprint,
    practiceId,
    sourceCursor,
    state.cursor,
    state.status,
  ])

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

  useEffect(() => {
    if (speechCleanupTimer.current !== null) {
      window.clearTimeout(speechCleanupTimer.current)
      speechCleanupTimer.current = null
    }
    return () => {
      speechCleanupTimer.current = window.setTimeout(() => {
        speechCleanupTimer.current = null
        cancelSpeechPrompts()
      }, 0)
    }
  }, [cancelSpeechPrompts])

  useEffect(() => {
    if (settings.speechMode === 'off') {
      speechUserActivated.current = false
      lastSpeechCue.current = ''
      lastQueuedWordStart.current = null
      cancelSpeechPrompts()
      return
    }

    if (state.status === 'paused') {
      lastSpeechCue.current = ''
      lastQueuedWordStart.current = null
      cancelSpeechPrompts()
      return
    }

    if (!speechUserActivated.current) {
      return
    }

    if (
      !target ||
      state.currentError !== null ||
      !['ready', 'running'].includes(state.status)
    ) {
      if (state.status === 'completed') {
        pendingCharacterSpeech.current = null
        flushResultNavigation()
      }
      return
    }

    const cue = `${kind ?? ''}:${id ?? ''}:${state.status}:${state.cursor}`
    if (lastSpeechCue.current === cue) {
      return
    }
    lastSpeechCue.current = cue

    const wordRange = getWordRangeAtCursor(
      practiceDocument.source,
      sourceCursor,
    )
    const wordChanged =
      wordRange !== undefined &&
      wordRange.start !== lastQueuedWordStart.current
    pendingCharacterSpeech.current =
      config.speakCharacters && target[state.cursor] !== undefined
        ? getCharacterSpeechLabel(target[state.cursor])
        : null

    if (wordChanged && wordRange !== undefined) {
      lastQueuedWordStart.current = wordRange.start
      pendingWordSpeech.current.push(wordRange.word)
      clearSpeechTimer()
      if (speechBusy.current === 'character') {
        speech.cancel()
      } else if (speechBusy.current === null) {
        void playPendingSpeech()
      }
    } else if (
      pendingCharacterSpeech.current !== null &&
      speechBusy.current === null
    ) {
      clearSpeechTimer()
      speechTimer.current = window.setTimeout(() => {
        speechTimer.current = null
        void playPendingSpeech()
      }, TYPING_CHARACTER_SPEECH_DELAY_MS)
    }
  }, [
    cancelSpeechPrompts,
    clearSpeechTimer,
    config.speakCharacters,
    flushResultNavigation,
    id,
    kind,
    playPendingSpeech,
    practiceDocument.source,
    settings.speechMode,
    speechActivationTick,
    sourceCursor,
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
      activateSpeechFromUserGesture()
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
    activateSpeechFromUserGesture()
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
    sourceCursor,
  )
  const maximumPosition = Math.max(practiceDocument.source.length - 1, 0)
  const selectedTargetCursor = findTargetCursorAtSourceOffset(
    practiceDocument,
    positionOffset,
  )
  const selectedSourceCursor = getSourceCursor(
    practiceDocument,
    selectedTargetCursor,
  )
  const previewStart = Math.max(0, selectedSourceCursor - 80)
  const previewEnd = Math.min(
    practiceDocument.source.length,
    selectedSourceCursor + 120,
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
          disabled={state.status === 'completed'}
          onClick={() => {
            setPositionOffset(Math.min(sourceCursor, maximumPosition))
            setPositionPickerOpen(true)
          }}
        >
          <MapPin aria-hidden="true" />
          {text.practice.choosePosition}
        </button>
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
              cancelSpeechPrompts()
              lastSpeechCue.current = ''
              lastQueuedWordStart.current = null
              clearPracticeDraft(practiceId)
              setRestoredDraft(false)
              setPositionPickerOpen(false)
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

      {restoredDraft && (
        <div className="inline-notice" role="status">
          {text.practice.restoredNotice}
        </div>
      )}

      {positionPickerOpen && (
        <section
          className="position-picker paper-panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby="position-picker-title"
        >
          <div>
            <span className="eyebrow">{text.practice.choosePosition}</span>
            <h2 id="position-picker-title">{text.practice.positionTitle}</h2>
            <p>{text.practice.positionDescription}</p>
          </div>
          <label>
            <span>
              {text.practice.sourcePosition(
                selectedSourceCursor,
                practiceDocument.source.length,
              )}
            </span>
            <input
              type="range"
              min="0"
              max={maximumPosition}
              value={positionOffset}
              onChange={(event) =>
                setPositionOffset(Number(event.target.value))
              }
            />
          </label>
          <p className="position-preview" aria-live="polite">
            {previewStart > 0 && '...'}
            {practiceDocument.source.slice(
              previewStart,
              selectedSourceCursor,
            )}
            <mark>
              {practiceDocument.source[selectedSourceCursor] ?? ''}
            </mark>
            {practiceDocument.source.slice(
              selectedSourceCursor + 1,
              previewEnd,
            )}
            {previewEnd < practiceDocument.source.length && '...'}
          </p>
          <div className="button-row">
            <button
              className="button button-primary"
              type="button"
              onClick={() => {
                const hasAttempt =
                  state.correctAttempts > 0 || state.errorAttempts > 0
                if (
                  hasAttempt &&
                  !window.confirm(text.practice.seekConfirm)
                ) {
                  return
                }
                cancelSpeechPrompts()
                lastSpeechCue.current = ''
                lastQueuedWordStart.current = null
                setRestoredDraft(false)
                dispatch({
                  type: 'SEEK',
                  cursor: selectedTargetCursor,
                })
                if (selectedTargetCursor > 0) {
                  savePracticeDraft(
                    practiceId,
                    contentFingerprint,
                    selectedSourceCursor,
                  )
                } else {
                  clearPracticeDraft(practiceId)
                }
                setPositionPickerOpen(false)
                focusInput()
              }}
            >
              {text.practice.startHere}
            </button>
            <button
              className="button button-quiet"
              type="button"
              onClick={() => {
                setPositionPickerOpen(false)
                focusInput()
              }}
            >
              {text.practice.cancelPosition}
            </button>
          </div>
        </section>
      )}

      <div
        className="typing-surface"
        onClick={() => {
          activateSpeechFromUserGesture()
          focusInput()
        }}
        aria-label={text.practice.typingSurface}
      >
        <PracticeText
          source={practiceDocument.source}
          sourceCursor={sourceCursor}
          targetCursor={state.cursor}
          targetLength={target.length}
          currentCharacter={currentCharacter ?? ''}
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
