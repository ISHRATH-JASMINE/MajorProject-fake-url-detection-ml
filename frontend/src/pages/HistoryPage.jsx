import { useEffect, useState } from 'react'
import { Clock3, ExternalLink, Search, ShieldCheck } from 'lucide-react'
import { api, getErrorMessage } from '../api'
import { Link } from 'react-router-dom'
import { Card, EmptyState, ErrorBanner, LoadingState, PageHeading } from '../components/ui'

const verdictColors = {
  benign: 'bg-emerald-50 text-emerald-800',
  phishing: 'bg-amber-50 text-amber-900',
  malware: 'bg-red-50 text-red-800',
  defacement: 'bg-violet-50 text-violet-800',
}

function formatDate(value) {
  if (!value) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export default function HistoryPage() {
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [scans, setScans] = useState([])
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0 })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(async () => {
      setLoading(true)
      setError('')
      try {
        const params = { page, limit: 20 }
        if (category) params.category = category
        if (search.trim()) params.search = search.trim()
        const { data } = await api.get('/scans/history', { params })
        const items = Array.isArray(data) ? data : data.scans || data.items || []
        if (active) {
          setScans(items)
          setPagination({
            total: Number(data.total ?? items.length),
            totalPages: Number(data.totalPages ?? (items.length ? 1 : 0)),
          })
        }
      } catch (requestError) {
        if (active) setError(getErrorMessage(requestError))
      } finally {
        if (active) setLoading(false)
      }
    }, search ? 250 : 0)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [category, page, search])

  return (
    <div>
      <PageHeading
        eyebrow="Personal workspace"
        title="Scan history"
        description="Review your previous URL classifications and narrow the list by category or URL text."
        action={
          <Link to="/" className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-lg bg-teal-600 px-4 text-xs font-bold text-white hover:bg-teal-700">
            <ShieldCheck size={15} /> New scan
          </Link>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative block">
              <span className="sr-only">Search URL history</span>
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search scanned URLs…" className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-700 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 sm:w-64" />
            </label>
            <label>
              <span className="sr-only">Filter by prediction category</span>
              <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1) }} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 sm:w-44">
                <option value="">All categories</option>
                <option value="benign">Benign</option>
                <option value="phishing">Phishing</option>
                <option value="malware">Malware</option>
                <option value="defacement">Defacement</option>
              </select>
            </label>
          </div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Clock3 size={14} /> {scans.length} {scans.length === 1 ? 'scan' : 'scans'}
          </p>
        </div>

        <ErrorBanner className="m-4">{error}</ErrorBanner>
        {loading ? (
          <LoadingState label="Loading your scans…" />
        ) : scans.length === 0 ? (
          <EmptyState title="No scans match these filters" description="Try a different search or analyze a URL to build your history." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead className="bg-slate-50">
                <tr className="border-y border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">URL</th>
                  <th className="px-4 py-3">Prediction</th>
                  <th className="px-4 py-3 text-right">Confidence</th>
                  <th className="px-4 py-3 text-right">Inference time</th>
                  <th className="px-4 py-3">Scanned</th>
                  <th className="px-4 py-3">Report status</th>
                </tr>
              </thead>
              <tbody>
                {scans.map((scan) => (
                  <tr key={scan.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
                    <td className="max-w-[360px] px-5 py-3.5">
                      <span className="block truncate text-xs font-medium text-slate-800" title={scan.url}>{scan.url}</span>
                      <a href={scan.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-teal-700">
                        Open URL <ExternalLink size={10} />
                      </a>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold capitalize ${verdictColors[scan.prediction]}`}>{scan.prediction}</span>
                    </td>
                    <td className="px-4 py-3.5 text-right text-xs font-semibold tabular-nums text-slate-700">{Number(scan.confidence).toFixed(2)}%</td>
                    <td className="px-4 py-3.5 text-right text-xs tabular-nums text-slate-500">{Number(scan.inferenceTimeMs).toFixed(2)} ms</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-500">{formatDate(scan.createdAt)}</td>
                    <td className="px-4 py-3.5">
                      <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${scan.flagStatus === 'pending' ? 'bg-amber-50 text-amber-800' : scan.flagStatus === 'reviewed' ? 'bg-teal-50 text-teal-800' : 'bg-slate-100 text-slate-500'}`}>
                        {scan.flagStatus === 'none' ? '—' : scan.flagStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3">
            <p className="text-xs text-slate-500">
              {pagination.total.toLocaleString()} scans · page {page} of {pagination.totalPages}
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPage((current) => current - 1)} disabled={page <= 1} className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 disabled:opacity-40">Previous</button>
              <button type="button" onClick={() => setPage((current) => current + 1)} disabled={page >= pagination.totalPages} className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 disabled:opacity-40">Next</button>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
