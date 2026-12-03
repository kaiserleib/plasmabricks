import { getMixer, onAudioReady } from './audio';
import { DRUMS, FLAG_ACCENT, FLAG_SLIDE, midiToFreq } from './notes';
import {
  advanceCursor,
  compileSong,
  type CompiledSong,
  FLAG_LEGATO,
  type Instrument,
  scheduleWindow,
  type SongCursor,
  type SongDef,
  type VoiceName,
  VOICES,
  type Wave,
} from './song';
import { SONGS } from './songs';
import { kickWave, pulseWave } from './waves';

/** How far ahead of the audio clock notes are scheduled, and how often the timer wakes. */
const LOOKAHEAD = 0.12;
const TIMER_MS = 25;
/** Gap at the end of each note so repeated notes re-articulate. */
const NOTE_GAP = 0.006;
const VIBRATO_RATE = 5.5;
/** Sidechain: time constants of the dip and of the recovery after each kick. */
const DUCK_ATTACK = 0.004;
const DUCK_HOLD = 0.03;
const DUCK_RELEASE = 0.085;
const MAX_CUTOFF = 16000;

/** What a song plays into: the live mixer, or an offline context for analysis. */
export interface AudioSink {
  ctx: BaseAudioContext;
  music: AudioNode;
  /** White noise shared by every noise voice. */
  noise: AudioBuffer;
}

const compiled = new Map<string, CompiledSong>();
function song(id: string): CompiledSong | null {
  let c = compiled.get(id);
  if (!c) {
    const def = SONGS[id];
    if (!def) return null;
    c = compileSong(def);
    compiled.set(id, c);
  }
  return c;
}

interface Voice {
  /** One oscillator, or one per chord note on the chord channels. */
  oscs: OscillatorNode[];
  /** Chord channels: a gate per oscillator, closed for notes a smaller chord doesn't use. */
  gates: GainNode[];
  env: GainNode;
  vib: GainNode | null;
  filter: BiquadFilterNode | null;
  duck: GainNode | null;
  inst: Instrument;
}

/** The house kit: persistent voices driven by automation, so 16th hats allocate nothing. */
interface Kit {
  kick: OscillatorNode;
  kickEnv: GainNode;
  hatEnv: GainNode;
  clapEnv: GainNode;
  upFilter: BiquadFilterNode;
  upEnv: GainNode;
}

const OSC_TYPE: Record<Exclude<Wave, 'pulse'>, OscillatorType> = {
  triangle: 'triangle',
  saw: 'sawtooth',
  square: 'square',
  sine: 'sine',
};

/** One running song: persistent channel oscillators fed by automation, like a sound chip. */
class Playback {
  readonly out: GainNode;
  private readonly voices: Partial<Record<VoiceName, Voice>> = {};
  private readonly drums: GainNode;
  private readonly lfo: OscillatorNode | null = null;
  private readonly delayIn: GainNode | null = null;
  private readonly kit: Kit | null = null;
  /** Everything that must be stopped with the song. */
  private readonly sources: AudioScheduledSourceNode[] = [];
  private readonly cursor: SongCursor = { entry: 0, step: 0, done: false };
  private nextTime: number;
  /** Re-anchor filter sweeps mid-pattern after a rebase. */
  private resweep = false;
  /** The step most recently scheduled, for position displays. */
  posEntry = 0;
  posStep = 0;
  stopAt = Infinity;

  constructor(
    private readonly m: AudioSink,
    readonly song: CompiledSong,
    start: number,
    gain: number,
  ) {
    const { ctx } = m;
    this.out = ctx.createGain();
    this.out.gain.value = gain;
    this.out.connect(m.music);
    const def = song.def;
    if (VOICES.some((v) => song.uses[v] && def[v]?.vibrato)) {
      this.lfo = ctx.createOscillator();
      this.lfo.frequency.value = VIBRATO_RATE;
      this.source(this.lfo, start);
    }
    if (def.delay) {
      this.delayIn = ctx.createGain();
      const delay = ctx.createDelay(2);
      delay.delayTime.value = def.delay.steps * song.stepDur;
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = def.delay.tone ?? 3000;
      const fb = ctx.createGain();
      fb.gain.value = def.delay.feedback;
      this.delayIn.connect(delay).connect(tone).connect(fb).connect(delay);
      tone.connect(this.out);
    }
    let chordSize = 1;
    for (const c of song.chords) chordSize = Math.max(chordSize, c.length);
    for (const name of VOICES) {
      const inst = def[name];
      if (!inst || !song.uses[name]) continue;
      const chord = name === 'stab' || name === 'pad';
      const n = chord ? Math.min(chordSize, inst.chordNotes ?? chordSize) : 1;
      this.voices[name] = this.voice(inst, name === 'tri' ? 'triangle' : 'pulse', n, chord, start);
    }
    this.drums = ctx.createGain();
    this.drums.gain.value = def.drums;
    this.drums.connect(this.out);
    if (song.kit) this.kit = this.makeKit(start);
    this.nextTime = start;
  }

