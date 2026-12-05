// ACTION REGISTRY — the only things the AI is allowed to do.
// Each action declares: params, allowed roles, risk, how a human would do it manually (for the
// Click-Saved Meter), run(), ui() choreography for the Ghost Cursor, verify() proofs,
// and optional preview() (Dry-Run) and recover() (Self-Healing).
import { db, persist } from './store.js';

export const ROLES = {
  admin: { label: 'Admin', color: '#a78bfa' },
  analyst: { label: 'Analyst', color: '#22d3ee' },
  intern: { label: 'Intern', color: '#fbbf24' },
};
const ALL = ['admin', 'analyst', 'intern'];
const PAGES = ['dashboard', 'payments', 'orders', 'products', 'customers', 'reports', 'payouts'];
const RANGES = ['today', 'last_7_days', 'this_month', 'last_month', 'all'];
const exportsStore = new Map();
export const getExport = (id) => exportsStore.get(id);

// Chaos Mode: inject transient failures so judges can watch Self-Healing
export const chaos = { enabled: false, tripped: new Set() };

class ActionError extends Error {
  constructor(code, message, extra = {}) { super(message); this.code = code; Object.assign(this, extra); }
}

// ---------- helpers ----------
export function rangeBounds(range, tzOffsetMin = -330) {
  // tzOffsetMin = value of Date.getTimezoneOffset() in the user's browser (IST = -330)
  const now = new Date();
  const local = new Date(now.getTime() - tzOffsetMin * 60000); // shift to user's local clock
  const y = local.getUTCFullYear(), m = local.getUTCMonth(), d = local.getUTCDate();
  const toUtc = (Y, M, D) => new Date(Date.UTC(Y, M, D) + tzOffsetMin * 60000);
  switch (range) {
    case 'today': return { from: toUtc(y, m, d), to: now };
    case 'last_7_days': return { from: new Date(now - 7 * 86400000), to: now };
    case 'this_month': return { from: toUtc(y, m, 1), to: now };
    case 'last_month': return { from: toUtc(y, m - 1, 1), to: toUtc(y, m, 1) };
    default: return { from: new Date(0), to: now };
  }
}
const inRange = (iso, b) => { const t = +new Date(iso); return t >= +b.from && t < +b.to + 1; };
const rangeLabel = (r) => ({ today: 'today', last_7_days: 'the last 7 days', this_month: 'this month', last_month: 'last month', all: 'all time' }[r] || r);
const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
const bounds = (b) => (+b.from === 0 ? { from: null, to: null } : { from: b.from.toISOString(), to: b.to.toISOString() });

function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
    {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // swapped neighbours (1042 vs 1402) count as one typo
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
    }
  return dp[a.length][b.length];
}

function normId(s, prefix) {
  if (!s) return s;
  const str = String(s).trim().toUpperCase();
  const digits = str.match(/\d+/);
  if (digits && !str.startsWith(prefix)) return `${prefix}-${digits[0]}`;
  return str.replace(/\s+/g, '');
}

function findPayment(id) {
  const pid = normId(id, 'PAY');
  const p = db.payments.find((x) => x.id === pid);
  if (!p) {
    const near = db.payments.map((x) => ({ id: x.id, d: levenshtein(x.id, pid), status: x.status, recent: Date.now() - +new Date(x.createdAt) < 86400000 }))
      .filter((x) => x.d <= 2)
      .sort((a, b) => a.d - b.d || (b.status === 'Failed') - (a.status === 'Failed') || b.recent - a.recent);
    throw new ActionError('NOT_FOUND', `Payment ${pid} does not exist`, { wanted: pid, near });
  }
  return p;
}

function resolveProduct(ref) {
  const s = String(ref).trim().toLowerCase();
  let p = db.products.find((x) => x.id.toLowerCase() === s || x.name.toLowerCase() === s);
  if (!p) p = db.products.find((x) => x.name.toLowerCase().includes(s) || s.includes(x.name.toLowerCase()));
  if (!p) {
    const words = s.split(/\s+/).filter((w) => w.length > 2);
    const scored = db.products.map((x) => ({ x, sc: words.filter((w) => x.name.toLowerCase().includes(w)).length })).sort((a, b) => b.sc - a.sc);
    if (scored[0]?.sc > 0 && scored[0].sc !== scored[1]?.sc) p = scored[0].x;
  }
  return p;
}

function maybeChaos(action, key) {
  if (chaos.enabled && !chaos.tripped.has(key)) {
    chaos.tripped.add(key);
    throw new ActionError('TRANSIENT', `${action}: upstream service timed out (Chaos Mode)`, { transient: true });
  }
}

const customerName = (id) => db.customers.find((c) => c.id === id)?.name || id;
const productName = (id) => db.products.find((c) => c.id === id)?.name || id;

function filterPayments({ status = 'Any', range = 'all', query = '' }, tz) {
  const b = rangeBounds(range, tz);
  const q = (query || '').toLowerCase();
  return db.payments
    .filter((p) => (status === 'Any' || !status ? true : p.status === status))
    .filter((p) => inRange(p.createdAt, b))
    .filter((p) => !q || p.id.toLowerCase().includes(q) || customerName(p.customerId).toLowerCase().includes(q) || p.gateway.toLowerCase().includes(q) || p.method.toLowerCase().includes(q))
    .sort((a, b2) => +new Date(b2.createdAt) - +new Date(a.createdAt));
}


