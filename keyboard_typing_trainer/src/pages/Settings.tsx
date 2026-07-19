import {
  AlertCircle,
  CheckCircle2,
  Database,
  Eye,
  FileLock2,
  Gauge,
  Languages,
  Trash2,
  Volume2,
} from 'lucide-react'
import { useState } from 'react'
import { useAppData } from '../context/appData'
import type {
  AppSettings,
  PracticeCharacterSet,
  UiLanguage,
} from '../domain/types'
import { getCharacterSpeechLabel } from '../domain/text'
import { useI18n } from '../i18n'
import {
  buildTypingSpeechPrompts,
  playTypingSpeechPrompts,
} from '../services/typingSpeech'

interface SettingToggleProps {
  checked: boolean
  label: string
  description: string
  disabled?: boolean
  onChange: (checked: boolean) => void
}

function SettingToggle({
  checked,
  label,
  description,
  disabled = false,
  onChange,
}: SettingToggleProps) {
  return (
    <label className="setting-toggle">
      <span>
        <strong>{label}</strong>
        <small>{description}</small>
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="toggle-track" aria-hidden="true">
        <span />
      </span>
    </label>
  )
}

interface SettingSelectProps {
  label: string
  description: string
  value: UiLanguage
  onChange: (value: UiLanguage) => void
}

function SettingSelect({
  label,
  description,
  value,
  onChange,
}: SettingSelectProps) {
  return (
    <label className="setting-select">
      <span>
        <strong>{label}</strong>
        <small>{description}</small>
      </span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as UiLanguage)}
      >
        <option value="en">English</option>
        <option value="zh">中文</option>
      </select>
    </label>
  )
}

