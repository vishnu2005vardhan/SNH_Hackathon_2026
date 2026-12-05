import { create } from 'zustand';
import { io } from 'socket.io-client';
import { filterPayments, filterOrders, filterProducts } from './filters.js';

export const socket = io({ transports: ['websocket', 'polling'] });

export const api = {
  get: (u) => fetch(u).then((r) => r.json()),
  post: (u, body) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then((r) => r.json()),
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
export function deepMerge(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b || {})) out[k] = isObj(v) && isObj(a?.[k]) ? deepMerge(a[k], v) : v;
  return out;
}

// The application state the AI manipulates (the "real" app state, not a chat transcript)
export const initialUI = {
  page: 'dashboard',
  payments: { status: 'Any', range: 'all', query: '', from: null, to: null },
  orders: { status: 'Any', range: 'all', query: '', from: null, to: null },
  products: { query: '', category: 'Any', selected: [] },
  reportForm: { type: 'sales', range: 'last_month' },
  payoutForm: { payee: '', amount: '', note: '' },
  lastPayoutId: null,
  openPaymentId: null,
  openCustomerId: null,
  diagnosis: null,
  insight: null,
  compare: null,
  report: null,
};

export const useStore = create((set, get) => ({
  data: { products: [], customers: [], orders: [], payments: [], incidents: [], treasury: [], payouts: [] },
  ui: initialUI,
  role: 'admin',
  health: null,
  catalog: null,
  hero: true,
  mission: null,
  missionLog: [],
  autopilot: false,
  tab: 'mission',
  toasts: [],
  skills: [],
  audit: [],
  cursor: { x: -100, y: -100, visible: false, label: '', click: 0 },
  feed: [],
  warp: false,
  listening: false,
  sound: true,
  voice: true,
  log: (text, tone = 'info') => set((s) => ({ feed: [{ id: Math.random(), t: Date.now(), text, tone }, ...s.feed].slice(0, 30) })),

  setUI: (patch) => set((s) => ({ ui: deepMerge(s.ui, patch) })),
  set: (patch) => set(patch),
  toast: (text, tone = 'info') => {
    const id = Math.random();
    set((s) => ({ toasts: [...s.toasts, { id, text, tone }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 3800);
  },
  loadData: async () => set({ data: await api.get('/api/data') }),
  loadAudit: async () => set({ audit: await api.get('/api/audit') }),
  loadSkills: async () => set({ skills: await api.get('/api/skills') }),

  context: () => {
    const { ui } = get();
    return {
      tz: new Date().getTimezoneOffset(),
      page: ui.page,
      selectedProducts: ui.products.selected,
      openPaymentId: ui.openPaymentId,
      reportForm: ui.reportForm,
    };
  },

  startMission: (text) => {
    const s = get();
    if (!text?.trim()) return;
    set((st) => ({ hero: false, tab: 'mission', mission: { text, status: 'planning', steps: [], clarify: null }, ui: { ...st.ui, insight: null, diagnosis: null } }));
    socket.emit('mission:start', { text, role: s.role, context: s.context() });
  },
  runSkill: (skill) => {
    const s = get();
    set({ hero: false, tab: 'mission', mission: { text: skill.text, status: 'planning', steps: [], clarify: null } });
    socket.emit('skill:run', { skillId: skill.id, role: s.role, context: s.context() });
  },
}));

// What the UI reports back to the server after each step — used for State Verification
export function uiSnapshot() {
  const { ui, data } = useStore.getState();
  const has = (sel) => !!document.querySelector(`[data-pilot="${sel}"]`);
  return {
    page: ui.page,
    counts: {
      payments: filterPayments(data, ui.payments).length,
      orders: filterOrders(data, ui.orders).length,
      products: filterProducts(data, ui.products).length,
    },
    openPaymentId: has('drawer-payment') ? ui.openPaymentId : null,
    diagnosisFor: has('panel-rootcause') ? ui.diagnosis?.paymentId : null,
    insightShown: has('panel-insight'),
    selectedProducts: ui.products.selected,
    compareOpen: has('panel-compare'),
    reportKey: has('panel-report') && ui.report ? `${ui.report.type}:${ui.report.range}` : null,
    openCustomerId: has('panel-customer') ? ui.openCustomerId : null,
    payoutVisible: [...document.querySelectorAll('[data-pilot^="row-PO-"]')].map((e) => e.getAttribute('data-pilot').slice(4)),
  };
}
