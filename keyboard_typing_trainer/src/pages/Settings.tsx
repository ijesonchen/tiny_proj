import {
  AlertCircle,
  CheckCircle2,
  Database,
  Eye,
  FileLock2,
  Gauge,
  Trash2,
  Volume2,
} from 'lucide-react'
import { useState } from 'react'
import { useAppData } from '../context/appData'
import type { AppSettings } from '../domain/types'

interface SettingToggleProps {
  checked: boolean
  label: string
  description: string
  onChange: (checked: boolean) => void
}

function SettingToggle({
  checked,
  label,
  description,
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
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="toggle-track" aria-hidden="true">
        <span />
      </span>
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
  const [dataMessage, setDataMessage] = useState<string | null>(null)
  const [dataError, setDataError] = useState<string | null>(null)
  const [clearingData, setClearingData] = useState(false)

  function patchSettings(patch: Partial<AppSettings>) {
    void updateSettings({ ...settings, ...patch })
  }

  async function clearLocalData(kind: 'history' | 'everything') {
    setClearingData(true)
    setDataMessage(null)
    setDataError(null)
    try {
      if (kind === 'history') {
        await resetHistory()
        setDataMessage('Practice history and course progress were cleared.')
      } else {
        await resetEverything()
        setDataMessage('All local Key Trail data was cleared.')
      }
    } catch (reason) {
      setDataError(
        reason instanceof Error
          ? reason.message
          : 'The local data could not be cleared.',
      )
    } finally {
      setClearingData(false)
    }
  }

  return (
    <div>
      <header className="page-heading">
        <div>
          <span className="eyebrow">A calm space that fits you</span>
          <h1>Settings</h1>
          <p>
            These choices stay in this browser. Advanced typing rules are here
            so the first lesson stays simple.
          </p>
        </div>
      </header>

      <div className="settings-grid">
        <section className="settings-card">
          <div className="settings-card-heading">
            <Eye aria-hidden="true" />
            <div>
              <span className="eyebrow">Guide</span>
              <h2>Display and motion</h2>
            </div>
          </div>
          <SettingToggle
            checked={settings.fingerHints}
            label="Show keyboard and finger guide"
            description="Highlight the next key with a written finger hint."
            onChange={(fingerHints) => patchSettings({ fingerHints })}
          />
          <SettingToggle
            checked={settings.reduceMotion}
            label="Reduce motion"
            description="Remove decorative movement and transitions."
            onChange={(reduceMotion) => patchSettings({ reduceMotion })}
          />
        </section>

        <section className="settings-card">
          <div className="settings-card-heading">
            <Volume2 aria-hidden="true" />
            <div>
              <span className="eyebrow">Optional helper</span>
              <h2>Speech</h2>
            </div>
          </div>
          <SettingToggle
            checked={settings.speechMode !== 'off'}
            label="Enable speech buttons"
            description="Speech may be handled by your browser or operating system."
            onChange={(enabled) =>
              patchSettings({ speechMode: enabled ? 'manual' : 'off' })
            }
          />
          <p className="settings-note">
            Key Trail does not send text itself. Your device's selected voice
            may use an online system service.
          </p>
        </section>

        <section className="settings-card">
          <div className="settings-card-heading">
            <Gauge aria-hidden="true" />
            <div>
              <span className="eyebrow">Advanced</span>
              <h2>Text matching</h2>
            </div>
          </div>
          <SettingToggle
            checked={settings.caseSensitive}
            label="Match capital letters"
            description="Imported texts require the same upper- or lowercase."
            onChange={(caseSensitive) => patchSettings({ caseSensitive })}
          />
          <SettingToggle
            checked={settings.skipNonLetters}
            label="Practice letters only"
            description="Skip numbers and punctuation in imported texts."
            onChange={(skipNonLetters) =>
              patchSettings({
                skipNonLetters,
                skipPunctuation: skipNonLetters
                  ? false
                  : settings.skipPunctuation,
              })
            }
          />
          <SettingToggle
            checked={settings.skipPunctuation}
            label="Skip punctuation"
            description="Keep letters and numbers, but remove punctuation."
            onChange={(skipPunctuation) =>
              patchSettings({
                skipPunctuation,
                skipNonLetters: skipPunctuation
                  ? false
                  : settings.skipNonLetters,
              })
            }
          />
        </section>

        <section className="settings-card privacy-card">
          <div className="settings-card-heading">
            <FileLock2 aria-hidden="true" />
            <div>
              <span className="eyebrow">Privacy</span>
              <h2>Local data</h2>
            </div>
          </div>
          <div className="storage-status">
            <Database aria-hidden="true" />
            <span>
              <strong>
                {storagePersistent
                  ? 'Persistent storage granted'
                  : 'Browser-managed storage'}
              </strong>
              <small>
                No account, ads, analytics, remote fonts, or uploaded practice
                text.
              </small>
            </span>
          </div>
          <div className="danger-actions">
            <button
              className="button button-secondary"
              type="button"
              disabled={clearingData}
              onClick={() => {
                if (
                  window.confirm(
                    'Clear saved results, stars, and course progress?',
                  )
                ) {
                  void clearLocalData('history')
                }
              }}
            >
              Clear progress
            </button>
            <button
              className="button button-danger"
              type="button"
              disabled={clearingData}
              onClick={() => {
                if (
                  window.confirm(
                    'Clear every local material, result, setting, and offline cache?',
                  )
                ) {
                  void clearLocalData('everything')
                }
              }}
            >
              <Trash2 aria-hidden="true" />
              Clear everything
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