  private source(node: AudioScheduledSourceNode, start: number): void {
    node.start(start);
    this.sources.push(node);
  }

  private voice(inst: Instrument, chip: Wave, count: number, chord: boolean, start: number): Voice {
    const { ctx } = this.m;
    const env = ctx.createGain();
    env.gain.value = 0;
    let head: AudioNode = env;
    let filter: BiquadFilterNode | null = null;
    if (inst.cutoff !== undefined) {
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = inst.cutoff;
      filter.Q.value = inst.q ?? 0.7;
      filter.connect(env);
      head = filter;
      if (inst.lfoBars && inst.lfoDepth) {
        const { stepDur, def } = this.song;
        const sweep = ctx.createOscillator();
        sweep.frequency.value = 1 / (inst.lfoBars * 4 * def.stepsPerBeat * stepDur);
        const depth = ctx.createGain();
        depth.gain.value = inst.lfoDepth * 1200;
        sweep.connect(depth).connect(filter.detune);
        this.source(sweep, start);
      }
    }
    let tail: AudioNode = env;
    let duck: GainNode | null = null;
    if (inst.duck) {
      duck = ctx.createGain();
      env.connect(duck);
      tail = duck;
    }
    tail.connect(this.out);
    if (inst.send && this.delayIn) {
      const send = ctx.createGain();
      send.gain.value = inst.send;
      tail.connect(send).connect(this.delayIn);
    }
    let vib: GainNode | null = null;
    if (inst.vibrato && this.lfo) {
      vib = ctx.createGain();
      vib.gain.value = 0;
      this.lfo.connect(vib);
    }
    const wave = inst.wave ?? chip;
    const oscs: OscillatorNode[] = [];
    const gates: GainNode[] = [];
    for (let i = 0; i < count; i++) {
      const osc = ctx.createOscillator();
      if (wave === 'pulse') osc.setPeriodicWave(pulseWave(ctx, inst.duty ?? 0.5));
      else osc.type = OSC_TYPE[wave];
      vib?.connect(osc.detune);
      if (chord) {
        const gate = ctx.createGain();
        gate.gain.value = 0;
        osc.connect(gate).connect(head);
        gates.push(gate);
      } else {
        osc.connect(head);
      }
      this.source(osc, start);
      oscs.push(osc);
    }
    return { oscs, gates, env, vib, filter, duck, inst };
  }

