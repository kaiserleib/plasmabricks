import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EventBus, type GameEvents } from '../engine/events';
import { attachAudio, resumeAudio, suspendAudio } from './index';
import { jetParams } from './jet';
import {
  clampPitch,
  pentatonicPitch,
  PITCH_MAX,
  PITCH_MIN,
  presetDuration,
  SFX,
  SFX_IDS,
  SFX_LIMITS,
  voicePitch,
  type SfxPreset,
  type SfxVoice,
} from './presets';

// A recording stand-in for the Web Audio graph: enough to see which
// frequencies and gains an `sfx` or `plasmaChanged` event schedules.
interface ParamCall {
  fn: string;
  value: number;
  time: number;
}
interface FakeParam {
  value: number;
  calls: ParamCall[];
}
interface FakeNode {
  kind: string;
  params: Record<string, FakeParam>;
  started: number | null;
  stopped: number | null;
}

const fake = vi.hoisted(() => {
  const state = { nodes: [] as unknown[], now: 10, running: true, ready: [] as (() => void)[] };

  function param(value: number) {
    const p = {
      value,
      calls: [] as { fn: string; value: number; time: number }[],
      setValueAtTime: (v: number, time: number) => rec('set', v, time),
      linearRampToValueAtTime: (v: number, time: number) => rec('linear', v, time),
      exponentialRampToValueAtTime: (v: number, time: number) => rec('exp', v, time),
      setTargetAtTime: (v: number, time: number) => rec('target', v, time),
    };
    function rec(fn: string, v: number, time: number) {
      p.calls.push({ fn, value: v, time });
      return p;
    }
    return p;
  }

  function node(kind: string, params: Record<string, number>) {
    const n = {
      kind,
      params: {} as Record<string, ReturnType<typeof param>>,
      started: null as number | null,
      stopped: null as number | null,
      type: '',
      buffer: null as unknown,
      loop: false,
      onended: null as (() => void) | null,
      connect: (dest: unknown) => dest,
      disconnect: () => {},
      setPeriodicWave: () => {},
      start: (t: number) => void (n.started = t),
      stop: (t: number) => void (n.stopped = t),
    };
    for (const [k, v] of Object.entries(params)) {
      n.params[k] = param(v);
      (n as unknown as Record<string, unknown>)[k] = n.params[k];
    }
    state.nodes.push(n);
    return n;
  }

  const ctx = {
    get currentTime() {
      return state.now;
    },
    sampleRate: 48000,
    state: 'running',
    createOscillator: () => node('osc', { frequency: 440 }),
    createBufferSource: () => node('noise', { playbackRate: 1 }),
    createGain: () => node('gain', { gain: 1 }),
    createBiquadFilter: () => node('filter', { frequency: 350, Q: 1 }),
    createStereoPanner: () => node('panner', { pan: 0 }),
    createPeriodicWave: () => ({}),
  };
  const bus = () => node('bus', { gain: 1 });
  const mixer = { ctx, master: bus(), sfx: bus(), music: bus(), noise: {} };
  return { state, mixer };
});

vi.mock('./audio', () => ({
  getMixer: () => fake.mixer,
  isRunning: () => fake.state.running,
  onAudioReady: (fn: () => void) => void fake.state.ready.push(fn),
  suspend: () => {},
  resume: () => {},
  isGamePaused: () => false,
  perceptualGain: (v: number) => v * v,
}));

const nodes = (kind: string) => (fake.state.nodes as FakeNode[]).filter((n) => n.kind === kind);
const firstValue = (n: FakeNode, p: string) => n.params[p]!.calls[0]!.value;
const lastCall = (n: FakeNode, p: string) => n.params[p]!.calls.at(-1)!;

// The contract other tickets emit via world.events 'sfx'.
const CONTRACT_IDS = [
  'ui_move',
  'ui_confirm',
  'ui_back',
  'serve',
  'paddle_hit',
  'wall_hit',
  'brick_hit',
  'brick_break',
  'steel_hit',
  'cell_burst',
  'bomb',
  'prism',
  'capsule_drop',
  'capsule_get',
  'effect_end',
  'extra_life',
  'ball_lost',
  'life_lost',
  'barrier_save',
  'energy_empty',
  'bumper',
  'combo_max',
  'level_clear',
  'game_over',
  'boss_hit',
  'boss_attack',
  'boss_down',
];

