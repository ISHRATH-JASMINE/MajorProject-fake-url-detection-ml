import { useEffect, useState } from 'react'
import { Award, BookOpenCheck, CircleHelp } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api, getErrorMessage } from '../api'
import { Card, EmptyState, ErrorBanner, LoadingState, PageHeading } from '../components/ui'

const referenceBenchmarkData = [
  { model: 'Tuned XGBoost', shortName: 'Tuned XGBoost', accuracy: 95.96, f1: null, color: '#94a3b8' },
  { model: 'Stacked Base Ensemble', shortName: 'Stacked Ensemble', accuracy: 95.73, f1: null, color: '#64748b' },
]

function PercentageTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-lg">
      <p className="text-[11px] font-semibold text-slate-700">{label}</p>
      <p className="mt-1 text-sm font-bold text-teal-700">{payload[0].value.toFixed(2)}% accuracy</p>
    </div>
  )
}

export default function BenchmarksPage() {
  const [metrics, setMetrics] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    api.get('/benchmark')
      .then(({ data }) => {
        if (active) setMetrics(data)
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const benchmarkData = metrics
    ? [
      ...referenceBenchmarkData,
      {
        model: 'Proposed Hybrid LightGBM',
        shortName: 'Proposed Hybrid',
        accuracy: metrics.accuracy * 100,
        f1: metrics.macro_f1 * 100,
        color: '#0d9488',
      },
    ]
    : referenceBenchmarkData

  const classLabels = metrics?.class_labels || []
  const confusion = metrics?.confusion_matrix?.values || []
  const maxConfusionValue = Math.max(1, ...confusion.flat())

  return (
    <div>
      <PageHeading
        eyebrow="Evaluation summary · Table 13"
        title="Model benchmarks"
        description="A concise comparison of the proposed hybrid URL classifier and the reference ensemble approaches."
        action={<span className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-2 text-[11px] font-bold text-teal-800"><BookOpenCheck size={14} /> Leak-free holdout</span>}
      />

      <ErrorBanner className="mb-5">{error}</ErrorBanner>

      <section className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-2xl border border-emerald-700 bg-emerald-600 p-5 text-white shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-emerald-100">Holdout · accuracy</p>
          <p className="mt-3 text-3xl font-bold tracking-tight text-white">
            {metrics ? `${(metrics.accuracy * 100).toFixed(2)}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-emerald-50">Hybrid LightGBM + TF-IDF</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-slate-500">Holdout · macro F1</p>
          <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
            {metrics ? `${(metrics.macro_f1 * 100).toFixed(2)}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">Unweighted mean across four classes</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-slate-500">Feature dimensions</p>
          <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">{metrics?.feature_count ?? '—'}</p>
          <p className="mt-1 text-xs text-slate-500">27 lexical + 60 character TF-IDF features</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-amber-800">Macro · false-positive rate</p>
          <p className="mt-3 text-3xl font-bold tracking-tight text-amber-950">
            {metrics ? `${(metrics.false_positive_rate * 100).toFixed(2)}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-amber-900">One-vs-rest average across classes</p>
        </div>
      </section>

      {loading ? (
        <LoadingState label="Loading holdout evaluation metrics…" />
      ) : !metrics ? (
        <Card className="mb-6">
          <EmptyState title="Evaluation metrics are unavailable" description="Check that the ML service has a generated benchmark_metrics.json artifact." />
        </Card>
      ) : (
      <>
      <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <Card className="p-5 sm:p-6">
          <div className="mb-5">
            <h2 className="text-sm font-bold text-slate-900">Accuracy comparison</h2>
            <p className="mt-1 text-xs text-slate-500">Current proposed score uses the deduplicated holdout split; reference values are published baselines.</p>
          </div>
          <div className="h-[320px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={benchmarkData} margin={{ top: 24, right: 12, left: -12, bottom: 8 }}>
                <CartesianGrid vertical={false} stroke="#e2e8f0" strokeDasharray="3 3" />
                <XAxis dataKey="shortName" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(value) => `${value}%`} />
                <Tooltip content={<PercentageTooltip />} cursor={{ fill: '#f1f5f9' }} />
                <Bar dataKey="accuracy" radius={[7, 7, 0, 0]} maxBarSize={72}>
                  {benchmarkData.map((item) => <Cell key={item.model} fill={item.color} />)}
                  <LabelList dataKey="accuracy" position="top" formatter={(value) => `${Number(value).toFixed(2)}%`} className="fill-slate-700 text-[11px] font-bold" />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 flex items-start gap-2 text-[10px] leading-4 text-slate-500">
            <CircleHelp size={13} className="mt-0.5 shrink-0" />
            The proposed score is calculated on the cleaned holdout set; published reference scores are shown for context.
          </p>
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-bold text-slate-900">Table 13 · model summary</h2>
            <p className="mt-1 text-xs text-slate-500">Accuracy and available macro F1 results</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[450px] border-collapse text-left">
              <thead className="bg-slate-50">
                <tr className="border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Model architecture</th>
                  <th className="px-4 py-3 text-right">Accuracy</th>
                  <th className="px-4 py-3 text-right">Macro F1</th>
                </tr>
              </thead>
              <tbody>
                {benchmarkData.map((item) => (
                  <tr key={item.model} className={`border-b border-slate-100 last:border-0 ${item.f1 ? 'bg-teal-50/60' : ''}`}>
                    <td className="px-5 py-4">
                      <span className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                        {item.f1 && <Award size={14} className="text-teal-700" />}
                        {item.model}
                      </span>
                      {item.f1 && <span className="ml-6 mt-1 block text-[10px] font-semibold text-teal-700">Proposed model</span>}
                    </td>
                    <td className="px-4 py-4 text-right text-xs font-bold tabular-nums text-slate-800">{item.accuracy.toFixed(2)}%</td>
                    <td className="px-4 py-4 text-right text-xs font-semibold tabular-nums text-slate-600">{item.f1 == null ? 'Not reported' : `${item.f1.toFixed(2)}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="m-4 flex gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[10px] leading-4 text-slate-600">
            <CircleHelp size={13} className="mt-0.5 shrink-0 text-slate-500" />
            Reference model figures are published results and were not recomputed on this project’s deduplicated split.
          </div>
        </Card>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_1fr]">
        <Card className="overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-bold text-slate-900">Per-class holdout metrics</h2>
            <p className="mt-1 text-xs text-slate-500">Precision, recall, and F1 use the same held-out predictions.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left">
              <thead className="bg-slate-50">
                <tr className="border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Class</th>
                  <th className="px-3 py-3 text-right">Precision</th>
                  <th className="px-3 py-3 text-right">Recall</th>
                  <th className="px-3 py-3 text-right">F1</th>
                  <th className="px-3 py-3 text-right">FPR</th>
                  <th className="px-4 py-3 text-right">Support</th>
                </tr>
              </thead>
              <tbody>
                {classLabels.map((label) => {
                  const item = metrics.per_class[label]
                  return (
                    <tr key={label} className="border-b border-slate-100 last:border-0">
                      <th scope="row" className="px-4 py-3 text-xs font-semibold capitalize text-slate-800">{label}</th>
                      <td className="px-3 py-3 text-right text-xs tabular-nums text-slate-700">{(item.precision * 100).toFixed(2)}%</td>
                      <td className="px-3 py-3 text-right text-xs tabular-nums text-slate-700">{(item.recall * 100).toFixed(2)}%</td>
                      <td className="px-3 py-3 text-right text-xs font-semibold tabular-nums text-slate-800">{(item.f1 * 100).toFixed(2)}%</td>
                      <td className="px-3 py-3 text-right text-xs tabular-nums text-slate-700">{(item.false_positive_rate * 100).toFixed(2)}%</td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums text-slate-600">{Number(item.support).toLocaleString()}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-bold text-slate-900">Confusion matrix</h2>
            <p className="mt-1 text-xs text-slate-500">Rows are actual classes; columns are model predictions.</p>
          </div>
          <div className="overflow-x-auto p-4 sm:p-5">
            <table className="w-full min-w-[420px] border-separate border-spacing-1 text-center">
              <thead>
                <tr>
                  <th className="px-2 py-2 text-[10px] font-semibold text-slate-500">Actual ↓ / Predicted →</th>
                  {classLabels.map((label) => (
                    <th key={label} scope="col" className="px-2 py-2 text-[10px] font-bold capitalize text-slate-600">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {classLabels.map((label, rowIndex) => (
                  <tr key={label}>
                    <th scope="row" className="px-2 py-2 text-left text-[10px] font-bold capitalize text-slate-600">{label}</th>
                    {classLabels.map((predictedLabel, columnIndex) => {
                      const count = confusion[rowIndex]?.[columnIndex] ?? 0
                      const opacity = 0.06 + (count / maxConfusionValue) * 0.68
                      return (
                        <td
                          key={predictedLabel}
                          aria-label={`Actual ${label}, predicted ${predictedLabel}: ${count.toLocaleString()}`}
                          className="rounded-md px-2 py-3 text-xs font-semibold tabular-nums text-slate-900"
                          style={{ backgroundColor: `rgba(13, 148, 136, ${opacity})` }}
                        >
                          {count.toLocaleString()}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
      <Card className="mt-6 p-4 text-xs leading-5 text-slate-600">
        Evaluation uses {Number(metrics.evaluation.test_rows).toLocaleString()} held-out URLs from a
        stratified 80/20 split. Exact duplicates were removed before splitting; TF-IDF, scaling,
        and SMOTE were fit/applied on training data only.
      </Card>
      </>
      )}
    </div>
  )
}
