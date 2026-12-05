import { motion } from 'framer-motion';
import { Play, MousePointer2, Workflow, ShieldCheck, Fingerprint, Rewind, Gauge, ScanLine, Volume2 } from 'lucide-react';
import CommandBar from './CommandBar.jsx';
import { useStore } from '../lib/store.js';
import { playTour } from '../lib/pilot.js';
import { sfx } from '../lib/sfx.js';
import { AIOrb, Scramble, warpJump } from './FX.jsx';

const FEATURES = [
  { icon: ScanLine, label: 'Intent X-Ray' },
  { icon: MousePointer2, label: 'Ghost-cursor autopilot' },
  { icon: Workflow, label: 'Live mission map' },
  { icon: ShieldCheck, label: 'Role-aware permissions' },
  { icon: Fingerprint, label: 'Tamper-proof black box' },
  { icon: Rewind, label: 'Time-travel undo' },
  { icon: Gauge, label: 'Click-saved meter' },
  { icon: Volume2, label: 'It talks back' },
];

export default function Hero() {
  const set = useStore((s) => s.set);
  const go = async (fn) => { sfx.unlock(); sfx.whoosh(); await warpJump(); fn(); };
  return (
    <motion.div
      initial={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.08, filter: 'blur(10px)' }} transition={{ duration: 0.6 }}
      className="fixed inset-0 z-40 flex flex-col items-center justify-center overflow-hidden px-6"
      style={{ background: 'radial-gradient(ellipse at center, rgba(10,12,29,.78), rgba(5,6,15,.95) 70%)' }}
    >
      {/* rotating holographic rings */}
      <div className="pointer-events-none absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2">
        {[620, 820, 1040].map((s, i) => (
          <motion.div key={s} animate={{ rotate: i % 2 ? -360 : 360 }} transition={{ duration: 60 + i * 30, repeat: Infinity, ease: 'linear' }}
            className="absolute left-1/2 top-1/2 rounded-full border border-dashed"
            style={{ width: s, height: s, marginLeft: -s / 2, marginTop: -s / 2, borderColor: ['rgba(139,92,246,.18)', 'rgba(34,211,238,.14)', 'rgba(163,230,53,.08)'][i] }} />
        ))}
      </div>

      <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', duration: 1.2 }} className="-my-8">
        <AIOrb size={200} />
      </motion.div>

      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="mb-5 flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 font-mono text-[11px] tracking-wide text-slate-300 backdrop-blur">
        <span className="h-2 w-2 animate-pulse rounded-full bg-lime-400" /> SNH'26 · WebIntentOS · intent-native web navigation
      </motion.div>

      <h1 className="text-center font-display text-6xl font-bold leading-[1.02] tracking-tight md:text-8xl">
        <Scramble text="Say it." /><br />
        <span className="text-gradient"><Scramble text="Watch it happen." delay={350} /></span>
      </h1>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}
        className="mb-7 mt-4 max-w-2xl text-center text-lg text-slate-400">
        No menus. No clicks. Tell <b className="text-slate-100">PathPilot</b> your goal, then watch it read your intent, plan the shortest path,
        check your permissions and <span className="text-cyan-300">drive the real app in front of you</span>, proving every step.
      </motion.p>

      <CommandBar big />

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1 }} className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <button onClick={() => go(() => playTour())} className="btn-primary group relative !rounded-full !px-6 !py-3 text-base">
          <Play className="relative h-4 w-4" /> <span className="relative">Launch the guided mission</span>
        </button>
        <button onClick={() => go(() => set({ hero: false }))} className="btn-ghost !rounded-full !px-5 !py-3">Enter the cockpit</button>
      </motion.div>

      <div className="mt-8 flex max-w-4xl flex-wrap justify-center gap-x-6 gap-y-3">
        {FEATURES.map((f, i) => (
          <motion.div key={f.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2 + i * 0.07 }}
            className="flex items-center gap-2 text-sm text-slate-400">
            <f.icon className="h-4 w-4 text-pilot-cyan" /> {f.label}
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
