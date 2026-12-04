import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BarChart3,
  Check,
  CircleAlert,
  Clock3,
  Download,
  Globe2,
  LoaderCircle,
  RefreshCw,
  Shield,
  ShieldCheck,
  Users,
} from 'lucide-react'
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'
import { api, getErrorMessage } from '../api'
import { Card, EmptyState, ErrorBanner, LoadingState, PageHeading, StatCard } from '../components/ui'

const classColors = {
  Benign: '#10b981',
  Phishing: '#f59e0b',
  Malware: '#ef4444',
  Defacement: '#8b5cf6',
}
const classes = [
  { value: 'benign', label: 'Benign' },
  { value: 'phishing', label: 'Phishing' },
  { value: 'malware', label: 'Malware' },
  { value: 'defacement', label: 'Defacement' },
]

function formatDate(value) {
  if (!value) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function csvCell(value) {
  const text = String(value ?? '')
  const firstCharacter = text.trimStart().charAt(0)
  const safeText = ['=', '+', '-', '@'].includes(firstCharacter) ? `'${text}` : text
  return `"${safeText.replaceAll('"', '""')}"`
}

function downloadCsv(filename, headers, rows) {
  const content = `\uFEFF${[headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}`
  const objectUrl = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0)
}

function exportAuditLog(scans) {
  const headers = [
    'URL',
    'Prediction',
    'Confidence (%)',
    'Flag Status',
    'Flag Reason',
    'Owner Name',
    'Owner Email',
    'Scanned At',
    'Inference Time (ms)',
  ]
  const rows = scans.map((scan) => [
    scan.url,
    scan.prediction,
    scan.confidence,
    scan.flagStatus,
    scan.flagReason,
    scan.user?.name,
    scan.user?.email,
    scan.createdAt,
    scan.inferenceTimeMs,
  ])
  downloadCsv(`scan-audit-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows)
}

function exportFlaggedCorrections(corrections) {
  const headers = [
    'URL',
    'Predicted Class',
    'Confirmed Class',
    'Confidence (%)',
    'Report Reason',
    'Owner Email',
    'Scanned At',
  ]
  const rows = corrections.map((scan) => [
    scan.url,
    scan.prediction,
    scan.groundTruth,
    scan.confidence,
    scan.flagReason,
    scan.user?.email,
    scan.createdAt,
  ])
  downloadCsv(`flagged-corrections-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows)
}

function DistributionTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const { name, value } = payload[0]
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-lg">
      <p className="text-[11px] font-semibold text-slate-700">{name}</p>
      <p className="mt-1 text-sm font-bold text-slate-900">{Number(value).toLocaleString()} scans</p>
    </div>
  )
}