  private makeKit(start: number): Kit {
    const { ctx, noise } = this.m;
    const env = (): GainNode => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(this.drums);
      return g;
    };
    const band = (type: BiquadFilterType, freq: number, q: number): BiquadFilterNode => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      return f;
    };
    const kick = ctx.createOscillator();
    kick.setPeriodicWave(kickWave(ctx));
    kick.frequency.value = 46;
    const kickEnv = env();
    kick.connect(kickEnv);
    this.source(kick, start);

    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const hatEnv = env();
    src.connect(band('highpass', 8000, 0.7)).connect(hatEnv);
    const clapEnv = env();
    src.connect(band('bandpass', 1400, 0.9)).connect(clapEnv);
    const upFilter = band('bandpass', 400, 2.5);
    const upEnv = env();
    src.connect(upFilter).connect(upEnv);
    this.source(src, start);
    return { kick, kickEnv, hatEnv, clapEnv, upFilter, upEnv };
  }

  // Bound once so the 25 ms pump doesn't allocate closures.
  private readonly skipStep = (): boolean => {
    if (this.cursor.done) return false;
    advanceCursor(this.song, this.cursor);
    return true;
  };

  private readonly playStep = (t: number): boolean => {
    if (this.cursor.done) return false;
    this.step(t);
    advanceCursor(this.song, this.cursor);
    return true;
  };

  /**
   * Continues the song from its cursor at `t`, dropping whatever was already
   * scheduled past now. Used when un-pausing: the clock kept running, the song
   * didn't.
   */
  rebase(now: number, t: number): void {
    this.nextTime = t;
    this.resweep = true;
    const zero = (p: AudioParam, v: number): void => {
      p.cancelScheduledValues(now);
      p.setValueAtTime(v, now);
    };
    for (const name of VOICES) {
      const v = this.voices[name];
      if (!v) continue;
      zero(v.env.gain, 0);
      if (v.vib) zero(v.vib.gain, 0);
      if (v.duck) zero(v.duck.gain, 1);
      if (v.filter) {
        zero(v.filter.frequency, v.inst.cutoff!);
        v.filter.detune.cancelScheduledValues(now);
      }
      for (const o of v.oscs) o.frequency.cancelScheduledValues(now);
      for (const g of v.gates) g.gain.cancelScheduledValues(now);
    }
    const k = this.kit;
    if (k) {
      zero(k.kickEnv.gain, 0);
      zero(k.hatEnv.gain, 0);
      zero(k.clapEnv.gain, 0);
      zero(k.upEnv.gain, 0);
      k.kick.frequency.cancelScheduledValues(now);
      k.upFilter.frequency.cancelScheduledValues(now);
    }
  }

  get finished(): boolean {
    return this.m.ctx.currentTime > this.stopAt;
  }

  /** Schedules every step that starts before `horizon`. */
  pump(now: number, horizon: number): void {
    const stepDur = this.song.stepDur;
    // If the timer stalled (throttled tab), skip the missed steps silently so
    // the song stays on its time grid instead of bunching notes up.
    this.nextTime = scheduleWindow(this.nextTime, stepDur, now - 0.01, this.skipStep);
    const until = Math.min(horizon, this.stopAt);
    this.nextTime = scheduleWindow(this.nextTime, stepDur, until, this.playStep);
    if (this.cursor.done && this.stopAt === Infinity) this.stop(this.nextTime + 1.2);
  }

  private step(grid: number): void {
    const { song } = this;
    const entry = song.entries[this.cursor.entry]!;
    const p = entry.pattern;
    const i = this.cursor.step;
    this.posEntry = this.cursor.entry;
    this.posStep = i;
    const swing = song.swing;
    const t = i & 1 ? grid + swing : grid;
    if (i === 0 || this.resweep) {
      this.resweep = false;
      this.sweep(p.sweep, i / p.steps, grid, grid + (p.steps - i) * song.stepDur);
    }
    for (const name of VOICES) {
      const track = p[name];
      if (!track) continue;
      const note = track.notes[i]!;
      if (note < 0) continue;
      const v = this.voices[name]!;
      const len = track.lengths[i]!;
      const flags = track.flags[i]!;
      // Measure the note on the swung grid so it ends before the next one starts.
      const endOdd = ((i + len) & 1) === 1;
      const dur = len * song.stepDur + (endOdd ? swing : 0) - (i & 1 ? swing : 0);
      if (v.gates.length > 0) {
        const chord = song.chords[note]!;
        for (let n = 0; n < v.oscs.length; n++) {
          const on = n < chord.length;
          v.gates[n]!.gain.setValueAtTime(on ? 1 : 0, t);
          if (on) v.oscs[n]!.frequency.setValueAtTime(midiToFreq(chord[n]! + entry.transpose), t);
        }
      } else {
        const f = v.oscs[0]!.frequency;
        const hz = midiToFreq(note + entry.transpose);
        if (flags & FLAG_SLIDE) f.setTargetAtTime(hz, t, (v.inst.glide ?? 0.06) / 3);
        else f.setValueAtTime(hz, t);
      }
      this.note(v, t, dur, flags);
    }
    for (let l = 0; l < p.lanes.length; l++) {
      const hit = p.lanes[l]![i]!;
      if (hit >= 0) this.drum(hit, t);
    }
  }

  private sweep(
    sw: CompiledSong['entries'][number]['pattern']['sweep'],
    frac: number,
    t: number,
    end: number,
  ): void {
    for (const name of VOICES) {
      const v = this.voices[name];
      if (!v?.filter) continue;
      const d = v.filter.detune;
      const range = sw?.[name];
      if (range) {
        d.setValueAtTime((range[0] + (range[1] - range[0]) * frac) * 1200, t);
        d.linearRampToValueAtTime(range[1] * 1200, end);
      } else {
        d.setValueAtTime(0, t);
      }
    }
  }

  private note(v: Voice, t: number, dur: number, flags: number): void {
    const { inst } = v;
    const slide = (flags & FLAG_SLIDE) !== 0;
    const legato = (flags & FLAG_LEGATO) !== 0;
    const accent = flags & FLAG_ACCENT ? (inst.accent ?? 1.35) : 1;
    const vol = inst.vol * accent;
    // A note the next one slides out of holds right up to it, with no release.
    const end = legato ? t + dur : t + dur - NOTE_GAP;
    const a = Math.min(inst.attack, dur * 0.25);
    const r = legato ? 0 : Math.min(inst.release, dur * 0.3);
    const decEnd = Math.min(t + a + inst.decay, end - r);
    const sus = vol * inst.sustain;
    const g = v.env.gain;
    if (slide) {
      // 303-style: the envelope doesn't retrigger, only the pitch moves.
      g.setValueAtTime(sus, t);
    } else {
      g.setValueAtTime(0, t);
      g.linearRampToValueAtTime(vol, t + a);
      g.linearRampToValueAtTime(sus, decEnd);
    }
    g.setValueAtTime(sus, end - r);
    if (!legato) g.linearRampToValueAtTime(0, end);

    if (v.filter && inst.envAmt && !slide) {
      const base = inst.cutoff!;
      const f = v.filter.frequency;
      const open = base * Math.pow(2, inst.envAmt * (accent > 1 ? 1.25 : 1));
      f.setValueAtTime(Math.min(open, MAX_CUTOFF), t);
      f.setTargetAtTime(base, t + a, (inst.envDecay ?? 0.15) / 3);
    }

    // Delayed vibrato on held notes is the SNES-lead sound.
    if (v.vib) {
      const vg = v.vib.gain;
      vg.setValueAtTime(0, t);
      const vd = inst.vibratoDelay ?? 0.25;
      if (inst.vibrato && dur > vd + 0.1) {
        vg.setValueAtTime(0, t + vd);
        vg.linearRampToValueAtTime(inst.vibrato, Math.min(t + vd + 0.15, end));
      }
    }
  }

  /** Sidechain pump: every ducked channel dips on the kick and swells back before the off-beat. */
  private duck(t: number): void {
    for (const name of VOICES) {
      const v = this.voices[name];
      if (!v?.duck) continue;
      const g = v.duck.gain;
      g.setTargetAtTime(1 - v.inst.duck!, Math.max(0, t - 0.01), DUCK_ATTACK);
      g.setTargetAtTime(1, t + DUCK_HOLD, DUCK_RELEASE);
    }
  }

  // Kit envelopes use setTargetAtTime throughout: unlike a ramp, it yields
  // cleanly to the next hit when that lands before the tail has finished.
  private kitHit(k: Kit, kind: number, t: number): void {
    switch (kind) {
      case DRUMS.K: {
        // Sine sweep: a fast pitch drop is the click, the tail is the body.
        const f = k.kick.frequency;
        f.setValueAtTime(190, t);
        f.setTargetAtTime(46, t, 0.02);
        const g = k.kickEnv.gain;
        g.setTargetAtTime(1, t, 0.0015);
        g.setTargetAtTime(0, t + 0.05, 0.07);
        break;
      }
      case DRUMS.p: {
        // Three quick bursts then a tail: many hands, not one snare.
        const g = k.clapEnv.gain;
        g.setValueAtTime(1.1, t);
        g.setTargetAtTime(0.1, t + 0.001, 0.004);
        g.setValueAtTime(1.1, t + 0.012);
        g.setTargetAtTime(0.1, t + 0.013, 0.004);
        g.setValueAtTime(1.3, t + 0.024);
        g.setTargetAtTime(0, t + 0.025, 0.055);
        break;
      }
      case DRUMS.x:
        this.hat(k, t, 0.26, 0.008);
        break;
      case DRUMS.H:
        this.hat(k, t, 0.45, 0.012);
        break;
      case DRUMS.O:
        this.hat(k, t, 0.55, 0.04);
        break;
      case DRUMS.u: {
        // Two bars of rising filtered noise into a drop.
        const len = 32 * this.song.stepDur;
        const f = k.upFilter.frequency;
        f.setValueAtTime(350, t);
        f.exponentialRampToValueAtTime(9000, t + len);
        const g = k.upEnv.gain;
        g.setValueAtTime(0.004, t);
        g.exponentialRampToValueAtTime(0.3, t + len);
        g.setTargetAtTime(0, t + len, 0.015);
        break;
      }
    }
  }

  private hat(k: Kit, t: number, vol: number, tc: number): void {
    const g = k.hatEnv.gain;
    g.setValueAtTime(vol, t);
    g.setTargetAtTime(0, t + 0.002, tc);
  }

  private drum(kind: number, t: number): void {
    if (kind === DRUMS.k || kind === DRUMS.K || kind === DRUMS.d) this.duck(t);
    if (kind >= DRUMS.K && kind !== DRUMS.r) {
      if (this.kit) this.kitHit(this.kit, kind, t);
      return;
    }
    const { ctx, noise } = this.m;
    const tone = (type: OscillatorType, f0: number, f1: number, vol: number, len: number) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + len * 0.7);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + len);
      o.connect(g).connect(this.drums);
      o.start(t);
      o.stop(t + len + 0.02);
    };
    const hiss = (filter: BiquadFilterType, freq: number, vol: number, len: number) => {
      const n = ctx.createBufferSource();
      n.buffer = noise;
      n.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = filter;
      f.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + len);
      n.connect(f).connect(g).connect(this.drums);
      n.start(t, Math.random() * 0.9);
      n.stop(t + len + 0.02);
    };
    switch (kind) {
      case DRUMS.k:
        tone('sine', 170, 42, 1, 0.2);
        hiss('lowpass', 2500, 0.25, 0.02);
        break;
      case DRUMS.s:
        tone('triangle', 240, 140, 0.5, 0.08);
        hiss('highpass', 1200, 0.55, 0.16);
        break;
      case DRUMS.h:
        hiss('highpass', 7500, 0.3, 0.035);
        break;
      case DRUMS.o:
        hiss('highpass', 6500, 0.28, 0.2);
        break;
      case DRUMS.c:
        hiss('highpass', 3500, 0.45, 1.1);
        hiss('bandpass', 9000, 0.2, 0.6);
        break;
      case DRUMS.t:
        tone('triangle', 260, 90, 0.8, 0.18);
        break;
      case DRUMS.r:
        tone('triangle', 1750, 1300, 0.3, 0.03);
        hiss('bandpass', 3200, 0.18, 0.02);
        break;
    }
  }

  stop(at: number, fade = 0.03): void {
    if (at >= this.stopAt) return;
    const g = this.out.gain;
    const now = this.m.ctx.currentTime;
    const from = Math.max(at - fade, now);
    g.cancelScheduledValues(from);
    g.setValueAtTime(g.value, from);
    g.linearRampToValueAtTime(0, at);
    this.stopAt = at;
    for (const s of this.sources) s.stop(at + 0.05);
  }

  fadeIn(seconds: number): void {
    const g = this.out.gain;
    const now = this.m.ctx.currentTime;
    g.setValueAtTime(0, now);
    g.linearRampToValueAtTime(1, now + seconds);
  }

  dispose(): void {
    this.out.disconnect();
  }
}