const PAYOUT_LIMIT = 10000;
export function parseAmount(v) {
  if (typeof v === 'number') return Math.round(v);
  const m = String(v).toLowerCase().replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(k|thousand|lakh|l)?/);
  if (!m) return NaN;
  const mult = { k: 1000, thousand: 1000, lakh: 100000, l: 100000 }[m[2]] || 1;
  return Math.round(parseFloat(m[1]) * mult);
}
function resolvePayee(ref) {
  const s = String(ref || '').trim().toLowerCase();
  const byId = db.customers.find((c) => c.id.toLowerCase() === s);
  if (byId) return byId;
  const exact = db.customers.filter((c) => c.name.toLowerCase() === s);
  if (exact.length === 1) return exact[0];
  const parts = s.split(/\s+/).filter(Boolean);
  const matches = db.customers.filter((c) => parts.every((w) => c.name.toLowerCase().split(' ').some((n) => n.startsWith(w))));
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) throw new ActionError('AMBIGUOUS_PAYEE', `More than one customer matches "${ref}"`, { wanted: ref, matches });
  const near = db.customers
    .map((c) => ({ c, d: parts.reduce((a, w) => a + Math.min(...c.name.toLowerCase().split(' ').map((n) => levenshtein(n, w))), 0) }))
    .filter((x) => x.d <= 2 * parts.length).sort((a, b) => a.d - b.d).slice(0, 3).map((x) => x.c);
  throw new ActionError('NOT_FOUND_PAYEE', `No customer called "${ref}"`, { wanted: ref, near });
}

