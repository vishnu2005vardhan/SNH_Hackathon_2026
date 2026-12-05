import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldCheck, ShieldX, Fingerprint, Rewind, Skull, Link2 } from 'lucide-react';
import { useStore, api } from '../lib/store.js';

const OUTCOME = {
  success: 'bg-lime-400/15 text-lime-300', 'success-unverified': 'bg-lime-400/10 text-lime-200', planned: 'bg-violet-500/15 text-violet-200',
  blocked: 'bg-rose-500/15 text-rose-300', failed: 'bg-rose-500/15 text-rose-300', rejected: 'bg-slate-500/20 text-slate-300',
  'self-heal': 'bg-violet-500/20 text-violet-200', question: 'bg-pink-500/15 text-pink-200', partial: 'bg-amber-400/15 text-amber-300',
};

export default function BlackBox() {
  const { audit, role } = useStore();
  const [verdict, setVerdict] = useState(null);
  const rewindable = audit.filter((e) => e.rewindable);
  const [slider, setSlider] = useState(null);

  const verify = async () => { setVerdict({ loading: true }); const v = await api.get('/api/audit/verify'); setTimeout(() => setVerdict(v), 500); };
  const tamper = async () => {
    await api.post('/api/audit/tamper', {});
    setVerdict(null);
    useStore.getState().toast('🕵️ An "attacker" secretly edited the last log entry. Now press Verify.', 'warn');
  };
  const rewind = async (seq) => {
    await api.post('/api/audit/rewind', { seq, role });
    useStore.getState().toast(`⏪ Time-travelled: app state restored to just before #${seq}`, 'success');
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-3 border-b border-white/5 p-4">
        <div className="flex items-center gap-2">
          <Fingerprint className="h-5 w-5 text-pilot-cyan" />
          <div>
            <div className="font-display font-semibold">Tamper-proof Black Box</div>
            <div className="text-[11px] text-slate-400">Every action is SHA-256 hash-chained to the previous one.</div>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={verify} className="btn-primary flex-1 justify-center !py-1.5 text-xs"><ShieldCheck className="h-3.5 w-3.5" /> Verify chain</button>
          <button onClick={tamper} className="btn-ghost !py-1.5 text-xs text-rose-200" title="Simulate an attacker editing the log"><Skull className="h-3.5 w-3.5" /> Tamper test</button>
        </div>
        <AnimatePresence mode="wait">
          {verdict && (
            <motion.div key={JSON.stringify(verdict)} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
              className={`flex items-center gap-2 rounded-xl border p-2.5 text-sm ${verdict.loading ? 'scan border-cyan-400/30 text-cyan-200' : verdict.ok ? 'border-lime-400/40 bg-lime-400/10 text-lime-200' : 'border-rose-400/50 bg-rose-500/10 text-rose-200'}`}>
              {verdict.loading ? 'Recomputing hashes…' : verdict.ok
                ? <><ShieldCheck className="h-4 w-4" /> Chain intact · {verdict.checked} entries · head {verdict.head?.slice(0, 10)}…</>
                : <><ShieldX className="h-4 w-4" /> TAMPERING DETECTED at entry #{verdict.brokenAt}</>}
            </motion.div>
          )}
        </AnimatePresence>

        {rewindable.length > 0 && (
          <div className="rounded-xl border border-violet-400/30 bg-violet-500/[.07] p-3">
            <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-violet-200"><Rewind className="h-3.5 w-3.5" /> Time Travel: rewind the app to before any change</div>
            <input type="range" min={0} max={rewindable.length - 1} value={slider ?? rewindable.length - 1} onChange={(e) => setSlider(+e.target.value)} className="w-full accent-violet-400" />
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
              <span className="truncate">Before #{rewindable[slider ?? rewindable.length - 1].seq}: {rewindable[slider ?? rewindable.length - 1].action} · {rewindable[slider ?? rewindable.length - 1].detail}</span>
              <button onClick={() => rewind(rewindable[slider ?? rewindable.length - 1].seq)} className="btn shrink-0 bg-violet-500 !px-2 !py-1 text-[11px] text-white">Rewind</button>
            </div>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
        {audit.length === 0 && <div className="text-center text-sm text-slate-500">No actions yet.</div>}
        {[...audit].reverse().map((e) => (
          <motion.div layout key={e.seq} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}
            className={`rounded-lg border bg-white/[.03] p-2.5 text-xs ${verdict && !verdict.ok && verdict.brokenAt === e.seq ? 'border-rose-400' : 'border-white/5'}`}>
            <div className="flex items-center gap-2">
              <span className="font-mono text-slate-500">#{e.seq}</span>
              <span className="font-semibold text-slate-100">{e.action}</span>
              <span className={`pill ${OUTCOME[e.outcome] || 'bg-white/10'}`}>{e.outcome}</span>
              <span className="ml-auto pill bg-white/5 capitalize text-slate-400">{e.role}</span>
            </div>
            <div className="mt-1 text-slate-400">{e.detail}</div>
            <div className="mt-1.5 flex items-center gap-1 font-mono text-[10px] text-slate-500">
              <Link2 className="h-3 w-3" /> {e.prevHash.slice(0, 8)} → <span className="text-cyan-300/80">{e.hash.slice(0, 8)}</span>
              <span className="ml-auto">{new Date(e.ts).toLocaleTimeString()}</span>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
