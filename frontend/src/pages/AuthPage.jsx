import { useState } from 'react'
import { ArrowLeft, Eye, EyeOff, KeyRound, ShieldCheck, UserRound } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { api, getErrorMessage } from '../api'
import { useAuth } from '../auth/authStore'
import { Card, ErrorBanner } from '../components/ui'

export default function AuthPage({ mode }) {
  const isRegister = mode === 'register'
  const { user, loading: authLoading, signIn } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!authLoading && user) {
    return <Navigate to={user.role === 'admin' ? '/admin' : '/'} replace />
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const path = isRegister ? '/auth/register' : '/auth/login'
      const payload = isRegister ? { name, email, password } : { email, password }
      const { data } = await api.post(path, payload)
      signIn(data)
      const destination = data.user?.role === 'admin'
        ? '/admin'
        : location.state?.from?.pathname || '/'
      navigate(destination, { replace: true })
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto grid min-h-[calc(100vh-190px)] max-w-5xl items-center gap-8 lg:grid-cols-[1fr_0.85fr]">
      <div className="hidden px-5 lg:block">
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-teal-800 bg-[#11383c] text-teal-300">
          <ShieldCheck size={25} />
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">Research platform</p>
        <h1 className="mt-3 max-w-md text-4xl font-bold leading-tight tracking-tight text-slate-950">
          A clearer view of URL risk signals.
        </h1>
        <p className="mt-4 max-w-md text-sm leading-6 text-slate-600">
          Sign in to keep a personal scan history and submit classification feedback for review.
        </p>
        <div className="mt-8 grid max-w-md grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-lg font-bold text-slate-900">27</p>
            <p className="mt-1 text-[11px] text-slate-500">Explainable lexical features</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-lg font-bold text-slate-900">4</p>
            <p className="mt-1 text-[11px] text-slate-500">Classification categories</p>
          </div>
        </div>
      </div>

      <Card className="mx-auto w-full max-w-md p-6 sm:p-8">
        <Link to="/" className="mb-6 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-teal-700">
          <ArrowLeft size={14} /> Back to scanner
        </Link>
        <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border border-teal-200 bg-teal-50 text-teal-700">
          {isRegister ? <UserRound size={20} /> : <KeyRound size={20} />}
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          {isRegister ? 'Create your account' : 'Welcome back'}
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          {isRegister ? 'Save scan history and report false positives.' : 'Sign in to view your scan history.'}
        </p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {isRegister && (
            <label className="block text-xs font-semibold text-slate-700">
              Full name
              <input required minLength={1} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20" placeholder="Your name" />
            </label>
          )}
          <label className="block text-xs font-semibold text-slate-700">
            Email address
            <input required type="email" maxLength={320} value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20" placeholder="you@organization.edu" />
          </label>
          <div>
            <label htmlFor="password-input" className="block text-xs font-semibold text-slate-700">
              Password
            </label>
            <span className="relative mt-1.5 block">
              <input
                id="password-input"
                required
                type={passwordVisible ? 'text' : 'password'}
                minLength={8}
                maxLength={72}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 pr-11 text-sm font-normal text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
                placeholder={isRegister ? 'At least 8 characters' : 'Enter your password'}
              />
              <button
                type="button"
                onClick={() => setPasswordVisible((visible) => !visible)}
                aria-label={passwordVisible ? 'Hide password' : 'Show password'}
                aria-pressed={passwordVisible}
                className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-xl text-slate-500 transition hover:text-teal-700 focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-teal-600"
              >
                {passwordVisible ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </span>
          </div>
          <ErrorBanner>{error}</ErrorBanner>
          <button type="submit" disabled={submitting} className="flex h-11 w-full items-center justify-center rounded-xl bg-teal-600 px-4 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-60">
            {submitting ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <p className="mt-5 text-center text-xs text-slate-500">
          {isRegister ? 'Already have an account?' : 'New to the platform?'}{' '}
          <Link to={isRegister ? '/login' : '/register'} className="font-semibold text-teal-700 hover:text-teal-800">
            {isRegister ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
        {isRegister && <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-[10px] leading-4 text-slate-500">New accounts receive the standard user role. Administrator access is managed by an existing administrator.</p>}
      </Card>
    </div>
  )
}
