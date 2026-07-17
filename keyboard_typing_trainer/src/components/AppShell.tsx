import {
  BookOpen,
  ChartNoAxesColumnIncreasing,
  Compass,
  Keyboard,
  Settings,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  BUILD_INFO,
  formatBuildTimestamp,
  getRevisionLabel,
} from '../buildInfo'
import { useI18n } from '../i18n'

const NAV_ITEMS = [
  { to: '/', labelKey: 'home', icon: Compass, end: true },
  { to: '/library', labelKey: 'library', icon: BookOpen, end: false },
  {
    to: '/progress',
    labelKey: 'progress',
    icon: ChartNoAxesColumnIncreasing,
    end: false,
  },
  { to: '/settings', labelKey: 'settings', icon: Settings, end: false },
] as const

export function AppShell() {
  const location = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const { text } = useI18n()

  useEffect(() => {
    mainRef.current?.focus()
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        {text.app.skipLink}
      </a>
      <header className="site-header">
        <NavLink className="brand" to="/" aria-label={text.app.homeLabel}>
          <span className="brand-mark" aria-hidden="true">
            <Keyboard size={24} strokeWidth={2.25} />
          </span>
          <span>
            <strong>Key Trail</strong>
            <small>{text.app.tagline}</small>
          </span>
        </NavLink>

        <nav className="main-nav" aria-label={text.app.navLabel}>
          {NAV_ITEMS.map(({ to, labelKey, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `nav-link${isActive ? ' nav-link-active' : ''}`
              }
            >
              <Icon size={18} aria-hidden="true" />
              <span>{text.app.nav[labelKey]}</span>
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
        <span>{text.app.footerLocal}</span>
        <span aria-hidden="true">·</span>
        <span>{text.app.footerPrivacy}</span>
        <span aria-hidden="true">·</span>
        <span
          className="build-info"
          title={text.app.footerBuildTitle(
            BUILD_INFO.commit,
            formatBuildTimestamp(BUILD_INFO.commitTime),
            formatBuildTimestamp(BUILD_INFO.buildTime),
            BUILD_INFO.archiveSubject,
          )}
        >
          {text.app.footerBuildLabel(
            BUILD_INFO.version,
            getRevisionLabel(),
            formatBuildTimestamp(BUILD_INFO.commitTime),
          )}
        </span>
      </footer>
    </div>
  )
}