export default function AdminPage() {
  const [stats, setStats] = useState(null)
  const [scans, setScans] = useState([])
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0 })
  const [flaggedOnly, setFlaggedOnly] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [workingId, setWorkingId] = useState('')
  const [correctionCategories, setCorrectionCategories] = useState({})
  const [exportingCorrections, setExportingCorrections] = useState(false)

  const loadDashboard = useCallback(async (showLoading = true) => {
    if (showLoading) {
      setLoading(true)
      setError('')
    }
    try {
      const scanParams = { page, limit: 20 }
      if (flaggedOnly) scanParams.flagged = true
      const [statsResponse, scansResponse] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/scans', { params: scanParams }),
      ])
      setStats(statsResponse.data)
      const data = scansResponse.data
      const items = Array.isArray(data) ? data : data.scans || data.items || []
      setScans(items)
      setPagination({
        total: Number(data.total ?? items.length),
        totalPages: Number(data.totalPages ?? (items.length ? 1 : 0)),
      })
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [flaggedOnly, page])

  useEffect(() => {
    const timer = window.setTimeout(() => loadDashboard(false), 0)
    return () => window.clearTimeout(timer)
  }, [loadDashboard])

  const distribution = useMemo(() => (
    Object.entries(stats?.classDistribution || {}).map(([name, value]) => ({
      name,
      value: Number(value) || 0,
    }))
  ), [stats])

  const threatCount = stats
    ? stats.totalScans - (stats.classDistribution?.Benign || 0)
    : 0

  async function resolveFlag(scanId) {
    const groundTruth = correctionCategories[scanId]
    if (!groundTruth) return
    setWorkingId(scanId)
    setError('')
    try {
      await api.patch(`/admin/scans/${scanId}/resolve`, { groundTruth })
      await loadDashboard()
      setCorrectionCategories((previous) => {
        const next = { ...previous }
        delete next[scanId]
        return next
      })
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setWorkingId('')
    }
  }

  async function handleExportCorrections() {
    setExportingCorrections(true)
    setError('')
    try {
      const firstResponse = await api.get('/admin/corrections', {
        params: { page: 1, limit: 100 },
      })
      const firstData = firstResponse.data
      const corrections = Array.isArray(firstData)
        ? firstData
        : firstData.corrections || firstData.items || []
      const totalPages = Number(firstData.totalPages) || 1
      for (let currentPage = 2; currentPage <= totalPages; currentPage += 1) {
        const { data } = await api.get('/admin/corrections', {
          params: { page: currentPage, limit: 100 },
        })
        corrections.push(...(Array.isArray(data)
          ? data
          : data.corrections || data.items || []))
      }
      exportFlaggedCorrections(corrections)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setExportingCorrections(false)
    }
  }

  return (
    <div>
      <PageHeading
        eyebrow="Administration"
        title="Security analytics"
        description="Review scan activity, threat categories, and user-submitted classification reports."
        action={
          <button type="button" onClick={loadDashboard} disabled={loading} className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-lg bg-teal-600 px-3.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh data
          </button>
        }
      />

      <ErrorBanner className="mb-5">{error}</ErrorBanner>

      <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <StatCard label="Total scans" value={stats?.totalScans?.toLocaleString() ?? '—'} note="All recorded classifications" icon={BarChart3} tone="teal" />
        <StatCard label="Threat detections" value={stats ? threatCount.toLocaleString() : '—'} note="Non-benign predictions" icon={CircleAlert} tone="red" />
        <StatCard label="Registered users" value={stats?.totalUsers?.toLocaleString() ?? '—'} note="Accounts in the platform" icon={Users} tone="teal" />
        <StatCard label="Pending reports" value={stats?.pendingFlags?.toLocaleString() ?? '—'} note="Awaiting administrator review" icon={Shield} tone="amber" />
        <StatCard
          label="Avg Inference Latency (ms)"
          value={stats?.averageInferenceLatencyMs == null ? '—' : Number(stats.averageInferenceLatencyMs).toFixed(2)}
          note="Mean processing time per scan"
          icon={Clock3}
          tone="teal"
        />
        <StatCard
          label="Avg Model Confidence (%)"
          value={stats?.averageModelConfidence == null ? '—' : `${Number(stats.averageModelConfidence).toFixed(2)}%`}
          note="Mean top-class confidence"
          icon={ShieldCheck}
          tone="green"
        />
      </section>

      <section className="mb-6 grid gap-5 xl:grid-cols-2">
        <Card className="p-5">
          <div className="mb-2">
            <h2 className="text-sm font-bold text-slate-900">Threat distribution</h2>
            <p className="mt-1 text-xs text-slate-500">Recorded predictions by class</p>
          </div>
          {loading && !stats ? (
            <LoadingState label="Loading analytics…" />
          ) : distribution.every((item) => item.value === 0) ? (
            <EmptyState title="No scan data yet" description="Class distribution will appear after the first scan." />
          ) : (
            <div className="grid items-center gap-3 sm:grid-cols-[1fr_0.85fr]">
              <div className="h-[220px] min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={distribution} dataKey="value" nameKey="name" innerRadius={55} outerRadius={83} paddingAngle={3} stroke="#fff" strokeWidth={3}>
                      {distribution.map((item) => <Cell key={item.name} fill={classColors[item.name] || '#94a3b8'} />)}
                    </Pie>
                    <Tooltip content={<DistributionTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-3">
                {distribution.map((item) => (
                  <div key={item.name} className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-xs font-medium text-slate-600">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: classColors[item.name] || '#94a3b8' }} />
                      {item.name}
                    </span>
                    <span className="text-xs font-bold tabular-nums text-slate-800">{item.value.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
              <Globe2 size={17} />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Top Scanned Domains &amp; TLDs</h2>
              <p className="mt-1 text-xs text-slate-500">Most frequent hostnames and URL extensions</p>
            </div>
          </div>
          {loading && !stats ? (
            <LoadingState label="Loading domain summary…" />
          ) : !stats?.topDomains?.length && !stats?.topTlds?.length ? (
            <EmptyState title="No scan domain data yet" description="Hostnames and TLDs will appear after scans are recorded." />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">Top hostnames</h3>
                <ol className="space-y-2">
                  {(stats.topDomains || []).map((item, index) => (
                    <li key={item.domain} className="flex items-center justify-between gap-3 text-xs">
                      <span className="min-w-0 truncate text-slate-700" title={item.domain}>
                        <span className="mr-2 font-mono text-[10px] text-slate-400">{index + 1}.</span>
                        {item.domain}
                      </span>
                      <span className="shrink-0 font-bold tabular-nums text-slate-800">{Number(item.count).toLocaleString()}</span>
                    </li>
                  ))}
                </ol>
              </div>
              <div>
                <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">Top TLDs</h3>
                <ol className="space-y-2">
                  {(stats.topTlds || []).map((item, index) => (
                    <li key={item.tld} className="flex items-center justify-between gap-3 text-xs">
                      <span className="text-slate-700">
                        <span className="mr-2 font-mono text-[10px] text-slate-400">{index + 1}.</span>
                        .{item.tld}
                      </span>
                      <span className="font-bold tabular-nums text-slate-800">{Number(item.count).toLocaleString()}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </Card>
      </section>

      <Card className="mb-6 overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Global scan audit log</h2>
              <p className="mt-1 text-xs text-slate-500">Review classifications and user-submitted reports</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
                <input type="checkbox" checked={flaggedOnly} onChange={(event) => { setFlaggedOnly(event.target.checked); setPage(1) }} className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500" />
                Flagged reports only
              </label>
              <button
                type="button"
                onClick={() => exportAuditLog(scans)}
                disabled={loading || !scans.length}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download size={14} />
                Export Audit Log (CSV)
              </button>
              <button
                type="button"
                onClick={handleExportCorrections}
                disabled={exportingCorrections}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-teal-600 px-3 text-xs font-semibold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {exportingCorrections ? <LoaderCircle size={14} className="animate-spin" /> : <Download size={14} />}
                Export Flagged Corrections (CSV)
              </button>
            </div>
          </div>
          {loading && !scans.length ? (
            <LoadingState label="Loading scan log…" />
          ) : scans.length === 0 ? (
            <EmptyState title="No scan records found" description={flaggedOnly ? 'No reports match the current filter.' : 'The audit log is empty.'} />
          ) : (
            <div className="max-h-[380px] overflow-auto">
              <table className="w-full min-w-[980px] border-collapse text-left">
                <thead className="sticky top-0 bg-slate-50">
                  <tr className="border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">URL / owner</th><th className="px-4 py-3">Prediction</th><th className="px-4 py-3">Report</th><th className="px-4 py-3">Confirmed class</th><th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {scans.map((scan) => (
                    <tr key={scan.id} className="border-b border-slate-100 last:border-0">
                      <td className="max-w-[300px] px-4 py-3">
                        <p className="truncate text-xs font-medium text-slate-800" title={scan.url}>{scan.url}</p>
                        <p className="mt-1 truncate text-[10px] text-slate-500">{scan.user?.email || 'Guest scan'} · {formatDate(scan.createdAt)}</p>
                        {scan.flagReason && <p className="mt-1 truncate text-[10px] text-amber-800" title={scan.flagReason}>Reason: {scan.flagReason}</p>}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold capitalize text-slate-700">{scan.prediction} <span className="block text-[10px] font-normal text-slate-500">{Number(scan.confidence).toFixed(2)}%</span></td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${scan.flagStatus === 'pending' ? 'bg-amber-50 text-amber-800' : scan.flagStatus === 'reviewed' ? 'bg-teal-50 text-teal-800' : 'bg-slate-100 text-slate-500'}`}>
                          {scan.flagStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {scan.flagged && scan.flagStatus === 'pending' ? (
                          <select
                            aria-label={`Confirmed class for ${scan.url}`}
                            value={correctionCategories[scan.id] || ''}
                            onChange={(event) => setCorrectionCategories((previous) => ({
                              ...previous,
                              [scan.id]: event.target.value,
                            }))}
                            className="h-8 max-w-36 rounded-md border border-slate-200 bg-white px-2 text-[10px] font-semibold text-slate-700 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                          >
                            <option value="">Select class</option>
                            {classes.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                          </select>
                        ) : scan.flagStatus === 'reviewed' && scan.groundTruth ? (
                          <span className="text-xs font-semibold capitalize text-slate-700">{scan.groundTruth}</span>
                        ) : <span className="text-[10px] text-slate-400">—</span>}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {scan.flagged && scan.flagStatus === 'pending' ? (
                          <button type="button" onClick={() => resolveFlag(scan.id)} disabled={workingId === scan.id || !correctionCategories[scan.id]} className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-[10px] font-bold text-teal-800 hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-50">
                            {workingId === scan.id ? <LoaderCircle size={12} className="animate-spin" /> : <Check size={12} />}
                            Mark Reviewed
                          </button>
                        ) : <span className="text-[10px] text-slate-400">—</span>}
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
