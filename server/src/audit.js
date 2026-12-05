// Tamper-proof "Black Box": every action is hash-chained (like a tiny blockchain).
// Each entry also keeps a state snapshot so the app can be rewound to any step.
import crypto from 'crypto';
import { persistAudit } from './store.js';

const chain = [];
const snapshots = new Map(); // entry seq -> { db, ui }
const GENESIS = '0'.repeat(64);

function hashOf(e) {
  const body = JSON.stringify({ seq: e.seq, ts: e.ts, missionId: e.missionId, role: e.role, action: e.action, params: e.params, outcome: e.outcome, detail: e.detail, prevHash: e.prevHash });
  return crypto.createHash('sha256').update(body).digest('hex');
}

export function appendAudit({ missionId, role, action, params = {}, outcome, detail = '', snapshot = null, ui = null }) {
  const prev = chain[chain.length - 1];
  const e = {
    seq: chain.length + 1,
    ts: new Date().toISOString(),
    missionId, role, action, params, outcome, detail,
    prevHash: prev ? prev.hash : GENESIS,
  };
  e.hash = hashOf(e);
  chain.push(e);
  if (snapshot) snapshots.set(e.seq, { db: snapshot, ui });
  persistAudit(e);
  return { ...e, rewindable: !!snapshot };
}

export function listAudit() {
  return chain.map((e) => ({ ...e, rewindable: snapshots.has(e.seq) }));
}

export function verifyChain() {
  let prevHash = GENESIS;
  for (const e of chain) {
    if (e.prevHash !== prevHash || hashOf(e) !== e.hash) {
      return { ok: false, brokenAt: e.seq, checked: chain.length };
    }
    prevHash = e.hash;
  }
  return { ok: true, checked: chain.length, head: prevHash };
}

// Demo helper: secretly edit an entry so judges can watch verification catch it
export function tamper(seq) {
  const e = chain.find((x) => x.seq === seq) || chain[chain.length - 1];
  if (!e) return null;
  e._original = e._original ?? e.detail;
  e.detail = e.detail === e._original ? e.detail + ' (edited by attacker)' : e._original;
  return e.seq;
}

export function getSnapshot(seq) {
  return snapshots.get(seq);
}

export function clearAudit() {
  chain.length = 0;
  snapshots.clear();
}
