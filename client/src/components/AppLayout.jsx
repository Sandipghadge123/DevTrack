
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  ChevronDown,
  Command,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  X,
  FolderKanban,
  ListChecks,
  CalendarDays,
  GitBranch,
  UsersRound,
} from 'lucide-react'
import { useAuth } from '../context/useAuth'
import AiCopilot from './AiCopilot'

const navigation = [
  { label: 'Overview', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Projects', path: '/projects', icon: FolderKanban },
  { label: 'Workspaces', path: '/workspaces', icon: UsersRound },
  { label: 'Tasks', path: '/tasks', icon: ListChecks },
  { label: 'Calendar', path: '/calendar', icon: CalendarDays },
  { label: 'Timeline', path: '/timeline', icon: GitBranch },
]

const pageTitles = {
  '/dashboard': [
    'Overview',
    'Here’s what’s happening across your workspace.',
  ],
  '/projects': [
    'Projects',
    'Plan, track, and deliver your team’s work.',
  ],
  '/workspaces': [
    'Workspaces',
    'Manage your teams, members, roles and invitations.',
  ],
  '/tasks': [
    'Tasks',
    'Keep the details moving forward.',
  ],
  '/calendar': [
    'Calendar',
    'See what is due and plan work across your projects.',
  ],
  '/timeline': [
    'Timeline',
    'Map project dates, milestones, and task dependencies.',
  ],
}

export default function AppLayout() {
  const { user, logout } = useAuth()
  const location = useLocation()

  const [menuOpen, setMenuOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')

  const [title, subtitle] =
    pageTitles[location.pathname] || ['Workspace', '']

  const initials =
    user?.name
      ?.split(/\s+/)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'U'

  useEffect(() => {
    function handleShortcut(event) {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'k'
      ) {
        event.preventDefault()
        setSearchOpen(true)
      }

      if (event.key === 'Escape') {
        setSearchOpen(false)
      }
    }

    window.addEventListener('keydown', handleShortcut)

    return () => {
      window.removeEventListener('keydown', handleShortcut)
    }
  }, [])

  return (
    <div className="app-shell">
      {menuOpen && (
        <button
          className="mobile-backdrop"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <div className="brand-lockup">
          <span className="brand-mark">
            <Command size={19} strokeWidth={2.5} />
          </span>

          <span>
            devtrack<span className="brand-period">.</span>
          </span>

          <button
            type="button"
            className="icon-button sidebar-close"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          >
            <X size={19} />
          </button>
        </div>

        <div className="workspace-switcher">
          <div className="workspace-avatar">D</div>

          <div className="workspace-copy">
            <strong>DevTrack Studio</strong>
            <span>Free workspace</span>
          </div>

          <ChevronDown size={16} className="muted-icon" />
        </div>

        <p className="nav-caption">WORKSPACE</p>

        <nav className="primary-nav" aria-label="Main navigation">
          {navigation.map(({ label, path, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              className={({ isActive }) =>
                `nav-link ${isActive ? 'nav-link-active' : ''}`
              }
              onClick={() => setMenuOpen(false)}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>

              {label === 'Tasks' && (
                <span className="nav-dot" />
              )}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="upgrade-card">
            <span className="upgrade-icon">✦</span>
            <strong>Make more progress</strong>
            <p>
              Keep all your projects moving in one place.
            </p>
            <button type="button" className="upgrade-button">
              Explore workspace
            </button>
          </div>

          <div className="sidebar-user">
            <span className="avatar">{initials}</span>

            <div className="sidebar-user-copy">
              <strong>{user?.name}</strong>
              <span>{user?.email}</span>
            </div>

            <button
              type="button"
              className="icon-button"
              aria-label="Sign out"
              onClick={logout}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      <main className="main-column">
        <header className="topbar">
          <button
            type="button"
            className="icon-button menu-toggle"
            aria-label="Open navigation"
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={21} />
          </button>

          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-slash">/</span>
            <strong>{title}</strong>
          </div>

          <div className="topbar-actions">
            {searchOpen && (
              <input
                autoFocus
                className="topbar-search-input"
                placeholder="Search projects and tasks…"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)

                  window.dispatchEvent(
                    new CustomEvent('devtrack:global-search', {
                      detail: event.target.value,
                    })
                  )
                }}
                aria-label="Search projects and tasks"
              />
            )}

            <button
              type="button"
              className={`icon-button topbar-icon ${
                searchOpen ? 'active' : ''
              }`}
              aria-label="Search"
              onClick={() => {
                setSearchOpen((open) => !open)
                setQuery('')

                window.dispatchEvent(
                  new CustomEvent('devtrack:global-search', {
                    detail: '',
                  })
                )
              }}
            >
              <Search size={19} />
            </button>

            <span className="topbar-divider" />

            <div className="profile-menu-wrap">
              <button
                type="button"
                className="profile-button"
                onClick={() =>
                  setProfileOpen((open) => !open)
                }
                aria-expanded={profileOpen}
              >
                <span className="avatar avatar-small">
                  {initials}
                </span>
                <ChevronDown size={15} />
              </button>

              {profileOpen && (
                <div className="profile-menu">
                  <div className="profile-menu-user">
                    <strong>{user?.name}</strong>
                    <span>{user?.email}</span>
                  </div>

                  <button type="button" onClick={logout}>
                    <LogOut size={16} />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <section className="page-content">
          <div className="page-heading">
            <div>
              <h1>{title}</h1>
              <p>{subtitle}</p>
            </div>
          </div>

          <Outlet />
        </section>
      </main>
      <AiCopilot />
    </div>
  )
}
