import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useStore } from '../lib/store.js';
import { inr, timeAgo } from '../lib/filters.js';
import { PageTitle, StatusPill } from '../components/HostApp.jsx';

export default function Customers() {
  const { data, ui, setUI } = useStore();
  const spend = (id) => data.orders.filter((o) => o.customerId === id && o.status !== 'Payment failed').reduce((a, o) => a + o.amount, 0);
  const open = data.customers.find((c) => c.id === ui.openCustomerId);
  return (
    <div>
      <PageTitle title="Customers" sub={`${data.customers.length} customers`} />
      {open && (
        <motion.div data-pilot="panel-customer" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mb-4 rounded-xl border border-cyan-400/30 bg-cyan-500/10 p-4">
          <div className="flex items-start justify-between">
            <div>
              <div className="font-display text-xl font-semibold text-white">{open.name}</div>
              <div className="text-xs text-slate-400">{open.email} · {open.city} · {open.tier} · since {new Date(open.joined).toLocaleDateString('en-IN')}</div>
            </div>
            <button onClick={() => setUI({ openCustomerId: null })}><X className="h-4 w-4 text-slate-400" /></button>
          </div>
          <div className="mt-3 flex gap-6 text-sm"><div><div className="text-xs text-slate-400">Lifetime spend</div><div className="font-display text-lg">{inr(spend(open.id))}</div></div>
            <div><div className="text-xs text-slate-400">Orders</div><div className="font-display text-lg">{data.orders.filter((o) => o.customerId === open.id).length}</div></div></div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {data.payments.filter((p) => p.customerId === open.id).slice(-6).map((p) => <span key={p.id} className="flex items-center gap-1 rounded-md bg-black/20 px-2 py-1 font-mono text-[11px]">{p.id} <StatusPill s={p.status} /></span>)}
          </div>
        </motion.div>
      )}
      <div className="app-panel overflow-hidden rounded-xl">
        <table className="w-full text-sm">
          <thead className="bg-white/[.03] text-left text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-3 py-2">Customer</th><th>City</th><th>Tier</th><th>Spend</th><th>Joined</th></tr></thead>
          <tbody>
            {data.customers.map((c) => (
              <tr key={c.id} data-pilot={`row-${c.id}`} onClick={() => setUI({ openCustomerId: c.id })} className="cursor-pointer border-t border-white/5 hover:bg-white/[.04]">
                <td className="px-3 py-2"><div className="text-slate-200">{c.name}</div><div className="font-mono text-[10px] text-slate-500">{c.id}</div></td>
                <td className="text-slate-400">{c.city}</td><td className="text-slate-400">{c.tier}</td><td>{inr(spend(c.id))}</td><td className="text-xs text-slate-500">{timeAgo(c.joined)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