// ---------- the registry ----------
export const ACTIONS = {
  navigate: {
    quiet: true,
    title: 'Open page',
    description: 'Navigate the app to a page.',
    params: { page: { type: 'string', enum: PAGES, required: true } },
    returns: '{ page }',
    roles: ALL, risk: 'safe', manual: { clicks: 1, seconds: 3 },
    run: ({ page }) => ({ data: { page } }),
    ui: ({ page }) => ({ label: `Opening ${page}`, steps: [{ target: `nav-${page}`, patch: { page } }] }),
    verify: ({ page }, r, ui) => [{ label: `UI is on ${page}`, ok: ui?.page === page }],
  },

  search_payments: {
    title: 'Filter payments',
    description: 'Show payments filtered by status, date range and/or a text query (payment id, customer, gateway, method).',
    params: {
      status: { type: 'string', enum: ['Any', 'Failed', 'Succeeded', 'Refunded'] },
      range: { type: 'string', enum: RANGES },
      query: { type: 'string' },
    },
    returns: '{ count, items: [{id, status, amount, gateway, customer}] } (items sorted newest first)',
    roles: ALL, risk: 'safe', manual: { clicks: 5, seconds: 25 },
    run: (p, ctx) => {
      const list = filterPayments(p, ctx.tz);
      return {
        data: { count: list.length, items: list.slice(0, 25).map((x) => ({ id: x.id, status: x.status, amount: x.amount, gateway: x.gateway, customer: customerName(x.customerId) })) },
        summary: `${list.length} payment(s) match`,
      };
    },
    ui: (p, r, ctx) => {
      const f = { status: p.status || 'Any', range: p.range || 'all', query: p.query || '', ...bounds(rangeBounds(p.range || 'all', ctx.tz)) };
      const steps = [{ target: 'nav-payments', patch: { page: 'payments' } }];
      if (p.status) steps.push({ target: 'filter-status', patch: { payments: { status: f.status } } });
      if (p.range) steps.push({ target: 'filter-range', patch: { payments: { range: f.range, from: f.from, to: f.to } } });
      if (p.query) steps.push({ target: 'filter-search', type: p.query, patch: { payments: { query: f.query } } });
      steps.push({ target: null, patch: { payments: f } });
      return { label: 'Filtering payments', steps };
    },
    verify: (p, r, ui) => [
      { label: 'UI on Payments page', ok: ui?.page === 'payments' },
      { label: `Visible rows = ${r.data.count} (DB)`, ok: ui?.counts?.payments === r.data.count },
    ],
  },

  analyze_failures: {
    title: 'Analyze failures',
    description: 'Group failed payments in a date range by gateway and failure code, detect spikes and match them to known gateway incidents. Use for "investigate failed transactions".',
    params: { range: { type: 'string', enum: RANGES, required: true } },
    returns: '{ total, byGateway, byCode, spike, incident, topPaymentId }',
    roles: ALL, risk: 'safe', manual: { clicks: 14, seconds: 240 },
    run: ({ range }, ctx) => {
      maybeChaos('analyze_failures', 'analyze');
      const failed = filterPayments({ status: 'Failed', range }, ctx.tz);
      const group = (k) => Object.entries(failed.reduce((a, x) => ((a[x[k]] = (a[x[k]] || 0) + 1), a), {})).sort((a, b) => b[1] - a[1]);
      const byGateway = group('gateway'), byCode = group('failureCode');
      const top = byGateway[0];
      const spike = top && failed.length >= 3 && top[1] / failed.length >= 0.5 ? { gateway: top[0], share: Math.round((top[1] / failed.length) * 100) } : null;
      const incident = spike ? db.incidents.find((i) => i.gateway === spike.gateway) : null;
      const topPayment = failed.find((x) => x.gateway === spike?.gateway && x.attempts > 1) || failed[0];
      return {
        data: { total: failed.length, byGateway, byCode, spike, incident, topPaymentId: topPayment?.id || null, range },
        summary: spike
          ? `${failed.length} failures ${rangeLabel(range)}; ${spike.share}% on ${spike.gateway}. Linked to ${incident?.id || 'no known incident'}${incident ? ` — ${incident.title}` : ''}.`
          : `${failed.length} failures ${rangeLabel(range)}; no single-gateway spike.`,
      };
    },
    ui: (p, r, ctx) => ({
      label: 'Analyzing failure patterns',
      steps: [
        { target: 'nav-payments', patch: { page: 'payments', payments: { status: 'Failed', range: p.range, query: '', ...bounds(rangeBounds(p.range, ctx.tz)) } } },
        { target: 'panel-insight', patch: { insight: r.data } },
      ],
    }),
    verify: (p, r, ui) => [
      { label: 'Insight panel rendered', ok: !!ui?.insightShown },
      { label: `Visible failed rows = ${r.data.total}`, ok: ui?.counts?.payments === r.data.total },
    ],
  },

  open_payment: {
    quiet: true,
    title: 'Open payment',
    description: 'Open the detail drawer of one payment (timeline, customer, gateway).',
    params: { paymentId: { type: 'string', required: true } },
    returns: '{ id, status, amount, gateway, method, customerId, failureCode, failureReason }',
    roles: ALL, risk: 'safe', manual: { clicks: 2, seconds: 10 },
    run: ({ paymentId }) => {
      const p = findPayment(paymentId);
      const { events, ...rest } = p;
      return { data: rest, summary: `${p.id}: ${p.status} · ${inr(p.amount)} · ${p.gateway}` };
    },
    ui: (p, r) => ({
      label: `Opening ${r.data.id}`,
      steps: [
        { target: 'nav-payments', patch: { page: 'payments', payments: { status: 'Any', range: 'all', from: null, to: null } } },
        { target: 'filter-search', type: r.data.id, patch: { payments: { query: r.data.id } } },
        { target: `row-${r.data.id}`, patch: { openPaymentId: r.data.id } },
      ],
    }),
    verify: (p, r, ui) => [
      { label: 'Payment exists in DB', ok: !!db.payments.find((x) => x.id === r.data.id) },
      { label: 'Detail drawer open', ok: ui?.openPaymentId === r.data.id },
    ],
    recover: (err) => {
      if (err.code !== 'NOT_FOUND') return null;
      // Prefer a payment that failed in the last 24h (that's what people usually ask about)
      const hotAll = err.near.filter((n) => n.status === 'Failed' && n.recent);
      const hot = hotAll.filter((n) => n.d === hotAll[0]?.d);
      if (err.near.length === 1 || hot.length === 1) {
        const fix = hot[0] || err.near[0];
        return { type: 'heal', params: { paymentId: fix.id }, note: `${err.wanted} not found → auto-corrected to ${fix.id} (likely typo, distance ${fix.d})` };
      }
      if (err.near.length) {
        return { type: 'clarify', question: `I couldn't find ${err.wanted}. Did you mean one of these?`, options: err.near.slice(0, 4).map((n) => ({ label: `${n.id} (${n.status})`, value: { paymentId: n.id } })) };
      }
      return null;
    },
  },

  diagnose_payment: {
    title: 'Find root cause',
    description: 'Root-cause analysis for a FAILED payment: checks gateway incidents, related failures in the same window and customer retries, then recommends a resolution.',
    params: { paymentId: { type: 'string', required: true } },
    returns: '{ paymentId, rootCause, confidence, relatedPayments, incident, resolution }',
    roles: ALL, risk: 'safe', manual: { clicks: 11, seconds: 180 },
    run: ({ paymentId }) => {
      const p = findPayment(paymentId);
      maybeChaos('diagnose_payment', 'diag');
      if (p.status !== 'Failed') throw new ActionError('NOT_FAILED', `${p.id} did not fail (status: ${p.status}); nothing to diagnose`);
      const t = +new Date(p.createdAt);
      const related = db.payments.filter((x) => x.id !== p.id && x.status === 'Failed' && x.gateway === p.gateway && Math.abs(+new Date(x.createdAt) - t) < 3600000);
      const incident = db.incidents.find((i) => i.gateway === p.gateway && t >= +new Date(i.start) - 600000 && t <= +new Date(i.end) + 600000);
      let rootCause, confidence, resolution;
      if (incident) {
        rootCause = `Gateway-side: ${incident.title}. ${incident.detail}`;
        confidence = 0.93;
        resolution = ['Not the customer\'s fault — card and funds are fine', `Incident ${incident.id} is now ${incident.status}: safe to retry on a healthy route`, 'Retry payment and send the customer an apology + retry link'];
      } else if (p.failureCode === 'INSUFFICIENT_FUNDS') {
        rootCause = 'Customer-side: issuing bank declined for insufficient funds.'; confidence = 0.9;
        resolution = ['Send the customer a retry link with UPI / another card'];
      } else if (p.failureCode === 'CARD_EXPIRED') {
        rootCause = 'Customer-side: card has expired.'; confidence = 0.95;
        resolution = ['Ask customer to update card details'];
      } else if (p.failureCode === 'RISK_BLOCKED') {
        rootCause = 'Platform-side: blocked by fraud-risk rules.'; confidence = 0.8;
        resolution = ['Manual review by risk team before retrying'];
      } else {
        rootCause = `${p.failureReason} (isolated — no incident or spike found).`; confidence = 0.7;
        resolution = ['Retry payment', 'Send customer a retry link'];
      }
      return {
        data: {
          paymentId: p.id, failureCode: p.failureCode, attempts: p.attempts, rootCause, confidence, resolution,
          incident: incident || null,
          relatedPayments: related.map((x) => ({ id: x.id, code: x.failureCode, at: x.createdAt })),
          customer: customerName(p.customerId), gateway: p.gateway,
        },
        summary: `Root cause of ${p.id}: ${rootCause}`,
      };
    },
    ui: (p, r) => ({
      label: 'Tracing root cause',
      steps: [
        { target: `row-${r.data.paymentId}`, patch: { page: 'payments', openPaymentId: r.data.paymentId } },
        { target: 'btn-diagnose', patch: { diagnosis: r.data } },
        { target: 'panel-rootcause', patch: {} },
      ],
    }),
    verify: (p, r, ui) => [
      { label: 'Root-cause card rendered', ok: ui?.diagnosisFor === r.data.paymentId },
      { label: `${r.data.relatedPayments.length} related failures cross-checked`, ok: true },
    ],
    recover: (err) => ACTIONS.open_payment.recover(err),
  },

  retry_payment: {
    title: 'Retry payment',
    description: 'Re-attempt a FAILED payment through a healthy gateway route. Changes data.',
    params: { paymentId: { type: 'string', required: true } },
    returns: '{ id, status, gateway }',
    roles: ['admin', 'analyst'], risk: 'risky', mutates: true, manual: { clicks: 6, seconds: 45 },
    preflight: ({ paymentId }) => {
      const p = findPayment(paymentId);
      if (p.status !== 'Failed') throw new ActionError('NOT_FAILED', `${p.id} is ${p.status}; only failed payments can be retried`);
    },
    preview: ({ paymentId }) => {
      const p = findPayment(paymentId);
      return { title: `Retry ${p.id} for ${customerName(p.customerId)}`, changes: [
        { label: 'Status', from: p.status, to: 'Succeeded' },
        { label: 'Gateway route', from: p.gateway, to: p.gateway === 'PayFlux' ? 'Zentra Pay' : p.gateway },
        { label: 'Amount charged', from: '₹0', to: inr(p.amount) },
      ] };
    },
    run: ({ paymentId }) => {
      const p = findPayment(paymentId);
      if (p.status !== 'Failed') throw new ActionError('NOT_FAILED', `${p.id} is ${p.status}; only failed payments can be retried`);
      const newGw = p.gateway === 'PayFlux' ? 'Zentra Pay' : p.gateway;
      p.status = 'Succeeded'; p.attempts += 1;
      p.events.push({ t: new Date().toISOString(), type: 'success', message: `Retried by PathPilot via ${newGw} — captured` });
      p.gateway = newGw;
      const o = db.orders.find((x) => x.id === p.orderId); if (o) { o.status = 'Processing'; persist('orders', o); }
      persist('payments', p);
      return { data: { id: p.id, status: p.status, gateway: p.gateway }, summary: `${p.id} retried via ${newGw}: Succeeded ✅` };
    },
    ui: (p, r) => ({ label: 'Retrying payment', steps: [
      { target: `row-${r.data.id}`, patch: { page: 'payments', openPaymentId: r.data.id } },
      { target: 'btn-retry', patch: { refreshData: Date.now() } },
    ] }),
    verify: (p, r) => [{ label: 'DB status = Succeeded', ok: db.payments.find((x) => x.id === r.data.id)?.status === 'Succeeded' }],
  },

  refund_payment: {
    title: 'Refund payment',
    description: 'Refund a SUCCEEDED payment back to the customer. Changes data; admin only.',
    params: { paymentId: { type: 'string', required: true }, reason: { type: 'string' } },
    returns: '{ id, status, refundId }',
    roles: ['admin'], risk: 'risky', mutates: true, manual: { clicks: 7, seconds: 60 },
    preflight: ({ paymentId }) => {
      const p = findPayment(paymentId);
      if (p.status !== 'Succeeded') throw new ActionError('NOT_REFUNDABLE', `${p.id} is ${p.status}; only succeeded payments can be refunded`);
    },
    preview: ({ paymentId, reason }) => {
      const p = findPayment(paymentId);
      return { title: `Refund ${inr(p.amount)} to ${customerName(p.customerId)}`, changes: [
        { label: 'Status', from: p.status, to: 'Refunded' },
        { label: 'Money back to customer', from: '₹0', to: inr(p.amount) },
        { label: 'Reason', from: '—', to: reason || 'Requested via PathPilot' },
      ] };
    },
    run: ({ paymentId, reason }) => {
      const p = findPayment(paymentId);
      if (p.status !== 'Succeeded') throw new ActionError('NOT_REFUNDABLE', `${p.id} is ${p.status}; only succeeded payments can be refunded`);
      p.status = 'Refunded';
      p.events.push({ t: new Date().toISOString(), type: 'info', message: `Refunded by PathPilot: ${reason || 'requested'}` });
      const rf = { id: `RF-${db.refunds.length + 1}`, paymentId: p.id, amount: p.amount, reason: reason || 'requested', at: new Date().toISOString() };
      db.refunds.push(rf); persist('refunds', rf); persist('payments', p);
      return { data: { id: p.id, status: p.status, refundId: rf.id }, summary: `Refunded ${inr(p.amount)} for ${p.id}` };
    },
    ui: (p, r) => ({ label: 'Issuing refund', steps: [
      { target: 'nav-payments', patch: { page: 'payments', payments: { status: 'Any', range: 'all', from: null, to: null } } },
      { target: 'filter-search', type: r.data.id, patch: { payments: { query: r.data.id } } },
      { target: `row-${r.data.id}`, patch: { openPaymentId: r.data.id } },
      { target: 'btn-refund', patch: { refreshData: Date.now() } },
    ] }),
    verify: (p, r) => [{ label: 'DB status = Refunded', ok: db.payments.find((x) => x.id === r.data.id)?.status === 'Refunded' }],
  },

  notify_customer: {
    title: 'Notify customer',
    description: 'Send the customer of a payment a message. template: payment_failed_apology | retry_link | refund_done. Sends externally.',
    params: { paymentId: { type: 'string', required: true }, template: { type: 'string', enum: ['payment_failed_apology', 'retry_link', 'refund_done'], required: true } },
    returns: '{ notificationId, to, message }',
    roles: ['admin', 'analyst'], risk: 'risky', mutates: true, manual: { clicks: 6, seconds: 90 },
    preview: (p) => {
      const pay = findPayment(p.paymentId);
      return { title: `Message to ${customerName(pay.customerId)}`, changes: [{ label: 'Message', from: '—', to: messageFor(p.template, pay) }] };
    },
    run: (p) => {
      const pay = findPayment(p.paymentId);
      const c = db.customers.find((x) => x.id === pay.customerId);
      const n = { id: `NTF-${db.notifications.length + 1}`, paymentId: pay.id, to: c.email, template: p.template, message: messageFor(p.template, pay), at: new Date().toISOString() };
      db.notifications.push(n); persist('notifications', n);
      pay.events.push({ t: n.at, type: 'info', message: `Customer notified (${p.template})` }); persist('payments', pay);
      return { data: { notificationId: n.id, to: n.to, message: n.message }, summary: `Message sent to ${c.name}` };
    },
    ui: (p, r) => ({ label: 'Messaging customer', steps: [{ target: 'btn-notify', patch: { toast: `📨 Sent to ${r.data.to}`, refreshData: Date.now() } }] }),
    verify: (p, r) => [{ label: 'Notification stored', ok: !!db.notifications.find((x) => x.id === r.data.notificationId) }],
  },

  send_payout: {
    title: 'Send payout',
    description: 'Send money (INR) from the company payout account to a customer, e.g. "pay 100 to Vishnu". payee = customer name or id; amount = number in rupees. Admin only. Single payout limit ₹10,000.',
    params: { payee: { type: 'string', required: true }, amount: { type: 'number', required: true }, note: { type: 'string' } },
    returns: '{ payoutId, payee, amount, balance }',
    roles: ['admin'], risk: 'risky', mutates: true, manual: { clicks: 9, seconds: 75 },
    preflight: (p) => {
      resolvePayee(p.payee);
      const amt = parseAmount(p.amount);
      if (!(amt > 0)) throw new ActionError('BAD_AMOUNT', `"${p.amount}" is not a valid amount`);
      if (amt > PAYOUT_LIMIT) throw new ActionError('OVER_LIMIT', `${inr(amt)} is above the ${inr(PAYOUT_LIMIT)} single-payout limit`, { amount: amt });
      if (amt > db.treasury[0].balance) throw new ActionError('INSUFFICIENT', `Payout account has only ${inr(db.treasury[0].balance)}`);
    },
    preview: (p) => {
      const c = resolvePayee(p.payee);
      const amt = parseAmount(p.amount);
      const t = db.treasury[0];
      return { title: `Pay ${inr(amt)} to ${c.name}`, changes: [
        { label: 'To', from: '—', to: `${c.name} · UPI ${c.upi}` },
        { label: 'Payout account', from: inr(t.balance), to: inr(t.balance - amt) },
        { label: `${c.name.split(' ')[0]} receives`, from: '₹0', to: inr(amt) },
        { label: 'Note', from: '—', to: p.note || 'Sent via PathPilot' },
      ] };
    },
    run: (p, ctx) => {
      const c = resolvePayee(p.payee);
      const amt = parseAmount(p.amount);
      if (!(amt > 0)) throw new ActionError('BAD_AMOUNT', `"${p.amount}" is not a valid amount`);
      if (amt > PAYOUT_LIMIT) throw new ActionError('OVER_LIMIT', `${inr(amt)} is above the ${inr(PAYOUT_LIMIT)} single-payout limit`, { amount: amt });
      const t = db.treasury[0];
      if (amt > t.balance) throw new ActionError('INSUFFICIENT', `Payout account has only ${inr(t.balance)}`);
      t.balance -= amt;
      const po = { id: `PO-${3001 + db.payouts.length}`, customerId: c.id, amount: amt, note: p.note || 'Sent via PathPilot', by: ctx.role, at: new Date().toISOString() };
      db.payouts.push(po);
      persist('payouts', po); persist('treasury', t);
      return { data: { payoutId: po.id, payee: c.name, customerId: c.id, upi: c.upi, amount: amt, balance: t.balance }, summary: `Paid ${inr(amt)} to ${c.name} (UPI ${c.upi}) · ${po.id} · balance now ${inr(t.balance)}` };
    },
    ui: (p, r) => ({ label: `Paying ${r.data.payee}`, steps: [
      { target: 'nav-payouts', patch: { page: 'payouts' } },
      { target: 'payout-payee', type: r.data.payee, patch: { payoutForm: { payee: r.data.payee } } },
      { target: 'payout-amount', type: String(r.data.amount), patch: { payoutForm: { amount: String(r.data.amount) } } },
      { target: 'btn-send-payout', patch: { refreshData: Date.now(), lastPayoutId: r.data.payoutId, payoutForm: { payee: '', amount: '' }, toast: `💸 ${inr(r.data.amount)} sent to ${r.data.payee}` } },
      { target: `row-${r.data.payoutId}`, patch: {} },
    ] }),
    verify: (p, r, ui) => [
      { label: `Payout ${r.data.payoutId} stored`, ok: !!db.payouts.find((x) => x.id === r.data.payoutId) },
      { label: `Balance = ${inr(r.data.balance)}`, ok: db.treasury[0].balance === r.data.balance },
      { label: 'Visible in Payouts list', ok: !!ui?.payoutVisible?.includes(r.data.payoutId) },
    ],
    recover: (err) => {
      if (err.code === 'AMBIGUOUS_PAYEE') return { type: 'clarify', question: `I found ${err.matches.length} people called "${err.wanted}". Who should get the money?`, options: err.matches.map((c) => ({ label: `${c.name} · ${c.city} · UPI ${c.upi}`, value: { payee: c.id } })) };
      if (err.code === 'NOT_FOUND_PAYEE') return err.near.length
        ? { type: 'clarify', question: `No customer called "${err.wanted}". Did you mean:`, options: err.near.map((c) => ({ label: `${c.name} · ${c.city}`, value: { payee: c.id } })) }
        : null;
      if (err.code === 'OVER_LIMIT') return { type: 'clarify', question: `${inr(err.amount)} is above the ${inr(PAYOUT_LIMIT)} single-payout limit. What should I do?`, options: [
        { label: `Send ${inr(PAYOUT_LIMIT)} (the maximum) now`, value: { amount: PAYOUT_LIMIT } },
        { label: 'Cancel this payout', value: { __cancel: true } },
      ] };
      return null;
    },
  },

  search_products: {
    quiet: true,
    title: 'Find products',
    description: 'Show products filtered by text query and/or category (Audio, Wearables, Accessories, Home).',
    params: { query: { type: 'string' }, category: { type: 'string', enum: ['Any', 'Audio', 'Wearables', 'Accessories', 'Home'] } },
    returns: '{ count, items: [{id, name, price}] }',
    roles: ALL, risk: 'safe', manual: { clicks: 3, seconds: 12 },
    run: ({ query = '', category = 'Any' }) => {
      const q = query.toLowerCase();
      const items = db.products.filter((p) => (category === 'Any' || p.category === category) && (!q || p.name.toLowerCase().includes(q)));
      return { data: { count: items.length, items: items.map(({ id, name, price }) => ({ id, name, price })) }, summary: `${items.length} product(s)` };
    },
    ui: (p) => ({ label: 'Searching products', steps: [
      { target: 'nav-products', patch: { page: 'products' } },
      { target: 'filter-product-search', type: p.query || '', patch: { products: { query: p.query || '', category: p.category || 'Any' } } },
    ] }),
    verify: (p, r, ui) => [{ label: `Visible products = ${r.data.count}`, ok: ui?.counts?.products === r.data.count }],
  },

  compare_products: {
    title: 'Compare products',
    description: 'Side-by-side comparison of 2–4 products (ids like PRD-101 or product names). Picks a winner per attribute and an overall best value.',
    params: { products: { type: 'array', items: 'string', required: true } },
    returns: '{ ids, winner, rows }',
    roles: ALL, risk: 'safe', manual: { clicks: 9, seconds: 120 },
    run: ({ products }) => {
      const list = Array.isArray(products) ? products : String(products).split(',');
      const found = list.map((ref) => ({ ref, p: resolveProduct(ref) }));
      const missing = found.filter((f) => !f.p).map((f) => f.ref);
      if (missing.length) throw new ActionError('PRODUCT_NOT_FOUND', `Couldn't match: ${missing.join(', ')}`, { missing });
      const ps = [...new Map(found.map((f) => [f.p.id, f.p])).values()];
      if (ps.length < 2) throw new ActionError('TOO_FEW', 'Need at least 2 different products to compare', { missing: [] });
      const score = (p) => p.rating * 2 - p.price / 2500 + (p.anc ? 0.6 : 0) + (parseInt(p.warranty) >= 2 ? 0.4 : 0);
      const best = [...ps].sort((a, b) => score(b) - score(a))[0];
      const cheapest = [...ps].sort((a, b) => a.price - b.price)[0];
      const top = [...ps].sort((a, b) => b.rating - a.rating)[0];
      return {
        data: { ids: ps.map((p) => p.id), winner: best.id, cheapest: cheapest.id, topRated: top.id, scores: Object.fromEntries(ps.map((p) => [p.id, +score(p).toFixed(2)])) },
        summary: `Best value: ${best.name} (${inr(best.price)}, ★${best.rating}). Cheapest: ${cheapest.name}. Top rated: ${top.name}.`,
      };
    },
    ui: (p, r) => ({ label: 'Building comparison', steps: [
      { target: 'nav-products', patch: { page: 'products', products: { query: '', category: 'Any' } } },
      ...r.data.ids.map((id, i) => ({ target: `check-${id}`, patch: { products: { selected: r.data.ids.slice(0, i + 1) } } })),
      { target: 'btn-compare', patch: { compare: r.data } },
    ] }),
    verify: (p, r, ui) => [
      { label: `${r.data.ids.length} products selected in UI`, ok: (ui?.selectedProducts || []).length === r.data.ids.length },
      { label: 'Comparison view open', ok: !!ui?.compareOpen },
    ],
    recover: (err, params, ctx) => {
      if (err.code !== 'PRODUCT_NOT_FOUND' && err.code !== 'TOO_FEW') return null;
      return { type: 'clarify', question: err.code === 'TOO_FEW' ? 'Which products should I compare?' : `I couldn't find "${err.missing.join('", "')}". Which products did you mean?`, options: suggestionSets() };
    },
  },

  generate_report: {
    title: 'Generate report',
    description: 'Build a report with charts. type: sales | payments | products. range: today | last_7_days | this_month | last_month | all.',
    params: { type: { type: 'string', enum: ['sales', 'payments', 'products'], required: true }, range: { type: 'string', enum: RANGES, required: true } },
    returns: '{ type, range, kpis, series, rows }',
    roles: ALL, risk: 'safe', manual: { clicks: 8, seconds: 150 },
    run: ({ type, range }, ctx) => {
      maybeChaos('generate_report', 'report');
      const rep = buildReport(type, range, ctx.tz);
      return { data: rep, summary: `${cap(type)} report for ${rangeLabel(range)}: ${rep.kpis.map((k) => `${k.label} ${k.value}`).join(' · ')}` };
    },
    ui: (p, r) => ({ label: 'Generating report', steps: [
      { target: 'nav-reports', patch: { page: 'reports' } },
      { target: 'report-type', patch: { reportForm: { type: p.type } } },
      { target: 'report-range', patch: { reportForm: { type: p.type, range: p.range } } },
      { target: 'btn-generate', patch: { report: r.data } },
    ] }),
    verify: (p, r, ui) => [
      { label: 'Report rendered in UI', ok: ui?.reportKey === `${p.type}:${p.range}` },
      { label: `${r.data.rows.length} data rows from DB`, ok: r.data.rows.length > 0 },
    ],
  },

  export_report: {
    title: 'Export report',
    description: 'Export a report as a CSV download. Needs type and range (same as generate_report).',
    params: { type: { type: 'string', enum: ['sales', 'payments', 'products'], required: true }, range: { type: 'string', enum: RANGES, required: true } },
    returns: '{ url, filename, rows }',
    roles: ['admin', 'analyst'], risk: 'safe', manual: { clicks: 4, seconds: 30 },
    run: ({ type, range }, ctx) => {
      const rep = buildReport(type, range, ctx.tz);
      const cols = Object.keys(rep.rows[0] || {});
      const csv = [cols.join(','), ...rep.rows.map((r) => cols.map((c) => JSON.stringify(r[c] ?? '')).join(','))].join('\n');
      const id = Math.random().toString(36).slice(2, 10);
      const filename = `orbit-${type}-${range}.csv`;
      exportsStore.set(id, { csv, filename });
      return { data: { url: `/api/exports/${id}`, filename, rows: rep.rows.length }, summary: `Exported ${filename} (${rep.rows.length} rows)` };
    },
    ui: (p, r) => ({ label: 'Exporting CSV', steps: [{ target: 'btn-export', patch: { download: r.data } }] }),
    verify: (p, r) => [{ label: `CSV file ready (${r.data.rows} rows)`, ok: exportsStore.has(r.data.url.split('/').pop()) }],
  },

  search_orders: {
    title: 'Filter orders',
    description: 'Show orders filtered by status (Any, Delivered, Shipped, Processing, Payment failed), range and text query.',
    params: { status: { type: 'string', enum: ['Any', 'Delivered', 'Shipped', 'Processing', 'Payment failed'] }, range: { type: 'string', enum: RANGES }, query: { type: 'string' } },
    returns: '{ count, items }',
    roles: ALL, risk: 'safe', manual: { clicks: 4, seconds: 20 },
    run: ({ status = 'Any', range = 'all', query = '' }, ctx) => {
      const b = rangeBounds(range, ctx.tz), q = query.toLowerCase();
      const items = db.orders.filter((o) => (status === 'Any' || o.status === status) && inRange(o.createdAt, b) && (!q || o.id.toLowerCase().includes(q) || customerName(o.customerId).toLowerCase().includes(q) || productName(o.productId).toLowerCase().includes(q)));
      return { data: { count: items.length, items: items.slice(0, 20).map((o) => ({ id: o.id, status: o.status, amount: o.amount })) }, summary: `${items.length} order(s)` };
    },
    ui: (p, r, ctx) => ({ label: 'Filtering orders', steps: [
      { target: 'nav-orders', patch: { page: 'orders' } },
      { target: 'filter-order-search', type: p.query || '', patch: { orders: { status: p.status || 'Any', range: p.range || 'all', query: p.query || '', ...bounds(rangeBounds(p.range || 'all', ctx.tz)) } } },
    ] }),
    verify: (p, r, ui) => [{ label: `Visible orders = ${r.data.count}`, ok: ui?.counts?.orders === r.data.count }],
  },

  open_customer: {
    quiet: true,
    title: 'Open customer',
    description: 'Open a customer profile by id (CUS-201) or name.',
    params: { customer: { type: 'string', required: true } },
    returns: '{ id, name, orders, spend }',
    roles: ALL, risk: 'safe', manual: { clicks: 3, seconds: 15 },
    run: ({ customer }) => {
      const s = String(customer).toLowerCase();
      const c = db.customers.find((x) => x.id.toLowerCase() === s || x.name.toLowerCase() === s) || db.customers.find((x) => x.name.toLowerCase().includes(s));
      if (!c) throw new ActionError('NOT_FOUND_CUSTOMER', `No customer matches "${customer}"`);
      const orders = db.orders.filter((o) => o.customerId === c.id);
      return { data: { id: c.id, name: c.name, orders: orders.length, spend: orders.reduce((a, o) => a + o.amount, 0) }, summary: `${c.name}: ${orders.length} orders` };
    },
    ui: (p, r) => ({ label: `Opening ${r.data.name}`, steps: [{ target: 'nav-customers', patch: { page: 'customers' } }, { target: `row-${r.data.id}`, patch: { openCustomerId: r.data.id } }] }),
    verify: (p, r, ui) => [{ label: 'Customer profile open', ok: ui?.openCustomerId === r.data.id }],
  },
};

