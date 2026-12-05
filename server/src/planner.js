// INTENT PLANNER — turns a sentence into a validated workflow plan.
// Uses an LLM (Gemini / Groq / OpenAI, auto-detected from env) and falls back to a
// deterministic rule engine ("Demo Mode") so the demo never breaks.
import { ACTIONS, catalogForLLM, suggestionSets } from './actions.js';
import { db } from './store.js';

export function llmInfo() {
  if (process.env.GEMINI_API_KEY) return { provider: 'gemini', model: process.env.GEMINI_MODEL || 'gemini-2.5-flash' };
  if (process.env.GROQ_API_KEY) return { provider: 'groq', model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile' };
  if (process.env.OPENAI_API_KEY) return { provider: 'openai', model: process.env.OPENAI_MODEL || 'gpt-4o-mini' };
  return { provider: 'rules', model: 'offline rule engine' };
}

const SYSTEM = `You are PathPilot, an intent-to-workflow planner for "Orbit Commerce", an e-commerce admin console.
Convert the user's goal into the SHORTEST valid sequence of application actions from the catalog.
Rules:
- Use ONLY actions from the catalog, with params matching their schema (respect enums exactly).
- A step may use output of an earlier step with a reference string "$s<N>.<path>", e.g. "$s1.topPaymentId" or "$s1.items.0.id". Paths are into that action's "returns" object.
- Do NOT add a "navigate" step if the next action already opens the page itself (all filter/compare/report actions do).
- For "why did payment X fail": open_payment then diagnose_payment. Only add retry/notify if the user asks to fix/resolve.
- For "investigate failed transactions": analyze_failures, then diagnose_payment on "$s1.topPaymentId".
- For "compare these products" with UI context selectedProducts, use those ids. If no products can be identified, ask for clarification.
- For paying / sending / transferring money to a person: send_payout with payee (the name as written) and amount as a number. Never invent people; the executor resolves and disambiguates names.
- For reports: generate_report; add export_report only if the user asks to export/download/share.
- Plan the steps even if the user's role may lack permission — the executor enforces permissions.
- If the goal is ambiguous or missing required info, set needs_clarification true with a short question and 2-4 options; each option has "label" and "command" (a complete rewritten command).
- If the request is impossible with the catalog, return zero steps and explain in "intent".
Return ONLY JSON: {"intent": string (one-line restatement), "confidence": number 0-1, "needs_clarification": boolean, "question": string, "options": [{"label": string, "command": string}], "steps": [{"id": "s1", "action": string, "params": object, "why": string}]}`;

async function callLLM(userText, context) {
  const info = llmInfo();
  const products = db.products.map((p) => `${p.id}=${p.name}`).join(', ');
  const user = `Catalog: ${JSON.stringify(catalogForLLM())}
Known products: ${products}
UI context: ${JSON.stringify(context)}
User goal: "${userText}"`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    let text;
    if (info.provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${info.model}:generateContent?key=${process.env.GEMINI_API_KEY}`;
      const res = await fetch(url, {
        method: 'POST', signal: ctrl.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
        }),
      });
      if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const j = await res.json();
      text = j.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
    } else {
      const base = info.provider === 'groq' ? 'https://api.groq.com/openai/v1' : (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1');
      const key = info.provider === 'groq' ? process.env.GROQ_API_KEY : process.env.OPENAI_API_KEY;
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model: info.model, temperature: 0.1, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] }),
      });
      if (!res.ok) throw new Error(`${info.provider} ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const j = await res.json();
      text = j.choices?.[0]?.message?.content || '';
    }
    const m = text.match(/\{[\s\S]*\}/);
    return JSON.parse(m ? m[0] : text);
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Validation: never trust the model blindly ----------
export function validatePlan(plan) {
  const errors = [];
  if (!plan || typeof plan !== 'object') return ['Plan is not an object'];
  if (plan.needs_clarification) return errors;
  if (!Array.isArray(plan.steps)) return ['steps must be an array'];
  plan.steps.forEach((s, i) => {
    s.id = s.id || `s${i + 1}`;
    const a = ACTIONS[s.action];
    if (!a) { errors.push(`Step ${s.id}: unknown action "${s.action}"`); return; }
    s.params = s.params || {};
    for (const [k, spec] of Object.entries(a.params)) {
      const v = s.params[k];
      if (spec.required && (v === undefined || v === null || v === '')) errors.push(`Step ${s.id}: missing param "${k}"`);
      if (v !== undefined && spec.enum && typeof v === 'string' && !v.startsWith('$s') && !spec.enum.includes(v)) {
        const fix = spec.enum.find((e) => e.toLowerCase() === String(v).toLowerCase().replace(/ /g, '_'));
        if (fix) s.params[k] = fix; else errors.push(`Step ${s.id}: "${k}" must be one of ${spec.enum.join('|')}`);
      }
    }
    for (const k of Object.keys(s.params)) if (!a.params[k]) delete s.params[k];
  });
  return errors;
}

export async function plan(userText, context) {
  const info = llmInfo();
  const started = Date.now();
  if (info.provider !== 'rules') {
    try {
      let p = await callLLM(userText, context);
      let errors = validatePlan(p);
      if (errors.length) {
        // one self-correction round
        p = await callLLM(`${userText}\n\nYour previous plan was invalid: ${errors.join('; ')}. Fix it.`, context);
        errors = validatePlan(p);
      }
      if (!errors.length) return { ...p, planner: `${info.provider} · ${info.model}`, ms: Date.now() - started };
      console.warn('LLM plan invalid, falling back:', errors);
    } catch (e) {
      console.warn('LLM planner failed, falling back to rules:', e.message);
    }
  }
  const p = rulePlan(userText, context);
  validatePlan(p);
  return { ...p, planner: info.provider === 'rules' ? 'Demo Mode · rule engine' : 'rule engine (LLM fallback)', ms: Date.now() - started };
}

// ---------- Deterministic rule engine (offline Demo Mode) ----------
function detectRange(t) {
  if (/today|aaj/.test(t)) return 'today';
  if (/last\s*month|previous\s*month|past\s*month/.test(t)) return 'last_month';
  if (/this\s*month/.test(t)) return 'this_month';
  if (/week|7\s*days/.test(t)) return 'last_7_days';
  if (/all\s*time|ever/.test(t)) return 'all';
  return null;
}

function parseAmountRule(v) {
  const m = String(v || '').toLowerCase().replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(k|thousand|lakh)?/);
  if (!m) return 0;
  return Math.round(parseFloat(m[1]) * ({ k: 1000, thousand: 1000, lakh: 100000 }[m[2]] || 1));
}

export function rulePlan(text, ctx = {}) {
  const t = text.toLowerCase();
  const payId = (text.match(/pay[\s-]?(\d{3,5})/i) || text.match(/payment\s*#?\s*(\d{3,5})/i) || [])[1];
  const range = detectRange(t);
  const steps = [];
  const S = (action, params, why) => steps.push({ id: `s${steps.length + 1}`, action, params, why });
  const done = (intent, confidence = 0.86) => ({ intent, confidence, needs_clarification: false, steps });
  const clarify = (question, options) => ({ intent: text, confidence: 0.4, needs_clarification: true, question, options, steps: [] });

  // payout: "pay 100 to vishnu", "send ₹2,500 to Diya for cashback"
  if (/\b(pay|send|transfer|give)\b/.test(t) && !/payment\s+pay-|\bpay-\d/.test(t) && /\d/.test(t)) {
    const amt = (text.match(/(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?\s*(?:k|thousand|lakh)?)/i) || [])[1];
    const who = (text.match(/\bto\s+([a-z][a-z .'-]*?)(?:\s+(?:for|as|because|with|note)\b|[,.!?]|$)/i) || [])[1];
    if (!who) return clarify('Who should receive the money?', db.customers.slice(0, 3).map((c) => ({ label: c.name, command: `Pay ${amt || 100} to ${c.name}` })));
    const note = (text.match(/\b(?:for|as)\s+(.+)$/i) || [])[1];
    S('send_payout', { payee: who.trim(), amount: parseAmountRule(amt), ...(note && { note: note.trim() }) }, 'Send money from the payout account');
    return done(`Pay ₹${parseAmountRule(amt)} to ${who.trim()}`, 0.9);
  }

  // refund
  if (/refund/.test(t)) {
    const id = payId ? `PAY-${payId}` : ctx.openPaymentId;
    if (!id) return clarify('Which payment should I refund?', db.payments.filter((p) => p.status === 'Succeeded').slice(-3).map((p) => ({ label: `${p.id} · ₹${p.amount}`, command: `Refund payment ${p.id}` })));
    S('open_payment', { paymentId: id }, 'Locate the payment');
    S('refund_payment', { paymentId: id, reason: 'Customer request' }, 'Issue the refund');
    if (/notify|tell|inform|message/.test(t)) S('notify_customer', { paymentId: id, template: 'refund_done' }, 'Let the customer know');
    return done(`Refund payment ${id}`);
  }

  // investigate failures (no specific id)
  if (/(investigate|analy[sz]e|why).*(fail|declin)/.test(t) && !payId && !/this payment/.test(t) || /failed (transactions|payments)/.test(t) && !payId) {
    S('analyze_failures', { range: range || 'today' }, 'Group failures and look for a spike');
    S('diagnose_payment', { paymentId: '$s1.topPaymentId' }, 'Deep-dive the most affected payment');
    if (/fix|resolve|retry/.test(t)) {
      S('retry_payment', { paymentId: '$s1.topPaymentId' }, 'Retry on a healthy route');
      S('notify_customer', { paymentId: '$s1.topPaymentId', template: 'payment_failed_apology' }, 'Tell the customer');
    }
    return done(`Investigate failed transactions ${range ? range.replace(/_/g, ' ') : 'today'}`);
  }

  // why did payment X fail
  if (/(why|reason|fail|declin|root cause|debug)/.test(t) && (payId || /this payment/.test(t))) {
    const id = payId ? `PAY-${payId}` : ctx.openPaymentId;
    if (!id) {
      const failedToday = db.payments.filter((p) => p.status === 'Failed').sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 3);
      return clarify('Which payment do you mean? Here are the latest failed ones:', failedToday.map((p) => ({ label: `${p.id} · ${p.gateway} · ${p.failureCode}`, command: `Find why payment ${p.id} failed` })));
    }
    S('open_payment', { paymentId: id }, 'Open the payment');
    S('diagnose_payment', { paymentId: id }, 'Trace the root cause');
    if (/fix|resolve|retry/.test(t)) {
      S('retry_payment', { paymentId: id }, 'Retry on a healthy route');
      S('notify_customer', { paymentId: id, template: 'payment_failed_apology' }, 'Tell the customer');
    }
    return done(`Find why payment ${id} failed${steps.length > 2 ? ' and fix it' : ''}`, 0.92);
  }

  // retry
  if (/retry/.test(t) && payId) {
    S('open_payment', { paymentId: `PAY-${payId}` }, 'Open the payment');
    S('retry_payment', { paymentId: `PAY-${payId}` }, 'Retry it');
    return done(`Retry payment PAY-${payId}`);
  }

  // compare
  if (/compar|vs\.?|versus/.test(t)) {
    const named = db.products.filter((p) => {
      const n = p.name.toLowerCase();
      const key = n.split(' ').filter((w) => !['earbuds', 'buds', 'speaker', 'watch', 'the'].includes(w));
      return t.includes(n) || key.some((k) => k.length > 3 && new RegExp(`\\b${k}\\b`).test(t)) && (key.length === 1 || key.every((k) => t.includes(k)) || t.includes(key.join(' ')));
    });
    let ids = named.map((p) => p.id);
    if (ids.length < 2 && /these|selected|those/.test(t) && (ctx.selectedProducts || []).length >= 2) ids = ctx.selectedProducts;
    if (ids.length < 2 && /best.?sell|top/.test(t)) ids = suggestionSets()[0].value.products;
    if (ids.length < 2) return clarify('Which products should I compare?', suggestionSets().map((s) => ({ label: s.label, command: `Compare ${s.value.products.map((id) => db.products.find((p) => p.id === id).name).join(', ')}` })));
    S('compare_products', { products: ids.slice(0, 4) }, 'Side-by-side comparison');
    return done(`Compare ${ids.length} products`, 0.9);
  }

  // report
  if (/report|summary|revenue|sales/.test(t)) {
    const type = /payment/.test(t) ? 'payments' : /product|inventory|stock/.test(t) ? 'products' : (/this report/.test(t) && ctx.reportForm?.type) || 'sales';
    const r = range || (/this report/.test(t) && ctx.reportForm?.range) || 'last_month';
    S('generate_report', { type, range: r }, 'Aggregate data and build charts');
    if (/export|download|csv|share|send/.test(t)) S('export_report', { type, range: r }, 'Produce a CSV file');
    return done(`Prepare ${type} report for ${r.replace(/_/g, ' ')}`, 0.9);
  }

  // show / filter payments
  if (/payment|transaction/.test(t)) {
    const status = /fail/.test(t) ? 'Failed' : /success|succeed/.test(t) ? 'Succeeded' : /refund/.test(t) ? 'Refunded' : undefined;
    const gw = ['payflux', 'zentra', 'cardnet'].find((g) => t.includes(g));
    S('search_payments', { ...(status && { status }), ...(range && { range }), ...(gw && { query: gw }) }, 'Filter payments');
    return done('Show matching payments', 0.8);
  }
  if (/order/.test(t)) {
    const status = /fail/.test(t) ? 'Payment failed' : /deliver/.test(t) ? 'Delivered' : /ship/.test(t) ? 'Shipped' : undefined;
    S('search_orders', { ...(status && { status }), ...(range && { range }) }, 'Filter orders');
    return done('Show matching orders', 0.8);
  }
  const cust = db.customers.find((c) => t.includes(c.name.toLowerCase()) || t.includes(c.name.split(' ')[0].toLowerCase()));
  if (cust) { S('open_customer', { customer: cust.id }, 'Open the customer profile'); return done(`Open ${cust.name}`); }
  if (/product|earbud|watch|speaker/.test(t)) {
    const cat = /earbud|audio|speaker/.test(t) ? 'Audio' : /watch|wear|band/.test(t) ? 'Wearables' : undefined;
    S('search_products', cat ? { category: cat } : {}, 'Show products'); return done('Show products', 0.75);
  }
  const page = ['dashboard', 'payments', 'orders', 'products', 'customers', 'reports'].find((p) => t.includes(p.slice(0, -1)));
  if (page) { S('navigate', { page }, 'Open page'); return done(`Open ${page}`); }

  return clarify("I'm not sure what you want to do. Try one of these:", [
    { label: 'Investigate today\'s failed transactions', command: 'Investigate today\'s failed transactions' },
    { label: 'Compare three earbuds', command: 'Compare Nebula Earbuds, Pulse Earbuds Pro and Echo Buds Lite' },
    { label: 'Prepare last month\'s sales report', command: 'Prepare the sales report using last month\'s data and export it' },
  ]);
}
