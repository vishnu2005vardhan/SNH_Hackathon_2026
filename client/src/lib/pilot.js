// Connects socket events to the store, performs the Ghost Cursor choreography that drives
// the real application UI, and fires the cinematic effects (sound, bursts, voice, telemetry).
import { socket, useStore, uiSnapshot, api } from './store.js';
import { sfx, speak } from './sfx.js';
import { burst, burstAt, COLORS } from '../components/FX.jsx';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const S = () => useStore.getState();
const log = (t, tone) => S().log(t, tone);

function updateMission(fn) {
  const m = S().mission;
  if (!m) return;
  useStore.setState({ mission: fn(m) });
}

async function waitForEl(target, timeout = 2500) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const el = document.querySelector(`[data-pilot="${target}"]`);
    if (el) return el;
    await sleep(60);
  }
  return null;
}

function replaceDeep(obj, find, repl) {
  if (obj === find) return repl;
  if (Array.isArray(obj)) return obj.map((v) => replaceDeep(v, find, repl));
  if (obj && typeof obj === 'object') return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, replaceDeep(v, find, repl)]));
  return obj;
}

let queue = Promise.resolve();

async function perform({ missionId, stepId, ui }) {
  const st = S();
  for (const step of ui.steps) {
    if (step.target) {
      const el = await waitForEl(step.target);
      if (el) {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
        await sleep(120);
        const r = el.getBoundingClientRect();
        const x = r.left + Math.min(r.width / 2, 60), y = r.top + r.height / 2;
        useStore.setState((s) => ({ cursor: { ...s.cursor, x, y, visible: true, label: ui.label } }));
        await sleep(560);
        el.classList.add('pilot-focus');
        setTimeout(() => el.classList.remove('pilot-focus'), 900);
        useStore.setState((s) => ({ cursor: { ...s.cursor, click: s.cursor.click + 1 } }));
        sfx.click();
        burst(x, y, COLORS.cyan, 14, 3);
        log(`ui › click [${step.target}]`, 'ui');
        await sleep(180);
      }
    }
    if (step.type) {
      for (let i = 1; i <= step.type.length; i++) {
        st.setUI(replaceDeep(step.patch, step.type, step.type.slice(0, i)));
        sfx.type();
        await sleep(45);
      }
      log(`ui › type "${step.type}"`, 'ui');
    }
    if (step.patch) {
      const { refreshData, toast, download, ...rest } = step.patch;
      if (Object.keys(rest).length) S().setUI(rest);
      if (refreshData) await S().loadData();
      if (toast) S().toast(toast, 'success');
      if (download) {
        const a = document.createElement('a');
        a.href = download.url; a.download = download.filename; document.body.appendChild(a); a.click(); a.remove();
        S().toast(`⬇️ ${download.filename} downloaded`, 'success');
        log(`file › ${download.filename} (${download.rows} rows)`, 'ok');
      }
    }
    await sleep(260);
  }
  await sleep(350);
  const state = uiSnapshot();
  socket.emit('ui:ack', { missionId, stepId, uiState: state });
  log(`ui › state reported (page=${state.page})`, 'ui');
}

const STATUS_LOG = {
  checking: ['permission check…', 'info'],
  awaiting: ['dry-run ready: waiting for human approval', 'warn'],
  running: ['executing', 'ai'],
  healing: ['self-healing', 'ai'],
  blocked: ['BLOCKED by role policy', 'bad'],
  failed: ['FAILED', 'bad'],
  rejected: ['rejected by human', 'warn'],
  skipped: ['skipped (dependency blocked)', 'warn'],
};

