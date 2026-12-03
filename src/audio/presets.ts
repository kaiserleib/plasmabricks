/**
 * sfxr-style voice parameters. A preset layers one or more voices; punchy
 * hits pair a pitched transient with a noise body.
 */
export interface SfxVoice {
  wave: 'square' | 'saw' | 'triangle' | 'sine' | 'noise';
  /** Start pitch in Hz. For noise: playback rate, 1 = full-band white noise. */
  freq: number;
  /** Pitch at the end of `slide` seconds (exponential). */
  freqEnd?: number;
  /** Defaults to the whole envelope. */
  slide?: number;
  /** Square only. */
  duty?: 0.125 | 0.25 | 0.5;
  attack?: number;
  decay: number;
  /** Fraction of `vol` held for `hold` seconds after the decay. */
  sustain?: number;
  hold?: number;
  release?: number;
  vol: number;
  /** Vibrato as a fraction of the pitch, e.g. 0.05. */
  vibrato?: number;
  vibratoRate?: number;
  /** Low-pass cutoff, optionally swept to `lowpassEnd` over the envelope. */
  lowpass?: number;
  lowpassEnd?: number;
  highpass?: number;
  /** Semitone offsets applied every `arpRate` seconds, like sfxr's "change". */
  arp?: number[];
  arpRate?: number;
  /** Re-triggers the whole voice this many times in total. */
  repeat?: number;
  repeatRate?: number;
  /** Per-repeat pitch multiplier, for rising or falling repeats. */
  repeatPitch?: number;
  /** Seconds after the preset starts. */
  delay?: number;
}

export type SfxPreset = readonly SfxVoice[];

export function voiceLength(v: SfxVoice): number {
  return (v.attack ?? 0) + v.decay + (v.hold ?? 0) + (v.release ?? 0.01);
}

/** Seconds from start until the last layer and repeat has finished. */
export function presetDuration(p: SfxPreset): number {
  let end = 0;
  for (const v of p) {
    const reps = v.repeat ?? 1;
    const t = (v.delay ?? 0) + (reps - 1) * (v.repeatRate ?? 0) + voiceLength(v);
    if (t > end) end = t;
  }
  return end;
}

export const PITCH_MIN = 0.25;
export const PITCH_MAX = 8;

/** Sanitises an `sfx` event's pitch: missing or nonsense plays as written. */
export function clampPitch(pitch: number | undefined): number {
  if (pitch === undefined || !(pitch > 0) || !Number.isFinite(pitch)) return 1;
  return pitch < PITCH_MIN ? PITCH_MIN : pitch > PITCH_MAX ? PITCH_MAX : pitch;
}

/**
 * Frequency multiplier for one voice on its `rep`-th repeat. Noise layers
 * ignore the event pitch so a pitched-up pluck keeps the same click.
 */
export function voicePitch(v: SfxVoice, pitch: number, rep = 0): number {
  const base = v.repeatPitch === undefined || rep === 0 ? 1 : Math.pow(v.repeatPitch, rep);
  return v.wave === 'noise' ? base : base * pitch;
}

const PENTATONIC = [0, 3, 5, 7, 10];

/**
 * Pitch multiplier `step` notes up the minor pentatonic scale (0 = as written,
 * 5 = an octave up). Feed it the combo count for a climbing `brick_break`.
 */
export function pentatonicPitch(step: number): number {
  const n = step > 0 ? Math.floor(step) : 0;
  return Math.pow(2, Math.floor(n / 5) + PENTATONIC[n % 5]! / 12);
}

