import { describe, expect, it } from 'vitest';
import { DRUMS, FLAG_ACCENT, FLAG_SLIDE, REST } from './notes';
import {
  advanceCursor,
  compileSong,
  FLAG_LEGATO,
  scheduleWindow,
  stepDuration,
  type SongCursor,
  type SongDef,
} from './song';
import { KICK_PARTIALS, pulseCoefficients } from './waves';

const inst = { vol: 1, attack: 0, decay: 0, sustain: 1, release: 0 };
function def(over: Partial<SongDef>): SongDef {
  return {
    id: 't',
    bpm: 120,
    stepsPerBeat: 4,
    patterns: { A: { p1: 'C4 - E4 .', noise: 'k . s .' }, B: { tri: 'C2 . . .' } },
    order: ['A', 'B'],
    loop: 0,
    p1: inst,
    p2: inst,
    tri: inst,
    drums: 1,
    ...over,
  };
}

describe('stepDuration', () => {
  it('is a sixteenth note at 4 steps per beat', () => {
    expect(stepDuration(120, 4)).toBeCloseTo(0.125);
    expect(stepDuration(150, 4)).toBeCloseTo(0.1);
  });
});

describe('compileSong', () => {
  it('folds ties into note lengths', () => {
    const s = compileSong(def({}));
    const p1 = s.entries[0]!.pattern.p1!;
    expect(Array.from(p1.notes)).toEqual([60, REST, 64, REST]);
    expect(Array.from(p1.lengths)).toEqual([2, 0, 1, 0]);
    expect(s.entries[0]!.pattern.p2).toBeNull();
  });

  it('rejects patterns whose channels differ in length', () => {
    expect(() => compileSong(def({ patterns: { A: { p1: 'C4 .', tri: 'C2' } } }))).toThrow(
      /lengths/,
    );
  });

  it('rejects unknown patterns in the order', () => {
    expect(() => compileSong(def({ order: ['A', 'Z'] }))).toThrow(/Z/);
  });

  it('applies order transposition', () => {
    const s = compileSong(def({ order: ['A', 'A+5'] }));
    expect(s.entries[1]!.transpose).toBe(5);
    expect(s.entries[1]!.pattern).toBe(s.entries[0]!.pattern);
  });
});

describe('compileSong, house extensions', () => {
  const stab = { ...inst, vol: 0.1 };

  it('keeps old songs unchanged: no chords, no kit, no swing', () => {
    const s = compileSong(def({}));
    expect(s.chords).toEqual([]);
    expect(s.kit).toBe(false);
    expect(s.swing).toBe(0);
    expect(s.uses).toEqual({ p1: true, p2: false, tri: true, stab: false, pad: false });
    expect(s.entries.map((e) => e.name)).toEqual(['A', 'B']);
    expect(s.entries[0]!.pattern.lanes).toHaveLength(1);
    expect(s.entries[0]!.pattern.noise).toBe(s.entries[0]!.pattern.lanes[0]);
  });

  it('marks accents, slides and the note a slide comes out of', () => {
    const s = compileSong(def({ patterns: { A: { p1: 'C4 D4~ . E4! F4~ -' } }, order: ['A'] }));
    const p1 = s.entries[0]!.pattern.p1!;
    expect(Array.from(p1.notes)).toEqual([60, 62, REST, 64, 65, REST]);
    expect(Array.from(p1.flags)).toEqual([
      FLAG_LEGATO,
      FLAG_SLIDE,
      0,
      FLAG_ACCENT | FLAG_LEGATO,
      FLAG_SLIDE,
      0,
    ]);
  });

  it('drops a slide that has no note to slide from', () => {
    const s = compileSong(def({ patterns: { A: { p1: 'C4~ . D4~ .' } }, order: ['A'] }));
    expect(Array.from(s.entries[0]!.pattern.p1!.flags)).toEqual([0, 0, 0, 0]);
  });

  it('compiles chord channels against the chord table', () => {
    const s = compileSong(
      def({
        stab,
        chords: { Am7: 'A3 C4 E4 G4', F: 'F3 A3 C4' },
        patterns: { A: { stab: 'F - . Am7', kick: 'K . . .' } },
        order: ['A'],
      }),
    );
    expect(s.chords.map((c) => Array.from(c))).toEqual([
      [57, 60, 64, 67],
      [53, 57, 60],
    ]);
    const track = s.entries[0]!.pattern.stab!;
    expect(Array.from(track.notes)).toEqual([1, REST, REST, 0]);
    expect(Array.from(track.lengths)).toEqual([2, 0, 0, 1]);
    expect(s.uses.stab).toBe(true);
    expect(s.kit).toBe(true);
  });

  it('rejects unknown chords, oversized chords and chord notes without an instrument', () => {
    const chords = { Am7: 'A3 C4 E4 G4' };
    const patterns = { A: { stab: 'Am7 . . .' } };
    expect(() =>
      compileSong(def({ stab, chords, patterns: { A: { stab: 'Xm . . .' } }, order: ['A'] })),
    ).toThrow(/Xm/);
    expect(() =>
      compileSong(def({ stab, chords: { Big: 'C4 D4 E4 F4 G4' }, patterns, order: ['A'] })),
    ).toThrow(/Big/);
    expect(() => compileSong(def({ chords, patterns, order: ['A'] }))).toThrow(/instrument/);
  });

  it('lets drum lanes coincide and checks their length too', () => {
    const s = compileSong(
      def({ patterns: { A: { kick: 'K . K .', clap: '. . p .', hat: 'x x O x' } }, order: ['A'] }),
    );
    const p = s.entries[0]!.pattern;
    expect(p.noise).toBeNull();
    expect(p.lanes.map((l) => l[2])).toEqual([DRUMS.K, DRUMS.p, DRUMS.O]);
    expect(() =>
      compileSong(def({ patterns: { A: { kick: 'K . K .', hat: 'x x' } }, order: ['A'] })),
    ).toThrow(/lengths/);
  });

  it('turns swing into a per-step delay in seconds', () => {
    expect(compileSong(def({ swing: 0.2 })).swing).toBeCloseTo(0.125 * 0.2);
  });
});

