import { normalizeAsciiText } from '../domain/text'

interface ImportWorkerRequest {
  id: number
  entries: Array<{
    name: string
    relativePath: string
    text: string
  }>
}

self.onmessage = (event: MessageEvent<ImportWorkerRequest>) => {
  const materials = event.data.entries.map((entry) => {
    const normalized = normalizeAsciiText(entry.text)
    return {
      ...entry,
      normalizedText: normalized.text,
      replacements: normalized.replacements,
      removedCharacters: normalized.removedCharacters,
    }
  })

  self.postMessage({ id: event.data.id, materials })
}
