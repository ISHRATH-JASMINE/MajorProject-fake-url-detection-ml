import { useState } from 'react'
import { AlertTriangle, Check, Info, RotateCcw, X } from 'lucide-react'
import { api, getErrorMessage } from '../api'
import { useAuth } from '../auth/authStore'
import { ErrorBanner } from './ui'

const classOrder = ['benign', 'phishing', 'malware', 'defacement']
const riskyTrustedAnalysisNote =
  'Trusted root domain, but suspicious URL path/tokens were flagged by the ML model.'

const classStyles = {
  benign: {
    title: 'Benign',
    winner: 'border-emerald-700 bg-emerald-600 text-white ring-2 ring-emerald-100 shadow-sm',
    idle: 'border-t-emerald-400',
  },
  phishing: {
    title: 'Phishing',
    winner: 'border-orange-600 bg-orange-500 text-white ring-2 ring-orange-100 shadow-sm',
    idle: 'border-t-orange-400',
  },
  malware: {
    title: 'Malware',
    winner: 'border-red-700 bg-red-600 text-white ring-2 ring-red-100 shadow-sm',
    idle: 'border-t-red-400',
  },
  defacement: {
    title: 'Defacement',
    winner: 'border-purple-700 bg-purple-600 text-white ring-2 ring-purple-100 shadow-sm',
    idle: 'border-t-purple-400',
  },
}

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

const signalBadgeStyles = {
  normal: 'bg-emerald-50 text-emerald-700',
  elevated: 'bg-amber-50 text-amber-800',
  detected: 'bg-red-50 text-red-700',
  trusted: 'bg-teal-50 text-teal-800',
  neutral: 'bg-slate-100 text-slate-600',
}

function displayFeatureValue(name, value) {
  if (name === 'use_of_ip' || name === 'short_url' || name === 'abnormal_url') {
    return value ? 'Yes' : 'No'
  }
  if (typeof value !== 'number') return String(value)
  if (Number.isInteger(value)) return value.toLocaleString()
  return value.toFixed(4)
}

