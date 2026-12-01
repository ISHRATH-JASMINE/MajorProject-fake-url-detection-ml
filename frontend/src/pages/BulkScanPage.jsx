import { useRef, useState } from 'react'
import { Download, FileUp, FileText, FlaskConical, LoaderCircle, RotateCcw, UploadCloud } from 'lucide-react'
import { api, getErrorMessage } from '../api'
import { Card, EmptyState, ErrorBanner, PageHeading } from '../components/ui'
import { normalizeScanUrl } from '../utils/url'

function parseCsvRow(line) {
  const cells = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index]
    if (character === '"' && quoted && line[index + 1] === '"') {
      cell += '"'
      index += 1
    } else if (character === '"') {
      quoted = !quoted
    } else if (character === ',' && !quoted) {
      cells.push(cell.trim())
      cell = ''
    } else {
      cell += character
    }
  }
  cells.push(cell.trim())
  return cells
}

function parseUrlFile(text, fileName) {
  if (fileName.toLowerCase().endsWith('.txt')) {
    return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  }

  const lines = text.split(/\r?\n/).filter((line) => line.trim())
  if (!lines.length) return []
  const firstRow = parseCsvRow(lines[0])
  const urlColumn = firstRow.findIndex((column) => column.replace(/^"|"$/g, '').trim().toLowerCase() === 'url')
  const hasHeader = urlColumn !== -1
  const columnIndex = hasHeader ? urlColumn : 0
  return lines
    .slice(hasHeader ? 1 : 0)
    .map((line) => parseCsvRow(line)[columnIndex] || '')
    .map((value) => value.trim())
    .filter(Boolean)
}

function prepareUrlList(values) {
  const urls = []
  const seen = new Set()

  for (const [index, value] of values.entries()) {
    const trimmedValue = String(value ?? '').trim()
    if (!trimmedValue) continue

    const normalized = normalizeScanUrl(trimmedValue)
    if (normalized.error) {
      return { urls: [], error: `URL ${index + 1}: ${normalized.error}` }
    }
    if (!seen.has(normalized.url)) {
      seen.add(normalized.url)
      urls.push(normalized.url)
    }
  }

  return urls.length
    ? { urls, error: '' }
    : { urls: [], error: 'Enter at least one URL to scan.' }
}

