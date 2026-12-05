import { motion, AnimatePresence } from 'framer-motion';
import { LayoutDashboard, CreditCard, ShoppingCart, Package, Users, FileBarChart, Globe, Lock, Wallet } from 'lucide-react';
import { useStore } from '../lib/store.js';
import Dashboard from '../pages/Dashboard.jsx';
import Payments, { PaymentDrawer } from '../pages/Payments.jsx';
import Orders from '../pages/Orders.jsx';
import Products from '../pages/Products.jsx';
import Customers from '../pages/Customers.jsx';
import Reports from '../pages/Reports.jsx';
import Payouts from '../pages/Payouts.jsx';

const NAV = [
  { k: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { k: 'payments', label: 'Payments', icon: CreditCard },
  { k: 'orders', label: 'Orders', icon: ShoppingCart },
  { k: 'products', label: 'Products', icon: Package },
  { k: 'customers', label: 'Customers', icon: Users },
  { k: 'reports', label: 'Reports', icon: FileBarChart },
  { k: 'payouts', label: 'Payouts', icon: Wallet },
];
const PAGES = { dashboard: Dashboard, payments: Payments, orders: Orders, products: Products, customers: Customers, reports: Reports, payouts: Payouts };

export default function HostApp() {
  const page = useStore((s) => s.ui.page);
  const setUI = useStore((s) => s.setUI);
  const failedToday = useStore((s) => s.data.payments.filter((p) => p.status === 'Failed' && Date.now() - +new Date(p.createdAt) < 86400000).length);
  const Page = PAGES[page] || Dashboard;
  const driving = useStore((s) => s.cursor.visible);
  return (
    <div className={`relative flex h-full flex-col overflow-hidden rounded-2xl border bg-ink-900/80 shadow-2xl transition-all duration-500 ${driving ? 'border-cyan-300/50 shadow-[0_0_60px_-10px_rgba(34,211,238,.45)]' : 'border-white/10'}`}>
      <AnimatePresence>
        {driving && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-0 z-20">
            {['left-2 top-2 border-l-2 border-t-2', 'right-2 top-2 border-r-2 border-t-2', 'left-2 bottom-2 border-l-2 border-b-2', 'right-2 bottom-2 border-r-2 border-b-2'].map((c) => (
              <motion.span key={c} initial={{ scale: 1.6 }} animate={{ scale: 1 }} className={`absolute h-6 w-6 border-cyan-300 ${c}`} />
            ))}
            <motion.div animate={{ y: ['0%', '100%'] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'linear' }} className="absolute inset-x-0 top-0 h-full">
              <div className="h-px w-full bg-gradient-to-r from-transparent via-cyan-300/70 to-transparent shadow-[0_0_12px_2px_rgba(34,211,238,.5)]" />
            </motion.div>
            <div className="absolute right-4 top-11 flex items-center gap-1.5 rounded-full border border-cyan-300/40 bg-cyan-500/15 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-200 backdrop-blur">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-300" /> autopilot engaged
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* fake browser chrome: this is the "real" app being driven */}
      <div className="flex h-9 items-center gap-2 border-b border-white/5 bg-black/30 px-3">
        <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" /><span className="h-2.5 w-2.5 rounded-full bg-amber-300/80" /><span className="h-2.5 w-2.5 rounded-full bg-lime-400/80" />
        <div className="ml-3 flex items-center gap-1.5 rounded-md bg-white/5 px-3 py-0.5 font-mono text-[11px] text-slate-400">
          <Lock className="h-3 w-3 text-lime-400" /> console.orbit.shop/<span className="text-slate-200">{page}</span>
        </div>
        <span className="ml-auto text-[10px] uppercase tracking-widest text-slate-500">Orbit Commerce · driven by PathPilot</span>
      </div>
      <div className="flex min-h-0 flex-1">
        <nav className="w-44 shrink-0 border-r border-white/5 bg-black/20 p-2">
          <div className="mb-3 flex items-center gap-2 px-2 pt-1 font-display text-sm font-bold text-slate-200"><Globe className="h-4 w-4 text-pilot-cyan" /> Orbit</div>
          {NAV.map((n) => (
            <button key={n.k} data-pilot={`nav-${n.k}`} onClick={() => setUI({ page: n.k })}
              className={`relative mb-0.5 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] ${page === n.k ? 'text-white' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'}`}>
              {page === n.k && <motion.span layoutId="nav" className="absolute inset-0 rounded-lg bg-gradient-to-r from-violet-500/25 to-cyan-500/10 ring-1 ring-violet-400/30" />}
              <n.icon className="relative h-4 w-4" /><span className="relative">{n.label}</span>
              {n.k === 'payments' && failedToday > 0 && <span className="relative ml-auto rounded-full bg-rose-500/80 px-1.5 text-[10px] font-bold text-white">{failedToday}</span>}
            </button>
          ))}
        </nav>
        <div className="relative min-w-0 flex-1 overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.div key={page} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }} className="h-full overflow-y-auto p-5">
              <Page />
            </motion.div>
          </AnimatePresence>
          <AnimatePresence><PaymentDrawer /></AnimatePresence>
        </div>
      </div>
    </div>
  );
}

export function PageTitle({ title, sub, right }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        <h2 className="font-display text-2xl font-semibold text-white">{title}</h2>
        {sub && <p className="text-sm text-slate-400">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function StatusPill({ s }) {
  const c = {
    Succeeded: 'bg-lime-400/15 text-lime-300', Failed: 'bg-rose-500/15 text-rose-300', Refunded: 'bg-violet-500/15 text-violet-200',
    Delivered: 'bg-lime-400/15 text-lime-300', Shipped: 'bg-cyan-400/15 text-cyan-200', Processing: 'bg-amber-400/15 text-amber-200', 'Payment failed': 'bg-rose-500/15 text-rose-300',
  }[s] || 'bg-white/10 text-slate-300';
  return <span className={`pill ${c}`}>{s}</span>;
}

export function Select({ value, onChange, options, pilot, label }) {
  return (
    <label className="flex flex-col gap-1 text-[11px] text-slate-400">
      {label}
      <select data-pilot={pilot} value={value} onChange={(e) => onChange(e.target.value)} className="input !py-1.5">
        {options.map((o) => <option key={o.v ?? o} value={o.v ?? o}>{o.l ?? o}</option>)}
      </select>
    </label>
  );
}

export const RANGE_OPTS = [{ v: 'all', l: 'All time' }, { v: 'today', l: 'Today' }, { v: 'last_7_days', l: 'Last 7 days' }, { v: 'this_month', l: 'This month' }, { v: 'last_month', l: 'Last month' }];
