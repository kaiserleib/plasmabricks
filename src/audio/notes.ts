/** Step value meaning "silence on this step". */
export const REST = -1;
/** Step value meaning "keep holding the previous note". */
export const TIE = -2;

const NOTE_BASE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NOTE_RE = /^([A-Ga-g])([#b]?)(-?\d)$/;

/** `'A4'` → 69, `'C#5'` → 73, `'Bb3'` → 58. Returns NaN for anything else. */
export function noteToMidi(name: string): number {
  const m = NOTE_RE.exec(name);
  if (!m) return NaN;
  const base = NOTE_BASE[m[1]!.toUpperCase()]!;
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return (Number(m[3]) + 1) * 12 + base + acc;
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function tokens(src: string): string[] {
  // `|` is a visual bar line only.
  return src.split(/[\s|]+/).filter((t) => t.length > 0);
}

/** Note suffixes: `!` accents the note, `~` slides into it from the previous one (303-style). */
export const FLAG_ACCENT = 1;
export const FLAG_SLIDE = 2;
const FLAG_RE = /[!~]+$/;

/**
 * Parses a melodic step string, one token per step: a note (`C4`, `F#5`,
 * `Bb3`), `.` for a rest, or `-` to hold the previous note. A note may carry
 * `!` (accent) and/or `~` (slide) suffixes; read those with `parseNoteFlags`.
 */
export function parseNotes(src: string): number[] {
  return tokens(src).map((t) => {
    if (t === '.') return REST;
    if (t === '-') return TIE;
    const midi = noteToMidi(t.replace(FLAG_RE, ''));
    if (Number.isNaN(midi)) throw new Error(`bad note token "${t}"`);
    return midi;
  });
}

/** Accent/slide flags per step (0 for rests, ties and plain notes), parallel to `parseNotes`. */
export function parseNoteFlags(src: string): number[] {
  return tokens(src).map((t) => {
    const m = FLAG_RE.exec(t);
    if (!m || t.length === m[0].length) return 0;
    return (m[0].includes('!') ? FLAG_ACCENT : 0) | (m[0].includes('~') ? FLAG_SLIDE : 0);
  });
}

/**
 * Parses a chord step string: each token is a name from `names` (the song's
 * chord table), `.` or `-`. Returns the chord's index in `names`.
 */
export function parseChords(src: string, names: readonly string[]): number[] {
  return tokens(src).map((t) => {
    if (t === '.') return REST;
    if (t === '-') return TIE;
    const i = names.indexOf(t);
    if (i < 0) throw new Error(`unknown chord "${t}"`);
    return i;
  });
}

// k s h o c t are the chip kit. The house kit follows: K kick, p clap, x ghost
// hat, H closed hat, O open hat, r rim, u two-bar noise uplift, d duck only (a
// silent kick, so pads keep pumping through a breakdown).
export const DRUMS = {
  k: 0,
  s: 1,
  h: 2,
  o: 3,
  c: 4,
  t: 5,
  K: 6,
  p: 7,
  x: 8,
  H: 9,
  O: 10,
  r: 11,
  u: 12,
  d: 13,
} as const;
export type DrumKey = keyof typeof DRUMS;
export type DrumCode = (typeof DRUMS)[DrumKey];

/**
 * Parses a drum step string: `k` kick, `s` snare, `h` closed hat, `o` open
 * hat, `c` crash, `t` tom, `.` rest, plus the house kit (see `DRUMS`).
 */
export function parseDrums(src: string): number[] {
  return tokens(src).map((t) => {
    if (t === '.') return REST;
    if (!(t in DRUMS)) throw new Error(`bad drum token "${t}"`);
    return DRUMS[t as DrumKey];
  });
}

/**
 * Length in steps of the note starting at each step (1 + following ties), or
 * 0 where no note starts. Ties after a rest are treated as rests.
 */
export function noteLengths(steps: readonly number[]): number[] {
  const out = new Array<number>(steps.length).fill(0);
  for (let i = 0; i < steps.length; i++) {
    if (steps[i]! < 0) continue;
    let n = 1;
    while (i + n < steps.length && steps[i + n] === TIE) n++;
    out[i] = n;
  }
  return out;
}

/** `'A'` → {A, 0}; `'A+5'` → {A, +5}; `'B-12'` → {B, −12}. */
export function parseOrderEntry(entry: string): { pattern: string; transpose: number } {
  const m = /^(.*?)([+-]\d+)?$/.exec(entry)!;
  return { pattern: m[1]!, transpose: m[2] ? Number(m[2]) : 0 };
}

/** Song-authoring helper: repeats a step string `n` times. */
export function rep(src: string, n: number): string {
  return new Array<string>(n).fill(src).join(' ');
}
