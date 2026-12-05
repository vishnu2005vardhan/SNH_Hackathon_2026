// INTENT X-RAY: shows the AI "reading" the sentence: every word is scanned,
// tagged (ACTION / ENTITY / TIME / OBJECT / DOMAIN) and compiled into workflow steps.
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ScanLine, ArrowDown } from 'lucide-react';
import { useStore } from '../lib/store.js';
import { sfx } from '../lib/sfx.js';

const TAGS = {
  ACTION: { c: 'text-violet-200 bg-violet-500/25 ring-violet-400/60', l: 'ACTION' },
  ENTITY: { c: 'text-cyan-100 bg-cyan-500/25 ring-cyan-300/60', l: 'ENTITY' },
  TIME: { c: 'text-amber-100 bg-amber-400/20 ring-amber-300/60', l: 'TIME' },
  OBJECT: { c: 'text-lime-100 bg-lime-400/20 ring-lime-300/60', l: 'OBJECT' },
  DOMAIN: { c: 'text-pink-100 bg-pink-500/20 ring-pink-300/60', l: 'DOMAIN' },
  AMOUNT: { c: 'text-emerald-100 bg-emerald-500/25 ring-emerald-300/60', l: 'AMOUNT' },
  PERSON: { c: 'text-fuchsia-100 bg-fuchsia-500/25 ring-fuchsia-300/60', l: 'PERSON' },
};
const ACTION_W = /^(pay|send|transfer|give|find|why|investigate|analy[sz]e|compare|prepare|generate|refund|retry|fix|resolve|export|download|show|open|notify|debug|build|make|check)$/i;
const TIME_W = /^(today|yesterday|last|this|month|week|days?|month's|year|all|time|now)$/i;
const DOMAIN_W = /^(payments?|transactions?|reports?|products?|orders?|customers?|sales|revenue|data)$/i;

function tag(word, products, customers) {
  if (/^(₹|rs\.?)?\d[\d,]*(k)?$/i.test(word.replace(/[.!?]$/, '')) && !/^PAY/i.test(word)) return 'AMOUNT';
  const w = word.replace(/[^\w-']/g, '');
  if (!w) return null;
  if (customers.some((c) => c.name.toLowerCase().split(' ').includes(w.toLowerCase()))) return 'PERSON';
  if (/^(PAY|PRD|ORD|CUS)-?\d+$/i.test(w) || /^\d{3,}$/.test(w)) return 'ENTITY';
  if (ACTION_W.test(w)) return 'ACTION';
  if (TIME_W.test(w)) return 'TIME';
  if (products.some((p) => p.name.toLowerCase().split(' ').some((x) => x.length > 3 && x === w.toLowerCase()))) return 'OBJECT';
  if (DOMAIN_W.test(w)) return 'DOMAIN';
  return null;
}

export default function IntentXRay() {
  const mission = useStore((s) => s.mission);
  const products = useStore((s) => s.data.products);
  const customers = useStore((s) => s.data.customers);
  const [show, setShow] = useState(null);

  useEffect(() => {
    if (mission?.id && mission.steps?.length && mission.planner && !mission.done) {
      setShow((cur) => (cur?.id === mission.id ? cur : { id: mission.id, text: mission.text, steps: mission.steps, planner: mission.planner, confidence: mission.confidence }));
    }
  }, [mission?.id, mission?.planner]);

  useEffect(() => {
    if (!show) return;
    sfx.scan();
    const t = setTimeout(() => setShow(null), 2300);
    return () => clearTimeout(t);
  }, [show?.id]);

  const words = show ? show.text.split(/\s+/) : [];
  return (
    <AnimatePresence>
      {show && (
        <motion.div key={show.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.04, filter: 'blur(6px)' }} transition={{ duration: 0.35 }}
          className="pointer-events-none fixed inset-0 z-[57] grid place-items-center bg-ink-950/60 backdrop-blur-[3px]">
          <div className="relative w-[min(980px,92vw)] overflow-hidden rounded-3xl border border-cyan-300/30 bg-ink-900/80 px-10 py-8 shadow-cyan">
            {/* scanning beam */}
            <motion.div initial={{ x: '-30%' }} animate={{ x: '130%' }} transition={{ duration: 1.1, ease: 'easeInOut' }}
              className="absolute inset-y-0 w-40 bg-gradient-to-r from-transparent via-cyan-300/25 to-transparent" />
            <div className="mb-5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.35em] text-cyan-300">
              <ScanLine className="h-4 w-4" /> Intent X-Ray · {show.planner}
              <span className="ml-auto tracking-widest text-slate-400">confidence {Math.round((show.confidence || 0) * 100)}%</span>
            </div>
            <div className="flex flex-wrap items-end gap-x-3 gap-y-8 font-display text-3xl font-semibold leading-tight text-slate-100 md:text-4xl">
              {words.map((wd, i) => {
                const tg = tag(wd, products, customers);
                return (
                  <motion.span key={i} className="relative" initial={{ opacity: 0.25, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }}>
                    {tg ? (
                      <motion.span initial={{ backgroundColor: 'rgba(0,0,0,0)' }} animate={{}} transition={{ delay: 0.35 + 0.06 * i }}
                        className={`rounded-lg px-1.5 ring-1 ${TAGS[tg].c}`}>{wd}</motion.span>
                    ) : <span className="text-slate-400">{wd}</span>}
                    {tg && (
                      <motion.span initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 + 0.06 * i }}
                        className="absolute -bottom-6 left-1 font-mono text-[9px] font-bold tracking-widest text-slate-400">{TAGS[tg].l}</motion.span>
                    )}
                  </motion.span>
                );
              })}
            </div>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }} className="mt-8 flex items-center gap-2 text-[11px] uppercase tracking-[.3em] text-slate-500">
              <ArrowDown className="h-3.5 w-3.5" /> compiled to {show.steps.length}-step workflow
            </motion.div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {show.steps.map((s, i) => (
                <motion.div key={s.id} initial={{ opacity: 0, y: 14, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.95 + i * 0.13, type: 'spring' }}
                  className="flex items-center gap-2">
                  <span className="rounded-xl border border-violet-300/40 bg-gradient-to-r from-violet-500/25 to-cyan-500/15 px-3 py-1.5 text-sm font-semibold text-white">
                    <span className="mr-1.5 font-mono text-[10px] text-cyan-300">{s.id}</span>{s.title}
                  </span>
                  {i < show.steps.length - 1 && <span className="text-cyan-300">→</span>}
                </motion.div>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
