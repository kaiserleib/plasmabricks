import { getMixer, isRunning, onAudioReady, type Mixer } from './audio';

export interface JetParams {
  /** 0 = silent. */
  gain: number;
  /** Band-pass centre in Hz. */
  freq: number;
  q: number;
}

// Below this the stick is resting, not throttling.
const DEADZONE = 0.02;
// Jet: a wide, airy band that climbs two and a half octaves with the throttle.
const JET_LO = 420;
const JET_HI = 2600;
const JET_Q = 0.9;
// Intake: a narrow, resonant band well below the jet, like breath through a pipe.
const INTAKE_LO = 150;
const INTAKE_HI = 420;
const INTAKE_Q = 4;

/**
 * Maps the applied emission (−1..1) to the whoosh's filter and level. Pure, so
 * the shape is unit-tested. The intake's narrow band passes far less noise
 * than the jet's wide one, so it needs more gain to sound as loud.
 */
export function jetParams(emit: number, out: JetParams = { gain: 0, freq: 0, q: 0 }): JetParams {
  const a = Math.abs(emit) > 1 ? 1 : Math.abs(emit);
  if (!(a > DEADZONE)) {
    out.gain = 0;
    out.freq = JET_LO;
    out.q = JET_Q;
  } else if (emit > 0) {
    out.gain = 0.05 + 0.2 * a;
    out.freq = JET_LO * Math.pow(JET_HI / JET_LO, a);
    out.q = JET_Q;
  } else {
    out.gain = 0.2 + 0.55 * a;
    out.freq = INTAKE_LO * Math.pow(INTAKE_HI / INTAKE_LO, a);
    out.q = INTAKE_Q;
  }
  return out;
}

// Time constants for setTargetAtTime. `plasmaChanged` arrives in steps of 0.1,
// so the level and sweep glide between them; the gate fades a voice in and out.
const LEVEL_TC = 0.05;
const SWEEP_TC = 0.07;
const GATE_IN_TC = 0.03;
const GATE_OUT_TC = 0.04;
// Seven time constants after release the gate is at −60 dB: safe to cut.
const GATE_TAIL = GATE_OUT_TC * 7;

interface Chain {
  filter: BiquadFilterNode;
  level: GainNode;
}
interface Voice {
  src: AudioBufferSourceNode;
  gate: GainNode;
}

let target = 0;
let paused = false;
let chain: Chain | null = null;
let voice: Voice | null = null;
let listening = false;
const params: JetParams = { gain: 0, freq: 0, q: 0 };

function ensureChain(m: Mixer): Chain {
  if (chain) return chain;
  const filter = m.ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = params.freq;
  filter.Q.value = params.q;
  const level = m.ctx.createGain();
  level.gain.value = params.gain;
  filter.connect(level).connect(m.sfx);
  chain = { filter, level };
  return chain;
}

// Each burst of throttle gets its own noise source behind its own gate, so a
// released voice can finish fading while the next one is already fading in.
function startVoice(m: Mixer, c: Chain, t: number): Voice {
  const src = m.ctx.createBufferSource();
  src.buffer = m.noise;
  src.loop = true;
  const gate = m.ctx.createGain();
  gate.gain.setValueAtTime(0, t);
  gate.gain.setTargetAtTime(1, t, GATE_IN_TC);
  src.connect(gate).connect(c.filter);
  src.start(t, Math.random() * 0.9);
  return { src, gate };
}

function releaseVoice(v: Voice, t: number): void {
  v.gate.gain.setTargetAtTime(0, t, GATE_OUT_TC);
  v.src.stop(t + GATE_TAIL);
  v.src.onended = () => v.gate.disconnect();
}

function sync(): void {
  const m = getMixer();
  // Not unlocked or the page is hidden: the ready listener calls back in.
  if (!m || !isRunning()) return;
  const t = m.ctx.currentTime;
  jetParams(paused ? 0 : target, params);
  if (params.gain === 0) {
    if (voice) {
      releaseVoice(voice, t);
      voice = null;
    }
    return;
  }
  const c = ensureChain(m);
  // Always glide, never jump: a released voice may still be fading through
  // this same filter.
  c.filter.frequency.setTargetAtTime(params.freq, t, SWEEP_TC);
  c.filter.Q.setTargetAtTime(params.q, t, SWEEP_TC);
  c.level.gain.setTargetAtTime(params.gain, t, LEVEL_TC);
  if (!voice) voice = startVoice(m, c, t);
}

/** Sets the whoosh from the applied emission: +1 full jet, −1 full intake, 0 silent. */
export function setEmit(emit: number): void {
  target = Number.isFinite(emit) ? emit : 0;
  if (!listening) {
    // Lazy start: a throttle held before the first gesture, or across a
    // backgrounded tab, picks up when the context starts running.
    listening = true;
    onAudioReady(sync);
  }
  sync();
}

/** Game pause: fades the whoosh out and brings it back at the held throttle. */
export function setPaused(p: boolean): void {
  paused = p;
  sync();
}

/** True while a whoosh voice is sounding (or fading in). For the audio dev page. */
export function isActive(): boolean {
  return voice !== null;
}