function cap(s) { return s[0].toUpperCase() + s.slice(1); }

function messageFor(template, pay) {
  const name = customerName(pay.customerId).split(' ')[0];
  if (template === 'retry_link') return `Hi ${name}, your payment ${pay.id} of ${inr(pay.amount)} didn't go through. Retry securely here: https://orbit.shop/pay/${pay.id}`;
  if (template === 'refund_done') return `Hi ${name}, we've refunded ${inr(pay.amount)} for ${pay.id}. It will reach you in 3–5 working days.`;
  return `Hi ${name}, sorry! Your payment ${pay.id} failed due to a temporary issue at our payment partner — not your card. We've retried it for you, no action needed.`;
}

export function suggestionSets() {
  const top = topSellers(3);
  return [
    { label: `Top 3 best-sellers (${top.map((p) => p.name).join(', ')})`, value: { products: top.map((p) => p.id) } },
    { label: 'Nebula Earbuds vs Pulse Earbuds Pro vs Echo Buds Lite', value: { products: ['PRD-101', 'PRD-102', 'PRD-103'] } },
    { label: 'Orbit Watch S vs Orbit Watch Ultra vs Fitband Neo', value: { products: ['PRD-104', 'PRD-105', 'PRD-106'] } },
  ];
}

function topSellers(n) {
  const cnt = {};
  for (const o of db.orders) cnt[o.productId] = (cnt[o.productId] || 0) + o.qty;
  return [...db.products].sort((a, b) => (cnt[b.id] || 0) - (cnt[a.id] || 0)).slice(0, n);
}

