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
import { Card, PageHeading } from '../components/ui'

const benchmarkData = [
  { model: 'Tuned XGBoost', shortName: 'Tuned XGBoost', accuracy: 95.96, f1: null, color: '#94a3b8' },
  { model: 'Stacked Base Ensemble', shortName: 'Stacked Ensemble', accuracy: 95.73, f1: null, color: '#64748b' },
  { model: 'Proposed Hybrid LightGBM', shortName: 'Proposed Hybrid', accuracy: 97.01, f1: 95.24, color: '#0d9488' },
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
  return (
    <div>
      <PageHeading
        eyebrow="Evaluation summary · Table 13"
        title="Model benchmarks"
        description="A concise comparison of the proposed hybrid URL classifier and the reference ensemble approaches."
        action={<span className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-2 text-[11px] font-bold text-teal-800"><BookOpenCheck size={14} /> Academic results</span>}
      />

      <section className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-2xl border border-emerald-700 bg-emerald-600 p-5 text-white shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-emerald-100">Proposed · accuracy</p>
          <p className="mt-3 text-3xl font-bold tracking-tight text-white">97.01%</p>
          <p className="mt-1 text-xs text-emerald-50">Hybrid LightGBM + TF-IDF</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-slate-500">Proposed · macro F1</p>
          <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">95.24%</p>
          <p className="mt-1 text-xs text-slate-500">Balanced classification performance</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-slate-500">Feature dimensions</p>
          <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">87</p>
          <p className="mt-1 text-xs text-slate-500">27 lexical + 60 character TF-IDF features</p>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <Card className="p-5 sm:p-6">
          <div className="mb-5">
            <h2 className="text-sm font-bold text-slate-900">Accuracy comparison</h2>
            <p className="mt-1 text-xs text-slate-500">Reported accuracy values from the project benchmark summary</p>
          </div>
          <div className="h-[320px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={benchmarkData} margin={{ top: 24, right: 12, left: -12, bottom: 8 }}>
                <CartesianGrid vertical={false} stroke="#e2e8f0" strokeDasharray="3 3" />
                <XAxis dataKey="shortName" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis domain={[90, 100]} tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(value) => `${value}%`} />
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
            The vertical axis is truncated to 90–100% to make the reported differences legible.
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
            Macro F1 values for the reference models were not supplied in the requested summary, so they are not inferred here.
          </div>
        </Card>
      </div>
    </div>
  )
}