const presets = SFX as Record<string, SfxPreset>;
const peak = (p: SfxPreset) => Math.max(...p.map((v) => v.vol));
const summed = (p: SfxPreset) => p.reduce((s, v) => s + v.vol, 0);
const CHATTY = ['brick_break', 'brick_hit', 'wall_hit', 'paddle_hit'];
const HEAVY = ['bomb', 'boss_down'];

describe('sfx presets', () => {
  it('cover exactly the contract ids', () => {
    expect([...SFX_IDS].sort()).toEqual([...CONTRACT_IDS].sort());
  });

  it('are short', () => {
    for (const id of SFX_IDS) {
      const d = presetDuration(presets[id]!);
      expect(d, id).toBeGreaterThan(0);
      expect(d, id).toBeLessThan(1.5);
    }
    expect(presetDuration(presets.brick_break!)).toBeLessThan(0.12);
  });

  it('stay under the volume ceiling', () => {
    for (const id of SFX_IDS) {
      const heavy = HEAVY.includes(id);
      expect(peak(presets[id]!), id).toBeLessThanOrEqual(heavy ? 0.9 : 0.5);
      // Layers stack, so the sum is what reaches the compressor.
      expect(summed(presets[id]!), id).toBeLessThanOrEqual(heavy ? 2.5 : 1);
    }
  });

  it('keep the chatty ones quiet and voice-limited', () => {
    for (const id of CHATTY) {
      expect(summed(presets[id]!), id).toBeLessThanOrEqual(0.35);
      const limit = (SFX_LIMITS as Record<string, { perId: number; minGap: number }>)[id];
      expect(limit, id).toBeDefined();
      expect(limit!.minGap, id).toBeGreaterThanOrEqual(0.04);
    }
  });

  it('give bomb and boss_down weight', () => {
    for (const id of HEAVY) {
      expect(peak(presets[id]!)).toBeGreaterThanOrEqual(0.8);
      expect(Math.min(...presets[id]!.map((v) => v.freqEnd ?? v.freq))).toBeLessThan(60);
    }
  });

  it('shape level_clear as a rising arpeggio and ball_lost as a fall', () => {
    const arp = presets.level_clear![0]!.arp!;
    expect(arp.length).toBeGreaterThanOrEqual(6);
    for (let i = 1; i < arp.length; i++) expect(arp[i]!).toBeGreaterThan(arp[i - 1]!);
    for (const v of presets.ball_lost!) expect(v.freqEnd!).toBeLessThan(v.freq);
  });

  it('never slide to a zero pitch or cutoff (exponential ramps need > 0)', () => {
    for (const id of SFX_IDS) {
      for (const v of presets[id]!) {
        expect(v.freq).toBeGreaterThan(0);
        if (v.freqEnd !== undefined) expect(v.freqEnd).toBeGreaterThan(0);
        if (v.lowpassEnd !== undefined) expect(v.lowpassEnd).toBeGreaterThan(0);
      }
    }
  });

  it('start every tonal layer on an A minor pentatonic note', () => {
    const scale = [0, 3, 5, 7, 10];
    for (const id of SFX_IDS) {
      for (const v of presets[id]!) {
        if (v.wave === 'noise') continue;
        const semis = 12 * Math.log2(v.freq / 440);
        const off = Math.abs(semis - Math.round(semis));
        expect(off, `${id} ${v.freq} Hz`).toBeLessThan(0.1);
        expect(scale, `${id} ${v.freq} Hz`).toContain(((Math.round(semis) % 12) + 12) % 12);
      }
    }
  });
});

describe('presetDuration', () => {
  it('accounts for delay and repeats', () => {
    expect(
      presetDuration([{ wave: 'square', freq: 100, decay: 0.1, release: 0, delay: 0.2, vol: 1 }]),
    ).toBeCloseTo(0.3);
    expect(
      presetDuration([
        { wave: 'noise', freq: 1, decay: 0.1, release: 0, repeat: 3, repeatRate: 0.05, vol: 1 },
      ]),
    ).toBeCloseTo(0.2);
  });
});

