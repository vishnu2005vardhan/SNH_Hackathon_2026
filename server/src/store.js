// Data store: MongoDB is the system of record (when MONGO_URI is set).
// A hot in-memory copy makes every action fast and lets us snapshot state for Time-Travel Undo.
import mongoose from 'mongoose';
import { buildSeed } from './seed.js';

const COLLECTIONS = ['products', 'customers', 'orders', 'payments', 'incidents', 'notifications', 'refunds', 'treasury', 'payouts'];
const models = {};
let mongoReady = false;

function modelFor(name) {
  if (!models[name]) {
    const schema = new mongoose.Schema({ id: { type: String, index: true } }, { strict: false, versionKey: false });
    models[name] = mongoose.model(name, schema, `orbit_${name}`);
  }
  return models[name];
}

export const db = {};
export const meta = { skills: [], mode: 'memory' };

export async function initStore() {
  const uri = process.env.MONGO_URI;
  if (uri) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 6000 });
      mongoReady = true;
      meta.mode = 'mongodb';
      const count = await modelFor('payments').countDocuments();
      if (!count) await resetStore();
      else {
        for (const c of COLLECTIONS) db[c] = (await modelFor(c).find({}, { _id: 0 }).lean()) || [];
        const SkillModel = modelFor('skills');
        meta.skills = await SkillModel.find({}, { _id: 0 }).lean();
        // keep the demo story fresh: if data is older than 12h, re-seed relative to now
        const newest = Math.max(...db.payments.map((p) => +new Date(p.createdAt)));
        if (Date.now() - newest > 12 * 3600000) await resetStore();
      }
      console.log('🗄️  MongoDB connected');
      return;
    } catch (e) {
      console.warn('⚠️  MongoDB unavailable, using in-memory store:', e.message);
    }
  }
  await resetStore();
}

export async function resetStore() {
  const seed = buildSeed(new Date());
  for (const c of COLLECTIONS) db[c] = seed[c];
  if (mongoReady) {
    for (const c of COLLECTIONS) {
      await modelFor(c).deleteMany({});
      if (db[c].length) await modelFor(c).insertMany(db[c]);
    }
  }
}

// Write-through persistence for a single document
export function persist(collection, doc) {
  if (!mongoReady) return;
  modelFor(collection).replaceOne({ id: doc.id }, doc, { upsert: true }).catch((e) => console.warn('persist', e.message));
}

export function persistSkill(skill) {
  if (!mongoReady) return;
  modelFor('skills').replaceOne({ id: skill.id }, skill, { upsert: true }).catch(() => {});
}

export function persistAudit(entry) {
  if (!mongoReady) return;
  modelFor('audit').create(entry).catch(() => {});
}

// ---- Time travel ----
export function snapshot() {
  return JSON.parse(JSON.stringify(Object.fromEntries(COLLECTIONS.map((c) => [c, db[c]]))));
}

export async function restore(snap) {
  for (const c of COLLECTIONS) db[c] = JSON.parse(JSON.stringify(snap[c]));
  if (mongoReady) {
    for (const c of ['payments', 'orders', 'notifications', 'refunds', 'treasury', 'payouts']) {
      await modelFor(c).deleteMany({});
      if (db[c].length) await modelFor(c).insertMany(db[c]);
    }
  }
}
