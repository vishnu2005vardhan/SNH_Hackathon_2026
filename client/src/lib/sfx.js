// Synthesized sci-fi sound design (no audio files) using the Web Audio API.
let ctx = null;
export const audio = { enabled: true, voice: true };

function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur = 0.08, type = 'sine', gain = 0.04, when = 0, slideTo = null) {
  if (!audio.enabled) return;
  try {
    const c = ac();
    const t = c.currentTime + when;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  } catch { /* audio not available */ }
}

function noise(dur = 0.6, from = 400, to = 4000, gain = 0.05) {
  if (!audio.enabled) return;
  try {
    const c = ac();
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(from, c.currentTime);
    f.frequency.exponentialRampToValueAtTime(to, c.currentTime + dur);
    const g = c.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(c.destination);
    src.start();
  } catch { /* noop */ }
}

export const sfx = {
  unlock: () => { try { ac(); } catch { /* noop */ } },
  click: () => { tone(1500, 0.035, 'square', 0.012); tone(760, 0.07, 'sine', 0.03, 0.01); },
  type: () => tone(1800 + Math.random() * 600, 0.018, 'square', 0.006),
  plan: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.14, 'triangle', 0.035, i * 0.055)),
  scan: () => tone(220, 0.9, 'sawtooth', 0.012, 0, 880),
  step: () => tone(880, 0.07, 'sine', 0.025),
  verify: () => { tone(1320, 0.07, 'sine', 0.025); tone(1760, 0.1, 'sine', 0.02, 0.05); },
  heal: () => { tone(300, 0.35, 'sawtooth', 0.02, 0, 1200); tone(600, 0.3, 'sine', 0.02, 0.1, 1500); },
  blocked: () => { tone(190, 0.22, 'sawtooth', 0.045); tone(150, 0.3, 'sawtooth', 0.04, 0.09); },
  alert: () => { tone(988, 0.12, 'triangle', 0.04); tone(740, 0.16, 'triangle', 0.04, 0.13); },
  approve: () => { tone(660, 0.1, 'triangle', 0.04); tone(990, 0.16, 'triangle', 0.04, 0.08); },
  success: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.35, 'triangle', 0.03, i * 0.07)),
  whoosh: () => noise(0.9, 300, 6000, 0.06),
};

export function speak(text) {
  if (!audio.voice || !audio.enabled || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    const clean = text.replace(/₹/g, 'rupees ').replace(/→/g, '. ').replace(/[★✅]/g, '').replace(/\s+/g, ' ');
    const short = clean.split(/(?<=\.)\s/).slice(0, 2).join(' ').slice(0, 220);
    const u = new SpeechSynthesisUtterance(short);
    const voices = window.speechSynthesis.getVoices();
    u.voice = voices.find((v) => /en-IN/i.test(v.lang)) || voices.find((v) => /en-(GB|US)/i.test(v.lang) && /female|samantha|google/i.test(v.name)) || null;
    u.rate = 1.05; u.pitch = 1; u.volume = 0.9;
    window.speechSynthesis.speak(u);
  } catch { /* noop */ }
}
