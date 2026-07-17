import {
  BookOpen,
  ChartNoAxesColumnIncreasing,
  Compass,
  Keyboard,
  Settings,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'

const NAV_ITEMS = [
  { to: '/', label: 'Trail Map', icon: Compass, end: true },
  { to: '/library', label: 'Library', icon: BookOpen },
  {
    to: '/progress',
    label: 'Progress',
    icon: ChartNoAxesColumnIncreasing,
  },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export function AppShell() {
  const location = useLocation()
  const mainRef = useRef<HTMLElement>(null)

  useEffect(() => {
    mainRef.current?.focus()
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <header className="site-header">
        <NavLink className="brand" to="/" aria-label="Key Trail home">
          <span className="brand-mark" aria-hidden="true">
            <Keyboard size={24} strokeWidth={2.25} />
          </span>
          <span>
            <strong>Key Trail</strong>
            <small>type steady, travel far</small>
          </span>
        </NavLink>

        <nav className="main-nav" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `nav-link${isActive ? ' nav-link-active' : ''}`
              }
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </header>
      <main
        ref={mainRef}
        className="page-frame"
        id="main-content"
        tabIndex={-1}
      >
        <Outlet />
      </main>
      <footer className="site-footer">
        <span>Local-first learning</span>
        <span aria-hidden="true">·</span>
        <span>No account. No ads. No tracking.</span>
      </footer>
    </div>
  )
}
