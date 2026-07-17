import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FolderOpen,
  Upload,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useAppData } from '../context/appData'
import {
  canUseDirectoryPicker,
  filesFromInput,
  pickDirectoryFiles,
  prepareImport,
  type FileEntry,
  type ImportPreview,
} from '../services/fileImport'

export function ImportPanel() {
  const { importMaterials } = useAppData()
  const fileInput = useRef<HTMLInputElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [working, setWorking] = useState(false)

  useEffect(() => {
    folderInput.current?.setAttribute('webkitdirectory', '')
  }, [])

  async function inspect(entries: FileEntry[]) {
    setWorking(true)
    setError(null)
    setMessage(null)
    try {
      setPreview(await prepareImport(entries))
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'These files could not be read.',
      )
    } finally {
      setWorking(false)
    }
  }

  async function chooseDirectory() {
    if (!canUseDirectoryPicker()) {
      folderInput.current?.click()
      return
    }
    try {
      await inspect(await pickDirectoryFiles())
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') {
        return
      }
      setError(
        reason instanceof Error
          ? reason.message
          : 'The folder could not be opened.',
      )
    }
  }

  async function confirmImport() {
    if (preview === null || preview.materials.length === 0) {
      return
    }
    setWorking(true)
    try {
      const saved = await importMaterials(preview.materials)
      setPreview(null)
      setMessage(
        saved === 0
          ? 'Those materials are already in your library.'
          : `Added ${saved} ${saved === 1 ? 'material' : 'materials'} to My Materials.`,
      )
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : 'The materials could not be saved.',
      )
    } finally {
      setWorking(false)
    }
  }

  return (
    <section className="import-panel paper-panel" aria-labelledby="import-title">
      <div>
        <span className="eyebrow">Your own reading</span>
        <h2 id="import-title">Bring a text trail</h2>
        <p>
          Import English <code>.txt</code> or <code>.md</code> files. Everything
          stays on this device.
        </p>
      </div>

      <div className="import-actions">
        <button
          className="button button-primary"
          onClick={() => fileInput.current?.click()}
          disabled={working}
          type="button"
        >
          <FileText aria-hidden="true" />
          Choose files
        </button>
        <button
          className="button button-secondary"
          onClick={chooseDirectory}
          disabled={working}
          type="button"
        >
          <FolderOpen aria-hidden="true" />
          Choose folder
        </button>
      </div>

      <input
        ref={fileInput}
        className="visually-hidden"
        type="file"
        accept=".txt,.md,text/plain,text/markdown"
        multiple
        onChange={(event) => {
          if (event.currentTarget.files) {
            void inspect(filesFromInput(event.currentTarget.files))
          }
          event.currentTarget.value = ''
        }}
      />
      <input
        ref={folderInput}
        className="visually-hidden"
        type="file"
        accept=".txt,.md,text/plain,text/markdown"
        multiple
        onChange={(event) => {
          if (event.currentTarget.files) {
            void inspect(filesFromInput(event.currentTarget.files))
          }
          event.currentTarget.value = ''
        }}
      />

      {working && (
        <div className="inline-notice" role="status">
          <Upload className="spin-slow" aria-hidden="true" />
          Checking your files...
        </div>
      )}
      {error && (
        <div className="inline-notice inline-notice-error" role="alert">
          <AlertCircle aria-hidden="true" />
          {error}
        </div>
      )}
      {message && (
        <div className="inline-notice inline-notice-success" role="status">
          <CheckCircle2 aria-hidden="true" />
          {message}
        </div>
      )}

      {preview && (
        <div className="import-preview">
          <div>
            <strong>{preview.acceptedFiles} ready to add</strong>
            <p>
              {preview.replacements} punctuation replacements and{' '}
              {preview.removedCharacters} non-ASCII characters cleaned.
            </p>
          </div>
          {preview.warnings.length > 0 && (
            <ul>
              {preview.warnings.slice(0, 3).map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}
          <div className="button-row">
            <button
              className="button button-primary"
              type="button"
              onClick={confirmImport}
              disabled={preview.materials.length === 0 || working}
            >
              Add to library
            </button>
            <button
              className="button button-quiet"
              type="button"
              onClick={() => setPreview(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
