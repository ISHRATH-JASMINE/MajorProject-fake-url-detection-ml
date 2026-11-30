import { useState } from 'react'
import { ArrowRight, Check, Globe2, Info, Link2, Search, ShieldCheck } from 'lucide-react'
import { api, getErrorMessage } from '../api'
import ScanResult from '../components/ScanResult'
import { Card, ErrorBanner } from '../components/ui'

const sampleUrls = [
  { label: 'Safe site', url: 'https://example.com' },
  { label: 'Phishing pattern', url: 'https://secure-login.example.com/verify?account=demo' },
  { label: 'Suspicious IP link', url: 'http://192.0.2.10/login?redirect=bank' },
  { label: 'Download pattern', url: 'https://updates.example.org/download?id=12345' },
]

const steps = [
  { number: '01', title: 'URL structure', description: 'Lexical and host-level signals are measured.' },
  { number: '02', title: 'Hybrid model', description: 'LightGBM combines URL features with character n-grams.' },
  { number: '03', title: 'Explainable output', description: 'Review the prediction, probabilities, and feature values.' },
]

export default function ScannerPage() {
  const [url, setUrl] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submitScan(event) {
    event.preventDefault()
    setError('')
    setLoading(true)
    setResult(null)
    try {
      const { data } = await api.post('/scans/analyze', { url: url.trim() })
      setResult(data)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-8">
      <section className="grid items-stretch gap-6 lg:grid-cols-[1.4fr_0.8fr]">
        <Card className="relative overflow-hidden p-6 sm:p-8 lg:p-10">
          <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-blue-50 blur-3xl" />
          <div className="relative">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-[11px] font-bold text-blue-800">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              HYBRID LIGHTGBM · TF-IDF + LEXICAL FEATURES
            </div>
            <h1 className="max-w-2xl text-3xl font-bold leading-tight tracking-tight text-slate-950 sm:text-[40px]">
              Inspect a URL with explainable machine learning.
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-600 sm:text-[15px]">
              Analyze URL structure and character patterns to classify links across four security categories. No destination website is opened during analysis.
            </p>

            <form onSubmit={submitScan} className="mt-7">
              <label htmlFor="url-input" className="mb-2 block text-xs font-bold text-slate-700">URL to analyze</label>
              <div className="flex flex-col gap-2 rounded-2xl border border-slate-300 bg-white p-2 shadow-sm transition focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100 sm:flex-row">
                <div className="flex min-w-0 flex-1 items-center gap-3 px-2">
                  <Link2 size={18} className="shrink-0 text-slate-400" />
                  <input
                    id="url-input"
                    type="url"
                    required
                    value={url}
                    onChange={(event) => setUrl(event.target.value)}
                    placeholder="https://example.com/path"
                    className="h-11 min-w-0 flex-1 border-0 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:ring-0"
                  />
                </div>
                <button type="submit" disabled={loading || !url.trim()} className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60">
                  <Search size={16} />
                  {loading ? 'Analyzing…' : 'Scan URL'}
                </button>
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
                <Info size={13} /> Enter an absolute HTTP or HTTPS URL. The scanner analyzes the text only.
              </p>
            </form>

            <div className="mt-6">
              <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">Try a demo sample</p>
              <div className="flex flex-wrap gap-2">
                {sampleUrls.map((sample) => (
                  <button
                    type="button"
                    key={sample.label}
                    onClick={() => setUrl(sample.url)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
                  >
                    {sample.label}
                    <ArrowRight size={12} />
                  </button>
                ))}
              </div>
            </div>
            <ErrorBanner className="mt-5">{error}</ErrorBanner>
          </div>
        </Card>

        <Card className="flex flex-col justify-between p-6 sm:p-7">
          <div>
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <ShieldCheck size={20} />
            </div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Analysis workflow</p>
            <h2 className="mt-2 text-xl font-bold tracking-tight text-slate-900">A structured signal review</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">See how lexical evidence contributes alongside character-level text features.</p>
          </div>
          <div className="mt-6 space-y-4">
            {steps.map((step, index) => (
              <div key={step.number} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-full text-[10px] font-bold ${index === 0 ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600'}`}>
                    {step.number}
                  </span>
                  {index < steps.length - 1 && <span className="mt-1 h-7 w-px bg-slate-200" />}
                </div>
                <div className="pt-1">
                  <p className="text-xs font-bold text-slate-800">{step.title}</p>
                  <p className="mt-1 text-[11px] leading-5 text-slate-500">{step.description}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-6 flex items-start gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 p-3 text-[11px] leading-5 text-emerald-900">
            <Check size={14} className="mt-0.5 shrink-0 text-emerald-700" />
            <span>Demo samples use reserved example domains and documentation IP ranges.</span>
          </div>
        </Card>
      </section>

      {result && <ScanResult result={result} onResultUpdate={setResult} />}

      <section className="grid gap-3 sm:grid-cols-3">
        {[
          ['Four classes', 'Benign, phishing, malware, and defacement'],
          ['27 lexical features', 'Ordered to match the trained feature scaler'],
          ['Privacy mindful', 'The submitted URL text is not fetched by the scanner'],
        ].map(([title, detail]) => (
          <div key={title} className="flex gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5">
            <Globe2 size={16} className="mt-0.5 shrink-0 text-blue-700" />
            <div>
              <p className="text-xs font-bold text-slate-800">{title}</p>
              <p className="mt-1 text-[11px] leading-4 text-slate-500">{detail}</p>
            </div>
          </div>
        ))}
      </section>
    </div>
  )
}
