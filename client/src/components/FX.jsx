// Cinematic effects layer: reactive universe, comet trail + laser beam, bursts,
// spotlight, warp jump, living AI orb, decoding text and live telemetry.
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useStore } from '../lib/store.js';

// ---------- shared helpers ----------
const PALETTE = {
  idle: [[139, 92, 246], [34, 211, 238]],
  think: [[167, 139, 250], [244, 114, 182]],
  run: [[34, 211, 238], [139, 92, 246]],
  success: [[163, 230, 53], [34, 211, 238]],
  blocked: [[251, 113, 133], [251, 191, 36]],
};
const SPEED = { idle: 0.25, think: 1.4, run: 0.8, success: 0.5, blocked: 0.35 };

export function phaseOf(s) {
  const m = s.mission;
  if (!m) return 'idle';
  if (m.status === 'planning' || m.status === 'clarify') return 'think';
  if (m.done) return m.done.status === 'success' ? 'success' : 'blocked';
  if (m.steps?.some((x) => x.status === 'blocked' || x.status === 'failed')) return 'blocked';
  return 'run';
}
const lerp = (a, b, t) => a + (b - a) * t;
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// bursts queue consumed by FXCanvas
const bursts = [];
export function burst(x, y, color = [34, 211, 238], count = 36, power = 5) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = Math.random() * power + 1;
    bursts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c: color, r: Math.random() * 2.2 + 0.8 });
  }
  bursts.push({ ring: true, x, y, r: 4, life: 1, c: color });
}
export function burstAt(selector, color, count) {
  const el = document.querySelector(selector);
  if (!el) return;
  const r = el.getBoundingClientRect();
  burst(r.left + r.width / 2, r.top + r.height / 2, color, count);
}
export const COLORS = { cyan: [34, 211, 238], lime: [163, 230, 53], violet: [167, 139, 250], rose: [251, 113, 133], amber: [251, 191, 36] };

function useCanvas(draw, deps = []) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const ctx = cv.getContext('2d');
    let raf, w, h;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => { w = cv.clientWidth; h = cv.clientHeight; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize(); window.addEventListener('resize', resize);
    const state = {};
    let last = performance.now();
    const loop = (now) => { const dt = Math.min(50, now - last) / 16.67; last = now; draw(ctx, w, h, dt, now, state); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, deps);
  return ref;
}

// ---------- 1. Reactive universe ----------
export function ParticleField() {
  const mouse = useRef({ x: -999, y: -999 });
  useEffect(() => {
    const mv = (e) => { mouse.current = { x: e.clientX, y: e.clientY }; };
    window.addEventListener('mousemove', mv);
    return () => window.removeEventListener('mousemove', mv);
  }, []);
  const ref = useCanvas((ctx, w, h, dt, now, st) => {
    if (!st.p) {
      st.p = Array.from({ length: Math.round((w * h) / 16000) }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.6, vy: (Math.random() - 0.5) * 0.6, r: Math.random() * 1.6 + 0.4 }));
      st.c1 = [...PALETTE.idle[0]]; st.c2 = [...PALETTE.idle[1]]; st.speed = 0.25;
    }
    const ph = phaseOf(useStore.getState());
    const [t1, t2] = PALETTE[ph];
    for (let i = 0; i < 3; i++) { st.c1[i] = lerp(st.c1[i], t1[i], 0.04); st.c2[i] = lerp(st.c2[i], t2[i], 0.04); }
    st.speed = lerp(st.speed, SPEED[ph], 0.03);
    ctx.clearRect(0, 0, w, h);
    const m = mouse.current;
    for (const p of st.p) {
      p.x += p.vx * st.speed * dt * 2; p.y += p.vy * st.speed * dt * 2;
      const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy);
      if (d < 130) { p.x += (dx / d) * 1.6; p.y += (dy / d) * 1.6; }
      if (p.x < -10) p.x = w + 10; if (p.x > w + 10) p.x = -10; if (p.y < -10) p.y = h + 10; if (p.y > h + 10) p.y = -10;
    }
    ctx.lineWidth = 0.6;
    for (let i = 0; i < st.p.length; i++) {
      const a = st.p[i];
      for (let j = i + 1; j < st.p.length; j++) {
        const b = st.p[j]; const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < 120) { ctx.strokeStyle = rgba(i % 2 ? st.c1 : st.c2, (1 - d / 120) * 0.22); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
      ctx.fillStyle = rgba(i % 3 ? st.c1 : st.c2, 0.75);
      ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2); ctx.fill();
    }
  });
  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-0 h-full w-full" />;
}