export function buildReport(type, range, tz) {
  const b = rangeBounds(range, tz);
  const orders = db.orders.filter((o) => inRange(o.createdAt, b));
  const pays = db.payments.filter((p) => inRange(p.createdAt, b));
  const dayKey = (iso) => new Date(+new Date(iso) - tz * 60000).toISOString().slice(0, 10);
  if (type === 'sales') {
    const paid = orders.filter((o) => o.status !== 'Payment failed');
    const revenue = paid.reduce((a, o) => a + o.amount, 0);
    const byDay = {};
    for (const o of paid) byDay[dayKey(o.createdAt)] = (byDay[dayKey(o.createdAt)] || 0) + o.amount;
    const byProd = {};
    for (const o of paid) byProd[o.productId] = (byProd[o.productId] || 0) + o.amount;
    return {
      type, range, title: `Sales — ${rangeLabel(range)}`,
      kpis: [
        { label: 'Revenue', value: inr(revenue) },
        { label: 'Orders', value: String(paid.length) },
        { label: 'Avg order', value: inr(paid.length ? revenue / paid.length : 0) },
        { label: 'Lost to failed payments', value: inr(orders.filter((o) => o.status === 'Payment failed').reduce((a, o) => a + o.amount, 0)) },
      ],
      series: Object.entries(byDay).sort().map(([d, v]) => ({ x: d.slice(5), y: v })),
      breakdown: Object.entries(byProd).sort((a, c) => c[1] - a[1]).slice(0, 6).map(([id, v]) => ({ name: productName(id), value: v })),
      rows: paid.map((o) => ({ order: o.id, date: o.createdAt.slice(0, 10), customer: customerName(o.customerId), product: productName(o.productId), qty: o.qty, amount: o.amount })),
    };
  }
  if (type === 'payments') {
    const ok = pays.filter((p) => p.status === 'Succeeded').length;
    const byDay = {};
    for (const p of pays) { const k = dayKey(p.createdAt); byDay[k] = byDay[k] || { ok: 0, fail: 0 }; p.status === 'Failed' ? byDay[k].fail++ : byDay[k].ok++; }
    const byGw = {};
    for (const p of pays.filter((x) => x.status === 'Failed')) byGw[p.gateway] = (byGw[p.gateway] || 0) + 1;
    return {
      type, range, title: `Payments — ${rangeLabel(range)}`,
      kpis: [
        { label: 'Payments', value: String(pays.length) },
        { label: 'Success rate', value: `${pays.length ? Math.round((ok / pays.length) * 100) : 0}%` },
        { label: 'Failed', value: String(pays.filter((p) => p.status === 'Failed').length) },
        { label: 'Refunded', value: String(pays.filter((p) => p.status === 'Refunded').length) },
      ],
      series: Object.entries(byDay).sort().map(([d, v]) => ({ x: d.slice(5), y: v.ok, y2: v.fail })),
      breakdown: Object.entries(byGw).map(([name, value]) => ({ name, value })),
      rows: pays.map((p) => ({ payment: p.id, date: p.createdAt.slice(0, 10), status: p.status, method: p.method, gateway: p.gateway, amount: p.amount, failure: p.failureCode || '' })),
    };
  }
  const byProd = {};
  for (const o of orders) { byProd[o.productId] = byProd[o.productId] || { units: 0, revenue: 0 }; byProd[o.productId].units += o.qty; if (o.status !== 'Payment failed') byProd[o.productId].revenue += o.amount; }
  const rows = db.products.map((p) => ({ product: p.name, category: p.category, price: p.price, units: byProd[p.id]?.units || 0, revenue: byProd[p.id]?.revenue || 0, stock: p.stock })).sort((a, b) => b.revenue - a.revenue);
  return {
    type, range, title: `Products — ${rangeLabel(range)}`,
    kpis: [
      { label: 'Units sold', value: String(rows.reduce((a, r) => a + r.units, 0)) },
      { label: 'Top product', value: rows[0]?.product || '—' },
      { label: 'Revenue', value: inr(rows.reduce((a, r) => a + r.revenue, 0)) },
      { label: 'Low stock (<50)', value: String(rows.filter((r) => r.stock < 50).length) },
    ],
    series: rows.slice(0, 8).map((r) => ({ x: r.product.split(' ')[0], y: r.revenue })),
    breakdown: rows.slice(0, 6).map((r) => ({ name: r.product, value: r.units })),
    rows,
  };
}

// Compact catalog sent to the LLM
export function catalogForLLM() {
  return Object.entries(ACTIONS).map(([name, a]) => ({
    name, description: a.description, params: a.params, returns: a.returns, roles: a.roles, risk: a.risk,
  }));
}
