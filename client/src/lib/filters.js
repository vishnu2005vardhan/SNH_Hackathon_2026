// Same filtering rules as the server, so "Visible rows = DB rows" verification is honest.
export function rangeBounds(range) {
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  switch (range) {
    case 'today': return { from: new Date(y, m, d).toISOString(), to: now.toISOString() };
    case 'last_7_days': return { from: new Date(+now - 7 * 86400000).toISOString(), to: now.toISOString() };
    case 'this_month': return { from: new Date(y, m, 1).toISOString(), to: now.toISOString() };
    case 'last_month': return { from: new Date(y, m - 1, 1).toISOString(), to: new Date(y, m, 1).toISOString() };
    default: return { from: null, to: null };
  }
}

const inB = (iso, f) => {
  if (!f.from) return true;
  const t = +new Date(iso);
  return t >= +new Date(f.from) && t < +new Date(f.to) + 1;
};

export function filterPayments(data, f) {
  const q = (f.query || '').toLowerCase();
  const cust = Object.fromEntries((data.customers || []).map((c) => [c.id, c.name]));
  return (data.payments || [])
    .filter((p) => !f.status || f.status === 'Any' || p.status === f.status)
    .filter((p) => inB(p.createdAt, f))
    .filter((p) => !q || p.id.toLowerCase().includes(q) || (cust[p.customerId] || '').toLowerCase().includes(q) || p.gateway.toLowerCase().includes(q) || p.method.toLowerCase().includes(q))
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
}

export function filterOrders(data, f) {
  const q = (f.query || '').toLowerCase();
  const cust = Object.fromEntries((data.customers || []).map((c) => [c.id, c.name]));
  const prod = Object.fromEntries((data.products || []).map((c) => [c.id, c.name]));
  return (data.orders || [])
    .filter((o) => !f.status || f.status === 'Any' || o.status === f.status)
    .filter((o) => inB(o.createdAt, f))
    .filter((o) => !q || o.id.toLowerCase().includes(q) || (cust[o.customerId] || '').toLowerCase().includes(q) || (prod[o.productId] || '').toLowerCase().includes(q))
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
}

export function filterProducts(data, f) {
  const q = (f.query || '').toLowerCase();
  return (data.products || []).filter((p) => (!f.category || f.category === 'Any' || p.category === f.category) && (!q || p.name.toLowerCase().includes(q)));
}

export const inr = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
export const timeAgo = (iso) => {
  const s = (Date.now() - +new Date(iso)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};
export const fmtDate = (iso) => new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