function SignalMetric({ label, value, status, tone }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
      <div className="flex items-start justify-between gap-2">
        <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</dt>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold ${signalBadgeStyles[tone]}`}>
          {status}
        </span>
      </div>
      <dd className="mt-2 text-sm font-bold tabular-nums text-slate-900">{value}</dd>
    </div>
  )
}

export default function ScanResult({ result, onResultUpdate, onReset }) {
  const { user } = useAuth()
  const [reportOpen, setReportOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [reportError, setReportError] = useState('')
  const [reporting, setReporting] = useState(false)
  const [locallyReported, setLocallyReported] = useState(false)

  const featureEntries = Object.entries(result?.extractedFeatures || {})
  const lexicalSignals = result?.lexicalSignals
  const trustedAnalysisNote = result?.analysisNote
    || 'Detailed trusted-domain analysis is unavailable for this scan.'
  const trustedRiskDetected = trustedAnalysisNote === riskyTrustedAnalysisNote
  const canReport = Boolean(result && user && result.userId === user.id)
  const reported = locallyReported || Boolean(result?.flagged || result?.flagStatus === 'pending')

  async function submitReport(event) {
    event.preventDefault()
    if (!result) return
    setReportError('')
    setReporting(true)
    try {
      const { data } = await api.patch(`/scans/${result.id}/flag`, { reason })
      setLocallyReported(true)
      onResultUpdate?.(data)
      setReportOpen(false)
      setReason('')
    } catch (requestError) {
      setReportError(getErrorMessage(requestError))
    } finally {
      setReporting(false)
    }
  }

  return (
    <>
      <section className="space-y-4" aria-labelledby="classification-title">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-700">
              Four-class analysis
            </p>
            <h2 id="classification-title" className="text-base font-bold text-slate-900">
              Classification Result
            </h2>
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              {result ? 'Probability distribution for this scan' : 'Submit a URL to see its class probabilities'}
            </p>
            {result && (
              <button
                type="button"
                onClick={onReset}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
              >
                <RotateCcw size={13} aria-hidden="true" />
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {classOrder.map((label) => {
            const item = classStyles[label]
            const isWinner = Boolean(result && result.prediction === label)
            const percentage = result
              ? Number(result.probabilities?.[label] ?? 0).toFixed(2)
              : '--'

            return (
              <div
                key={label}
                aria-label={`${item.title}: ${percentage}%${isWinner ? ', predicted class' : ''}`}
                className={`min-h-[108px] rounded-lg border p-4 transition-colors ${
                  isWinner
                    ? item.winner
                    : result
                      ? 'border-slate-200 bg-white text-slate-600'
                      : `border-slate-200/90 border-t-2 ${item.idle} bg-slate-100/80 text-slate-600`
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className={`text-xs font-bold ${isWinner ? 'text-white' : 'text-slate-600'}`}>
                    {item.title}
                  </p>
                  {isWinner && (
                    <Check size={15} className="shrink-0 text-white" aria-label="Predicted class" />
                  )}
                </div>
                <p className="mt-4 text-2xl font-bold tabular-nums tracking-tight">
                  {percentage}<span className="ml-0.5 text-sm">%</span>
                </p>
                <p className={`mt-1 text-[10px] font-medium ${isWinner ? 'text-white/75' : 'text-slate-400'}`}>
                  {isWinner ? 'Predicted class' : 'Class probability'}
                </p>
              </div>
            )
          })}
        </div>

        {result && (
          <>
            {lexicalSignals?.trustedDomainMatch && (
              <div
                role="status"
                className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs leading-5 ${
                  trustedRiskDetected
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                }`}
              >
                <Info
                  size={15}
                  className={`mt-0.5 shrink-0 ${trustedRiskDetected ? 'text-amber-700' : 'text-emerald-700'}`}
                  aria-hidden="true"
                />
                <span>
                  <strong>
                    {trustedRiskDetected ? 'Suspicious URL on a trusted domain.' : 'Trusted domain check passed.'}
                  </strong>{' '}
                  {trustedAnalysisNote}
                </span>
              </div>
            )}
            {lexicalSignals && (
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Lexical Risk Signals</h3>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Explainable URL and host characteristics from this scan.
                    </p>
                  </div>
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
                    Lexical analysis
                  </span>
                </div>

                <dl className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-5">
                  <SignalMetric
                    label="URL Length"
                    value={`${lexicalSignals.urlLength} chars`}
                    status={lexicalSignals.urlLength > 120 ? 'Elevated' : 'Normal'}
                    tone={lexicalSignals.urlLength > 120 ? 'elevated' : 'normal'}
                  />
                  <SignalMetric
                    label="Subdomains"
                    value={lexicalSignals.subdomainCount}
                    status={lexicalSignals.subdomainCount > 2 ? 'Elevated' : 'Normal'}
                    tone={lexicalSignals.subdomainCount > 2 ? 'elevated' : 'normal'}
                  />
                  <SignalMetric
                    label="Digits / Special Chars"
                    value={`${lexicalSignals.digitCount} / ${lexicalSignals.specialCharCount}`}
                    status={
                      lexicalSignals.digitCount > 5 || lexicalSignals.specialCharCount > 8
                        ? 'Elevated'
                        : 'Normal'
                    }
                    tone={
                      lexicalSignals.digitCount > 5 || lexicalSignals.specialCharCount > 8
                        ? 'elevated'
                        : 'normal'
                    }
                  />
                  <SignalMetric
                    label="IP Host Check"
                    value={lexicalSignals.hasIpAddress ? 'IP address found' : 'No IP address'}
                    status={lexicalSignals.hasIpAddress ? 'Detected' : 'Normal'}
                    tone={lexicalSignals.hasIpAddress ? 'detected' : 'normal'}
                  />
                  <SignalMetric
                    label="Curated Allowlist"
                    value={lexicalSignals.trustedDomainMatch ? 'Root domain match' : 'No root domain match'}
                    status={lexicalSignals.trustedDomainMatch ? 'Informational' : 'No match'}
                    tone={lexicalSignals.trustedDomainMatch ? 'trusted' : 'neutral'}
                  />
                </dl>

                <div className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                      Detected Risk Tokens
                    </p>
                    <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                      lexicalSignals.suspiciousKeywords.length
                        ? signalBadgeStyles.detected
                        : signalBadgeStyles.normal
                    }`}>
                      {lexicalSignals.suspiciousKeywords.length ? 'Detected' : 'Normal'}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {lexicalSignals.suspiciousKeywords.length ? (
                      lexicalSignals.suspiciousKeywords.map((keyword) => (
                        <span
                          key={keyword}
                          className="rounded-md border border-amber-200 bg-amber-50 px-2 py-1 font-mono text-[10px] font-semibold text-amber-800"
                        >
                          {keyword}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-500">No configured risk tokens found.</span>
                    )}
                  </div>
                </div>
              </section>
            )}

            <div className="rounded-lg border border-slate-200 bg-white">
              <dl className="grid divide-y divide-slate-100 md:grid-cols-2 md:divide-y-0 xl:grid-cols-[1.25fr_0.8fr_1.1fr_1.2fr]">
                <div className="min-w-0 px-4 py-3 md:border-b md:border-slate-100 xl:border-b-0 xl:border-r">
                  <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Scanned URL</dt>
                  <dd className="mt-1 break-all text-xs font-medium leading-5 text-slate-800" title={result.url}>
                    {result.url}
                  </dd>
                </div>
                <div className="px-4 py-3 md:border-b md:border-slate-100 xl:border-b-0 xl:border-r">
                  <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    Inference Time (ms)
                  </dt>
                  <dd className="mt-1 text-sm font-bold tabular-nums text-slate-900">
                    {Number(result.inferenceTimeMs).toFixed(2)} <span className="text-xs font-medium">ms</span>
                  </dd>
                </div>
                <div className="px-4 py-3 xl:border-r">
                  <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    Detection Source
                  </dt>
                  <dd className="mt-1 text-xs font-semibold leading-5 text-slate-800">
                    {result.detectionSource || 'Reputation layer + Hybrid LightGBM'}
                  </dd>
                </div>
                <div className="flex flex-col justify-center gap-1.5 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setReportOpen(true)}
                    disabled={!canReport || reported}
                    title={!canReport ? 'Sign in and scan this URL to report a prediction.' : undefined}
                    className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2 py-2 text-[10px] font-bold text-slate-700 transition hover:border-orange-400 hover:bg-orange-50 hover:text-orange-800 disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    {reported ? <Check size={14} /> : <AlertTriangle size={14} />}
                    {reported ? 'Report Submitted' : 'Report Incorrect Prediction'}
                  </button>
                  {!canReport && !reported && (
                    <p className="text-center text-[10px] text-slate-500">
                      Sign in before scanning to report.
                    </p>
                  )}
                </div>
              </dl>
            </div>

            <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Extracted Lexical Features</h3>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Ordered feature values used by the analysis pipeline.
                  </p>
                </div>
                <span className="shrink-0 rounded-md bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600">
                  {featureEntries.length} / 27
                </span>
              </div>
              <dl className="grid sm:grid-cols-2">
                {featureEntries.map(([name, value], index) => (
                  <div
                    key={name}
                    className={`flex min-h-11 items-center justify-between gap-4 border-b border-slate-100 px-4 py-2.5 ${
                      index % 2 === 0 ? 'sm:border-r' : ''
                    }`}
                  >
                    <dt className="text-xs text-slate-600">
                      <span className="mr-2 font-mono text-[10px] text-slate-400">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      {featureLabels[name] || name.replaceAll('_', ' ')}
                    </dt>
                    <dd className="shrink-0 text-xs font-bold tabular-nums text-slate-900">
                      {displayFeatureValue(name, value)}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          </>
        )}
      </section>

      {reportOpen && result && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setReportOpen(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-title"
            className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="report-title" className="text-lg font-bold text-slate-900">
                  Report this prediction
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Tell the review team why you believe the classification is incorrect.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close report dialog"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={submitReport} className="mt-5 space-y-4">
              <label className="block text-xs font-semibold text-slate-700">
                Reason
                <textarea
                  required
                  minLength={3}
                  maxLength={1000}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  rows={4}
                  className="mt-2 w-full resize-y rounded-md border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-800 outline-none placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100"
                  placeholder="Describe the suspected false positive or false negative…"
                />
              </label>
              <ErrorBanner>{reportError}</ErrorBanner>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="rounded-md px-3.5 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reporting}
                  className="rounded-md bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
                >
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
