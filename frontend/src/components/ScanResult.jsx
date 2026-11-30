import { useState } from 'react'
import { AlertTriangle, Check, Clock3, ShieldAlert, ShieldCheck, X } from 'lucide-react'
import { api, getErrorMessage } from '../api'
import { useAuth } from '../auth/authStore'
import { Card, ErrorBanner } from './ui'

const verdictStyles = {
  benign: {
    title: 'Benign',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    iconClass: 'bg-emerald-100 text-emerald-700',
    icon: ShieldCheck,
    bar: 'bg-emerald-500',
  },
  phishing: {
    title: 'Phishing',
    className: 'border-amber-200 bg-amber-50 text-amber-900',
    iconClass: 'bg-amber-100 text-amber-800',
    icon: AlertTriangle,
    bar: 'bg-amber-500',
  },
  malware: {
    title: 'Malware',
    className: 'border-red-200 bg-red-50 text-red-800',
    iconClass: 'bg-red-100 text-red-700',
    icon: ShieldAlert,
    bar: 'bg-red-500',
  },
  defacement: {
    title: 'Defacement',
    className: 'border-violet-200 bg-violet-50 text-violet-800',
    iconClass: 'bg-violet-100 text-violet-700',
    icon: ShieldAlert,
    bar: 'bg-violet-500',
  },
}

const classOrder = ['benign', 'phishing', 'malware', 'defacement']

const featureLabels = {
  url_length: 'URL length',
  hostname_length: 'Hostname length',
  path_length: 'Path length',
  count_dots: 'Dot count',
  count_hyphens: 'Hyphen count',
  count_at: '@ symbol count',
  count_question: 'Question marks',
  count_equal: 'Equals signs',
  count_slash: 'Slash count',
  count_digit: 'Digits',
  count_letter: 'Letters',
  count_dir: 'Path directories',
  use_of_ip: 'IP address usage',
  short_url: 'Known URL shortener',
  abnormal_url: 'Abnormal URL flag',
  count_http: '“http” occurrences',
  count_https: '“https” occurrences',
  count_www: '“www” occurrences',
  ratio_digits_url: 'Digit-to-URL ratio',
  ratio_digits_host: 'Digit-to-host ratio',
  entropy: 'URL entropy',
  char_entropy_ratio: 'Entropy ratio',
  special_char_count: 'Special characters',
  special_char_ratio: 'Special character ratio',
  digit_letter_ratio: 'Digit-to-letter ratio',
  subdomain_count: 'Subdomain count',
  path_host_ratio: 'Path-to-host ratio',
}

function displayFeatureValue(name, value) {
  if (name === 'use_of_ip' || name === 'short_url' || name === 'abnormal_url') {
    return value ? 'Yes' : 'No'
  }
  if (typeof value !== 'number') return String(value)
  if (Number.isInteger(value)) return value.toLocaleString()
  return value.toFixed(4)
}

function featureTone(name, value) {
  if (name === 'use_of_ip' && value) return 'border-red-200 bg-red-50 text-red-800'
  if (name === 'entropy' && value >= 4) return 'border-amber-200 bg-amber-50 text-amber-900'
  if (name === 'digit_letter_ratio' && value >= 0.15) return 'border-amber-200 bg-amber-50 text-amber-900'
  if (name === 'special_char_count' && value >= 6) return 'border-amber-200 bg-amber-50 text-amber-900'
  return 'border-slate-100 bg-slate-50/80 text-slate-700'
}