let current: Playback | null = null;
const fading: Playback[] = [];
let pending: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let paused = false;

function pumpAll(): void {
  timer = null;
  const m = getMixer();
  if (!m || paused) return;
  const now = m.ctx.currentTime;
  const horizon = now + LOOKAHEAD;
  if (current) {
    current.pump(now, horizon);
    if (current.finished) {
      current.dispose();
      current = null;
    }
  }
  for (let i = fading.length - 1; i >= 0; i--) {
    const pb = fading[i]!;
    pb.pump(now, horizon);
    if (pb.finished) {
      pb.dispose();
      fading.splice(i, 1);
    }
  }
  if (current || fading.length > 0) timer = setTimeout(pumpAll, TIMER_MS);
}

function ensureTimer(): void {
  if (timer === null) pumpAll();
}

function begin(id: string, fadeSeconds: number): void {
  const m = getMixer();
  const s = song(id);
  if (!s) {
    if (import.meta.env.DEV) console.warn(`audio: unknown song "${id}"`);
    return;
  }
  if (!m || m.ctx.state !== 'running') {
    // Not unlocked yet: remember the request and start on unlock.
    pending = id;
    return;
  }
  pending = null;
  const start = m.ctx.currentTime + 0.05;
  current = new Playback(m, s, start, fadeSeconds > 0 ? 0 : 1);
  if (fadeSeconds > 0) current.fadeIn(fadeSeconds);
  ensureTimer();
}

