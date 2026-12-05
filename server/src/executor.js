// MISSION EXECUTOR — runs a validated plan step by step:
// permission gate → dry-run approval (risky) → run (with self-healing) → drive UI (Ghost Cursor)
// → verify DB + UI state → hash-chained audit entry with a snapshot for Time-Travel.
import { ACTIONS, ROLES } from './actions.js';
import { plan as makePlan } from './planner.js';
import { appendAudit } from './audit.js';
import { snapshot } from './store.js';

const missions = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let counter = 0;

function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

function resolveRefs(value, results) {
  if (typeof value === 'string' && value.startsWith('$s')) {
    const [head, ...rest] = value.slice(1).split('.');
    const r = results[head];
    if (r === undefined) throw Object.assign(new Error(`Reference ${value} points to a step that has no result`), { code: 'BAD_REF', dependency: head });
    return rest.length ? getPath(r, rest.join('.')) : r;
  }
  if (Array.isArray(value)) return value.map((v) => resolveRefs(v, results));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveRefs(v, results)]));
  return value;
}

function dependsOn(step) {
  return [...JSON.stringify(step.params || {}).matchAll(/\$(s\d+)/g)].map((m) => m[1]);
}

export function getMission(id) { return missions.get(id); }

export async function startMission(io, socket, { text, role = 'admin', context = {}, presetPlan = null, skillName = null }) {
  const id = `M-${Date.now().toString(36).toUpperCase()}${++counter}`;
  const m = { id, text, role, context, socketId: socket.id, steps: [], status: 'planning', waiters: {}, startedAt: Date.now(), heals: 0 };
  missions.set(id, m);
  const emit = (ev, payload) => socket.emit(ev, { missionId: id, ...payload });
  emit('mission:planning', { text, role });

  let p = presetPlan;
  if (!p) {
    p = await makePlan(text, { ...context, role });
  }
  m.plan = p;

  if (p.needs_clarification) {
    m.status = 'clarify';
    appendAudit({ missionId: id, role, action: 'clarify_intent', params: { text }, outcome: 'question', detail: p.question });
    emit('mission:clarify', { scope: 'intent', question: p.question, options: (p.options || []).map((o) => ({ label: o.label, value: { command: o.command } })) });
    io.emit('audit:changed');
    return;
  }

  m.steps = (p.steps || []).map((s) => ({ ...s, title: ACTIONS[s.action]?.title || s.action, risk: ACTIONS[s.action]?.risk, status: 'pending', checks: [], heals: [] }));
  m.status = 'running';
  emit('mission:plan', {
    intent: p.intent, confidence: p.confidence, planner: skillName ? `Skill · ${skillName}` : p.planner, plannerMs: p.ms,
    steps: m.steps, role,
  });
  appendAudit({ missionId: id, role, action: 'plan', params: { text }, outcome: 'planned', detail: `${m.steps.length} steps via ${p.planner || 'skill'}: ${m.steps.map((s) => s.action).join(' → ')}` });
  io.emit('audit:changed');
  await sleep(2300); // let the Intent X-Ray play

  const results = {};
  const failedIds = new Set();
  let manual = { clicks: 0, seconds: 0 };
  const summaries = [];
  let lastSummary = '';

  for (const step of m.steps) {
    const update = (patch) => { Object.assign(step, patch); emit('step:update', { step }); };
    const action = ACTIONS[step.action];

    // Skip steps whose inputs came from a blocked/failed step
    const deps = dependsOn(step).filter((d) => failedIds.has(d));
    if (deps.length) {
      update({ status: 'skipped', note: `Skipped — depends on ${deps.join(', ')}` });
      failedIds.add(step.id);
      continue;
    }

    // 1) Permission gate
    update({ status: 'checking' });
    await sleep(250);
    if (!action.roles.includes(role)) {
      update({ status: 'blocked', note: `${ROLES[role].label} cannot "${step.title}". Allowed: ${action.roles.map((r) => ROLES[r].label).join(', ')}` });
      appendAudit({ missionId: id, role, action: step.action, params: step.params, outcome: 'blocked', detail: `Permission denied for role ${role}` });
      io.emit('audit:changed');
      failedIds.add(step.id);
      continue;
    }

    let params;
    try { params = resolveRefs(step.params, results); } catch (e) {
      update({ status: 'failed', note: e.message }); failedIds.add(step.id); continue;
    }
    step.resolvedParams = params;

    // 2a) Pre-flight: resolve names, limits and balances BEFORE asking for approval,
    //     so the dry-run always shows the exact, final change.
    if (action.preflight) {
      let ok = false, cancelled = false, tries = 0;
      while (!ok && tries < 4) {
        tries++;
        try { action.preflight(params, { role }); ok = true; } catch (err) {
          const rec = action.recover?.(err, params, context);
          if (rec?.type === 'heal') {
            step.heals.push({ kind: 'auto-fix', note: rec.note }); m.heals++;
            params = { ...params, ...rec.params }; step.resolvedParams = params;
            update({ status: 'healing' });
            appendAudit({ missionId: id, role, action: step.action, params, outcome: 'self-heal', detail: rec.note });
            io.emit('audit:changed');
            await sleep(700);
            continue;
          }
          if (rec?.type === 'clarify') {
            update({ status: 'clarify', note: rec.question });
            emit('mission:clarify', { scope: 'step', stepId: step.id, question: rec.question, options: rec.options });
            const ans = await waitFor(m, `clarify:${step.id}`, 180000);
            if (!ans?.value || ans.value.__cancel) { cancelled = true; break; }
            params = { ...params, ...ans.value }; step.resolvedParams = params;
            step.heals.push({ kind: 'clarified', note: `You chose: ${ans.label || JSON.stringify(ans.value)}` });
            appendAudit({ missionId: id, role, action: step.action, params, outcome: 'clarified', detail: `${rec.question} → ${ans.label}` });
            io.emit('audit:changed');
            update({ status: 'checking', note: '' });
            continue;
          }
          update({ status: 'failed', note: err.message });
          appendAudit({ missionId: id, role, action: step.action, params, outcome: 'failed', detail: err.message });
          io.emit('audit:changed');
          break;
        }
      }
      if (!ok) {
        if (cancelled) {
          update({ status: 'rejected', note: 'Cancelled by you, nothing was changed' });
          appendAudit({ missionId: id, role, action: step.action, params, outcome: 'rejected', detail: 'Cancelled during pre-flight' });
          io.emit('audit:changed');
        }
        failedIds.add(step.id);
        continue;
      }
    }

    // 2b) Dry-run approval for risky actions
    if (action.risk === 'risky') {
      let preview;
      try { preview = action.preview(params); } catch (e) { preview = { title: step.title, changes: [], error: e.message }; }
      update({ status: 'awaiting', preview });
      const answer = await waitFor(m, `approve:${step.id}`, 120000);
      if (!answer?.approved) {
        update({ status: 'rejected', note: 'You rejected this change — nothing was modified' });
        appendAudit({ missionId: id, role, action: step.action, params, outcome: 'rejected', detail: 'User rejected dry-run' });
        io.emit('audit:changed');
        failedIds.add(step.id);
        continue;
      }
    }

    // 3) Run with self-healing
    update({ status: 'running' });
    const before = action.mutates ? snapshot() : null;
    let result, attempt = 0;
    while (true) {
      attempt++;
      try {
        result = await action.run(params, { tz: context.tz ?? -330, role });
        break;
      } catch (err) {
        if (err.transient && attempt <= 2) {
          const heal = { kind: 'retry', note: `${err.message} → retrying with backoff (${attempt})` };
          step.heals.push(heal); m.heals++;
          update({ status: 'healing' });
          appendAudit({ missionId: id, role, action: step.action, params, outcome: 'self-heal', detail: heal.note });
          io.emit('audit:changed');
          await sleep(900 * attempt);
          continue;
        }
        const rec = action.recover?.(err, params, context);
        if (rec?.type === 'heal' && attempt <= 2) {
          const heal = { kind: 'auto-fix', note: rec.note };
          step.heals.push(heal); m.heals++;
          params = { ...params, ...rec.params };
          step.resolvedParams = params;
          // propagate the fix to later steps that used the same literal value
          for (const s of m.steps) for (const [k, v] of Object.entries(rec.params)) if (s !== step && s.status === 'pending' && s.params[k] === err.wanted) s.params[k] = v;
          update({ status: 'healing' });
          appendAudit({ missionId: id, role, action: step.action, params, outcome: 'self-heal', detail: rec.note });
          io.emit('audit:changed');
          await sleep(900);
          continue;
        }
        if (rec?.type === 'clarify') {
          update({ status: 'clarify', note: rec.question });
          emit('mission:clarify', { scope: 'step', stepId: step.id, question: rec.question, options: rec.options });
          const ans = await waitFor(m, `clarify:${step.id}`, 180000);
          if (ans?.value?.__cancel) {
            update({ status: 'rejected', note: 'Cancelled by you, nothing was changed' });
            appendAudit({ missionId: id, role, action: step.action, params, outcome: 'rejected', detail: `Cancelled after: ${err.message}` });
            io.emit('audit:changed');
            failedIds.add(step.id);
            result = null;
            break;
          }
          if (ans?.value) {
            const old = { ...params };
            params = { ...params, ...ans.value };
            step.resolvedParams = params;
            for (const s of m.steps) for (const [k, v] of Object.entries(ans.value)) if (s !== step && s.status === 'pending' && JSON.stringify(s.params[k]) === JSON.stringify(old[k])) s.params[k] = v;
            step.heals.push({ kind: 'clarified', note: `You chose: ${ans.label || JSON.stringify(ans.value)}` });
            update({ status: 'running', note: '' });
            attempt = 0;
            continue;
          }
        }
        update({ status: 'failed', note: err.message });
        appendAudit({ missionId: id, role, action: step.action, params, outcome: 'failed', detail: err.message });
        io.emit('audit:changed');
        failedIds.add(step.id);
        result = null;
        break;
      }
    }
    if (!result) continue;
    results[step.id] = result.data;

    // 4) Drive the real UI (Ghost Cursor) and wait for the UI to report its state
    let ui = null;
    try { ui = action.ui(params, result, { tz: context.tz ?? -330 }); } catch (e) { ui = null; }
    let uiState = null;
    if (ui) {
      update({ status: 'driving', uiLabel: ui.label });
      emit('ui:perform', { stepId: step.id, ui });
      uiState = await waitFor(m, `ack:${step.id}`, 15000 + ui.steps.length * 1500);
    }

    // 5) Verify
    const checks = action.verify(params, result, uiState) || [];
    const allOk = checks.every((c) => c.ok);
    manual.clicks += action.manual.clicks; manual.seconds += action.manual.seconds;
    if (result.summary && !action.quiet) summaries.push(result.summary);
    if (result.summary) lastSummary = result.summary;
    const entry = appendAudit({ missionId: id, role, action: step.action, params, outcome: allOk ? 'success' : 'success-unverified', detail: result.summary || 'done', snapshot: before, ui: m.context });
    io.emit('audit:changed');
    if (action.mutates) io.emit('data:changed');
    update({ status: allOk ? 'done' : 'warn', checks, summary: result.summary, auditSeq: entry.seq, data: result.data });
    await sleep(250);
  }

  const doneSteps = m.steps.filter((s) => s.status === 'done' || s.status === 'warn').length;
  m.status = doneSteps === m.steps.length ? 'success' : doneSteps ? 'partial' : 'failed';
  const elapsed = (Date.now() - m.startedAt) / 1000;
  const blocked = m.steps.filter((s) => s.status === 'blocked');
  emit('mission:done', {
    status: m.status, summary: summaries.join('  →  ') || lastSummary || (blocked.length ? 'Some steps need higher permissions.' : 'Done'),
    blocked: blocked.map((s) => ({ id: s.id, title: s.title, note: s.note })),
    metrics: { manualClicks: manual.clicks, manualSeconds: manual.seconds, pilotSeconds: +elapsed.toFixed(1), sentences: 1, steps: m.steps.length, heals: m.heals },
    plan: { intent: m.plan.intent, steps: m.steps.map((s) => ({ id: s.id, action: s.action, params: s.params, why: s.why })) },
  });
  appendAudit({ missionId: id, role, action: 'mission_end', params: {}, outcome: m.status, detail: `${doneSteps}/${m.steps.length} steps · ${elapsed.toFixed(1)}s` });
  io.emit('audit:changed');
}

function waitFor(m, key, timeout) {
  return new Promise((resolve) => {
    const t = setTimeout(() => { delete m.waiters[key]; resolve(null); }, timeout);
    m.waiters[key] = (v) => { clearTimeout(t); delete m.waiters[key]; resolve(v); };
  });
}

export function deliver(missionId, key, value) {
  const m = missions.get(missionId);
  if (m?.waiters[key]) { m.waiters[key](value); return true; }
  return false;
}
