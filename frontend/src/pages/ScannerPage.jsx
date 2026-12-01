import { useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  Link2,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'
import { api, getErrorMessage } from '../api'
import ScanResult from '../components/ScanResult'
import { Card, ErrorBanner } from '../components/ui'
import { normalizeScanUrl } from '../utils/url'

const sampleUrls = [
  { label: 'Benign', url: 'https://example.com' },
  { label: 'Phishing', url: 'https://secure-login.example.com/verify?account=demo' },
  { label: 'Malware', url: 'https://updates.example.org/downloads/installer.exe' },
  { label: 'Defacement', url: 'http://www.kultspa.com.test/index.php' },
]

const sampleStyles = {
  Benign: 'border-emerald-200 text-emerald-800 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-900',
  Phishing: 'border-orange-200 text-orange-800 hover:border-orange-400 hover:bg-orange-50 hover:text-orange-900',
  Malware: 'border-red-200 text-red-800 hover:border-red-400 hover:bg-red-50 hover:text-red-900',
  Defacement: 'border-purple-200 text-purple-800 hover:border-purple-400 hover:bg-purple-50 hover:text-purple-900',
}

const steps = [
  {
    number: '01',
    title: 'Lexical & Host Extraction',
    detail: '27 Features',
  },
  {
    number: '02',
    title: 'TF-IDF + Hybrid LightGBM Inference',
    detail: 'Text + structured signals',
  },
  {
    number: '03',
    title: 'Multi-Class Threat Verdict',
    detail: 'Four security classes',
  },
]

export default function ScannerPage() {
  const urlInputRef = useRef(null)
  const [url, setUrl] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [workflowOpen, setWorkflowOpen] = useState(false)

  function clearUrl() {
    setUrl('')
    setError('')
    urlInputRef.current?.focus()
  }

  function resetScan() {
    clearUrl()
    setResult(null)
  }

  async function submitScan(event) {
    event.preventDefault()
    setError('')
    setResult(null)
    const { url: submittedUrl, error: validationError } = normalizeScanUrl(url)
    if (validationError) {
      setError(validationError)
      return
    }

    setLoading(true)
    setUrl(submittedUrl)
    try {
      const { data } = await api.post('/scans/analyze', { url: submittedUrl })
      setResult(data)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <section className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              URL Security Scanner
            </h1>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600 sm:text-base">
              Inspect URL structure and character patterns with an explainable four-class
              machine-learning pipeline. The destination is never opened.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setWorkflowOpen((open) => !open)}
            aria-expanded={workflowOpen}
            aria-controls="analysis-workflow"
            className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-md border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 transition hover:bg-teal-100 sm:self-auto"
          >
            <ShieldCheck size={15} className="text-teal-700" />
            How It Works / Analysis Workflow
            {workflowOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
        </div>

        <div
          id="analysis-workflow"
          aria-hidden={!workflowOpen}
          className={`grid transition-all duration-300 ease-in-out ${
            workflowOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          }`}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-900">Analysis workflow</p>
                  <p className="mt-1 text-xs text-slate-500">
                    From URL input to an explainable classification.
                  </p>
                </div>
                <span className="hidden rounded-md bg-teal-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-teal-800 sm:block">
                  Three stages
                </span>
              </div>
              <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-center">
                {steps.map((step, index) => (
                  <div key={step.number} className="contents">
                    <div className="flex min-h-[88px] items-start gap-3 rounded-md border border-slate-200 bg-slate-50 p-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-900 text-[10px] font-bold text-teal-300">
                        {step.number}
                      </span>
                      <div>
                        <p className="text-xs font-bold leading-5 text-slate-800">{step.title}</p>
                        <p className="mt-1 text-[11px] text-slate-500">{step.detail}</p>
                      </div>
                    </div>
                    {index < steps.length - 1 && (
                      <ArrowRight
                        size={16}
                        className="hidden text-slate-400 md:block"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <Card className="border-t-4 border-teal-600 p-6 shadow-sm sm:p-8">
          <div className="mb-5 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-md bg-teal-50 text-teal-700">
              <Link2 size={19} />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">Analyze a URL</h2>
              <p className="mt-1 text-sm text-slate-500">Enter a domain with or without an HTTP or HTTPS scheme. Missing schemes use http://.</p>
            </div>
          </div>

          <form onSubmit={submitScan}>
            <label htmlFor="url-input" className="sr-only">URL to analyze</label>
            <div className="flex flex-col overflow-hidden rounded-md border border-slate-300 bg-slate-50 shadow-sm transition focus-within:border-teal-600 focus-within:bg-white focus-within:ring-2 focus-within:ring-teal-500/30 sm:flex-row">
              <div className="flex min-w-0 flex-1 items-center gap-3 bg-slate-50 px-4 transition-colors focus-within:bg-white">
                <Search size={19} className="shrink-0 text-slate-400" aria-hidden="true" />
                <input
                  id="url-input"
                  ref={urlInputRef}
                  type="text"
                  inputMode="url"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  placeholder="https://example.com/path"
                  className="h-14 min-w-0 flex-1 border-0 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-400 focus:ring-0"
                />
                {url && (
                  <button
                    type="button"
                    title="Clear URL"
                    aria-label="Clear URL"
                    onClick={clearUrl}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-600 transition hover:bg-slate-200 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-14 shrink-0 items-center justify-center gap-2 bg-teal-600 px-8 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    Analyzing
                  </>
                ) : (
                  <>
                    <Search size={16} />
                    Scan URL
                  </>
                )}
              </button>
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
              <Info size={13} className="shrink-0" />
              Analysis uses the submitted URL text only; no destination website is fetched.
            </p>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Demo samples
              </p>
              <span className="text-[11px] text-slate-400">Click a class to load its sample URL</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {sampleUrls.map((sample) => (
                <button
                  type="button"
                  key={sample.label}
                  onClick={() => setUrl(sample.url)}
                  className={`inline-flex items-center gap-1.5 rounded-md border bg-white px-2.5 py-1.5 text-[11px] font-semibold transition ${sampleStyles[sample.label]}`}
                >
                  {sample.label}
                  <ArrowRight size={12} />
                </button>
              ))}
            </div>
          </div>
          <ErrorBanner className="mt-4">{error}</ErrorBanner>
        </Card>
      </section>

      <ScanResult
        key={result?.id || 'idle'}
        result={result}
        onResultUpdate={setResult}
        onReset={resetScan}
      />

      <div className="flex items-start gap-2 rounded-md border border-slate-200 bg-white px-4 py-3 text-[11px] leading-5 text-slate-600">
        <Check size={14} className="mt-0.5 shrink-0 text-teal-700" />
        <span>
          Demo samples use reserved example domains and the non-resolving .test TLD. Classification
          is an indicator, not a guarantee of safety.
        </span>
      </div>
    </div>
  )
}
