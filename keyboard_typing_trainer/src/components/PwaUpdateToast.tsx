import { RefreshCw, X } from 'lucide-react'
import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'

export function PwaUpdateToast() {
  const location = useLocation()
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
        <strong>A fresh trail map is ready</strong>
        <p>Refresh after your practice to use the update.</p>
      </div>
      <button
        className="button button-small button-primary"
        type="button"
        onClick={() => void updateServiceWorker(true)}
      >
        Refresh
      </button>
      <button
        className="icon-button"
        type="button"
        aria-label="Dismiss update notice"
        onClick={() => setDismissed(true)}
      >
        <X aria-hidden="true" />
      </button>
    </aside>
  )
}
