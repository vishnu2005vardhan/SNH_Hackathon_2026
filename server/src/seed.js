// Deterministic demo data for "Orbit Commerce" — the app PathPilot drives.
// Dates are generated relative to "now" so "today" and "last month" always have data.

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const PRODUCTS = [
  { id: 'PRD-101', name: 'Nebula Earbuds', category: 'Audio', price: 2499, rating: 4.3, battery: '28 h', weight: '46 g', warranty: '1 yr', stock: 140, anc: true },
  { id: 'PRD-102', name: 'Pulse Earbuds Pro', category: 'Audio', price: 4999, rating: 4.6, battery: '36 h', weight: '52 g', warranty: '2 yr', stock: 85, anc: true },
  { id: 'PRD-103', name: 'Echo Buds Lite', category: 'Audio', price: 1299, rating: 3.9, battery: '20 h', weight: '41 g', warranty: '6 mo', stock: 260, anc: false },
  { id: 'PRD-104', name: 'Orbit Watch S', category: 'Wearables', price: 3999, rating: 4.1, battery: '7 days', weight: '38 g', warranty: '1 yr', stock: 70, anc: false },
  { id: 'PRD-105', name: 'Orbit Watch Ultra', category: 'Wearables', price: 8999, rating: 4.7, battery: '14 days', weight: '61 g', warranty: '2 yr', stock: 32, anc: false },
  { id: 'PRD-106', name: 'Fitband Neo', category: 'Wearables', price: 1799, rating: 4.0, battery: '10 days', weight: '24 g', warranty: '1 yr', stock: 190, anc: false },
  { id: 'PRD-107', name: 'Volt Power Bank 20K', category: 'Accessories', price: 1599, rating: 4.4, battery: '20000 mAh', weight: '360 g', warranty: '1 yr', stock: 300, anc: false },
  { id: 'PRD-108', name: 'Boom Speaker Mini', category: 'Audio', price: 2199, rating: 4.2, battery: '12 h', weight: '290 g', warranty: '1 yr', stock: 110, anc: false },
  { id: 'PRD-109', name: 'Boom Speaker Max', category: 'Audio', price: 6499, rating: 4.5, battery: '24 h', weight: '980 g', warranty: '2 yr', stock: 45, anc: false },
  { id: 'PRD-110', name: 'Lumen Desk Lamp', category: 'Home', price: 1999, rating: 4.1, battery: 'Wired', weight: '700 g', warranty: '1 yr', stock: 80, anc: false },
  { id: 'PRD-111', name: 'Aero Laptop Stand', category: 'Accessories', price: 1499, rating: 4.5, battery: '—', weight: '900 g', warranty: '1 yr', stock: 150, anc: false },
  { id: 'PRD-112', name: 'Swift Charger 65W', category: 'Accessories', price: 2299, rating: 4.6, battery: '—', weight: '120 g', warranty: '1 yr', stock: 210, anc: false },
];

const FIRST = ['Aarav', 'Diya', 'Kabir', 'Ananya', 'Rohan', 'Isha', 'Vivaan', 'Meera', 'Arjun', 'Sara', 'Aditya', 'Nisha', 'Karan', 'Priya', 'Yash', 'Tara', 'Dev', 'Riya', 'Neel', 'Zoya'];
const LAST = ['Sharma', 'Iyer', 'Khan', 'Reddy', 'Gupta', 'Nair', 'Mehta', 'Das', 'Singh', 'Rao'];
const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune', 'Kolkata', 'Jaipur'];
const GATEWAYS = ['PayFlux', 'Zentra Pay', 'CardNet'];
const METHODS = ['UPI', 'Card', 'NetBanking', 'Wallet'];

const FAILURES = [
  { code: 'OTP_TIMEOUT', reason: '3-D Secure OTP not completed in time' },
  { code: 'INSUFFICIENT_FUNDS', reason: 'Issuer declined: insufficient funds (code 51)' },
  { code: 'UPI_COLLECT_EXPIRED', reason: 'UPI collect request expired' },
  { code: 'GATEWAY_TIMEOUT', reason: 'Gateway did not respond within 30s' },
  { code: 'CARD_EXPIRED', reason: 'Card expired (code 54)' },
  { code: 'RISK_BLOCKED', reason: 'Blocked by fraud-risk rules' },
];

