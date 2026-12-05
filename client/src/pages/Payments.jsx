import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, Stethoscope, RefreshCcw, Undo2, BellRing, Siren, ArrowRight, Radar, CircleAlert, Wrench, Link } from 'lucide-react';
import { useStore } from '../lib/store.js';
import { filterPayments, inr, fmtDate, rangeBounds, timeAgo } from '../lib/filters.js';
import { PageTitle, StatusPill, Select, RANGE_OPTS } from '../components/HostApp.jsx';

function Insight({ ins }) {
  const max = Math.max(...ins.byGateway.map((g) => g[1]), 1);
  return (
    <motion.div data-pilot="panel-insight" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mb-4 rounded-xl border border-cyan-400/30 bg-gradient-to-br from-cyan-500/10 to-violet-500/10 p-4">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-cyan-100"><Radar className="h-4 w-4" /> Failure pattern · {ins.total} failed {ins.range.replace(/_/g, ' ')}</div>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <div className="mb-1 text-[11px] uppercase tracking-wider text-slate-400">By gateway</div>
          {ins.byGateway.map(([g, n]) => (
            <div key={g} className="mb-1 flex items-center gap-2 text-xs">
              <span className="w-20 text-slate-300">{g}</span>
              <div className="h-2 flex-1 overflow-hidden rounded bg-white/5"><motion.div initial={{ width: 0 }} animate={{ width: `${(n / max) * 100}%` }} className={`h-full ${ins.spike?.gateway === g ? 'bg-rose-400' : 'bg-cyan-400/60'}`} /></div>
              <span className="w-5 text-right text-slate-300">{n}</span>
            </div>
          ))}
        </div>
        <div className="text-xs">
          {ins.spike ? (
            <div className="rounded-lg border border-rose-400/40 bg-rose-500/10 p-2.5 text-rose-100">
              <div className="flex items-center gap-1.5 font-semibold"><Siren className="h-3.5 w-3.5" /> Spike detected: {ins.spike.share}% on {ins.spike.gateway}</div>
              {ins.incident && <div className="mt-1 text-rose-100/80">Matches incident {ins.incident.id}: {ins.incident.title}</div>}
            </div>
          ) : <div className="text-slate-400">No single-gateway spike.</div>}
          <div className="mt-2 text-slate-400">By code: {ins.byCode.map(([c, n]) => `${c} ×${n}`).join(' · ')}</div>
        </div>
      </div>
    </motion.div>
  );
}