describe('pitch', () => {
  const tone: SfxVoice = { wave: 'triangle', freq: 440, decay: 0.1, vol: 0.1, repeatPitch: 0.5 };
  const hiss: SfxVoice = { wave: 'noise', freq: 1, decay: 0.1, vol: 0.1, repeatPitch: 0.5 };

  it('scales tonal voices and leaves noise alone', () => {
    expect(voicePitch(tone, 1)).toBe(1);
    expect(voicePitch(tone, 2)).toBe(2);
    expect(voicePitch(tone, 2, 2)).toBeCloseTo(0.5);
    expect(voicePitch(hiss, 2)).toBe(1);
    expect(voicePitch(hiss, 2, 1)).toBeCloseTo(0.5);
  });

  it('clamps nonsense to something playable', () => {
    expect(clampPitch(undefined)).toBe(1);
    expect(clampPitch(0)).toBe(1);
    expect(clampPitch(-2)).toBe(1);
    expect(clampPitch(NaN)).toBe(1);
    expect(clampPitch(Infinity)).toBe(1);
    expect(clampPitch(1.5)).toBe(1.5);
    expect(clampPitch(100)).toBe(PITCH_MAX);
    expect(clampPitch(0.01)).toBe(PITCH_MIN);
  });

  it('steps up the minor pentatonic scale', () => {
    expect(pentatonicPitch(0)).toBe(1);
    expect(pentatonicPitch(-3)).toBe(1);
    expect(pentatonicPitch(1)).toBeCloseTo(Math.pow(2, 3 / 12));
    expect(pentatonicPitch(4)).toBeCloseTo(Math.pow(2, 10 / 12));
    expect(pentatonicPitch(5)).toBeCloseTo(2);
    expect(pentatonicPitch(12)).toBeCloseTo(4 * Math.pow(2, 5 / 12));
    // A full ×16 combo (15 steps) stays inside the playable range.
    expect(pentatonicPitch(15)).toBeLessThanOrEqual(PITCH_MAX);
    for (let i = 1; i < 16; i++) expect(pentatonicPitch(i)).toBeGreaterThan(pentatonicPitch(i - 1));
  });
});

