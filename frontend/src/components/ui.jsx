import { AlertCircle, LoaderCircle, LockKeyhole } from 'lucide-react'

export function PageHeading({ eyebrow, title, description, action }) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && (
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-700">
            {eyebrow}
          </p>
        )}
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{description}</p>}
      </div>
      {action}
    </div>
  )
}

export function Card({ children, className = '' }) {
  return <section className={`rounded-2xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${className}`}>{children}</section>
}

export function ErrorBanner({ children, onDismiss, className = '' }) {
  if (!children) return null
  return (
    <div role="alert" className={`flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 ${className}`}>
      <AlertCircle size={17} className="mt-0.5 shrink-0" />
      <span className="flex-1">{children}</span>
      {onDismiss && <button type="button" onClick={onDismiss} className="font-bold text-red-700">Dismiss</button>}
    </div>
  )
}

export function LoadingState({ label = 'Loading…' }) {
  return (
    <div className="flex min-h-44 flex-col items-center justify-center gap-3 text-sm font-medium text-slate-500">
      <LoaderCircle size={24} className="animate-spin text-teal-700" />
      {label}
    </div>
  )
}

export function ProtectedMessage({ children }) {
  return (
    <Card className="mx-auto max-w-xl p-8 text-center">
      <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-teal-800 bg-[#11383c] text-teal-300">
        <LockKeyhole size={21} />
      </span>
      <p className="text-base font-bold text-slate-900">{children}</p>
      <p className="mt-2 text-sm text-slate-500">Sign in to continue to this area.</p>
    </Card>
  )
}

export function EmptyState({ title, description }) {
  return (
    <div className="px-5 py-14 text-center">
      <p className="text-sm font-bold text-slate-800">{title}</p>
      {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
    </div>
  )
}

export function StatCard({ label, value, note, icon: Icon, tone = 'teal' }) {
  const tones = {
    teal: 'bg-teal-50 text-teal-700',
    red: 'bg-red-50 text-red-700',
    amber: 'bg-amber-50 text-amber-700',
    violet: 'bg-violet-50 text-violet-700',
    green: 'bg-emerald-50 text-emerald-700',
  }
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">{label}</p>
          <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">{value}</p>
          {note && <p className="mt-1 text-xs text-slate-500">{note}</p>}
        </div>
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tones[tone] || tones.teal}`}>
          <Icon size={19} />
        </span>
      </div>
    </div>
  )
}
