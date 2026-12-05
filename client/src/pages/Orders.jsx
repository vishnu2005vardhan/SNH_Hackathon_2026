import { Search } from 'lucide-react';
import { useStore } from '../lib/store.js';
import { filterOrders, inr, timeAgo, rangeBounds } from '../lib/filters.js';
import { PageTitle, StatusPill, Select, RANGE_OPTS } from '../components/HostApp.jsx';

export default function Orders() {
  const { data, ui, setUI } = useStore();
  const f = ui.orders;
  const rows = filterOrders(data, f);
  const cust = Object.fromEntries(data.customers.map((c) => [c.id, c.name]));
  const prod = Object.fromEntries(data.products.map((c) => [c.id, c.name]));
  return (
    <div>
      <PageTitle title="Orders" sub={`${rows.length} orders match`} />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Select label="Status" pilot="filter-order-status" value={f.status} onChange={(v) => setUI({ orders: { status: v } })} options={['Any', 'Delivered', 'Shipped', 'Processing', 'Payment failed']} />
        <Select label="Date range" pilot="filter-order-range" value={f.range} onChange={(v) => setUI({ orders: { range: v, ...rangeBounds(v) } })} options={RANGE_OPTS} />
        <label className="flex flex-1 flex-col gap-1 text-[11px] text-slate-400">Search
          <div className="relative"><Search className="absolute left-2.5 top-2 h-4 w-4 text-slate-500" />
            <input data-pilot="filter-order-search" value={f.query} onChange={(e) => setUI({ orders: { query: e.target.value } })} placeholder="Order, customer, product…" className="input w-full !py-1.5 !pl-8" />
          </div>
        </label>
      </div>
      <div className="app-panel overflow-hidden rounded-xl">
        <table className="w-full text-sm">
          <thead className="bg-white/[.03] text-left text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-3 py-2">Order</th><th>Customer</th><th>Product</th><th>Qty</th><th>Amount</th><th>Status</th><th>When</th></tr></thead>
          <tbody>
            {rows.slice(0, 60).map((o) => (
              <tr key={o.id} data-pilot={`row-${o.id}`} className="border-t border-white/5 hover:bg-white/[.04]">
                <td className="px-3 py-2 font-mono text-xs">{o.id}</td><td className="text-slate-300">{cust[o.customerId]}</td><td className="text-slate-300">{prod[o.productId]}</td>
                <td>{o.qty}</td><td>{inr(o.amount)}</td><td><StatusPill s={o.status} /></td><td className="text-xs text-slate-500">{timeAgo(o.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
