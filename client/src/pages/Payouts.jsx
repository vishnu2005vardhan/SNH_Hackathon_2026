import { motion } from 'framer-motion';
import { Wallet, Send, ShieldCheck, IndianRupee } from 'lucide-react';
import { useStore } from '../lib/store.js';
import { inr, timeAgo } from '../lib/filters.js';
import { PageTitle } from '../components/HostApp.jsx';

export default function Payouts() {
  const { data, ui, setUI, startMission } = useStore();
  const t = data.treasury?.[0];
  const f = ui.payoutForm;
  const cust = Object.fromEntries(data.customers.map((c) => [c.id, c]));
  const list = [...(data.payouts || [])].sort((a, b) => +new Date(b.at) - +new Date(a.at));
  const send = () => f.payee && f.amount && startMission(`Pay ₹${f.amount} to ${f.payee}${f.note ? ` for ${f.note}` : ''}`);
  return (
    <div>
      <PageTitle title="Payouts" sub="Send money from the company payout account to customers" />
      <div className="mb-4 grid gap-3 xl:grid-cols-[1fr_1.4fr]">
        <div className="relative overflow-hidden rounded-2xl border border-lime-300/30 bg-gradient-to-br from-lime-400/15 via-cyan-400/10 to-violet-500/10 p-5">
          <div className="absolute -right-6 -top-6 h-28 w-28 rounded-full bg-lime-300/10 blur-2xl" />
          <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-lime-200"><Wallet className="h-4 w-4" /> {t?.name || 'Payout account'}</div>
          <motion.div key={t?.balance} initial={{ scale: 1.08, color: '#bef264' }} animate={{ scale: 1, color: '#ffffff' }} className="mt-2 font-display text-4xl font-bold" data-pilot="payout-balance">
            {inr(t?.balance)}
          </motion.div>
          <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-slate-300">
            <span className="pill bg-black/30"><ShieldCheck className="h-3 w-3 text-lime-300" /> Admin only</span>
            <span className="pill bg-black/30">Limit ₹10,000 per payout</span>
            <span className="pill bg-black/30">Dry-run approval required</span>
          </div>
        </div>
        <div className="app-panel rounded-2xl p-4">
          <div className="mb-3 text-sm font-semibold text-slate-200">New payout</div>
          <div className="grid gap-3 md:grid-cols-[1.3fr_1fr]">
            <label className="flex flex-col gap-1 text-[11px] text-slate-400">Pay to (customer)
              <input data-pilot="payout-payee" list="payees" value={f.payee} onChange={(e) => setUI({ payoutForm: { payee: e.target.value } })} placeholder="e.g. Vishnu Kumar" className="input" />
              <datalist id="payees">{data.customers.map((c) => <option key={c.id} value={c.name} />)}</datalist>
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-slate-400">Amount
              <div className="relative"><IndianRupee className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-500" />
                <input data-pilot="payout-amount" value={f.amount} onChange={(e) => setUI({ payoutForm: { amount: e.target.value.replace(/[^\d]/g, '') } })} placeholder="Amount" className="input w-full !pl-8" />
              </div>
            </label>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <input value={f.note} onChange={(e) => setUI({ payoutForm: { note: e.target.value } })} placeholder="Note (optional)" className="input flex-1" />
            <button data-pilot="btn-send-payout" onClick={send} disabled={!f.payee || !f.amount} className="btn-primary"><Send className="h-4 w-4" /> Send payout</button>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">Or just tell PathPilot: <span className="text-slate-300">"Pay 100 to Vishnu"</span></p>
        </div>
      </div>
      <div className="app-panel overflow-hidden rounded-xl">
        <table className="w-full text-sm">
          <thead className="bg-white/[.03] text-left text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-3 py-2">Payout</th><th>To</th><th>UPI</th><th>Amount</th><th>Note</th><th>By</th><th>When</th></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} data-pilot={`row-${p.id}`} className={`border-t border-white/5 ${ui.lastPayoutId === p.id ? 'bg-lime-400/10' : ''}`}>
                <td className="px-3 py-2 font-mono text-xs">{p.id}</td>
                <td className="text-slate-200">{cust[p.customerId]?.name}</td>
                <td className="font-mono text-[11px] text-slate-400">{cust[p.customerId]?.upi}</td>
                <td className="font-semibold text-lime-300">{inr(p.amount)}</td>
                <td className="text-slate-400">{p.note}</td>
                <td className="capitalize text-slate-400">{p.by}</td>
                <td className="text-xs text-slate-500">{timeAgo(p.at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