export default function Settings() {
  const {
    settings,
    updateSettings,
    resetHistory,
    resetEverything,
    storagePersistent,
  } = useAppData()
  const { text } = useI18n()
  const [dataMessage, setDataMessage] = useState<string | null>(null)
  const [dataError, setDataError] = useState<string | null>(null)
  const [clearingData, setClearingData] = useState(false)
  const [speechTestStatus, setSpeechTestStatus] = useState<
    'idle' | 'playing' | 'success' | 'failed'
  >('idle')
  const [speechTestMessage, setSpeechTestMessage] = useState<string | null>(
    null,
  )

  function patchSettings(patch: Partial<AppSettings>) {
    void updateSettings({ ...settings, ...patch })
  }

  const characterSetKeys: Array<keyof PracticeCharacterSet> = [
    'practiceLowercase',
    'practiceUppercase',
    'practiceNumbers',
    'practiceSymbols',
  ]
  const selectedCharacterSets = characterSetKeys.filter(
    (key) => settings[key],
  ).length

  function patchCharacterSet(
    key: keyof PracticeCharacterSet,
    checked: boolean,
  ) {
    if (!checked && selectedCharacterSets === 1) {
      return
    }
    patchSettings({ [key]: checked } as Partial<AppSettings>)
  }

  async function clearLocalData(kind: 'history' | 'everything') {
    setClearingData(true)
    setDataMessage(null)
    setDataError(null)
    try {
      if (kind === 'history') {
        await resetHistory()
        setDataMessage(text.settings.historyCleared)
      } else {
        await resetEverything()
        setDataMessage(text.settings.allCleared)
      }
    } catch (reason) {
      setDataError(
        reason instanceof Error
          ? reason.message
          : text.settings.clearFailed,
      )
    } finally {
      setClearingData(false)
    }
  }

  async function testSpeech() {
    setSpeechTestStatus('playing')
    setSpeechTestMessage(text.settings.speechTestPlaying)
    try {
      await playTypingSpeechPrompts(
        buildTypingSpeechPrompts({
          word: 'trail',
          character: getCharacterSpeechLabel('t'),
          speakCharacters: settings.speakCharacters,
        }),
      )
      setSpeechTestStatus('success')
      setSpeechTestMessage(text.settings.speechTestSuccess)
    } catch {
      setSpeechTestStatus('failed')
      setSpeechTestMessage(text.settings.speechTestFailed)
    }
  }

  return (
    <div>
      <header className="page-heading">
        <div>
          <span className="eyebrow">{text.settings.eyebrow}</span>
          <h1>{text.settings.title}</h1>
          <p>{text.settings.intro}</p>
        </div>
      </header>

      <div className="settings-grid">
        <section className="settings-card">
          <div className="settings-card-heading">
            <Languages aria-hidden="true" />
            <div>
              <span className="eyebrow">{text.settings.languageEyebrow}</span>
              <h2>{text.settings.languageTitle}</h2>
            </div>
          </div>
          <SettingSelect
            value={settings.language}
            label={text.settings.languageLabel}
            description={text.settings.languageDescription}
            onChange={(language) => patchSettings({ language })}
          />
          <SettingToggle
            checked={settings.showChineseSupport}
            label={text.settings.chineseSupportLabel}
            description={text.settings.chineseSupportDescription}
            onChange={(showChineseSupport) =>
              patchSettings({ showChineseSupport })
            }
          />
        </section>

        <section className="settings-card">
          <div className="settings-card-heading">
            <Eye aria-hidden="true" />
            <div>
              <span className="eyebrow">{text.settings.guideEyebrow}</span>
              <h2>{text.settings.guideTitle}</h2>
            </div>
          </div>
          <SettingToggle
            checked={settings.fingerHints}
            label={text.settings.fingerHintsLabel}
            description={text.settings.fingerHintsDescription}
            onChange={(fingerHints) => patchSettings({ fingerHints })}
          />
          <SettingToggle
            checked={settings.reduceMotion}
            label={text.settings.reduceMotionLabel}
            description={text.settings.reduceMotionDescription}
            onChange={(reduceMotion) => patchSettings({ reduceMotion })}
          />
        </section>

        <section className="settings-card">
          <div className="settings-card-heading">
            <Volume2 aria-hidden="true" />
            <div>
              <span className="eyebrow">{text.settings.speechEyebrow}</span>
              <h2>{text.settings.speechTitle}</h2>
            </div>
          </div>
          <SettingToggle
            checked={settings.speechMode !== 'off'}
            label={text.settings.speechLabel}
            description={text.settings.speechDescription}
            onChange={(enabled) =>
              patchSettings({ speechMode: enabled ? 'automatic' : 'off' })
            }
          />
          <SettingToggle
            checked={settings.speakCharacters}
            disabled={settings.speechMode === 'off'}
            label={text.settings.speakCharactersLabel}
            description={text.settings.speakCharactersDescription}
            onChange={(speakCharacters) =>
              patchSettings({ speakCharacters })
            }
          />
          <p className="settings-note">{text.settings.speechNote}</p>
          <div className="speech-test-actions">
            <button
              className="button button-secondary"
              type="button"
              disabled={speechTestStatus === 'playing'}
              onClick={() => void testSpeech()}
            >
              <Volume2 aria-hidden="true" />
              {speechTestStatus === 'playing'
                ? text.settings.speechTestPlaying
                : text.settings.speechTestButton}
            </button>
          </div>
          {speechTestMessage && (
            <div
              className={`inline-notice${
                speechTestStatus === 'failed'
                  ? ' inline-notice-error'
                  : speechTestStatus === 'success'
                    ? ' inline-notice-success'
                    : ''
              }`}
              role={speechTestStatus === 'failed' ? 'alert' : 'status'}
            >
              {speechTestStatus === 'failed' ? (
                <AlertCircle aria-hidden="true" />
              ) : speechTestStatus === 'success' ? (
                <CheckCircle2 aria-hidden="true" />
              ) : (
                <Volume2 aria-hidden="true" />
              )}
              {speechTestMessage}
            </div>
          )}
        </section>

        <section className="settings-card">
          <div className="settings-card-heading">
            <Gauge aria-hidden="true" />
            <div>
              <span className="eyebrow">{text.settings.matchingEyebrow}</span>
              <h2>{text.settings.matchingTitle}</h2>
            </div>
          </div>
          <p className="settings-note">{text.settings.characterSetNote}</p>
          {characterSetKeys.map((key) => (
            <SettingToggle
              key={key}
              checked={settings[key]}
              disabled={settings[key] && selectedCharacterSets === 1}
              label={text.settings.characterSet[key].label}
              description={text.settings.characterSet[key].description}
              onChange={(checked) => patchCharacterSet(key, checked)}
            />
          ))}
        </section>

        <section className="settings-card privacy-card">
          <div className="settings-card-heading">
            <FileLock2 aria-hidden="true" />
            <div>
              <span className="eyebrow">{text.settings.privacyEyebrow}</span>
              <h2>{text.settings.privacyTitle}</h2>
            </div>
          </div>
          <div className="storage-status">
            <Database aria-hidden="true" />
            <span>
              <strong>
                {storagePersistent
                  ? text.settings.persistentStorage
                  : text.settings.browserStorage}
              </strong>
              <small>{text.settings.localOnly}</small>
            </span>
          </div>
          <div className="danger-actions">
            <button
              className="button button-secondary"
              type="button"
              disabled={clearingData}
              onClick={() => {
                if (
                  window.confirm(text.settings.clearProgressConfirm)
                ) {
                  void clearLocalData('history')
                }
              }}
            >
              {text.settings.clearProgress}
            </button>
            <button
              className="button button-danger"
              type="button"
              disabled={clearingData}
              onClick={() => {
                if (
                  window.confirm(text.settings.clearEverythingConfirm)
                ) {
                  void clearLocalData('everything')
                }
              }}
            >
              <Trash2 aria-hidden="true" />
              {text.settings.clearEverything}
            </button>
          </div>
          {dataMessage && (
            <div className="inline-notice inline-notice-success" role="status">
              <CheckCircle2 aria-hidden="true" />
              {dataMessage}
            </div>
          )}
          {dataError && (
            <div className="inline-notice inline-notice-error" role="alert">
              <AlertCircle aria-hidden="true" />
              {dataError}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
