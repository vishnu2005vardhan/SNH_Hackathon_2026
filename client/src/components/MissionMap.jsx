import { useMemo, useEffect } from 'react';
import { ReactFlow, Background, Handle, Position, ReactFlowProvider, useReactFlow } from '@xyflow/react';
import { Lock, Check, Loader2, Wand2, ShieldAlert, CircleX, HelpCircle, Target, MousePointer2, SkipForward, Ban } from 'lucide-react';

export const STATUS = {
  pending: { ring: 'border-white/10', bg: 'bg-white/[.03]', text: 'text-slate-400', label: 'queued' },
  checking: { ring: 'border-cyan-400/50', bg: 'bg-cyan-400/10', text: 'text-cyan-200', label: 'checking permission', icon: Loader2, spin: true },
  awaiting: { ring: 'border-amber-400/70', bg: 'bg-amber-400/10', text: 'text-amber-200', label: 'awaiting approval', icon: ShieldAlert },
  running: { ring: 'border-cyan-400/70', bg: 'bg-cyan-400/10', text: 'text-cyan-100', label: 'executing', icon: Loader2, spin: true, scan: true },
  driving: { ring: 'border-cyan-300', bg: 'bg-cyan-400/15', text: 'text-cyan-50', label: 'driving UI', icon: MousePointer2, scan: true },
  healing: { ring: 'border-violet-400', bg: 'bg-violet-500/15', text: 'text-violet-100', label: 'self-healing', icon: Wand2, scan: true },
  clarify: { ring: 'border-pink-400/70', bg: 'bg-pink-500/10', text: 'text-pink-100', label: 'needs you', icon: HelpCircle },
  done: { ring: 'border-lime-400/70', bg: 'bg-lime-400/10', text: 'text-lime-100', label: 'verified', icon: Check },
  warn: { ring: 'border-lime-400/40', bg: 'bg-lime-400/5', text: 'text-lime-100', label: 'done', icon: Check },
  blocked: { ring: 'border-rose-400/70', bg: 'bg-rose-500/10', text: 'text-rose-200', label: 'blocked by role', icon: Lock },
  failed: { ring: 'border-rose-400/70', bg: 'bg-rose-500/10', text: 'text-rose-200', label: 'failed', icon: CircleX },
  skipped: { ring: 'border-white/10', bg: 'bg-white/[.02]', text: 'text-slate-500', label: 'skipped', icon: SkipForward },
  rejected: { ring: 'border-white/20', bg: 'bg-white/[.03]', text: 'text-slate-400', label: 'rejected', icon: Ban },
};

function StepNode({ data }) {
  const st = STATUS[data.status] || STATUS.pending;
  const Icon = st.icon;
  return (
    <div className={`relative w-[230px] overflow-hidden rounded-xl border ${st.ring} ${st.bg} px-3 py-2 shadow-lg ${st.scan ? 'scan' : ''}`}>
      <Handle type="target" position={Position.Top} />
      <div className="flex items-center gap-2">
        <span className="font-mono text-[10px] text-slate-500">{data.id}</span>
        <span className={`truncate text-[13px] font-semibold ${st.text}`}>{data.title}</span>
        {data.risk === 'risky' && <span className="ml-auto rounded bg-amber-400/15 px-1 text-[9px] font-bold uppercase text-amber-300">risky</span>}
      </div>
      <div className={`mt-0.5 flex items-center gap-1 text-[11px] ${st.text} opacity-80`}>
        {Icon && <Icon className={`h-3 w-3 ${st.spin ? 'animate-spin' : ''}`} />} {st.label}
      </div>
      <Handle type="source" position={Position.Bottom} />
      <Handle type="source" position={Position.Right} id="r" />
    </div>
  );
}

function IntentNode({ data }) {
  return (
    <div className="w-[230px] rounded-xl border border-violet-400/60 bg-gradient-to-br from-violet-600/30 to-cyan-500/20 px-3 py-2 shadow-glow">
      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-violet-200"><Target className="h-3 w-3" /> Intent</div>
      <div className="line-clamp-2 text-[13px] font-semibold text-white">{data.intent}</div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

function HealNode({ data }) {
  return (
    <div className="w-[190px] rounded-lg border border-dashed border-violet-400/70 bg-violet-500/10 px-2.5 py-1.5 text-[11px] text-violet-100">
      <Handle type="target" position={Position.Left} />
      <div className="flex items-center gap-1 font-semibold"><Wand2 className="h-3 w-3" /> {data.kind}</div>
      <div className="line-clamp-2 opacity-80">{data.note}</div>
    </div>
  );
}

const nodeTypes = { step: StepNode, intent: IntentNode, heal: HealNode };

function Inner({ mission }) {
  const rf = useReactFlow();
  const { nodes, edges } = useMemo(() => {
    const nodes = [{ id: 'intent', type: 'intent', position: { x: 0, y: 0 }, data: { intent: mission.intent || mission.text } }];
    const edges = [];
    let prev = 'intent';
    (mission.steps || []).forEach((s, i) => {
      const y = 100 * (i + 1);
      nodes.push({ id: s.id, type: 'step', position: { x: 0, y }, data: s });
      const active = ['running', 'driving', 'checking', 'healing'].includes(s.status);
      edges.push({ id: `${prev}-${s.id}`, source: prev, target: s.id, animated: active || s.status === 'pending', style: s.status === 'done' || s.status === 'warn' ? { stroke: '#a3e635' } : s.status === 'blocked' || s.status === 'failed' ? { stroke: '#fb7185', strokeDasharray: '4 4' } : undefined });
      (s.heals || []).forEach((h, j) => {
        const hid = `${s.id}-h${j}`;
        nodes.push({ id: hid, type: 'heal', position: { x: 265, y: y - 6 + j * 58 }, data: h });
        edges.push({ id: `e-${hid}`, source: s.id, sourceHandle: 'r', target: hid, animated: true, style: { stroke: '#a78bfa' } });
      });
      prev = s.id;
    });
    return { nodes, edges };
  }, [mission]);

  useEffect(() => {
    const t = setTimeout(() => rf.fitView({ padding: 0.18, duration: 400, maxZoom: 1.05 }), 50);
    return () => clearTimeout(t);
  }, [nodes.length, rf]);

  return (
    <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView proOptions={{ hideAttribution: true }}
      nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} panOnDrag zoomOnScroll={false} minZoom={0.4}>
      <Background color="rgba(148,163,184,.12)" gap={18} size={1} />
    </ReactFlow>
  );
}

export default function MissionMap({ mission }) {
  return (
    <div className="h-full w-full">
      <ReactFlowProvider><Inner mission={mission} /></ReactFlowProvider>
    </div>
  );
}
