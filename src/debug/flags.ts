export interface DebugFlags {
  /** FPS, tick time, entity counts, hitboxes. */
  readonly debug: boolean;
  /** `window.__perf` without the overlay or hitboxes, so measuring doesn't add drawing. */
  readonly perf: boolean;
  readonly seed: string | null;
  /** Force the logical buffer height, for HUD screenshots. */
  readonly h: number | null;
  /** Start with audio muted, for automated/browser checks. */
  readonly mute: boolean;
  /**
   * The web build as the zone 1 demo. `?demo` in dev previews it; building with
   * `VITE_WEB_DEMO=1` (the Pages workflow) ships the web that way.
   */
  readonly demo: boolean;
}

function num(v: string | null): number | null {
  if (v === null || v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Cheat flags work only in dev builds; `?seed=` is allowed everywhere so runs can be shared. */
export function parseFlags(search: string, dev: boolean, webDemo = false): DebugFlags {
  const q = new URLSearchParams(search);
  const seed = q.get('seed');
  return Object.freeze({
    debug: dev && q.has('debug'),
    perf: dev && (q.has('perf') || q.has('debug')),
    seed: seed ? seed : null,
    h: dev ? num(q.get('h')) : null,
    mute: dev && q.has('mute'),
    demo: webDemo || (dev && q.has('demo')),
  });
}

export const flags: DebugFlags = parseFlags(
  typeof location === 'undefined' ? '' : location.search,
  import.meta.env.DEV,
  import.meta.env.VITE_WEB_DEMO === '1',
);
