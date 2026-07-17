import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { PwaUpdateToast } from './components/PwaUpdateToast'
import ContentPolicy from './pages/ContentPolicy'
import Home from './pages/Home'
import Library from './pages/Library'
import Practice from './pages/Practice'
import Progress from './pages/Progress'
import Result from './pages/Result'
import Settings from './pages/Settings'

export default function App() {
  return (
    <BrowserRouter
      future={{ v7_relativeSplatPath: true, v7_startTransition: true }}
    >
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<Home />} />
          <Route path="/library" element={<Library />} />
          <Route path="/practice/:kind/:id" element={<Practice />} />
          <Route path="/result/:sessionId" element={<Result />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/content/policy" element={<ContentPolicy />} />
          <Route
            path="*"
            element={
              <div className="not-found paper-panel">
                <h1>That trail is not on the map</h1>
                <p>Use the navigation above to find your way back.</p>
              </div>
            }
          />
        </Route>
      </Routes>
      <PwaUpdateToast />
    </BrowserRouter>
  )
}