export function buildSeed(now = new Date()) {
  const r = rng(42);
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const day = 86400000;

  const customers = FIRST.map((f, i) => ({
    id: `CUS-${201 + i}`,
    name: `${f} ${LAST[i % LAST.length]}`,
    email: `${f.toLowerCase()}.${LAST[i % LAST.length].toLowerCase()}@mail.in`,
    city: CITIES[i % CITIES.length],
    tier: i % 5 === 0 ? 'Gold' : i % 3 === 0 ? 'Silver' : 'Standard',
    joined: new Date(now - (120 + i * 9) * day).toISOString(),
  }));

  customers.push(
    { id: 'CUS-221', name: 'Vishnu Kumar', email: 'vishnu.kumar@mail.in', upi: 'vishnu.kumar@okaxis', city: 'Chennai', tier: 'Gold', joined: new Date(now - 300 * day).toISOString() },
    { id: 'CUS-222', name: 'Vishnu Menon', email: 'vishnu.menon@mail.in', upi: 'vmenon@oksbi', city: 'Kochi', tier: 'Standard', joined: new Date(now - 90 * day).toISOString() },
  );
  for (const c of customers) c.upi = c.upi || `${c.email.split('@')[0]}@okicici`;

  const orders = [];
  const payments = [];
  let o = 5001;
  let p = 1001;
  // ~70 days of history
  for (let d = 70; d >= 0; d--) {
    const perDay = 2 + Math.floor(r() * 3);
    for (let k = 0; k < perDay; k++) {
      const cust = pick(customers);
      const prod = pick(PRODUCTS);
      const qty = 1 + Math.floor(r() * 2);
      const when = new Date(now - d * day - Math.floor(r() * 9) * 3600000 - 3600000);
      const fail = r() < 0.18;
      const f = pick(FAILURES);
      const method = pick(METHODS);
      const gateway = pick(GATEWAYS);
      const orderId = `ORD-${o++}`;
      const payId = `PAY-${p++}`;
      const amount = prod.price * qty;
      orders.push({
        id: orderId, customerId: cust.id, productId: prod.id, qty, amount,
        status: fail ? 'Payment failed' : r() < 0.85 ? 'Delivered' : 'Shipped',
        createdAt: when.toISOString(), paymentId: payId,
      });
      const events = [
        { t: when.toISOString(), type: 'created', message: `Payment initiated via ${method} on ${gateway}` },
      ];
      if (fail) {
        events.push({ t: new Date(+when + 25000).toISOString(), type: 'error', message: f.reason });
      } else {
        events.push({ t: new Date(+when + 9000).toISOString(), type: 'success', message: 'Captured successfully' });
      }
      payments.push({
        id: payId, orderId, customerId: cust.id, amount, method, gateway,
        status: fail ? 'Failed' : 'Succeeded',
        failureCode: fail ? f.code : null, failureReason: fail ? f.reason : null,
        attempts: fail ? 1 + Math.floor(r() * 2) : 1,
        createdAt: when.toISOString(), events,
      });
    }
  }

  // ---- Hero story for the demo: PAY-1042 fails TODAY during a PayFlux incident ----
  const incidentStart = new Date(now - 2 * 3600000);
  const hero = payments.find((x) => x.id === 'PAY-1042');
  const heroCust = customers[3];
  const heroProd = PRODUCTS[1];
  const heroOrder = orders.find((x) => x.id === hero.orderId);
  Object.assign(heroOrder, { customerId: heroCust.id, productId: heroProd.id, qty: 1, amount: heroProd.price, status: 'Payment failed', createdAt: new Date(+incidentStart + 11 * 60000).toISOString() });
  Object.assign(hero, {
    customerId: heroCust.id, amount: heroProd.price, method: 'Card', gateway: 'PayFlux', status: 'Failed',
    failureCode: 'OTP_TIMEOUT', failureReason: '3-D Secure OTP not completed in time', attempts: 3,
    createdAt: new Date(+incidentStart + 11 * 60000).toISOString(),
    events: [
      { t: new Date(+incidentStart + 11 * 60000).toISOString(), type: 'created', message: 'Payment initiated via Card on PayFlux' },
      { t: new Date(+incidentStart + 11 * 60000 + 4000).toISOString(), type: 'info', message: 'Redirected to issuer 3-D Secure page' },
      { t: new Date(+incidentStart + 11 * 60000 + 95000).toISOString(), type: 'warn', message: 'PayFlux ACS latency 18.4s (normal 1.2s)' },
      { t: new Date(+incidentStart + 11 * 60000 + 180000).toISOString(), type: 'error', message: '3-D Secure OTP not completed in time' },
      { t: new Date(+incidentStart + 14 * 60000).toISOString(), type: 'error', message: 'Customer retry #2 failed: OTP_TIMEOUT' },
      { t: new Date(+incidentStart + 17 * 60000).toISOString(), type: 'error', message: 'Customer retry #3 failed: OTP_TIMEOUT' },
    ],
  });
  // Make several other payments today fail on PayFlux in the same window (the "related events")
  let n = 0;
  for (const x of payments) {
    if (x.id === hero.id) continue;
    if (+new Date(x.createdAt) > now - 3 * day && n < 7) {
      x.gateway = 'PayFlux'; x.method = n % 2 ? 'Card' : 'UPI'; x.status = 'Failed';
      x.failureCode = n % 2 ? 'OTP_TIMEOUT' : 'GATEWAY_TIMEOUT';
      x.failureReason = n % 2 ? '3-D Secure OTP not completed in time' : 'Gateway did not respond within 30s';
      x.createdAt = new Date(+incidentStart + (5 + n * 9) * 60000).toISOString();
      x.events = [
        { t: x.createdAt, type: 'created', message: `Payment initiated via ${x.method} on PayFlux` },
        { t: new Date(+new Date(x.createdAt) + 30000).toISOString(), type: 'error', message: x.failureReason },
      ];
      const ord = orders.find((q) => q.id === x.orderId);
      ord.status = 'Payment failed'; ord.createdAt = x.createdAt;
      n++;
    }
  }

  const incidents = [
    {
      id: 'INC-77', gateway: 'PayFlux', title: 'PayFlux 3-D Secure (ACS) latency spike',
      start: incidentStart.toISOString(), end: new Date(+incidentStart + 50 * 60000).toISOString(),
      severity: 'High', status: 'Resolved', detail: 'Issuer ACS response time rose from 1.2s to 18s; OTP pages expired before customers could finish.',
    },
  ];

  return {
    products: PRODUCTS.map((x) => ({ ...x })),
    customers, orders, payments, incidents,
    notifications: [], refunds: [],
    treasury: [{ id: 'TREASURY', name: 'Orbit Payout Account', balance: 50000 }],
    payouts: [
      { id: 'PO-3001', customerId: customers[5].id, amount: 250, note: 'Cashback: festive offer', by: 'admin', at: new Date(now - 3 * day).toISOString() },
      { id: 'PO-3002', customerId: customers[9].id, amount: 1200, note: 'Goodwill credit: late delivery', by: 'admin', at: new Date(now - 6 * day).toISOString() },
    ],
  };
}
