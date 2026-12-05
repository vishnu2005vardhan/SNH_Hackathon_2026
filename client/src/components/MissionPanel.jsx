import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Cpu, HelpCircle, Bookmark, Timer, MousePointerClick, MessageSquareText, Lock, Check, X, Radar, Fingerprint, Wand2, Loader2, CircleCheck, TriangleAlert } from 'lucide-react';
import { useStore, api } from '../lib/store.js';
import { answerClarify } from '../lib/pilot.js';
import MissionMap, { STATUS } from './MissionMap.jsx';
import BlackBox from './BlackBox.jsx';

function fmtSec(s) {
  if (s < 60) return `${Math.round(s)}s`;
  return `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;
}

function Meter({ m }) {
  const x = Math.max(1, Math.round(m.manualSeconds / Math.max(1, m.pilotSeconds)));
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border border-white/10 bg-black/20 p-3">
      <div>
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Doing it manually</div>
        <div className="font-display text-lg font-semibold text-rose-300 line-through decoration-rose-400/50">{m.manualClicks} clicks</div>
        <div className="flex items-center gap-1 text-xs text-slate-400"><Timer className="h-3 w-3" /> ~{fmtSec(m.manualSeconds)}</div>
      </div>
      <motion.div data-fx="meter" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', delay: 0.2 }}
        className="rounded-full bg-gradient-to-br from-lime-300 to-cyan-300 px-3 py-1.5 text-center font-display text-lg font-bold text-ink-950 shadow-cyan">
        {x}×<div className="-mt-1 text-[9px] font-bold uppercase">faster</div>
      </motion.div>
      <div className="text-right">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">With PathPilot</div>
        <div className="font-display text-lg font-semibold text-lime-300">1 sentence</div>
        <div className="flex items-center justify-end gap-1 text-xs text-slate-400"><MousePointerClick className="h-3 w-3" /> 0 clicks · {fmtSec(m.pilotSeconds)}</div>
      </div>
    </div>
  );
}

function Report({ mission }) {
  const d = mission.done;
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const loadSkills = useStore((s) => s.loadSkills);
  const save = async () => {
    if (!name.trim()) return;
    await api.post('/api/skills', { name: name.trim(), text: mission.text, plan: d.plan });
    await loadSkills(); setSaved(true); setSaving(false);
    useStore.getState().toast(`⭐ Skill "${name}" saved: one click to run it again`, 'success');
  };
  const tone = d.status === 'success' ? 'border-lime-400/40 from-lime-400/10' : d.status === 'partial' ? 'border-amber-400/40 from-amber-400/10' : 'border-rose-400/40 from-rose-400/10';
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className={`rounded-2xl border bg-gradient-to-b to-transparent p-4 ${tone}`}>
      <div className="mb-2 flex items-center gap-2">
        {d.status === 'success' ? <CircleCheck className="h-5 w-5 text-lime-400" /> : <TriangleAlert className="h-5 w-5 text-amber-400" />}
        <span className="font-display font-semibold">{d.status === 'success' ? 'Mission complete' : d.status === 'partial' ? 'Partially complete' : 'Mission failed'}</span>
        {d.metrics.heals > 0 && <span className="pill ml-auto bg-violet-500/20 text-violet-200"><Wand2 className="h-3 w-3" /> {d.metrics.heals} self-heal{d.metrics.heals > 1 ? 's' : ''}</span>}
      </div>
      <p className="mb-3 flex gap-2 text-sm leading-relaxed text-slate-200"><MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-pilot-cyan" />{d.summary}</p>
      {d.blocked?.length > 0 && (
        <div className="mb-3 rounded-lg border border-rose-400/30 bg-rose-500/10 p-2 text-xs text-rose-200">
          {d.blocked.map((b) => <div key={b.id} className="flex gap-1.5"><Lock className="mt-0.5 h-3 w-3 shrink-0" /> {b.note}</div>)}
          <div className="mt-1 text-rose-300/80">Switch role or ask an Admin to finish the remaining steps.</div>
        </div>
      )}
      <Meter m={d.metrics} />
      {d.status === 'success' && !saved && (
        saving ? (
          <div className="mt-3 flex gap-2">
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} placeholder="Skill name, e.g. Payment triage" className="input flex-1 !py-1.5" />
            <button onClick={save} className="btn bg-lime-400 !py-1.5 text-ink-950">Save</button>
          </div>
        ) : (
          <button onClick={() => setSaving(true)} className="btn-ghost mt-3 w-full justify-center !py-1.5 text-xs"><Bookmark className="h-3.5 w-3.5" /> Save this workflow as a one-click Skill</button>
        )
      )}
    </motion.div>
  );
}

function StepList({ steps }) {
  return (
    <div className="space-y-1.5">
      {steps.map((s) => {
        const st = STATUS[s.status] || STATUS.pending;
        return (
          <div key={s.id} className={`rounded-lg border ${st.ring} ${st.bg} px-3 py-2`}>
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono text-slate-500">{s.id}</span>
              <span className={`font-semibold ${st.text}`}>{s.title}</span>
              <span className="truncate font-mono text-[10px] text-slate-500">{JSON.stringify(s.resolvedParams || s.params)}</span>
            </div>
            {s.why && <div className="mt-0.5 text-[11px] text-slate-400">↳ {s.why}</div>}
            {s.note && <div className={`mt-1 text-[11px] ${st.text}`}>{s.note}</div>}
            {s.heals?.map((h, i) => <div key={i} className="mt-1 flex gap-1 text-[11px] text-violet-200"><Wand2 className="mt-0.5 h-3 w-3 shrink-0" /> {h.note}</div>)}
            {s.checks?.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {s.checks.map((c) => (
                  <span key={c.label} className={`pill ${c.ok ? 'bg-lime-400/10 text-lime-300' : 'bg-amber-400/10 text-amber-300'}`}>
                    {c.ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />} {c.label}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function MissionPanel() {
  const { mission, tab, set, audit } = useStore();

  return (
    <div className="glass flex h-full flex-col overflow-hidden rounded-2xl">
      <div className="flex items-center gap-1 border-b border-white/5 p-1.5">
        {[{ k: 'mission', label: 'Mission', icon: Radar }, { k: 'blackbox', label: `Black Box · ${audit.length}`, icon: Fingerprint }].map((t) => (
          <button key={t.k} onClick={() => set({ tab: t.k })} className="relative flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold">
            {tab === t.k && <motion.span layoutId="tab" className="absolute inset-0 rounded-lg bg-white/10" />}
            <span className={`relative flex items-center justify-center gap-1.5 ${tab === t.k ? 'text-white' : 'text-slate-400'}`}><t.icon className="h-3.5 w-3.5" /> {t.label}</span>
          </button>
        ))}
      </div>

      {tab === 'blackbox' ? <BlackBox /> : !mission ? (
        <div className="grid flex-1 place-items-center p-8 text-center">
          <div>
            <Radar className="mx-auto mb-3 h-10 w-10 text-slate-600" />
            <div className="font-display text-lg text-slate-300">No mission yet</div>
            <p className="mt-1 text-sm text-slate-500">Type or speak a goal above. The plan will appear here as a live map.</p>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="border-b border-white/5 px-4 py-3">
            <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">You said</div>
            <div className="text-sm font-medium text-slate-100">“{mission.text}”</div>
            {mission.status === 'planning' && (
              <div className="mt-2 flex items-center gap-2 text-xs text-cyan-300"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Understanding intent & building the shortest workflow…</div>
            )}
            {mission.intent && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="pill bg-violet-500/15 text-violet-200"><Cpu className="h-3 w-3" /> {mission.planner}{mission.plannerMs ? ` · ${(mission.plannerMs / 1000).toFixed(1)}s` : ''}</span>
                <span className="pill bg-white/5 text-slate-300">confidence
                  <span className="ml-1 inline-block h-1.5 w-14 overflow-hidden rounded bg-white/10"><span className="block h-full bg-gradient-to-r from-violet-400 to-cyan-300" style={{ width: `${Math.round((mission.confidence || 0) * 100)}%` }} /></span>
                  {Math.round((mission.confidence || 0) * 100)}%
                </span>
                <span className="pill bg-white/5 capitalize text-slate-300">as {mission.role}</span>
              </div>
            )}
          </div>

          <AnimatePresence>
            {mission.clarify && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="border-b border-pink-400/20 bg-pink-500/[.07] px-4 py-3">
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-pink-100"><HelpCircle className="h-4 w-4" /> {mission.clarify.question}</div>
                <div className="flex flex-col gap-1.5">
                  {mission.clarify.options.map((o) => (
                    <button key={o.label} onClick={() => answerClarify(o)} className="rounded-lg border border-pink-300/20 bg-white/[.04] px-3 py-2 text-left text-xs text-slate-100 hover:border-pink-300/60 hover:bg-pink-400/10">{o.label}</button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div key={mission.done ? "done" : "live"} className="min-h-0 flex-1 overflow-y-auto">
            {mission.done && <div className="p-4 pb-0"><Report key={mission.id} mission={mission} /></div>}
            {mission.steps?.length > 0 && (
              <div className="border-b border-white/5" style={{ height: Math.min(380, 130 + mission.steps.length * 72) }}>
                <MissionMap mission={mission} />
              </div>
            )}
            <div className="space-y-3 p-4">
              {mission.steps?.length > 0 && <StepList steps={mission.steps} />}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
