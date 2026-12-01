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
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../auth/authStore'

const navigation = [
  { to: '/', label: 'URL Scanner', icon: ScanSearch, end: true },
  { to: '/bulk', label: 'Bulk Scan', icon: FileStack },
  { to: '/history', label: 'Scan History', icon: Clock3 },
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

  const adminLinks = [
    { to: '/admin', label: 'Admin Analytics', icon: ShieldUser, end: true },
    { to: '/admin/users', label: 'User Management', icon: Users, end: true },
  ]
  const links = user?.role === 'admin'
    ? [...adminLinks, ...navigation]
    : navigation

  return (
        <div className="min-h-screen bg-slate-50 text-slate-800">
          <header className="sticky top-0 z-30 border-b border-teal-900 bg-[#11383c] text-white">
            <div className="mx-auto flex min-h-[76px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-7 xl:px-10">
              <Link to="/" className="flex min-w-0 items-center gap-3" aria-label="Fake URL Detection home">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-teal-700/80 bg-teal-800/70 text-teal-300">
                  <ShieldCheck size={21} strokeWidth={2.1} />
            </span>
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-bold tracking-tight text-white">
                Fake URL Detection using ML
              </span>
                  <span className="hidden text-[11px] font-medium tracking-wide text-teal-200/80 sm:block">
                    Hybrid LightGBM + Lexical Analysis
              </span>
            </span>
          </Link>

              <nav className="hidden h-[76px] items-stretch gap-1 xl:flex" aria-label="Main navigation">
                {links.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => [
                      'inline-flex items-center border-b-2 px-3 text-xs font-semibold transition-colors hover:bg-teal-900/30',
                  isActive
                        ? 'border-teal-300 text-white'
                        : 'border-transparent text-teal-100/80 hover:text-white',
                ].join(' ')}
              >
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden shrink-0 items-center gap-2 sm:flex">
            {loading ? (
                  <span className="h-8 w-28 animate-pulse rounded-md bg-teal-900/50" />
            ) : user ? (
              <>
                <div className="mr-1 hidden items-center gap-2 md:flex">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-800 text-xs font-bold uppercase text-teal-200">
                    {user.name?.slice(0, 1) || user.email?.slice(0, 1)}
                  </span>
                      <span className="max-w-28 truncate text-xs font-semibold text-teal-100">
                    {user.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                      className="inline-flex items-center gap-2 rounded-md border border-teal-700/80 px-3 py-2 text-xs font-semibold text-teal-100 transition hover:bg-teal-900/50 hover:text-white"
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
                  className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-semibold text-teal-100 transition hover:text-white"
                >
                  <LogIn size={15} />
                  Login
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 rounded-md bg-teal-500 px-3 py-2 text-xs font-semibold text-slate-950 transition hover:bg-teal-400"
                >
                  <UserPlus size={15} />
                  Register
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-teal-700/80 text-teal-100 transition hover:bg-teal-900/50 hover:text-white xl:hidden"
            onClick={() => setMobileOpen((open) => !open)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
        {mobileOpen && (
          <div className="border-t border-teal-900 bg-[#11383c] px-4 py-3 xl:hidden">
            <nav className="mx-auto grid max-w-[1440px] grid-cols-2 gap-1 sm:grid-cols-3" aria-label="Mobile navigation">
              {links.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) => [
                    'flex items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors',
                    isActive ? 'border-teal-300 text-white' : 'border-transparent text-teal-100/80 hover:bg-teal-900/30 hover:text-white',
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
                  className="flex items-center gap-2 rounded-md px-3 py-2.5 text-left text-xs font-semibold text-teal-100 transition hover:bg-teal-900/30 hover:text-white"
                >
                  <LogOut size={15} /> Logout
                </button>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMobileOpen(false)} className="flex items-center gap-2 rounded-md px-3 py-2.5 text-xs font-semibold text-teal-100 transition hover:text-white">
                    <LogIn size={15} /> Login
                  </Link>
                  <Link to="/register" onClick={() => setMobileOpen(false)} className="flex items-center gap-2 rounded-md bg-teal-500 px-3 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-teal-400">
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
            <Activity size={14} className="text-teal-600" />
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
