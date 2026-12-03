import { rep } from '../notes';

/** Song-authoring helpers shared by the house tracks. One bar is 16 steps. */

/** Joins bars with a visual bar line. */
export const bars = (...b: string[]): string => b.join(' | ');

/** Fills a rhythm template: every token that is a key of `map` is replaced by its value. */
export function fill(template: string, map: Record<string, string>): string {
  return template
    .split(/\s+/)
    .filter((t) => t.length > 0)
    .map((t) => map[t] ?? t)
    .join(' ');
}

/** Lays one template over a chord cycle: `per(['Gmaj9', 'F#m7'], (c) => ...)`, one or more bars each. */
export function per<T>(items: readonly T[], f: (item: T, i: number) => string): string {
  return items.map(f).join(' | ');
}

export const REST_BAR = rep('.', 16);
/** `n` bars of silence. */
export const rests = (n: number): string => rep(REST_BAR, n);

/** Holds one token for `n` bars. */
export const hold = (token: string, n = 1): string => `${token} ${rep('-', n * 16 - 1)}`;

// Drum bars. K kick, p clap, x ghost hat, H closed hat, O open hat, r rim,
// u uplift, d duck-only, c crash.
export const KICK = 'K . . . K . . . K . . . K . . .';
/** Four on the floor with a pickup kick into the next bar. */
export const KICK_PUSH = 'K . . . K . . . K . . . K . K .';
/** Silent kicks: pads keep pumping through a breakdown. */
export const DUCK = 'd . . . d . . . d . . . d . . .';
export const CLAP = '. . . . p . . . . . . . p . . .';
export const CLAP_FILL = '. . . . p . . . . . . . p . p p';
/** Off-beat open hats only. */
export const HAT_OFF = '. . O . . . O . . . O . . . O .';
/** Sixteenth ghost hats with the open hat on every off-beat. */
export const HAT_16 = 'x x O x x x O x x x O x x x O x';
/** Tight closed sixteenths, accented on the off-beat, no open hat. */
export const HAT_TIGHT = 'x x H x x x H x x x H x x x H x';
/** Sparse eighth-note ticks for intros and breakdowns. */
export const HAT_TICK = '. . x . . . x . . . x . . . x .';

/** An `n`-bar lane that is silent until a two-bar noise uplift at the end. */
export const uplift = (n: number): string =>
  n > 2 ? bars(rests(n - 2), `u ${rep('.', 31)}`) : `u ${rep('.', 31)}`;
/** An `n`-bar lane with a crash on the first downbeat. */
export const crash = (n: number): string => `c ${rep('.', n * 16 - 1)}`;
/** The same bar twice. */
export const twice = (s: string): string => bars(s, s);

/** `n` bars of a one-bar drum pattern, the last one swapped for `last` (a fill or pickup). */
export function drumBars(bar: string, n: number, last?: string): string {
  return last ? bars(rep(bar, n - 1), last) : rep(bar, n);
}
