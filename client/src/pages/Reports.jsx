import { motion } from 'framer-motion';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { FileBarChart, Download, Wand2 } from 'lucide-react';
import { useStore } from '../lib/store.js';
import { inr } from '../lib/filters.js';
import { PageTitle, Select, RANGE_OPTS } from '../components/HostApp.jsx';

const COLORS = ['#a78bfa', '#22d3ee', '#a3e635', '#f472b6', '#fbbf24', '#60a5fa'];

export default function Reports() {
  const { ui, setUI, startMission } = useStore();
  const f = ui.reportForm;
  const r = ui.report;
  const label = (v) => RANGE_OPTS.find((o) => o.v === v)?.l.toLowerCase();
  return (
    <div>
      <PageTitle title="Reports" sub="Build, view and export business reports" />
      <div className="app-panel mb-4 flex flex-wrap items-end gap-3 rounded-xl p-3">
        <Select label="Report" pilot="report-type" value={f.type} onChange={(v) => setUI({ reportForm: { type: v } })} options={[{ v: 'sales', l: 'Sales' }, { v: 'payments', l: 'Payments' }, { v: 'products', l: 'Products' }]} />
        <Select label="Period" pilot="report-range" value={f.range} onChange={(v) => setUI({ reportForm: { range: v } })} options={RANGE_OPTS} />
        <button data-pilot="btn-generate" onClick={() => startMission(`Prepare the ${f.type} report for ${label(f.range)}`)} className="btn-primary !py-1.5 text-xs"><Wand2 className="h-3.5 w-3.5" /> Generate</button>
        {r && <button data-pilot="btn-export" onClick={() => startMission(`Prepare the ${r.type} report for ${label(r.range)} and export it`)} className="btn-ghost !py-1.5 text-xs"><Download className="h-3.5 w-3.5" /> Export CSV</button>}
      </div>
      {!r ? (
        <div className="app-panel grid h-64 place-items-center rounded-xl text-center text-slate-500">
          <div><FileBarChart className="mx-auto mb-2 h-8 w-8" />No report yet. Generate one, or just ask PathPilot.</div>
        </div>
      ) : (
        <motion.div data-pilot="panel-report" key={`${r.type}:${r.range}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <div className="mb-3 font-display text-xl font-semibold text-white">{r.title}</div>
          <div className="mb-3 grid grid-cols-2 gap-3 xl:grid-cols-4">
            {r.kpis.map((k, i) => (
              <motion.div key={k.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }} className="app-panel rounded-xl p-3">
                <div className="text-xs text-slate-400">{k.label}</div>
                <div className="truncate font-display text-xl font-semibold text-white">{k.value}</div>
              </motion.div>
            ))}
          </div>
          <div className="grid gap-3 xl:grid-cols-[1.5fr_1fr]">
            <div className="app-panel h-60 rounded-xl p-3">
              <ResponsiveContainer>
                {r.type === 'products' ? (
                  <BarChart data={r.series}><XAxis dataKey="x" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} width={40} /><Tooltip contentStyle={{ background: '#11142b', border: '1px solid #272c55' }} /><Bar dataKey="y" radius={[6, 6, 0, 0]}>{r.series.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Bar></BarChart>
                ) : (
                  <AreaChart data={r.series}>
                    <defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#22d3ee" stopOpacity={0.5} /><stop offset="1" stopColor="#22d3ee" stopOpacity={0} /></linearGradient></defs>
                    <XAxis dataKey="x" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} width={40} />
                    <Tooltip contentStyle={{ background: '#11142b', border: '1px solid #272c55' }} />
                    <Area dataKey="y" stroke="#22d3ee" strokeWidth={2} fill="url(#g1)" name={r.type === 'payments' ? 'Succeeded' : 'Revenue'} />
                    {r.type === 'payments' && <Area dataKey="y2" stroke="#fb7185" strokeWidth={2} fill="transparent" name="Failed" />}
                  </AreaChart>
                )}
              </ResponsiveContainer>
            </div>
            <div className="app-panel rounded-xl p-3">
              <div className="mb-2 text-xs text-slate-400">Breakdown</div>
              {r.breakdown.map((b, i) => {
                const max = Math.max(...r.breakdown.map((x) => x.value), 1);
                return (
                  <div key={b.name} className="mb-2 text-xs">
                    <div className="flex justify-between text-slate-300"><span className="truncate">{b.name}</span><span>{r.type === 'sales' ? inr(b.value) : b.value}</span></div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded bg-white/5"><motion.div initial={{ width: 0 }} animate={{ width: `${(b.value / max) * 100}%` }} className="h-full" style={{ background: COLORS[i % COLORS.length] }} /></div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="app-panel mt-3 overflow-x-auto rounded-xl">
            <table className="w-full text-xs">
              <thead className="bg-white/[.03] text-left uppercase tracking-wider text-slate-500"><tr>{Object.keys(r.rows[0] || {}).map((k) => <th key={k} className="px-3 py-2">{k}</th>)}</tr></thead>
              <tbody>{r.rows.slice(0, 8).map((row, i) => <tr key={i} className="border-t border-white/5">{Object.values(row).map((v, j) => <td key={j} className="px-3 py-1.5 text-slate-300">{String(v)}</td>)}</tr>)}</tbody>
            </table>
            <div className="px-3 py-2 text-[11px] text-slate-500">{r.rows.length} rows total</div>
          </div>
        </motion.div>
      )}
    </div>
  );
}
