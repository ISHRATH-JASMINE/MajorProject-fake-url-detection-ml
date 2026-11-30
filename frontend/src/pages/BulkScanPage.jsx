import { useRef, useState } from 'react'
import { Download, FileUp, FileText, LoaderCircle, RotateCcw, UploadCloud } from 'lucide-react'
import { api, getErrorMessage } from '../api'
import { Card, EmptyState, ErrorBanner, PageHeading } from '../components/ui'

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
  link.download = 'url-scan-results.csv'
  link.click()
  URL.revokeObjectURL(link.href)
}

const verdictColors = {
  benign: 'bg-emerald-50 text-emerald-800',
  phishing: 'bg-amber-50 text-amber-900',
  malware: 'bg-red-50 text-red-800',
  defacement: 'bg-violet-50 text-violet-800',
}

export default function BulkScanPage() {
  const fileInput = useRef(null)
  const [fileName, setFileName] = useState('')
  const [urls, setUrls] = useState([])
  const [results, setResults] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function selectFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    setResults([])
    try {
      const values = parseUrlFile(await file.text(), file.name)
      if (!values.length) {
        setUrls([])
        setFileName('')
        setError('No URL values were found. Use one URL per line in a .txt file, or include a URL column in a .csv file.')
        return
      }
      setFileName(file.name)
      setUrls(values)
    } catch {
      setError('The selected file could not be read.')
    }
  }

  async function runBatch() {
    setError('')
    setLoading(true)
    setResults([])
    try {
      const { data } = await api.post('/scans/batch', { urls })
      setResults(data.results || [])
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }

  function reset() {
    setFileName('')
    setUrls([])
    setResults([])
    setError('')
    if (fileInput.current) fileInput.current.value = ''
  }

  return (
    <div>
      <PageHeading
        eyebrow="Batch analysis"
        title="Bulk URL scanner"
        description="Upload a .csv or .txt file to classify multiple URLs in one request. Results include all four probabilities and the 27 lexical features."
      />

      <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
        <Card className="p-5 sm:p-6">
          <div className="mb-5 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><FileUp size={19} /></span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Upload URL list</h2>
              <p className="mt-1 text-xs text-slate-500">CSV with a URL column, or one URL per TXT line</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="flex min-h-44 w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/60 px-5 text-center transition hover:border-blue-400 hover:bg-blue-50/50"
          >
            <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm"><UploadCloud size={21} /></span>
            <span className="text-sm font-bold text-slate-800">Choose a file to scan</span>
            <span className="mt-1.5 text-xs text-slate-500">Supported file types: .csv and .txt</span>
            {fileName && (
              <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11px] font-semibold text-blue-800 shadow-sm">
                <FileText size={13} /> {fileName}
              </span>
            )}
          </button>
          <input ref={fileInput} type="file" accept=".csv,.txt,text/csv,text/plain" className="hidden" onChange={selectFile} />

          {urls.length > 0 && (
            <div className="mt-5 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Ready to analyze</span>
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-800">{urls.length.toLocaleString()} URLs</span>
              </div>
              <div className="mt-3 space-y-2">
                {urls.slice(0, 4).map((url, index) => (
                  <p key={`${url}-${index}`} className="truncate rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600" title={url}>{url}</p>
                ))}
                {urls.length > 4 && <p className="px-1 text-[10px] text-slate-500">and {urls.length - 4} more…</p>}
              </div>
            </div>
          )}

          <ErrorBanner className="mt-4">{error}</ErrorBanner>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" disabled={!urls.length || loading} onClick={runBatch} className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-xs font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">
              {loading ? <LoaderCircle size={15} className="animate-spin" /> : <FileUp size={15} />}
              {loading ? 'Scanning…' : `Scan ${urls.length || ''} URLs`}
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
                <Download size={14} /> Download CSV
              </button>
            )}
          </div>
          {results.length === 0 ? (
            <EmptyState title={loading ? 'Analyzing your URL list…' : 'No results yet'} description="Upload a URL file and start a batch scan to see predictions." />
          ) : (
            <div className="max-h-[560px] overflow-auto">
              <table className="w-full min-w-[620px] border-collapse text-left">
                <thead className="sticky top-0 bg-slate-50">
                  <tr className="border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">URL</th><th className="px-4 py-3">Prediction</th><th className="px-4 py-3 text-right">Confidence</th><th className="px-4 py-3 text-right">Time</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((result) => (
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