// ---------- 2. Comet trail + laser beam + bursts ----------
const ACTIVE = ['running', 'driving', 'healing', 'checking'];
export function FXCanvas() {
  const ref = useCanvas((ctx, w, h, dt, now, st) => {
    st.trail = st.trail || [];
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    const s = useStore.getState();
    const cur = document.getElementById('ghost-cursor');
    let cx = null, cy = null;
    if (s.cursor.visible && cur) {
      const r = cur.getBoundingClientRect(); cx = r.left + 4; cy = r.top + 4;
      const lastP = st.trail[st.trail.length - 1];
      if (!lastP || Math.hypot(lastP.x - cx, lastP.y - cy) > 1) {
        for (let k = 0; k < 2; k++) st.trail.push({ x: cx + (Math.random() - 0.5) * 6, y: cy + (Math.random() - 0.5) * 6, life: 1, r: Math.random() * 3 + 1.5 });
      }
    }
    // comet trail
    for (const p of st.trail) {
      p.life -= 0.035 * dt;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 3);
      g.addColorStop(0, `rgba(103,232,249,${0.55 * p.life})`); g.addColorStop(1, 'rgba(139,92,246,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 3, 0, Math.PI * 2); ctx.fill();
    }
    st.trail = st.trail.filter((p) => p.life > 0);

    // laser beam from the active Mission Map node to the cursor
    const step = s.mission?.steps?.find((x) => ACTIVE.includes(x.status));
    if (cx !== null && step) {
      const node = document.querySelector(`.react-flow__node[data-id="${step.id}"]`);
      if (node) {
        const r = node.getBoundingClientRect();
        const sx = r.left, sy = r.top + r.height / 2;
        const mx = (sx + cx) / 2, my = Math.min(sy, cy) - 120;
        const t0 = now / 1000;
        for (const [width, alpha] of [[10, 0.06], [4, 0.18], [1.6, 0.85]]) {
          const grad = ctx.createLinearGradient(sx, sy, cx, cy);
          grad.addColorStop(0, `rgba(167,139,250,${alpha})`); grad.addColorStop(1, `rgba(34,211,238,${alpha})`);
          ctx.strokeStyle = grad; ctx.lineWidth = width; ctx.setLineDash(width < 2 ? [14, 10] : []); ctx.lineDashOffset = -t0 * 60;
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(mx, my, cx, cy); ctx.stroke();
        }
        ctx.setLineDash([]);
        // energy pulses travelling along the beam
        for (let k = 0; k < 3; k++) {
          const u = (t0 * 0.9 + k / 3) % 1;
          const px = (1 - u) ** 2 * sx + 2 * (1 - u) * u * mx + u * u * cx;
          const py = (1 - u) ** 2 * sy + 2 * (1 - u) * u * my + u * u * cy;
          const g = ctx.createRadialGradient(px, py, 0, px, py, 12);
          g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.3, 'rgba(34,211,238,.6)'); g.addColorStop(1, 'rgba(34,211,238,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, 12, 0, Math.PI * 2); ctx.fill();
        }
        // source glow on the node
        const g2 = ctx.createRadialGradient(sx, sy, 0, sx, sy, 22);
        g2.addColorStop(0, 'rgba(167,139,250,.7)'); g2.addColorStop(1, 'rgba(167,139,250,0)');
        ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(sx, sy, 22, 0, Math.PI * 2); ctx.fill();
      }
    }

    // bursts and shockwave rings
    for (const b of bursts) {
      b.life -= (b.ring ? 0.025 : 0.022) * dt;
      if (b.ring) {
        b.r += 6 * dt;
        ctx.strokeStyle = rgba(b.c, b.life * 0.8); ctx.lineWidth = 2.5 * b.life + 0.5;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
      } else {
        b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 0.06 * dt; b.vx *= 0.985; b.vy *= 0.985;
        ctx.fillStyle = rgba(b.c, b.life); ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      }
    }
    for (let i = bursts.length - 1; i >= 0; i--) if (bursts[i].life <= 0) bursts.splice(i, 1);
    ctx.globalCompositeOperation = 'source-over';
  });
  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-[58] h-full w-full" />;
}