function csvEscape(value) {
  const text = value == null ? '' : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function downloadResults(results) {
  if (!results.length) return
  const featureNames = Object.keys(results[0].extractedFeatures || {})
  const headings = [
    'url',
    'prediction',
    'confidence',
    'inferenceTimeMs',
    'probability_benign',
    'probability_defacement',
    'probability_malware',
    'probability_phishing',
    ...featureNames,
  ]
  const rows = results.map((item) => [
    item.url,
    item.prediction,
    item.confidence,
    item.inferenceTimeMs,
    item.probabilities?.benign,
    item.probabilities?.defacement,
    item.probabilities?.malware,
    item.probabilities?.phishing,
    ...featureNames.map((name) => item.extractedFeatures?.[name]),
  ])
  const csv = [headings, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n')
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'bulk-scan-results.csv'
  link.click()
  URL.revokeObjectURL(link.href)
}

const verdictColors = {
  benign: 'bg-emerald-50 text-emerald-800',
  phishing: 'bg-orange-50 text-orange-900',
  malware: 'bg-red-50 text-red-800',
  defacement: 'bg-purple-50 text-purple-800',
}

const sampleUrls = [
  'https://example.com',
  'https://docs.python.org/3/library/urllib.parse.html',
  'https://secure-login.example.com/verify?account=demo',
  'http://signin-account.example.net/verify/login.php',
  'https://updates.example.org/downloads/installer.exe',
  'http://download.example.net/files/setup.exe',
  'http://www.kultspa.com.test/index.php',
  'http://demo.example.org/index.php?option=com_user',
]

const classFilters = [
  { value: 'all', label: 'All' },
  { value: 'benign', label: 'Benign', active: 'border-emerald-600 bg-emerald-600 text-white' },
  { value: 'phishing', label: 'Phishing', active: 'border-orange-500 bg-orange-500 text-white' },
  { value: 'malware', label: 'Malware', active: 'border-red-600 bg-red-600 text-white' },
  { value: 'defacement', label: 'Defacement', active: 'border-purple-600 bg-purple-600 text-white' },
]

export default function BulkScanPage() {
  const fileInput = useRef(null)
  const [fileName, setFileName] = useState('')
  const [pastedText, setPastedText] = useState('')
  const [urls, setUrls] = useState([])
  const [results, setResults] = useState([])
  const [activeFilter, setActiveFilter] = useState('all')
  const [batchLatencyMs, setBatchLatencyMs] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function selectFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    setResults([])
    setBatchLatencyMs(null)
    setPastedText('')
    setUrls([])
    setActiveFilter('all')
    try {
      const values = parseUrlFile(await file.text(), file.name)
      if (!values.length) {
        setFileName('')
        setError('No URL values were found. Use one URL per line in a .txt file, or include a URL column in a .csv file.')
        return
      }

      const prepared = prepareUrlList(values)
      if (prepared.error) {
        setFileName('')
        setError(prepared.error)
        return
      }

      setFileName(file.name)
      setUrls(prepared.urls)
    } catch {
      setFileName('')
      setError('The selected file could not be read.')
    }
  }

  function changePastedText(event) {
    setPastedText(event.target.value)
    setFileName('')
    setUrls([])
    setResults([])
    setBatchLatencyMs(null)
    setActiveFilter('all')
    setError('')
  }

  function loadSampleBatch() {
    setPastedText(sampleUrls.join('\n'))
    setFileName('')
    setUrls([])
    setResults([])
    setBatchLatencyMs(null)
    setActiveFilter('all')
    setError('')
  }

  async function runBatch() {
    setError('')
    const sourceValues = pastedText.trim()
      ? pastedText.split(/\r?\n/)
      : urls
    const prepared = prepareUrlList(sourceValues)
    if (prepared.error) {
      setError(prepared.error)
      return
    }

    const batchUrls = prepared.urls
    setUrls(batchUrls)
    setLoading(true)
    setResults([])
    setBatchLatencyMs(null)
    setActiveFilter('all')
    const startedAt = performance.now()
    try {
      const { data } = await api.post('/scans/batch', { urls: batchUrls })
      setResults(data.results || [])
      setBatchLatencyMs(performance.now() - startedAt)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }

  function reset() {
    setFileName('')
    setPastedText('')
    setUrls([])
    setResults([])
    setBatchLatencyMs(null)
    setActiveFilter('all')
    setError('')
    if (fileInput.current) fileInput.current.value = ''
  }

  const normalizedPaste = pastedText.trim()
    ? prepareUrlList(pastedText.split(/\r?\n/))
    : { urls: [], error: '' }
  const readyUrls = pastedText.trim() ? normalizedPaste.urls : urls
  const classCounts = results.reduce((counts, result) => {
    counts[result.prediction] = (counts[result.prediction] || 0) + 1
    return counts
  }, {})
  const filteredResults = activeFilter === 'all'
    ? results
    : results.filter((result) => result.prediction === activeFilter)

  return (
    <div>
      <PageHeading
        eyebrow="Batch analysis"
        title="Bulk URL scanner"
        description="Paste URLs one per line or upload a .csv or .txt file. Blank lines and duplicates are ignored; missing schemes use http://."
      />

      <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
        <Card className="p-5 sm:p-6">
          <div className="mb-5 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-teal-200 bg-teal-50 text-teal-700"><FileUp size={19} /></span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Provide URLs</h2>
              <p className="mt-1 text-xs text-slate-500">Paste a list or choose a CSV/TXT file</p>
            </div>
          </div>

          <label htmlFor="bulk-url-input" className="mb-2 block text-xs font-semibold text-slate-700">
            Paste URLs, one per line
          </label>
          <textarea
            id="bulk-url-input"
            value={pastedText}
            onChange={changePastedText}
            rows={7}
            placeholder={'https://example.com\nspoke.com/path\nhttps://another.example/path'}
            className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 font-mono text-xs leading-5 text-slate-800 outline-none placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-500/20"
          />
          <p className="mt-1.5 text-[10px] text-slate-500">
            Empty lines and duplicate URLs are removed. Missing schemes are set to http://.
          </p>

          <div className="my-4 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">or upload a file</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="flex min-h-32 w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 px-5 text-center transition hover:border-teal-400 hover:bg-teal-50/50"
          >
            <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-white text-teal-700 shadow-sm"><UploadCloud size={20} /></span>
            <span className="text-sm font-bold text-slate-800">Choose a file to scan</span>
            <span className="mt-1 text-xs text-slate-500">CSV uses the “url” column or first column; TXT uses one URL per line</span>
            {fileName && (
              <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1.5 text-[11px] font-semibold text-teal-800 shadow-sm">
                <FileText size={13} /> {fileName}
              </span>
            )}
          </button>
          <input ref={fileInput} type="file" accept=".csv,.txt,text/csv,text/plain" className="hidden" onChange={selectFile} />

          <button
            type="button"
            onClick={loadSampleBatch}
            className="mt-3 inline-flex h-9 items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 text-xs font-semibold text-teal-800 transition hover:bg-teal-100"
          >
            <FlaskConical size={14} /> Load Sample Batch (8 URLs)
          </button>

          {readyUrls.length > 0 && (
            <div className="mt-5 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Ready to analyze</span>
                <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-[10px] font-bold text-teal-800">{readyUrls.length.toLocaleString()} unique URLs</span>
              </div>
              <div className="mt-3 space-y-2">
                {readyUrls.slice(0, 4).map((url, index) => (
                  <p key={`${url}-${index}`} className="truncate rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600" title={url}>{url}</p>
                ))}
                {readyUrls.length > 4 && <p className="px-1 text-[10px] text-slate-500">and {readyUrls.length - 4} more…</p>}
              </div>
            </div>
          )}

          <ErrorBanner className="mt-4">{error}</ErrorBanner>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" disabled={(!pastedText.trim() && !urls.length) || loading} onClick={runBatch} className="inline-flex h-10 items-center gap-2 rounded-lg bg-teal-600 px-4 text-xs font-bold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50">
              {loading ? <LoaderCircle size={15} className="animate-spin" /> : <FileUp size={15} />}
              {loading ? 'Scanning…' : `Scan ${readyUrls.length || ''} URLs`}
            </button>
            <button type="button" onClick={reset} disabled={loading} className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50">
              <RotateCcw size={14} /> Clear
            </button>
          </div>
          <p className="mt-4 text-[10px] leading-4 text-slate-500">URLs are sent to the configured model service for text-based analysis. The scanner does not open the target sites.</p>
        </Card>

        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Scan results</h2>
              <p className="mt-1 text-xs text-slate-500">{results.length ? `${results.length} classifications returned` : 'Results will appear here after analysis'}</p>
            </div>
            {results.length > 0 && (
              <button type="button" onClick={() => downloadResults(results)} className="inline-flex h-9 items-center justify-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:self-auto">
                <Download size={14} /> Export Batch CSV
              </button>
            )}
          </div>
          {results.length > 0 && (
            <div className="space-y-4 border-b border-slate-100 px-5 py-4 sm:px-6">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-6">
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Total URLs</p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">{results.length}</p>
                </div>
                {classFilters.slice(1).map((item) => (
                  <div key={item.value} className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{item.label}</p>
                    <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">{classCounts[item.value] || 0}</p>
                  </div>
                ))}
                <div className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-teal-800">Batch Latency</p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-teal-900">{batchLatencyMs?.toFixed(2) ?? '--'} <span className="text-xs">ms</span></p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filter batch results by class">
                {classFilters.map((item) => {
                  const count = item.value === 'all' ? results.length : classCounts[item.value] || 0
                  const activeStyles = item.active || 'border-teal-700 bg-teal-700 text-white'
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setActiveFilter(item.value)}
                      aria-pressed={activeFilter === item.value}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold transition ${
                        activeFilter === item.value
                          ? activeStyles
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {item.label}<span className={activeFilter === item.value ? 'opacity-80' : 'text-slate-400'}>{count}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          {results.length === 0 ? (
            <EmptyState title={loading ? 'Analyzing your URL list…' : 'No results yet'} description="Paste URLs, upload a CSV/TXT file, or load the sample batch to see predictions." />
          ) : filteredResults.length === 0 ? (
            <EmptyState title="No URLs in this class" description="Choose another class filter to view the remaining batch results." />
          ) : (
            <div className="max-h-[560px] overflow-auto">
              <table className="w-full min-w-[620px] border-collapse text-left">
                <thead className="sticky top-0 bg-slate-50">
                  <tr className="border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">URL</th><th className="px-4 py-3">Prediction</th><th className="px-4 py-3 text-right">Confidence</th><th className="px-4 py-3 text-right">Time</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredResults.map((result) => (
                    <tr key={result.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70">
                      <td className="max-w-[260px] truncate px-4 py-3 text-xs text-slate-700" title={result.url}>{result.url}</td>
                      <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold capitalize ${verdictColors[result.prediction]}`}>{result.prediction}</span></td>
                      <td className="px-4 py-3 text-right text-xs font-semibold tabular-nums text-slate-700">{Number(result.confidence).toFixed(2)}%</td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums text-slate-500">{Number(result.inferenceTimeMs).toFixed(2)} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
