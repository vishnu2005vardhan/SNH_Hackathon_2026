import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, ArrowUp, Bookmark, Loader2 } from 'lucide-react';
import { useStore } from '../lib/store.js';
import { sfx } from '../lib/sfx.js';
import { AIOrb, pulseOrb, warpJump } from './FX.jsx';

const EXAMPLES = [
  "Investigate today's failed transactions",
  'Find why payment PAY-1402 failed and fix it',
  'Compare Nebula Earbuds, Pulse Earbuds Pro and Echo Buds Lite',
  "Prepare the sales report using last month's data and export it",
  'Pay ₹100 to Vishnu',
];

// cycles example goals in the placeholder like someone is typing them
function useTypewriter(list, active) {
  const [txt, setTxt] = useState('');
  useEffect(() => {
    if (!active) return;
    let i = 0, j = 0, del = false, timer;
    const tick = () => {
      const w = list[i];
      if (!del) { j++; if (j > w.length) { del = true; timer = setTimeout(tick, 1600); return; } }
      else { j -= 2; if (j <= 0) { del = false; j = 0; i = (i + 1) % list.length; } }
      setTxt(w.slice(0, Math.max(0, j)));
      timer = setTimeout(tick, del ? 18 : 42);
    };
    timer = setTimeout(tick, 600);
    return () => clearTimeout(timer);
  }, [active]);
  return txt;
}

export default function CommandBar({ big = false }) {
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const recRef = useRef(null);
  const inputRef = useRef(null);
  const startMission = useStore((s) => s.startMission);
  const mission = useStore((s) => s.mission);
  const skills = useStore((s) => s.skills);
  const runSkill = useStore((s) => s.runSkill);
  const listening = useStore((s) => s.listening);
  const busy = mission && ['planning', 'running'].includes(mission.status) && !mission.done;
  const typed = useTypewriter(EXAMPLES, !text && !listening);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); inputRef.current?.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submit = async (t = text) => {
    if (!t.trim() || busy) return;
    sfx.unlock();
    setText('');
    if (big) { sfx.whoosh(); await warpJump(); }
    else sfx.click();
    startMission(t.trim());
  };

  const voice = () => {
    sfx.unlock();
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return useStore.getState().toast('Voice needs Chrome or Edge', 'error');
    if (listening) { recRef.current?.stop(); return; }
    const rec = new SR();
    rec.lang = 'en-IN'; rec.interimResults = true; rec.continuous = false;
    rec.onresult = (e) => {
      const t = Array.from(e.results).map((r) => r[0].transcript).join('');
      setText(t); pulseOrb(0.3);
      if (e.results[e.results.length - 1].isFinal) setTimeout(() => submit(t), 350);
    };
    rec.onend = () => useStore.setState({ listening: false });
    rec.start(); recRef.current = rec; useStore.setState({ listening: true });
    sfx.alert();
  };

  return (
    <div className={big ? 'w-full max-w-4xl' : 'w-full max-w-3xl'}>
      <motion.form
        layoutId="commandbar"
        onSubmit={(e) => { e.preventDefault(); submit(); }}
        className={`ring-gradient glass-strong relative flex items-center gap-3 ${big ? 'rounded-3xl py-3 pl-3 pr-5 shadow-glow' : 'rounded-2xl py-1.5 pl-1.5 pr-3'} ${focused ? 'shadow-cyan' : ''}`}
      >
        <div className={`shrink-0 ${big ? '-my-4' : '-my-3'}`}><AIOrb size={big ? 76 : 50} /></div>
        <div className="relative flex-1">
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => { setText(e.target.value); pulseOrb(0.12); }}
            onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
            className={`w-full bg-transparent outline-none ${big ? 'font-display text-2xl md:text-3xl' : 'text-[15px]'}`}
            autoFocus={big}
            data-pilot="command-input"
            aria-label="Tell PathPilot your goal"
          />
          {!text && (
            <div className={`pointer-events-none absolute inset-y-0 left-0 flex items-center truncate text-slate-500 ${big ? 'font-display text-2xl md:text-3xl' : 'text-[15px]'}`}>
              {listening ? <span className="text-pink-300">Listening… speak your goal</span> : <span className="caret">{typed}</span>}
            </div>
          )}
        </div>
        {!big && <kbd className="hidden rounded-md border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 md:block">Ctrl K</kbd>}
        <button type="button" onClick={voice} title="Speak"
          className={`relative grid place-items-center rounded-full transition ${big ? 'h-12 w-12' : 'h-9 w-9'} ${listening ? 'bg-pink-500 text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}>
          {listening && <span className="absolute inset-0 animate-ping rounded-full bg-pink-500/50" />}
          <Mic className={big ? 'h-5 w-5' : 'h-4 w-4'} />
        </button>
        <button type="submit" disabled={busy || !text.trim()}
          className={`grid place-items-center rounded-full bg-gradient-to-br from-violet-500 to-cyan-400 text-white shadow-glow transition disabled:opacity-40 ${big ? 'h-12 w-12' : 'h-9 w-9'}`}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className={big ? 'h-6 w-6' : 'h-4 w-4'} />}
        </button>
      </motion.form>

      <AnimatePresence>
        {big && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4 flex flex-wrap justify-center gap-2">
            {EXAMPLES.map((e, i) => (
              <motion.button key={e} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.08 }}
                onClick={() => submit(e)} onMouseEnter={() => pulseOrb(0.1)}
                className="rounded-full border border-white/10 bg-white/[.04] px-4 py-2 text-sm text-slate-300 hover:border-pilot-cyan/50 hover:bg-pilot-cyan/10 hover:text-white">
                {e}
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {!big && skills.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] uppercase tracking-wider text-slate-500">Skills</span>
          {skills.map((s) => (
            <button key={s.id} onClick={() => !busy && (sfx.click(), runSkill(s))}
              className="inline-flex items-center gap-1 rounded-full border border-lime-400/30 bg-lime-400/10 px-2.5 py-1 text-xs text-lime-200 hover:bg-lime-400/20">
              <Bookmark className="h-3 w-3" /> {s.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