function retire(fadeSeconds: number): void {
  if (!current) return;
  const m = getMixer()!;
  current.stop(m.ctx.currentTime + Math.max(fadeSeconds, 0.03), Math.max(fadeSeconds, 0.03));
  fading.push(current);
  current = null;
  ensureTimer();
}

/** Starts a song immediately. A no-op if that song is already playing. */
export function playSong(id: string): void {
  if (current?.song.def.id === id && current.stopAt === Infinity) return;
  pending = null;
  retire(0.03);
  begin(id, 0);
}

/** Crossfades from whatever is playing to `id` over `seconds`. */
export function fadeTo(id: string, seconds: number): void {
  if (current?.song.def.id === id && current.stopAt === Infinity) return;
  pending = null;
  retire(seconds);
  begin(id, seconds);
}

export function stop(fadeSeconds = 0.03): void {
  pending = null;
  retire(fadeSeconds);
}

/**
 * Game pause: stops scheduling so the song holds its place; the mixer mutes
 * the music bus meanwhile. Resuming re-anchors the song at the current time.
 */
export function setPaused(p: boolean): void {
  if (p === paused) return;
  paused = p;
  if (p) return;
  const m = getMixer();
  if (m && current) {
    const now = m.ctx.currentTime;
    current.rebase(now, now + 0.06);
  }
  if (current || fading.length > 0) ensureTimer();
}