export default function ScanResult({ result, onResultUpdate }) {
  const { user } = useAuth()
  const [reportOpen, setReportOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [reportError, setReportError] = useState('')
  const [reporting, setReporting] = useState(false)
  const [reported, setReported] = useState(result.flagged || result.flagStatus === 'pending')

  if (!result) return null
  const verdict = verdictStyles[result.prediction] || verdictStyles.benign
  const VerdictIcon = verdict.icon
  const featureEntries = Object.entries(result.extractedFeatures || {})
  const canReport = user && result.userId === user.id

  async function submitReport(event) {
    event.preventDefault()
    setReportError('')
    setReporting(true)
    try {
      const { data } = await api.patch(`/scans/${result.id}/flag`, { reason })
      setReported(true)
      onResultUpdate?.(data)
      setReportOpen(false)
      setReason('')
    } catch (error) {
      setReportError(getErrorMessage(error))
    } finally {
      setReporting(false)
    }
  }

  return (
    <>
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-5 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-center gap-4">
            <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${verdict.iconClass}`}>
              <VerdictIcon size={23} />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Classification result</p>
              <h2 className="mt-1 text-xl font-bold text-slate-900">{verdict.title}</h2>
              <p className="mt-1 max-w-[720px] truncate text-xs text-slate-500" title={result.url}>{result.url}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 sm:gap-5">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-500">Confidence</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{Number(result.confidence).toFixed(2)}%</p>
            </div>
            <span className="h-10 w-px bg-slate-200" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-500">Inference</p>
              <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold tabular-nums text-slate-800">
                <Clock3 size={14} className="text-slate-400" />
                {Number(result.inferenceTimeMs).toFixed(2)} ms
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[0.85fr_1.15fr]">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Class probability</h3>
                <p className="mt-1 text-xs text-slate-500">Model confidence across all four classes</p>
              </div>
              <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${verdict.className}`}>
                {verdict.title}
              </span>
            </div>
            <div className="space-y-4 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
              {classOrder.map((label) => {
                const item = verdictStyles[label]
                const value = Number(result.probabilities?.[label] || 0)
                return (
                  <div key={label}>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-semibold capitalize text-slate-700">{item.title}</span>
                      <span className="font-bold tabular-nums text-slate-800">{value.toFixed(2)}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                      <div className={`h-full rounded-full transition-all ${item.bar}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div>
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Explainable feature breakdown</h3>
                <p className="mt-1 text-xs text-slate-500">Ordered lexical features supplied to the model</p>
              </div>
              <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600">
                {featureEntries.length} features
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {featureEntries.map(([name, value]) => (
                <div key={name} className={`flex min-h-[48px] items-center justify-between gap-3 rounded-xl border px-3 py-2 ${featureTone(name, value)}`}>
                  <span className="text-xs font-medium leading-4">{featureLabels[name] || name.replaceAll('_', ' ')}</span>
                  <span className="shrink-0 text-xs font-bold tabular-nums">{displayFeatureValue(name, value)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="text-xs leading-5 text-slate-500">
            A model prediction is an indicator, not a guarantee. Review the URL carefully before interacting with it.
          </p>
          {reported ? (
            <span className="inline-flex items-center gap-2 self-start rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 sm:self-auto">
              <Check size={14} /> Report submitted
            </span>
          ) : canReport ? (
            <button type="button" onClick={() => setReportOpen(true)} className="inline-flex items-center justify-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900 sm:self-auto">
              <AlertTriangle size={14} /> Report incorrect prediction
            </button>
          ) : (
            <span className="self-start text-[11px] font-medium text-slate-500 sm:self-auto">
              Sign in before scanning to report this result.
            </span>
          )}
        </div>
      </Card>

      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setReportOpen(false)
        }}>
          <div role="dialog" aria-modal="true" aria-labelledby="report-title" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="report-title" className="text-lg font-bold text-slate-900">Report this prediction</h2>
                <p className="mt-1 text-sm text-slate-500">Tell the review team why you believe the classification is incorrect.</p>
              </div>
              <button type="button" onClick={() => setReportOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close report dialog">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={submitReport} className="mt-5 space-y-4">
              <label className="block text-xs font-semibold text-slate-700">
                Reason
                <textarea required minLength={3} maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} rows={4} className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-800 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100" placeholder="Describe the suspected false positive or false negative…" />
              </label>
              <ErrorBanner>{reportError}</ErrorBanner>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setReportOpen(false)} className="rounded-lg px-3.5 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
                <button type="submit" disabled={reporting} className="rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-60">
                  {reporting ? 'Submitting…' : 'Submit report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
