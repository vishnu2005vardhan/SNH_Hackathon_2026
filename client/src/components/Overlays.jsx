import { motion, AnimatePresence } from 'framer-motion';
import { ShieldAlert, Check, X, Bot } from 'lucide-react';
import { useStore } from '../lib/store.js';
import { approve } from '../lib/pilot.js';

// The glowing AI cursor that drives the real UI
export function GhostCursor() {
  const c = useStore((s) => s.cursor);
  return (
    <AnimatePresence>
      {c.visible && (
        <motion.div
          id="ghost-cursor"
          className="pointer-events-none fixed left-0 top-0 z-[60]"
          initial={{ opacity: 0, x: c.x, y: c.y }}
          animate={{ opacity: 1, x: c.x, y: c.y }}
          exit={{ opacity: 0 }}
          transition={{ type: 'spring', stiffness: 120, damping: 18, mass: 0.8 }}
        >
          <div className="relative -translate-x-1 -translate-y-1">
            <motion.span key={c.click} initial={{ scale: 0.2, opacity: 0.9 }} animate={{ scale: 2.6, opacity: 0 }} transition={{ duration: 0.6 }}
              className="absolute -left-4 -top-4 h-8 w-8 rounded-full border-2 border-pilot-cyan" />
            <svg width="30" height="30" viewBox="0 0 24 24" className="drop-shadow-[0_0_12px_rgba(34,211,238,.95)]">
              <defs><linearGradient id="cg" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#a78bfa" /><stop offset="1" stopColor="#22d3ee" /></linearGradient></defs>
              <path d="M3 2 L20 11 L12.5 12.8 L9 21 Z" fill="url(#cg)" stroke="white" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
            <div className="absolute left-7 top-6 flex items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-violet-600 to-cyan-500 px-2.5 py-1 text-[11px] font-semibold text-white shadow-cyan">
              <Bot className="h-3 w-3" /> {c.label}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// Dry-run preview: risky changes wait for a human
export function ApprovalModal() {
  const mission = useStore((s) => s.mission);
  const autopilot = useStore((s) => s.autopilot);
  const step = mission?.steps?.find((s) => s.status === 'awaiting');
  return (
    <AnimatePresence>
      {step && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 grid place-items-center bg-black/55 backdrop-blur-sm">
          <motion.div initial={{ scale: 0.92, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0 }}
            className="glass-strong ring-gradient w-[520px] rounded-3xl p-6">
            <div className="mb-1 flex items-center gap-2 text-amber-300">
              <ShieldAlert className="h-5 w-5" />
              <span className="text-xs font-bold uppercase tracking-[.2em]">Dry run · nothing has changed yet</span>
            </div>
            <h3 className="font-display text-2xl font-semibold">{step.preview?.title || step.title}</h3>
            <p className="mt-1 text-sm text-slate-400">This step changes real data, so PathPilot is showing exactly what will happen first.</p>
            <div className="mt-4 overflow-hidden rounded-xl border border-white/10">
              {(step.preview?.changes || []).map((c) => (
                <div key={c.label} className="grid grid-cols-[130px_1fr] border-b border-white/5 text-sm last:border-0">
                  <div className="bg-white/[.03] px-3 py-2.5 text-slate-400">{c.label}</div>
                  <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                    {c.from !== '—' && <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-300 line-through decoration-rose-400/60">{c.from}</span>}
                    {c.from !== '—' && <span className="text-slate-500">→</span>}
                    <span className="rounded bg-lime-400/15 px-1.5 py-0.5 text-lime-200">{c.to}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-5 flex items-center justify-between">
              <span className="text-xs text-slate-500">{autopilot ? 'Guided tour: auto-approving…' : 'Your decision is recorded in the Black Box'}</span>
              <div className="flex gap-2">
                <button onClick={() => approve(step.id, false)} className="btn-ghost"><X className="h-4 w-4" /> Reject</button>
                <button onClick={() => approve(step.id, true)} className="btn bg-lime-400 text-ink-950 hover:bg-lime-300"><Check className="h-4 w-4" /> Approve & run</button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  const tone = { success: 'border-lime-400/40 text-lime-100', error: 'border-rose-400/50 text-rose-100', warn: 'border-amber-400/50 text-amber-100', info: 'border-cyan-400/30 text-slate-100' };
  return (
    <div className="fixed bottom-5 left-1/2 z-[70] flex -translate-x-1/2 flex-col items-center gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div key={t.id} initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }}
            className={`glass-strong rounded-full border px-4 py-2 text-sm ${tone[t.tone]}`}>
            {t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