describe('advanceCursor', () => {
  it('walks patterns and jumps back to the loop point', () => {
    const s = compileSong(def({ order: ['A', 'B', 'A'], loop: 1 }));
    const c: SongCursor = { entry: 0, step: 0, done: false };
    const seen: string[] = [];
    for (let i = 0; i < 16; i++) {
      seen.push(`${c.entry}:${c.step}`);
      advanceCursor(s, c);
    }
    expect(seen.slice(0, 13)).toEqual([
      '0:0',
      '0:1',
      '0:2',
      '0:3',
      '1:0',
      '1:1',
      '1:2',
      '1:3',
      '2:0',
      '2:1',
      '2:2',
      '2:3',
      '1:0',
    ]);
    expect(c.done).toBe(false);
  });

  it('finishes a non-looping song', () => {
    const s = compileSong(def({ order: ['A'], loop: -1 }));
    const c: SongCursor = { entry: 0, step: 0, done: false };
    for (let i = 0; i < 4; i++) advanceCursor(s, c);
    expect(c.done).toBe(true);
  });
});

describe('scheduleWindow', () => {
  it('schedules every step inside the horizon on an exact grid', () => {
    const times: number[] = [];
    const next = scheduleWindow(1, 0.1, 1.35, (t) => times.push(t) > 0);
    expect(times.map((t) => +t.toFixed(6))).toEqual([1, 1.1, 1.2, 1.3]);
    expect(next).toBeCloseTo(1.4);
  });

  it('catches up after a late timer without drifting the tempo', () => {
    // A timer that fires late just schedules more steps; the next step stays on the grid.
    const next = scheduleWindow(0, 0.1, 0.95, () => true);
    expect(next).toBeCloseTo(1.0);
  });
});

describe('pulseCoefficients', () => {
  it('has no DC term and a 50 % duty with only odd harmonics', () => {
    const c = pulseCoefficients(0.5, 6);
    expect(c[0]).toBe(0);
    expect(c[2]).toBeCloseTo(0);
    expect(c[4]).toBeCloseTo(0);
    expect(c[1]).toBeGreaterThan(0);
  });
});

describe('KICK_PARTIALS', () => {
  it('is a sine with weaker overtones and no DC', () => {
    expect(KICK_PARTIALS[0]).toBe(0);
    expect(KICK_PARTIALS[1]).toBe(1);
    for (let n = 2; n < KICK_PARTIALS.length; n++) {
      expect(KICK_PARTIALS[n]).toBeLessThan(KICK_PARTIALS[n - 1]!);
    }
  });
});