export default function Payments() {
  const { data, ui, setUI } = useStore();
  const f = ui.payments;
  const rows = filterPayments(data, f);
  const cust = Object.fromEntries(data.customers.map((c) => [c.id, c.name]));
  const shown = rows.slice(0, 60);
  return (
    <div className={ui.openPaymentId ? 'pr-[400px]' : ''}>
      <PageTitle title="Payments" sub={`${rows.length} payments match · showing ${shown.length}`} />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Select label="Status" pilot="filter-status" value={f.status} onChange={(v) => setUI({ payments: { status: v } })} options={['Any', 'Failed', 'Succeeded', 'Refunded']} />
        <Select label="Date range" pilot="filter-range" value={f.range} onChange={(v) => setUI({ payments: { range: v, ...rangeBounds(v) } })} options={RANGE_OPTS} />
        <label className="flex flex-1 flex-col gap-1 text-[11px] text-slate-400">Search
          <div className="relative"><Search className="absolute left-2.5 top-2 h-4 w-4 text-slate-500" />
            <input data-pilot="filter-search" value={f.query} onChange={(e) => setUI({ payments: { query: e.target.value } })} placeholder="Payment ID, customer, gateway…" className="input w-full !py-1.5 !pl-8" />
          </div>
        </label>
      </div>
      {ui.insight && ui.page === 'payments' && <Insight ins={ui.insight} />}
      <div className="app-panel overflow-hidden rounded-xl">
        <table className="w-full text-sm">
          <thead className="bg-white/[.03] text-left text-[11px] uppercase tracking-wider text-slate-500">
            <tr><th className="px-3 py-2">Payment</th><th>Customer</th><th>Amount</th><th>Method</th><th>Gateway</th><th>Status</th><th>When</th></tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id} data-pilot={`row-${p.id}`} onClick={() => setUI({ openPaymentId: p.id })}
                className={`cursor-pointer border-t border-white/5 transition hover:bg-white/[.04] ${ui.openPaymentId === p.id ? 'bg-violet-500/10' : ''}`}>
                <td className="px-3 py-2 font-mono text-xs text-slate-200">{p.id}</td>
                <td className="text-slate-300">{cust[p.customerId]}</td>
                <td className="text-slate-200">{inr(p.amount)}</td>
                <td className="text-slate-400">{p.method}</td>
                <td className="text-slate-400">{p.gateway}</td>
                <td><StatusPill s={p.status} /></td>
                <td className="text-xs text-slate-500">{timeAgo(p.createdAt)}</td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={7} className="py-8 text-center text-slate-500">No payments match.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PaymentDrawer() {
  const { data, ui, setUI, startMission } = useStore();
  const p = data.payments.find((x) => x.id === ui.openPaymentId);
  if (!p || ui.page !== 'payments') return null;
  const c = data.customers.find((x) => x.id === p.customerId);
  const dx = ui.diagnosis?.paymentId === p.id ? ui.diagnosis : null;
  return (
    <motion.aside data-pilot="drawer-payment" initial={{ x: 420 }} animate={{ x: 0 }} exit={{ x: 420 }} transition={{ type: 'spring', damping: 26, stiffness: 240 }}
      className="absolute inset-y-0 right-0 z-10 w-[390px] overflow-y-auto border-l border-white/10 bg-ink-900/95 p-4 backdrop-blur-xl">
      <div className="mb-3 flex items-start justify-between">
        <div>
          <div className="font-mono text-xs text-slate-500">{p.orderId}</div>
          <div className="font-display text-xl font-semibold text-white">{p.id} · {inr(p.amount)}</div>
          <div className="mt-1 flex items-center gap-2 text-xs text-slate-400"><StatusPill s={p.status} /> {p.method} via {p.gateway} · {p.attempts} attempt(s)</div>
        </div>
        <button onClick={() => setUI({ openPaymentId: null })} className="text-slate-400 hover:text-white"><X className="h-4 w-4" /></button>
      </div>
      <div className="mb-3 rounded-lg bg-white/[.03] p-2.5 text-xs text-slate-300">{c?.name} · {c?.email} · {c?.city} · {c?.tier}</div>
      {p.failureReason && <div className="mb-3 flex gap-2 rounded-lg border border-rose-400/30 bg-rose-500/10 p-2.5 text-xs text-rose-200"><CircleAlert className="h-4 w-4 shrink-0" /> {p.failureCode}: {p.failureReason}</div>}

      <div className="mb-3 grid grid-cols-2 gap-2">
        <button data-pilot="btn-diagnose" onClick={() => startMission(`Find why payment ${p.id} failed`)} disabled={p.status !== 'Failed'} className="btn-ghost justify-center !py-1.5 text-xs"><Stethoscope className="h-3.5 w-3.5" /> Diagnose</button>
        <button data-pilot="btn-retry" onClick={() => startMission(`Retry payment ${p.id}`)} disabled={p.status !== 'Failed'} className="btn-ghost justify-center !py-1.5 text-xs"><RefreshCcw className="h-3.5 w-3.5" /> Retry</button>
        <button data-pilot="btn-refund" onClick={() => startMission(`Refund payment ${p.id}`)} disabled={p.status !== 'Succeeded'} className="btn-ghost justify-center !py-1.5 text-xs"><Undo2 className="h-3.5 w-3.5" /> Refund</button>
        <button data-pilot="btn-notify" className="btn-ghost justify-center !py-1.5 text-xs" onClick={() => startMission(`Find why payment ${p.id} failed and fix it`)}><BellRing className="h-3.5 w-3.5" /> Notify</button>
      </div>

      <AnimatePresence>
        {dx && (
          <motion.div data-pilot="panel-rootcause" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="mb-4 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-widest text-cyan-300">Root-cause trace · {Math.round(dx.confidence * 100)}% confidence</div>
            {[
              { icon: CircleAlert, t: 'Failed payment', d: `${dx.paymentId} · ${dx.failureCode} · ${dx.attempts} attempts`, c: 'border-rose-400/40 bg-rose-500/10 text-rose-100' },
              { icon: Radar, t: 'Root cause', d: dx.rootCause, c: 'border-amber-400/40 bg-amber-400/10 text-amber-100' },
              { icon: Link, t: `Related events (${dx.relatedPayments.length})`, d: dx.relatedPayments.length ? dx.relatedPayments.map((r) => r.id).join(', ') + ` also failed on ${dx.gateway} in the same hour` : 'None: isolated failure', c: 'border-violet-400/40 bg-violet-500/10 text-violet-100' },
              { icon: Wrench, t: 'Resolution', d: dx.resolution.join(' · '), c: 'border-lime-400/40 bg-lime-400/10 text-lime-100' },
            ].map((b, i) => (
              <motion.div key={b.t} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.18 }}>
                <div className={`rounded-lg border p-2.5 text-xs ${b.c}`}>
                  <div className="mb-0.5 flex items-center gap-1.5 font-semibold"><b.icon className="h-3.5 w-3.5" /> {b.t}</div>
                  <div className="opacity-90">{b.d}</div>
                </div>
                {i < 3 && <ArrowRight className="mx-auto my-0.5 h-3.5 w-3.5 rotate-90 text-slate-500" />}
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="text-[11px] font-bold uppercase tracking-widest text-slate-500">Timeline</div>
      <div className="mt-2 space-y-2 border-l border-white/10 pl-3">
        {p.events.map((e, i) => (
          <div key={i} className="relative text-xs">
            <span className={`absolute -left-[17px] top-1 h-2 w-2 rounded-full ${e.type === 'error' ? 'bg-rose-400' : e.type === 'success' ? 'bg-lime-400' : e.type === 'warn' ? 'bg-amber-400' : 'bg-cyan-400'}`} />
            <div className="text-slate-300">{e.message}</div>
            <div className="text-[10px] text-slate-500">{fmtDate(e.t)}</div>
          </div>
        ))}
      </div>
    </motion.aside>
  );
}
