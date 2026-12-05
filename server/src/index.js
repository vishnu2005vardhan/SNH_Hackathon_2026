import 'dotenv/config';
import express from 'express';
import http from 'http';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
import { initStore, resetStore, db, meta, restore, persistSkill } from './store.js';
import { ACTIONS, ROLES, chaos, getExport } from './actions.js';
import { listAudit, verifyChain, tamper, getSnapshot, appendAudit, clearAudit } from './audit.js';
import { startMission, deliver } from './executor.js';
import { llmInfo } from './planner.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors());
app.use(express.json());
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.get('/api/health', (req, res) => res.json({ ok: true, llm: llmInfo(), store: meta.mode, chaos: chaos.enabled }));
app.get('/api/data', (req, res) => res.json({ products: db.products, customers: db.customers, orders: db.orders, payments: db.payments, incidents: db.incidents, notifications: db.notifications, treasury: db.treasury, payouts: db.payouts }));
app.get('/api/catalog', (req, res) => res.json({
  roles: ROLES,
  actions: Object.entries(ACTIONS).map(([name, a]) => ({ name, title: a.title, roles: a.roles, risk: a.risk })),
}));
app.get('/api/exports/:id', (req, res) => {
  const f = getExport(req.params.id);
  if (!f) return res.status(404).send('Export expired');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${f.filename}"`);
  res.send(f.csv);
});

// Black Box
app.get('/api/audit', (req, res) => res.json(listAudit()));
app.get('/api/audit/verify', (req, res) => res.json(verifyChain()));
app.post('/api/audit/tamper', (req, res) => { const seq = tamper(req.body?.seq); io.emit('audit:changed'); res.json({ seq }); });
app.post('/api/audit/rewind', async (req, res) => {
  const seq = Number(req.body?.seq);
  const snap = getSnapshot(seq);
  if (!snap) return res.status(400).json({ error: 'No snapshot for that entry' });
  await restore(snap.db);
  appendAudit({ missionId: 'time-travel', role: req.body?.role || 'admin', action: 'rewind', params: { toBeforeSeq: seq }, outcome: 'success', detail: `State rewound to just before entry #${seq}` });
  io.emit('data:changed'); io.emit('audit:changed');
  res.json({ ok: true });
});

app.post('/api/reset', async (req, res) => {
  await resetStore(); clearAudit(); chaos.tripped.clear();
  io.emit('data:changed'); io.emit('audit:changed');
  res.json({ ok: true });
});
app.post('/api/chaos', (req, res) => { chaos.enabled = !!req.body?.enabled; chaos.tripped.clear(); res.json({ chaos: chaos.enabled }); });

// Skills (saved workflows)
app.get('/api/skills', (req, res) => res.json(meta.skills));
app.post('/api/skills', (req, res) => {
  const { name, plan, text } = req.body || {};
  if (!name || !plan?.steps?.length) return res.status(400).json({ error: 'name and plan required' });
  const skill = { id: `SK-${Date.now().toString(36)}`, name, text, plan, createdAt: new Date().toISOString() };
  meta.skills.push(skill); persistSkill(skill);
  res.json(skill);
});

// Serve built client (single deploy)
const dist = path.join(__dirname, '../../client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api|\/socket\.io).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

io.on('connection', (socket) => {
  socket.on('mission:start', (p) => startMission(io, socket, p).catch((e) => socket.emit('mission:error', { error: e.message })));
  socket.on('skill:run', ({ skillId, role, context }) => {
    const sk = meta.skills.find((s) => s.id === skillId);
    if (!sk) return socket.emit('mission:error', { error: 'Skill not found' });
    startMission(io, socket, { text: sk.text, role, context, presetPlan: { ...sk.plan, planner: `Skill · ${sk.name}`, ms: 0 }, skillName: sk.name })
      .catch((e) => socket.emit('mission:error', { error: e.message }));
  });
  socket.on('mission:approve', ({ missionId, stepId, approved }) => deliver(missionId, `approve:${stepId}`, { approved }));
  socket.on('mission:clarify', ({ missionId, stepId, value, label }) => deliver(missionId, `clarify:${stepId}`, { value, label }));
  socket.on('ui:ack', ({ missionId, stepId, uiState }) => deliver(missionId, `ack:${stepId}`, uiState));
});

const PORT = process.env.PORT || 4000;
await initStore();
server.listen(PORT, () => {
  const l = llmInfo();
  console.log(`🚀 PathPilot server on http://localhost:${PORT}  ·  planner: ${l.provider} (${l.model})  ·  store: ${meta.mode}`);
});