export function currentSong(): string | null {
  return current && current.stopAt === Infinity ? current.song.def.id : pending;
}

export interface SongPosition {
  id: string;
  /** Index into the song's order, and how many entries it has. */
  entry: number;
  entries: number;
  /** Pattern name at that entry and its transposition in semitones. */
  pattern: string;
  transpose: number;
  /** Step within the pattern, and the pattern's length. */
  step: number;
  steps: number;
  /** Steps per bar, for showing bar:beat. */
  barSteps: number;
}

const position: SongPosition = {
  id: '',
  entry: 0,
  entries: 0,
  pattern: '',
  transpose: 0,
  step: 0,
  steps: 0,
  barSteps: 16,
};

/**
 * Where the playing song is, for tools. Returns a shared object (don't keep
 * it); it runs up to the scheduling lookahead ahead of what is audible.
 */
export function songPosition(): SongPosition | null {
  if (!current || current.stopAt !== Infinity) return null;
  const s = current.song;
  const e = s.entries[current.posEntry]!;
  position.id = s.def.id;
  position.entry = current.posEntry;
  position.entries = s.entries.length;
  position.pattern = e.name;
  position.transpose = e.transpose;
  position.step = current.posStep;
  position.steps = e.pattern.steps;
  position.barSteps = s.def.stepsPerBeat * 4;
  return position;
}

/**
 * Renders a song from its start into a mono buffer without playing it, for
 * loudness and spectrum checks in tools. Schedules the whole span up front.
 */
export function renderSong(
  def: SongDef,
  seconds: number,
  sampleRate = 44100,
): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * sampleRate), sampleRate);
  const noise = ctx.createBuffer(1, sampleRate, sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const pb = new Playback({ ctx, music: ctx.destination, noise }, compileSong(def), 0, 1);
  pb.pump(0, seconds);
  return ctx.startRendering();
}

onAudioReady(() => {
  if (pending && !current) begin(pending, 0);
  // The timer may have idled while the context was suspended.
  if (current || fading.length > 0) ensureTimer();
});
