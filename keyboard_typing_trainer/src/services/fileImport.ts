import { normalizeAsciiText } from '../domain/text'
import type { Material } from '../domain/types'

export const IMPORT_LIMITS = {
  maxFiles: 200,
  maxFileBytes: 5 * 1024 * 1024,
  maxTotalBytes: 20 * 1024 * 1024,
} as const

const SUPPORTED_EXTENSIONS = ['.txt', '.md']

export interface FileEntry {
  file: File
  relativePath: string
}

interface WorkerMaterial {
  name: string
  relativePath: string
  normalizedText: string
  replacements: number
  removedCharacters: number
}

export interface ImportPreview {
  materials: Material[]
  selectedFiles: number
  acceptedFiles: number
  totalBytes: number
  totalCharacters: number
  replacements: number
  removedCharacters: number
  warnings: string[]
}

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>
}

interface IterableDirectoryHandle extends FileSystemDirectoryHandle {
  entries(): AsyncIterableIterator<[string, FileSystemHandle]>
}

interface DirectoryTraversalState {
  files: number
  totalBytes: number
}

function isSupportedFile(fileName: string): boolean {
  const lower = fileName.toLocaleLowerCase('en-US')
  return SUPPORTED_EXTENSIONS.some((extension) => lower.endsWith(extension))
}

function isHiddenPath(path: string): boolean {
  return path.split('/').some((part) => part.startsWith('.'))
}

async function sha256(text: string): Promise<string> {
  const data = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

async function normalizeInWorker(
  entries: Array<{ name: string; relativePath: string; text: string }>,
): Promise<WorkerMaterial[]> {
  if (typeof Worker === 'undefined') {
    return entries.map((entry) => {
      const normalized = normalizeAsciiText(entry.text)
      return {
        ...entry,
        normalizedText: normalized.text,
        replacements: normalized.replacements,
        removedCharacters: normalized.removedCharacters,
      }
    })
  }

  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./import.worker.ts', import.meta.url), {
      type: 'module',
    })
    const requestId = Date.now()
    worker.onmessage = (
      event: MessageEvent<{ id: number; materials: WorkerMaterial[] }>,
    ) => {
      if (event.data.id === requestId) {
        worker.terminate()
        resolve(event.data.materials)
      }
    }
    worker.onerror = (event) => {
      worker.terminate()
      reject(new Error(event.message || 'The import worker could not start.'))
    }
    worker.postMessage({ id: requestId, entries })
  })
}

export function filesFromInput(fileList: FileList): FileEntry[] {
  return Array.from(fileList).map((file) => ({
    file,
    relativePath: file.webkitRelativePath || file.name,
  }))
}

async function collectDirectory(
  directory: FileSystemDirectoryHandle,
  prefix = '',
  state: DirectoryTraversalState = { files: 0, totalBytes: 0 },
): Promise<FileEntry[]> {
  const entries: FileEntry[] = []
  for await (const [name, handle] of (
    directory as IterableDirectoryHandle
  ).entries()) {
    const relativePath = prefix ? `${prefix}/${name}` : name
    if (isHiddenPath(relativePath)) {
      continue
    }
    if (handle.kind === 'directory') {
      entries.push(
        ...(await collectDirectory(
          handle as FileSystemDirectoryHandle,
          relativePath,
          state,
        )),
      )
    } else {
      if (!isSupportedFile(name)) {
        continue
      }
      state.files += 1
      if (state.files > IMPORT_LIMITS.maxFiles) {
        throw new Error(
          `This folder contains more than ${IMPORT_LIMITS.maxFiles} supported files.`,
        )
      }
      const file = await (handle as FileSystemFileHandle).getFile()
      if (file.size <= IMPORT_LIMITS.maxFileBytes) {
        state.totalBytes += file.size
        if (state.totalBytes > IMPORT_LIMITS.maxTotalBytes) {
          throw new Error('This folder is larger than the 20 MB total limit.')
        }
      }
      entries.push({
        file,
        relativePath,
      })
    }
  }
  return entries
}

export function canUseDirectoryPicker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as DirectoryPickerWindow).showDirectoryPicker === 'function'
  )
}

export async function pickDirectoryFiles(): Promise<FileEntry[]> {
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker
  if (picker === undefined) {
    throw new Error('Directory picker is not available in this browser.')
  }
  const directory = await picker()
  return collectDirectory(directory)
}

export async function prepareImport(
  selected: FileEntry[],
): Promise<ImportPreview> {
  const warnings: string[] = []
  if (selected.length > IMPORT_LIMITS.maxFiles) {
    throw new Error(`Choose no more than ${IMPORT_LIMITS.maxFiles} files at once.`)
  }

  const accepted: FileEntry[] = []
  let totalBytes = 0

  for (const entry of selected) {
    if (isHiddenPath(entry.relativePath) || !isSupportedFile(entry.file.name)) {
      warnings.push(`Skipped ${entry.relativePath}: unsupported or hidden file.`)
      continue
    }
    if (entry.file.size > IMPORT_LIMITS.maxFileBytes) {
      warnings.push(`Skipped ${entry.relativePath}: larger than 5 MB.`)
      continue
    }
    totalBytes += entry.file.size
    accepted.push(entry)
  }

  if (totalBytes > IMPORT_LIMITS.maxTotalBytes) {
    throw new Error('This import is larger than the 20 MB total limit.')
  }

  const decoded: Array<{ name: string; relativePath: string; text: string }> = []
  for (const entry of accepted) {
    decoded.push({
      name: entry.file.name,
      relativePath: entry.relativePath,
      text: await entry.file.text(),
    })
  }

  const normalized = await normalizeInWorker(decoded)
  const materials: Material[] = []
  let replacements = 0
  let removedCharacters = 0
  let totalCharacters = 0

  for (const entry of normalized) {
    replacements += entry.replacements
    removedCharacters += entry.removedCharacters
    if (entry.normalizedText.length === 0) {
      warnings.push(`Skipped ${entry.relativePath}: no English practice text found.`)
      continue
    }
    totalCharacters += entry.normalizedText.length
    const contentHash = await sha256(entry.normalizedText)
    materials.push({
      id: `import-${contentHash.slice(0, 16)}`,
      origin: 'imported',
      relativePath: entry.relativePath,
      title: entry.name.replace(/\.(txt|md)$/i, ''),
      normalizedText: entry.normalizedText,
      contentHash,
      importedAt: new Date().toISOString(),
    })
  }

  return {
    materials,
    selectedFiles: selected.length,
    acceptedFiles: materials.length,
    totalBytes,
    totalCharacters,
    replacements,
    removedCharacters,
    warnings,
  }
}