export function connectPilot() {
  socket.on('connect', () => { api.get('/api/health').then((h) => useStore.setState({ health: h })); log('link › connected to PathPilot core', 'ok'); });

  socket.on('mission:planning', ({ missionId, text }) => {
    useStore.setState((s) => ({ mission: { ...(s.mission || {}), id: missionId, text, status: 'planning', steps: [], clarify: null, done: null } }));
    log(`intent › "${text}"`, 'ai');
  });

  socket.on('mission:plan', (p) => {
    updateMission((m) => ({ ...m, id: p.missionId, intent: p.intent, confidence: p.confidence, planner: p.planner, plannerMs: p.plannerMs, steps: p.steps, status: 'running', role: p.role }));
    sfx.plan();
    log(`plan › ${p.steps.length} steps via ${p.planner} · ${p.steps.map((s) => s.action).join(' → ')}`, 'ai');
  });

  socket.on('step:update', ({ missionId, step }) => {
    const prev = S().mission?.steps?.find((s) => s.id === step.id);
    updateMission((m) => (m.id !== missionId ? m : { ...m, steps: m.steps.map((s) => (s.id === step.id ? { ...s, ...step } : s)) }));
    if (prev?.status !== step.status) {
      const L = STATUS_LOG[step.status];
      if (L) log(`${step.id} › ${step.action} · ${L[0]}${step.note ? ` · ${step.note}` : ''}`, L[1]);
      const nodeSel = `.react-flow__node[data-id="${step.id}"]`;
      if (step.status === 'healing') { sfx.heal(); setTimeout(() => burstAt(nodeSel, COLORS.violet, 30), 60); }
      if (step.status === 'blocked' || step.status === 'failed') { sfx.blocked(); setTimeout(() => burstAt(nodeSel, COLORS.rose, 30), 60); }
      if (step.status === 'awaiting') sfx.alert();
      if (step.status === 'done' || step.status === 'warn') {
        sfx.verify();
        setTimeout(() => burstAt(nodeSel, COLORS.lime, 18), 60);
        log(`${step.id} › verified ✓ ${(step.checks || []).map((c) => c.label).join(' · ')}`, 'ok');
      }
    }
    if (step.status === 'awaiting' && S().autopilot) {
      setTimeout(() => { sfx.approve(); socket.emit('mission:approve', { missionId, stepId: step.id, approved: true }); }, 2200);
    }
  });

  socket.on('mission:clarify', (c) => {
    updateMission((m) => ({ ...m, id: c.missionId, status: c.scope === 'intent' ? 'clarify' : m.status, clarify: c }));
    sfx.alert();
    log(`clarify › ${c.question}`, 'warn');
    if (S().autopilot && c.scope === 'step' && c.options?.length) {
      setTimeout(() => answerClarify(c.options[0]), 2600);
    }
  });

  socket.on('ui:perform', (p) => {
    queue = queue.then(() => perform(p)).catch(console.error);
  });

  socket.on('mission:done', (d) => {
    setTimeout(() => {
      updateMission((m) => ({ ...m, status: d.status, done: d }));
      useStore.setState((s) => ({ cursor: { ...s.cursor, visible: false }, missionLog: [{ text: s.mission?.text, status: d.status, at: Date.now() }, ...s.missionLog].slice(0, 8) }));
      log(`mission › ${d.status.toUpperCase()} · ${d.metrics.manualClicks} clicks saved · ${d.metrics.pilotSeconds}s`, d.status === 'success' ? 'ok' : 'warn');
      setTimeout(() => {
        if (d.status === 'success') { sfx.success(); burstAt('[data-fx="meter"]', COLORS.lime, 70); burstAt('[data-fx="meter"]', COLORS.cyan, 40); }
        else { sfx.blocked(); burstAt('[data-fx="meter"]', COLORS.amber, 40); }
        const speech = d.status === 'success' ? `Mission complete. ${d.summary}` : `Partially complete. ${d.blocked?.length ? 'Some steps need higher permissions.' : ''} ${d.summary}`;
        speak(speech);
      }, 350);
    }, 300);
  });

  socket.on('mission:error', (e) => { S().toast(`Mission error: ${e.error}`, 'error'); log(`error › ${e.error}`, 'bad'); });
  socket.on('data:changed', () => S().loadData());
  socket.on('audit:changed', () => S().loadAudit());
}

export const approve = (stepId, approved) => {
  const m = S().mission;
  approved ? sfx.approve() : sfx.blocked();
  socket.emit('mission:approve', { missionId: m.id, stepId, approved });
};

export const answerClarify = (opt) => {
  const m = S().mission;
  const c = m.clarify;
  sfx.click();
  updateMission((x) => ({ ...x, clarify: null }));
  if (c.scope === 'intent') S().startMission(opt.value.command);
  else socket.emit('mission:clarify', { missionId: m.id, stepId: c.stepId, value: opt.value, label: opt.label });
};

export const TOUR = [
  "Investigate today's failed transactions",
  'Find why payment PAY-1402 failed and fix it',
  'Compare Nebula Earbuds, Pulse Earbuds Pro and Echo Buds Lite',
  'Pay ₹100 to Vishnu',
  "Prepare the sales report using last month's data and export it",
];

export async function playTour() {
  sfx.unlock();
  useStore.setState({ autopilot: true });
  for (const cmd of TOUR) {
    S().startMission(cmd);
    const t0 = Date.now();
    await sleep(800);
    while (Date.now() - t0 < 90000) {
      const m = S().mission;
      if (m?.done || m?.status === 'clarify') break;
      await sleep(300);
    }
    await sleep(4200);
  }
  useStore.setState({ autopilot: false });
}
