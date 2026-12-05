import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Zap, RotateCcw, Play, ShieldCheck, Cpu, Database, X, Check, Lock, Volume2, VolumeX, AudioLines } from 'lucide-react';
import { audio, sfx } from '../lib/sfx.js';
import { useStore, api, initialUI } from '../lib/store.js';
import { playTour } from '../lib/pilot.js';

const ROLE_STYLE = {
  admin: 'from-violet-500 to-fuchsia-500',
  analyst: 'from-cyan-500 to-sky-500',
  intern: 'from-amber-400 to-orange-500',
};

export default function TopBar() {
  const { role, health, set, catalog, autopilot, sound, voice } = useStore();
  const toggleSound = () => { audio.enabled = !sound; set({ sound: !sound }); if (!sound) sfx.approve(); else window.speechSynthesis?.cancel(); };
  const toggleVoice = () => { audio.voice = !voice; set({ voice: !voice }); if (voice) window.speechSynthesis?.cancel(); };
  const [chaos, setChaos] = useState(false);
  const [showPerm, setShowPerm] = useState(false);

  const toggleChaos = async () => {
    const r = await api.post('/api/chaos', { enabled: !chaos });
    setChaos(r.chaos);
    useStore.getState().toast(r.chaos ? '⚡ Chaos Mode ON: services will fail randomly; watch PathPilot self-heal' : 'Chaos Mode off', r.chaos ? 'warn' : 'info');
  };
  const reset = async () => {
    await api.post('/api/reset');
    set({ mission: null, ui: initialUI });
    useStore.getState().toast('Demo data reset', 'info');
  };

  return (
    <div className="relative z-30 flex h-14 items-center gap-4 border-b border-white/5 px-5">
      <div className="flex items-center gap-2.5">
        <svg viewBox="0 0 32 32" className="h-7 w-7"><defs><linearGradient id="lg" x1="0" x2="1"><stop stopColor="#8b5cf6" /><stop offset="1" stopColor="#22d3ee" /></linearGradient></defs><path d="M6 26 L16 4 L26 26 L16 20 Z" fill="url(#lg)" /></svg>
        <span className="font-display text-lg font-bold tracking-tight">Path<span className="text-gradient">Pilot</span></span>
        <span className="ml-1 rounded-md border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">WebIntentOS</span>
      </div>

      <div className="hidden items-center gap-2 text-[11px] text-slate-400 lg:flex">
        <span className="pill border border-white/10 bg-white/5"><Cpu className="h-3 w-3 text-pilot-cyan" /> {health ? (health.llm.provider === 'rules' ? 'Demo Mode planner' : `${health.llm.provider} · ${health.llm.model}`) : '…'}</span>
        <span className="pill border border-white/10 bg-white/5"><Database className="h-3 w-3 text-lime-300" /> {health?.store === 'mongodb' ? 'MongoDB' : 'In-memory'}</span>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <button onClick={() => playTour()} disabled={autopilot} className="btn-ghost !py-1.5 text-xs"><Play className="h-3.5 w-3.5" /> {autopilot ? 'Tour running…' : 'Guided tour'}</button>
        <button onClick={toggleChaos} className={`btn !py-1.5 text-xs border ${chaos ? 'border-amber-400/60 bg-amber-400/15 text-amber-200' : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'}`}>
          <Zap className="h-3.5 w-3.5" /> Chaos {chaos ? 'ON' : 'off'}
        </button>
        <button onClick={toggleSound} className="btn-ghost !py-1.5 text-xs" title="Sound effects">{sound ? <Volume2 className="h-3.5 w-3.5 text-cyan-300" /> : <VolumeX className="h-3.5 w-3.5" />}</button>
        <button onClick={toggleVoice} className={`btn-ghost !py-1.5 text-xs ${voice ? 'text-cyan-200' : 'text-slate-500'}`} title="PathPilot speaks results"><AudioLines className="h-3.5 w-3.5" /> Voice {voice ? 'on' : 'off'}</button>
        <button onClick={reset} className="btn-ghost !py-1.5 text-xs" title="Reset demo data"><RotateCcw className="h-3.5 w-3.5" /></button>

        <div className="ml-2 flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
          {['admin', 'analyst', 'intern'].map((r) => (
            <button key={r} onClick={() => { sfx.click(); set({ role: r }); useStore.getState().toast(`Now acting as ${r[0].toUpperCase() + r.slice(1)}`, 'info'); }}
              className="relative rounded-lg px-3 py-1 text-xs font-semibold capitalize">
              {role === r && <motion.span layoutId="role" className={`absolute inset-0 rounded-lg bg-gradient-to-r ${ROLE_STYLE[r]}`} />}
              <span className={`relative ${role === r ? 'text-white' : 'text-slate-400'}`}>{r}</span>
            </button>
          ))}
          <button onClick={() => setShowPerm(true)} className="ml-1 rounded-lg p-1 text-slate-400 hover:text-white" title="Permission matrix"><ShieldCheck className="h-4 w-4" /></button>
        </div>
      </div>

      <AnimatePresence>
        {showPerm && catalog && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 grid place-items-center bg-black/60 backdrop-blur-sm" onClick={() => setShowPerm(false)}>
            <motion.div initial={{ scale: 0.95, y: 10 }} animate={{ scale: 1, y: 0 }} className="glass-strong w-[560px] rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold">Permission matrix</h3>
                <button onClick={() => setShowPerm(false)}><X className="h-4 w-4" /></button>
              </div>
              <p className="mb-3 text-xs text-slate-400">PathPilot checks this on the server <b>before every step</b>. The AI can plan anything, but it can only execute what your role allows.</p>
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-slate-400"><th className="py-1">Action</th><th>Risk</th>{['admin', 'analyst', 'intern'].map((r) => <th key={r} className="text-center capitalize">{r}</th>)}</tr></thead>
                <tbody>
                  {catalog.actions.map((a) => (
                    <tr key={a.name} className="border-t border-white/5">
                      <td className="py-1.5">{a.title}</td>
                      <td>{a.risk === 'risky' ? <span className="pill bg-amber-400/15 text-amber-300">dry-run</span> : <span className="text-xs text-slate-500">safe</span>}</td>
                      {['admin', 'analyst', 'intern'].map((r) => <td key={r} className="text-center">{a.roles.includes(r) ? <Check className="mx-auto h-4 w-4 text-lime-400" /> : <Lock className="mx-auto h-4 w-4 text-rose-400/80" />}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
