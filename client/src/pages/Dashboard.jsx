import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { TrendingUp, ShoppingCart, AlertTriangle, Percent, Siren } from 'lucide-react';
import { useStore } from '../lib/store.js';
import { inr, timeAgo } from '../lib/filters.js';
import { PageTitle, StatusPill } from '../components/HostApp.jsx';

export default function Dashboard() {
  const data = useStore((s) => s.data);
  const startMission = useStore((s) => s.startMission);
  const day = 86400000, now = Date.now();
  const recent = (iso, d) => now - +new Date(iso) < d * day;
  const paid = data.orders.filter((o) => o.status !== 'Payment failed');
  const rev30 = paid.filter((o) => recent(o.createdAt, 30)).reduce((a, o) => a + o.amount, 0);
  const ordersToday = data.orders.filter((o) => recent(o.createdAt, 1)).length;
  const failedToday = data.payments.filter((p) => p.status === 'Failed' && recent(p.createdAt, 1));
  const p7 = data.payments.filter((p) => recent(p.createdAt, 7));
  const rate = p7.length ? Math.round((p7.filter((p) => p.status === 'Succeeded').length / p7.length) * 100) : 0;
  const series = Array.from({ length: 14 }, (_, i) => {
    const d0 = new Date(now - (13 - i) * day); const k = d0.toDateString();
    return { x: d0.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }), y: paid.filter((o) => new Date(o.createdAt).toDateString() === k).reduce((a, o) => a + o.amount, 0) };
  });
  const KPI = [
    { label: 'Revenue · 30 days', value: inr(rev30), icon: TrendingUp, c: 'text-lime-300' },
    { label: 'Orders today', value: ordersToday, icon: ShoppingCart, c: 'text-cyan-300' },
    { label: 'Failed payments today', value: failedToday.length, icon: AlertTriangle, c: 'text-rose-300' },
    { label: 'Success rate · 7 days', value: `${rate}%`, icon: Percent, c: 'text-violet-300' },
  ];
  return (
    <div>
      <PageTitle title="Good day, Ops team" sub="Orbit Commerce at a glance" />
      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {KPI.map((k) => (
          <div key={k.label} className="app-panel rounded-xl p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">{k.label}<k.icon className={`h-4 w-4 ${k.c}`} /></div>
            <div className="mt-1 font-display text-2xl font-semibold text-white">{k.value}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-3 xl:grid-cols-[1.6fr_1fr]">
        <div className="app-panel rounded-xl p-4">
          <div className="mb-2 text-sm font-semibold text-slate-200">Revenue, last 14 days</div>
          <div className="h-52">
            <ResponsiveContainer>
              <AreaChart data={series}>
                <defs><linearGradient id="rv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8b5cf6" stopOpacity={0.6} /><stop offset="1" stopColor="#8b5cf6" stopOpacity={0} /></linearGradient></defs>
                <XAxis dataKey="x" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} width={32} />
                <Tooltip contentStyle={{ background: '#11142b', border: '1px solid #272c55', borderRadius: 8 }} formatter={(v) => inr(v)} />
                <Area dataKey="y" stroke="#a78bfa" strokeWidth={2} fill="url(#rv)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="app-panel rounded-xl p-4">
          {data.incidents.map((i) => (
            <div key={i.id} className="mb-3 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-amber-200"><Siren className="h-3.5 w-3.5" /> {i.id} · {i.title}</div>
              <div className="mt-0.5 text-amber-100/70">{timeAgo(i.start)} · {i.status}</div>
            </div>
          ))}
          <div className="mb-2 text-sm font-semibold text-slate-200">Latest failed payments</div>
          {failedToday.slice(0, 4).map((p) => (
            <div key={p.id} className="flex items-center justify-between border-t border-white/5 py-1.5 text-xs">
              <span className="font-mono text-slate-300">{p.id}</span><span className="text-slate-500">{p.gateway}</span><StatusPill s={p.status} />
            </div>
          ))}
          <button onClick={() => startMission("Investigate today's failed transactions")} className="btn-primary mt-3 w-full justify-center !py-1.5 text-xs">Ask PathPilot to investigate</button>
        </div>
      </div>
    </div>
  );
}