// Everything is tuned to A minor pentatonic (A C D E G) so it sits over the
// house tracks. Soft edges: triangles and sines, pulses behind a low-pass,
// a few ms of attack. Chatty sounds stay quiet; only bomb and boss_down are
// allowed real weight.
export const SFX = {
  ui_move: [{ wave: 'triangle', freq: 880, attack: 0.002, decay: 0.04, vol: 0.2 }],
  ui_confirm: [
    {
      wave: 'triangle',
      freq: 659,
      attack: 0.002,
      decay: 0.05,
      sustain: 0.6,
      hold: 0.06,
      release: 0.07,
      vol: 0.24,
      arp: [0, 5],
      arpRate: 0.05,
    },
    {
      wave: 'square',
      duty: 0.25,
      freq: 1319,
      decay: 0.09,
      vol: 0.05,
      lowpass: 3000,
      delay: 0.05,
    },
  ],
  ui_back: [
    {
      wave: 'triangle',
      freq: 880,
      attack: 0.002,
      decay: 0.05,
      sustain: 0.5,
      hold: 0.04,
      release: 0.06,
      vol: 0.2,
      arp: [0, -5],
      arpRate: 0.05,
    },
  ],
  // A soft upward "fwip" as the ball leaves the paddle.
  serve: [
    { wave: 'triangle', freq: 220, freqEnd: 440, attack: 0.004, decay: 0.14, vol: 0.3 },
    {
      wave: 'noise',
      freq: 0.3,
      freqEnd: 0.9,
      attack: 0.02,
      decay: 0.12,
      vol: 0.1,
      lowpass: 600,
      lowpassEnd: 3200,
    },
  ],
  // The sound heard most: a round, low A with a soft tick on top.
  paddle_hit: [
    { wave: 'triangle', freq: 220, freqEnd: 196, attack: 0.002, decay: 0.08, vol: 0.28 },
    { wave: 'square', duty: 0.5, freq: 440, decay: 0.03, vol: 0.05, lowpass: 1400 },
  ],
  wall_hit: [{ wave: 'sine', freq: 659, freqEnd: 587, attack: 0.002, decay: 0.035, vol: 0.12 }],
  // A hit that doesn't break the brick: a muted knock, a fifth under the break.
  brick_hit: [
    { wave: 'triangle', freq: 294, attack: 0.002, decay: 0.045, vol: 0.16 },
    { wave: 'square', duty: 0.25, freq: 587, decay: 0.035, vol: 0.06, lowpass: 1800 },
  ],
  // Short pluck on A4. Callers pitch it up the pentatonic scale with the combo.
  brick_break: [
    {
      wave: 'square',
      duty: 0.25,
      freq: 440,
      attack: 0.002,
      decay: 0.09,
      vol: 0.13,
      lowpass: 4200,
      lowpassEnd: 900,
    },
    { wave: 'triangle', freq: 880, attack: 0.002, decay: 0.06, vol: 0.12 },
    { wave: 'noise', freq: 1, decay: 0.015, vol: 0.04, highpass: 3000 },
  ],
  // Chrome and steel: a thin, bright tink that says "no damage".
  steel_hit: [
    { wave: 'square', duty: 0.125, freq: 1319, decay: 0.05, vol: 0.05, lowpass: 6000 },
    { wave: 'triangle', freq: 1760, decay: 0.1, vol: 0.07, delay: 0.004 },
    { wave: 'sine', freq: 2637, decay: 0.06, vol: 0.03 },
  ],
  // A plasma cell popping: a bubble rising into a breath of gas.
  cell_burst: [
    { wave: 'sine', freq: 330, freqEnd: 880, attack: 0.004, decay: 0.16, vol: 0.26 },
    {
      wave: 'noise',
      freq: 0.3,
      freqEnd: 0.9,
      attack: 0.02,
      decay: 0.24,
      vol: 0.2,
      lowpass: 500,
      lowpassEnd: 4000,
    },
  ],
  bomb: [
    { wave: 'triangle', freq: 110, freqEnd: 28, decay: 0.45, vol: 0.85 },
    { wave: 'square', duty: 0.5, freq: 220, freqEnd: 40, decay: 0.22, vol: 0.28, lowpass: 1500 },
    {
      wave: 'noise',
      freq: 0.9,
      freqEnd: 0.15,
      decay: 0.6,
      vol: 0.7,
      lowpass: 6000,
      lowpassEnd: 250,
    },
  ],
  // The ball splitting: a glassy run of fifths with a shimmer on top.
  prism: [
    {
      wave: 'triangle',
      freq: 880,
      attack: 0.002,
      decay: 0.08,
      sustain: 0.5,
      hold: 0.1,
      release: 0.1,
      vol: 0.18,
      arp: [0, 7, 12, 19],
      arpRate: 0.035,
    },
    {
      wave: 'sine',
      freq: 1760,
      attack: 0.01,
      decay: 0.3,
      vol: 0.1,
      vibrato: 0.01,
      vibratoRate: 9,
      delay: 0.03,
    },
  ],
  capsule_drop: [
    { wave: 'triangle', freq: 659, freqEnd: 330, attack: 0.004, decay: 0.16, vol: 0.16 },
  ],
  // A C E A, up and bright.
  capsule_get: [
    {
      wave: 'square',
      duty: 0.5,
      freq: 440,
      attack: 0.002,
      decay: 0.06,
      sustain: 0.6,
      hold: 0.14,
      release: 0.1,
      vol: 0.16,
      lowpass: 3200,
      arp: [0, 3, 7, 12],
      arpRate: 0.045,
    },
    { wave: 'triangle', freq: 880, attack: 0.002, decay: 0.2, vol: 0.2, delay: 0.135 },
  ],
  // E C A stepping down: something just wore off.
  effect_end: [
    {
      wave: 'triangle',
      freq: 659,
      attack: 0.003,
      decay: 0.06,
      sustain: 0.6,
      hold: 0.14,
      release: 0.1,
      vol: 0.2,
      arp: [0, -4, -7],
      arpRate: 0.07,
    },
  ],
  extra_life: [
    {
      wave: 'square',
      duty: 0.25,
      freq: 440,
      attack: 0.002,
      decay: 0.08,
      sustain: 0.7,
      hold: 0.34,
      release: 0.16,
      vol: 0.17,
      lowpass: 4000,
      arp: [0, 3, 7, 12, 15, 19, 24],
      arpRate: 0.055,
    },
    {
      wave: 'triangle',
      freq: 220,
      attack: 0.004,
      decay: 0.4,
      vol: 0.3,
      arp: [0, 7, 12],
      arpRate: 0.11,
    },
    { wave: 'sine', freq: 1760, attack: 0.005, decay: 0.3, vol: 0.12, delay: 0.33 },
  ],
  // One ball gone while others are still in play: a short, light fall.
  ball_lost: [
    {
      wave: 'triangle',
      freq: 440,
      freqEnd: 110,
      attack: 0.004,
      decay: 0.32,
      vol: 0.32,
      vibrato: 0.02,
      vibratoRate: 11,
    },
    { wave: 'square', duty: 0.5, freq: 880, freqEnd: 165, decay: 0.26, vol: 0.07, lowpass: 1600 },
  ],
  // The last ball gone: a longer fall with more depth and a thud.
  life_lost: [
    { wave: 'triangle', freq: 330, freqEnd: 55, attack: 0.004, decay: 0.7, vol: 0.5 },
    {
      wave: 'square',
      duty: 0.5,
      freq: 660,
      freqEnd: 82,
      decay: 0.75,
      vol: 0.16,
      vibrato: 0.06,
      vibratoRate: 14,
      lowpass: 1800,
    },
    {
      wave: 'noise',
      freq: 0.7,
      freqEnd: 0.2,
      decay: 0.45,
      vol: 0.25,
      lowpass: 3000,
      lowpassEnd: 200,
    },
  ],
  // The floor barrier catching a ball: a springy rebound that ends on a high A.
  barrier_save: [
    { wave: 'triangle', freq: 220, freqEnd: 660, attack: 0.003, decay: 0.16, vol: 0.34 },
    { wave: 'square', duty: 0.25, freq: 880, decay: 0.14, vol: 0.09, lowpass: 3500, delay: 0.1 },
    { wave: 'noise', freq: 0.5, decay: 0.08, vol: 0.12, lowpass: 2500, lowpassEnd: 600 },
  ],
  // The nozzle sputtering dry: two dull coughs, E then D.
  energy_empty: [
    {
      wave: 'square',
      duty: 0.5,
      freq: 165,
      attack: 0.003,
      decay: 0.07,
      vol: 0.26,
      lowpass: 700,
      repeat: 2,
      repeatRate: 0.1,
      repeatPitch: 0.891,
    },
    {
      wave: 'noise',
      freq: 0.4,
      freqEnd: 0.2,
      attack: 0.005,
      decay: 0.06,
      vol: 0.12,
      lowpass: 1200,
      repeat: 2,
      repeatRate: 0.1,
    },
  ],
  // Rubbery kick: a fast octave swoop with a wobble.
  bumper: [
    {
      wave: 'triangle',
      freq: 330,
      freqEnd: 660,
      slide: 0.05,
      attack: 0.002,
      decay: 0.14,
      vol: 0.3,
      vibrato: 0.06,
      vibratoRate: 32,
    },
    { wave: 'sine', freq: 165, freqEnd: 110, decay: 0.08, vol: 0.25 },
  ],
  combo_max: [
    {
      wave: 'square',
      duty: 0.25,
      freq: 880,
      attack: 0.002,
      decay: 0.06,
      sustain: 0.7,
      hold: 0.24,
      release: 0.14,
      vol: 0.14,
      lowpass: 5000,
      arp: [0, 3, 5, 7, 12],
      arpRate: 0.045,
    },
    { wave: 'triangle', freq: 440, attack: 0.003, decay: 0.3, vol: 0.24 },
    {
      wave: 'sine',
      freq: 2637,
      attack: 0.005,
      decay: 0.25,
      vol: 0.08,
      vibrato: 0.01,
      vibratoRate: 10,
      delay: 0.18,
    },
  ],
  // Two octaves up the pentatonic scale, a bass walking A E A under it, then a ping.
  level_clear: [
    {
      wave: 'square',
      duty: 0.25,
      freq: 440,
      attack: 0.003,
      decay: 0.08,
      sustain: 0.7,
      hold: 0.82,
      release: 0.25,
      vol: 0.18,
      lowpass: 4500,
      arp: [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24],
      arpRate: 0.075,
    },
    {
      wave: 'triangle',
      freq: 220,
      attack: 0.004,
      decay: 0.1,
      sustain: 0.7,
      hold: 0.8,
      release: 0.25,
      vol: 0.3,
      arp: [0, 7, 12],
      arpRate: 0.3,
    },
    { wave: 'sine', freq: 1760, attack: 0.005, decay: 0.4, vol: 0.14, delay: 0.75 },
  ],
  // A G E D A walking down, slow and a little wobbly.
  game_over: [
    {
      wave: 'triangle',
      freq: 440,
      attack: 0.005,
      decay: 0.1,
      sustain: 0.75,
      hold: 0.95,
      release: 0.3,
      vol: 0.36,
      vibrato: 0.012,
      vibratoRate: 5,
      arp: [0, -2, -5, -7, -12],
      arpRate: 0.2,
    },
    {
      wave: 'square',
      duty: 0.5,
      freq: 220,
      attack: 0.005,
      decay: 0.1,
      sustain: 0.75,
      hold: 0.95,
      release: 0.3,
      vol: 0.12,
      lowpass: 1200,
      lowpassEnd: 400,
      arp: [0, -2, -5, -7, -12],
      arpRate: 0.2,
    },
  ],
  boss_hit: [
    { wave: 'square', duty: 0.5, freq: 330, freqEnd: 110, decay: 0.08, vol: 0.26, lowpass: 2800 },
    {
      wave: 'noise',
      freq: 1,
      freqEnd: 0.4,
      decay: 0.06,
      vol: 0.22,
      lowpass: 4500,
      lowpassEnd: 1200,
    },
  ],
  // A growl winding up an octave before the boss lets go.
  boss_attack: [
    {
      wave: 'saw',
      freq: 110,
      freqEnd: 220,
      attack: 0.03,
      decay: 0.4,
      vol: 0.26,
      vibrato: 0.08,
      vibratoRate: 12,
      lowpass: 700,
      lowpassEnd: 2400,
    },
    {
      wave: 'noise',
      freq: 0.25,
      freqEnd: 0.8,
      attack: 0.05,
      decay: 0.35,
      vol: 0.18,
      lowpass: 500,
      lowpassEnd: 3000,
    },
  ],
  boss_down: [
    { wave: 'triangle', freq: 110, freqEnd: 22, decay: 1.2, vol: 0.9 },
    {
      wave: 'noise',
      freq: 1,
      freqEnd: 0.1,
      decay: 1.35,
      vol: 0.8,
      lowpass: 8000,
      lowpassEnd: 120,
    },
    {
      wave: 'noise',
      freq: 0.8,
      freqEnd: 0.2,
      decay: 0.3,
      vol: 0.5,
      lowpass: 5000,
      lowpassEnd: 400,
      delay: 0.15,
      repeat: 4,
      repeatRate: 0.22,
      repeatPitch: 0.9,
    },
    {
      wave: 'square',
      duty: 0.5,
      freq: 880,
      freqEnd: 41,
      decay: 1.3,
      vol: 0.2,
      vibrato: 0.1,
      vibratoRate: 12,
      lowpass: 3000,
    },
  ],
} satisfies Record<string, SfxPreset>;

export type SfxId = keyof typeof SFX;

/** Per-id voice limits tighter than the limiter's defaults (3 voices, 30 ms apart). */
export const SFX_LIMITS: Partial<Record<SfxId, { perId: number; minGap: number }>> = {
  // A multiball combo can break a brick every tick; four overlapping plucks
  // 40 ms apart still read as a run up the scale rather than a smear.
  brick_break: { perId: 4, minGap: 0.04 },
  brick_hit: { perId: 2, minGap: 0.06 },
  wall_hit: { perId: 2, minGap: 0.07 },
  paddle_hit: { perId: 2, minGap: 0.08 },
  steel_hit: { perId: 2, minGap: 0.07 },
};
export const SFX_IDS = Object.keys(SFX) as SfxId[];
