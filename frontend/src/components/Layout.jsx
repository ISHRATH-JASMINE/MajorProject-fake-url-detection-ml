import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowUpRight,
  ChartNoAxesCombined,
  Clock3,
  FileStack,
  LogIn,
  LogOut,
  Menu,
  ScanSearch,
  ShieldCheck,
  ShieldUser,
  UserPlus,
  X,
} from 'lucide-react'
import { useAuth } from '../auth/authStore'

const navigation = [
  { to: '/', label: 'URL Scanner', icon: ScanSearch, end: true },
  { to: '/bulk', label: 'Bulk Scan', icon: FileStack },
  { to: '/history', label: 'Scan History', icon: Clock3, authenticated: true },
  { to: '/benchmarks', label: 'Model Benchmarks', icon: ChartNoAxesCombined },
]

export default function Layout() {
  const { user, loading, signOut } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  function handleSignOut() {
    signOut()
    setMobileOpen(false)
    navigate('/')
  }

  const links = [
    ...navigation.filter((item) => !item.authenticated || user),
    ...(user?.role === 'admin'
      ? [{ to: '/admin', label: 'Admin Panel', icon: ShieldUser }]
      : []),
  ]

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-800">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[76px] max-w-[1440px] items-center justify-between gap-5 px-4 sm:px-7 xl:px-10">
          <Link to="/" className="flex min-w-0 items-center gap-3" aria-label="Fake URL Detection home">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white shadow-sm">
              <ShieldCheck size={22} strokeWidth={2.2} />
            </span>
            <span className="hidden min-w-0 sm:block">
              <span className="block truncate text-[14px] font-bold tracking-tight text-slate-900">
                Fake URL Detection using ML
              </span>
              <span className="block text-[11px] font-medium tracking-wide text-slate-500">
                CYBERSECURITY ANALYSIS PLATFORM
              </span>
            </span>
            <span className="block truncate text-[14px] font-bold tracking-tight text-slate-900 sm:hidden">
              URL Detection
            </span>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
            {links.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => [
                  'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors',
                  isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                ].join(' ')}
              >
                <Icon size={16} />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden shrink-0 items-center gap-2 sm:flex">
            {loading ? (
              <span className="h-8 w-28 animate-pulse rounded-lg bg-slate-100" />
            ) : user ? (
              <>
                <div className="mr-1 hidden items-center gap-2 md:flex">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-xs font-bold uppercase text-blue-800">
                    {user.name?.slice(0, 1) || user.email?.slice(0, 1)}
                  </span>
                  <span className="max-w-28 truncate text-xs font-semibold text-slate-700">
                    {user.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <LogOut size={15} />
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  state={{ from: location }}
                  className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  <LogIn size={15} />
                  Login
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-blue-800"
                >
                  <UserPlus size={15} />
                  Register
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 lg:hidden"
            onClick={() => setMobileOpen((open) => !open)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
        {mobileOpen && (
          <div className="border-t border-slate-100 bg-white px-4 py-3 lg:hidden">
            <nav className="mx-auto grid max-w-[1440px] grid-cols-2 gap-1" aria-label="Mobile navigation">
              {links.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) => [
                    'flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold',
                    isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50',
                  ].join(' ')}
                >
                  <Icon size={15} />
                  {label}
                </NavLink>
              ))}
              {user ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <LogOut size={15} /> Logout
                </button>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMobileOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                    <LogIn size={15} /> Login
                  </Link>
                  <Link to="/register" onClick={() => setMobileOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-50">
                    <UserPlus size={15} /> Register
                  </Link>
                </>
              )}
            </nav>
          </div>
        )}
      </header>

      <main className="mx-auto min-h-[calc(100vh-76px)] w-full max-w-[1440px] px-4 py-7 sm:px-7 sm:py-9 xl:px-10">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-7 xl:px-10">
          <span className="inline-flex items-center gap-2 font-semibold text-slate-600">
            <Activity size={14} className="text-blue-700" />
            Fake URL Detection using ML
          </span>
          <span className="flex items-center gap-1.5">
            Academic project · Explainable URL classification
            <ArrowUpRight size={13} />
          </span>
        </div>
      </footer>
    </div>
  )
}