describe('attachAudio', () => {
  let events: EventBus<GameEvents>;
  let detach: () => void;

  beforeEach(() => {
    // Move well past every limiter gap and fade tail left by the previous test.
    fake.state.now += 10;
    fake.state.running = true;
    events = new EventBus<GameEvents>();
    detach = attachAudio(events);
    fake.state.nodes.length = 0;
  });

  it('plays an sfx event at the pitch it carries', () => {
    events.emit('sfx', { id: 'brick_break' });
    const plain = nodes('osc').map((n) => firstValue(n, 'frequency'));
    expect(plain).toEqual([440, 880]);
    const plainCutoff = firstValue(nodes('filter')[0]!, 'frequency');

    fake.state.now += 1;
    fake.state.nodes.length = 0;
    events.emit('sfx', { id: 'brick_break', x: 200, pitch: 1.5 });
    expect(nodes('osc').map((n) => firstValue(n, 'frequency'))).toEqual([660, 1320]);
    // The low-pass tracks the pitch; the noise click does not move.
    expect(firstValue(nodes('filter')[0]!, 'frequency')).toBeCloseTo(plainCutoff * 1.5);
    expect(firstValue(nodes('noise')[0]!, 'playbackRate')).toBe(1);
    expect(nodes('panner')).toHaveLength(1);
    detach();
  });

  it('pitches slides and arpeggios too', () => {
    events.emit('sfx', { id: 'ball_lost', pitch: 2 });
    const fall = nodes('osc')[0]!.params.frequency!.calls;
    expect(fall[0]!.value).toBe(880);
    expect(fall[1]).toMatchObject({ fn: 'exp', value: 220 });

    fake.state.nodes.length = 0;
    events.emit('sfx', { id: 'effect_end', pitch: 2 });
    const steps = nodes('osc')[0]!.params.frequency!.calls.map((c) => c.value);
    expect(steps[0]).toBe(1318);
    expect(steps[2]).toBeCloseTo(1318 * Math.pow(2, -7 / 12));
    detach();
  });

  it('stops playing after detach', () => {
    detach();
    events.emit('sfx', { id: 'serve' });
    events.emit('plasmaChanged', { emit: 1 });
    expect(fake.state.nodes).toHaveLength(0);
  });

  it('drives the jet whoosh from plasmaChanged and fades rather than cuts', () => {
    events.emit('plasmaChanged', { emit: 0.5 });
    const src = nodes('noise')[0]!;
    const filter = nodes('filter')[0]!;
    const [gate, level] = [nodes('gain').at(-1)!, nodes('gain')[0]!];
    expect(src.started).toBe(fake.state.now);
    expect(src.stopped).toBeNull();
    // Fade in from silence, never a step.
    expect(gate.params.gain!.calls.map((c) => [c.fn, c.value])).toEqual([
      ['set', 0],
      ['target', 1],
    ]);
    const half = jetParams(0.5);
    expect(lastCall(filter, 'frequency')).toMatchObject({ fn: 'target', value: half.freq });

    // Throttle changes glide the same voice instead of starting another.
    fake.state.now += 0.5;
    events.emit('plasmaChanged', { emit: 1 });
    expect(nodes('noise')).toHaveLength(1);
    expect(lastCall(filter, 'frequency').value).toBeGreaterThan(half.freq);
    expect(lastCall(level, 'gain')).toMatchObject({ fn: 'target', value: jetParams(1).gain });

    fake.state.now += 0.5;
    events.emit('plasmaChanged', { emit: -1 });
    expect(nodes('noise')).toHaveLength(1);
    expect(lastCall(filter, 'frequency').value).toBeLessThan(half.freq);

    fake.state.now += 0.5;
    events.emit('plasmaChanged', { emit: 0 });
    expect(lastCall(gate, 'gain')).toMatchObject({ fn: 'target', value: 0, time: fake.state.now });
    expect(src.stopped).toBeGreaterThan(fake.state.now + 0.2);
    detach();
  });

  it('silences the whoosh on pause, restores it on resume, and on detach', () => {
    events.emit('plasmaChanged', { emit: 1 });
    const first = nodes('noise')[0]!;
    suspendAudio();
    expect(first.stopped).not.toBeNull();

    fake.state.now += 1;
    resumeAudio();
    expect(nodes('noise')).toHaveLength(2);
    const second = nodes('noise')[1]!;
    expect(second.stopped).toBeNull();

    detach();
    expect(second.stopped).not.toBeNull();
  });

  it('waits for the audio context and starts when it is ready', () => {
    fake.state.running = false;
    events.emit('plasmaChanged', { emit: 1 });
    expect(nodes('noise')).toHaveLength(0);
    fake.state.running = true;
    for (const fn of fake.state.ready) fn();
    expect(nodes('noise')).toHaveLength(1);
    detach();
  });
});

describe('jetParams', () => {
  it('is silent at rest', () => {
    expect(jetParams(0).gain).toBe(0);
    expect(jetParams(0.01).gain).toBe(0);
    expect(jetParams(NaN).gain).toBe(0);
  });

  it('sweeps the jet band up and louder with the throttle', () => {
    let prev = jetParams(0.1);
    for (let e = 0.2; e <= 1.001; e += 0.1) {
      const p = jetParams(e);
      expect(p.freq).toBeGreaterThan(prev.freq);
      expect(p.gain).toBeGreaterThan(prev.gain);
      prev = p;
    }
    expect(jetParams(5)).toEqual(jetParams(1));
  });

  it('makes the intake lower and hollower than the jet', () => {
    for (const a of [0.1, 0.5, 1]) {
      const jet = jetParams(a);
      const intake = jetParams(-a);
      expect(intake.gain).toBeGreaterThan(0);
      expect(intake.freq).toBeLessThan(jet.freq);
      expect(intake.q).toBeGreaterThan(jet.q * 2);
    }
    expect(jetParams(-1).freq).toBeLessThanOrEqual(jetParams(0.02).freq + 1);
  });

  it('reuses the scratch object it is given', () => {
    const out = { gain: 0, freq: 0, q: 0 };
    expect(jetParams(0.7, out)).toBe(out);
  });
});
