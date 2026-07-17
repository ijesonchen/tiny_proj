import { RefreshCw, X } from 'lucide-react'
import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import { useI18n } from '../i18n'

export function PwaUpdateToast() {
  const location = useLocation()
  const { text } = useI18n()
  const [updateReady, setUpdateReady] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [updateServiceWorker] = useState(() =>
    registerSW({
      onNeedRefresh: () => setUpdateReady(true),
    }),
  )

  if (
    !updateReady ||
    dismissed ||
    location.pathname.startsWith('/practice/')
  ) {
    return null
  }

  return (
    <aside className="update-toast" role="status">
      <RefreshCw aria-hidden="true" />
      <div>
        <strong>{text.pwa.title}</strong>
        <p>{text.pwa.body}</p>
      </div>
      <button
        className="button button-small button-primary"
        type="button"
        onClick={() => void updateServiceWorker(true)}
      >
        {text.pwa.refresh}
      </button>
      <button
        className="icon-button"
        type="button"
        aria-label={text.pwa.dismiss}
        onClick={() => setDismissed(true)}
      >
        <X aria-hidden="true" />
      </button>
    </aside>
  )
}