// ---------- 3. Cinematic spotlight that follows the AI cursor ----------
export function Spotlight() {
  const c = useStore((s) => s.cursor);
  const awaiting = useStore((s) => s.mission?.steps?.some((x) => x.status === 'awaiting'));
  const on = c.visible && !awaiting;
  return (
    <AnimatePresence>
      {on && (
        <motion.div className="pointer-events-none fixed left-0 top-0 z-[55]" initial={{ opacity: 0, x: c.x - 170, y: c.y - 170 }}
          animate={{ opacity: 1, x: c.x - 170, y: c.y - 170 }} exit={{ opacity: 0 }}
          transition={{ type: 'spring', stiffness: 120, damping: 18, mass: 0.8, opacity: { duration: 0.4 } }}>
          <div className="h-[340px] w-[340px] rounded-full"
            style={{ background: 'radial-gradient(circle, rgba(3,4,12,0) 45%, rgba(3,4,12,.5) 70%)', boxShadow: '0 0 0 300vmax rgba(3,4,12,.5)' }} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------- 4. Warp-speed jump ----------
export function Warp() {
  const warp = useStore((s) => s.warp);
  const ref = useCanvas((ctx, w, h, dt, now, st) => {
    if (!st.stars) { st.stars = Array.from({ length: 420 }, () => ({ x: (Math.random() - 0.5) * w, y: (Math.random() - 0.5) * h, z: Math.random() * w })); st.t = 0; }
    st.t += dt;
    const speed = Math.min(60, 4 + st.t * 2.2);
    ctx.fillStyle = 'rgba(5,6,15,.35)'; ctx.fillRect(0, 0, w, h);
    for (const s of st.stars) {
      const pz = s.z; s.z -= speed * dt;
      if (s.z < 1) { s.z = w; s.x = (Math.random() - 0.5) * w; s.y = (Math.random() - 0.5) * h; continue; }
      const k = 300 / s.z, pk = 300 / pz;
      const x = s.x * k + w / 2, y = s.y * k + h / 2, px = s.x * pk + w / 2, py = s.y * pk + h / 2;
      const a = Math.min(1, (1 - s.z / w) * 1.4);
      ctx.strokeStyle = Math.random() > 0.5 ? `rgba(167,139,250,${a})` : `rgba(103,232,249,${a})`;
      ctx.lineWidth = Math.min(2.6, 1.2 * k + 0.3); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
    }
  }, [warp]);
  return (
    <AnimatePresence>
      {warp && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.5 } }} className="fixed inset-0 z-[80] bg-ink-950">
          <canvas ref={ref} className="h-full w-full" />
          <div className="absolute inset-0 grid place-items-center">
            <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: [0.6, 1, 1.3], opacity: [0, 1, 0] }} transition={{ duration: 1.1 }}
              className="font-display text-sm font-bold uppercase tracking-[.6em] text-cyan-200">Engaging PathPilot</motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
export async function warpJump() {
  useStore.setState({ warp: true });
  await new Promise((r) => setTimeout(r, 1100));
  useStore.setState({ warp: false });
}

// ---------- 5. Living AI orb ----------
let orbKick = 0;
export const pulseOrb = (v = 0.25) => { orbKick = Math.min(1, orbKick + v); };
export function AIOrb({ size = 160 }) {
  const ref = useCanvas((ctx, w, h, dt, now, st) => {
    const s = useStore.getState();
    const ph = phaseOf(s);
    const target = (s.listening ? 0.9 : 0) + (ph === 'think' ? 1 : ph === 'run' ? 0.6 : 0.25) + orbKick;
    st.e = lerp(st.e ?? 0.3, Math.min(1.6, target), 0.06);
    orbKick *= 0.94;
    const [c1, c2] = PALETTE[ph === 'idle' ? 'idle' : ph];
    const t = now / 1000, cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.22;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(cx, cy, R * 0.3, cx, cy, R * 2.2);
    halo.addColorStop(0, rgba(c1, 0.25 + st.e * 0.12)); halo.addColorStop(1, rgba(c2, 0));
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, R * 2.2, 0, Math.PI * 2); ctx.fill();
    const layers = [[c1, 0.55, 1.0, 1.3], [c2, 0.5, 0.92, -1.7], [[244, 114, 182], 0.35, 0.85, 2.3], [[163, 230, 53], 0.25, 0.78, -2.9]];
    layers.forEach(([col, alpha, scale, spd], li) => {
      ctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * Math.PI * 2;
        const n = Math.sin(a * 3 + t * spd) * 0.07 + Math.sin(a * 5 - t * spd * 1.3 + li) * 0.05 + Math.sin(a * 2 + t * 0.7 * spd) * 0.06;
        const r = R * scale * (1 + n * (0.6 + st.e));
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      const g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.3, 0, cx, cy, R * 1.2);
      g.addColorStop(0, rgba(col, alpha)); g.addColorStop(1, rgba(col, 0.02));
      ctx.fillStyle = g; ctx.fill();
    });
    const core = ctx.createRadialGradient(cx - R * 0.2, cy - R * 0.25, 0, cx, cy, R * 0.7);
    core.addColorStop(0, `rgba(255,255,255,${0.55 + st.e * 0.2})`); core.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = core; ctx.beginPath(); ctx.arc(cx, cy, R * 0.7, 0, Math.PI * 2); ctx.fill();
    // orbiting sparks
    for (let k = 0; k < 6; k++) {
      const a = t * (0.6 + k * 0.17) * (k % 2 ? 1 : -1) + k;
      const rr = R * (1.45 + 0.15 * Math.sin(t + k));
      ctx.fillStyle = rgba(k % 2 ? c1 : c2, 0.9);
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.55, 1.6 + st.e, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  });
  return <canvas ref={ref} style={{ width: size, height: size }} />;
}

// ---------- 6. Decoding headline ----------
const GLYPHS = '!<>-_\\/[]{}—=+*^?#01ABCDEFXYZ';
export function Scramble({ text, delay = 0, className = '' }) {
  const [out, setOut] = useState('');
  useEffect(() => {
    let frame = 0, raf;
    const total = text.length * 2.2 + 12;
    const start = performance.now() + delay;
    const tick = (now) => {
      if (now < start) { raf = requestAnimationFrame(tick); return; }
      frame++;
      const done = Math.floor((frame / total) * text.length);
      setOut(text.split('').map((ch, i) => (i < done || ch === ' ' ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join(''));
      if (done < text.length) raf = requestAnimationFrame(tick); else setOut(text);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text]);
  return <span className={className}>{out || ' '}</span>;
}

// ---------- 7. Live telemetry ticker ----------
const TONE = { info: 'text-slate-300', ok: 'text-lime-300', warn: 'text-amber-300', bad: 'text-rose-300', ai: 'text-violet-300', ui: 'text-cyan-300' };
export function Telemetry() {
  const feed = useStore((s) => s.feed);
  const audit = useStore((s) => s.audit);
  const head = audit[audit.length - 1]?.hash;
  return (
    <div className="relative z-20 flex h-8 items-center gap-3 overflow-hidden border-t border-white/5 bg-black/40 px-5 font-mono text-[11px] backdrop-blur">
      <span className="flex shrink-0 items-center gap-1.5 font-bold text-rose-300"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" /> LIVE</span>
      <div className="flex min-w-0 flex-1 items-center gap-5 overflow-hidden" style={{ maskImage: 'linear-gradient(90deg, black 85%, transparent)' }}>
        <AnimatePresence initial={false}>
          {feed.slice(0, 7).map((f) => (
            <motion.span key={f.id} layout initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className={`shrink-0 whitespace-nowrap ${TONE[f.tone] || TONE.info}`}>
              <span className="text-slate-600">{new Date(f.t).toLocaleTimeString([], { hour12: false })} ›</span> {f.text}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>
      <span className="shrink-0 text-slate-500">chain head <span className="text-cyan-300/80">{head ? head.slice(0, 12) : '—'}</span></span>
    </div>
  );
}
