// Every number for the four cores (src/game/boss). Positions are playfield px, times
// seconds. Forces are accelerations in px/s²: the boss code passes `accel * dt` to
// `fluid.addForce` every tick (see "Notes for later tickets" in tickets/T02-fluid.md
// for what acceleration gives what flow speed). Dye is a rate per second.

export type CoreId = 'sunspot' | 'undertow' | 'strobe' | 'mainframe';

export type Rgb = readonly [number, number, number];

/** A lattice cell. */
export interface CellRef {
  col: number;
  row: number;
}

/** One timed attack: a telegraph of `CORE.telegraph`, then `dur` of effect, repeating every `every`. */
export interface AttackTiming {
  /** Seconds after spawn (or after the attack unlocks) before the first telegraph. */
  first: number;
  /** Start-to-start period. */
  every: number;
  /** Seconds the effect lasts; 0 = instant. */
  dur: number;
}

export interface CoreDef {
  id: CoreId;
  hp: number;
  /** Body half extents: the collider and the solid cells in the plasma. */
  hw: number;
  hh: number;
  sprite: string;
  /** Sprite frames per phase tint; frame = phase * animFrames + anim. */
  animFrames: number;
  animFps: number;
  /**
   * Hp fractions where the next phase starts, descending. Phase = how many of
   * these the hp fraction is at or below (Mainframe adds its shield phase in code).
   */
  phases: readonly number[];
  /** Signature dye. */
  dye: Rgb;
}

/** Shared by every core. */
export const CORE = {
  /**
   * The open middle every core level keeps free of bricks: lattice rows 3–7,
   * columns 3–8. A core's body never leaves it.
   */
  bounds: { x0: 60, y0: 64, x1: 180, y1: 124 },
  /** Seconds a ball cannot damage the core again after hitting it. */
  hitGuard: 0.15,
  damage: 1,
  fireDamage: 2,
  flash: 0.12,
  /** Glow/dye tell before every attack. */
  telegraph: 0.6,
  telegraphDye: 2.2,
  telegraphRadius: 12,
  /** One-shot outward puff where the ball struck, px/s, and its radius. */
  recoil: 70,
  recoilRadius: 10,
  recoilDye: 0.35,
  // --- Death sequence ---
  deathTime: 1.2,
  deathBurstEvery: 0.15,
  /** One-shot shove of each small burst, px/s. */
  deathBurstForce: 160,
  deathBurstDye: 0.8,
  deathBurstRadius: 14,
  /** The last burst: a ring of `deathFinalSplats` outward shoves. */
  deathFinalForce: 420,
  deathFinalSplats: 8,
  deathFinalRing: 14,
  deathFinalDye: 1.4,
  deathFinalRadius: 30,
} as const;

/** Geometry and strength shared by Sunspot's and Mainframe's downdraft. */
export interface DowndraftDef {
  /** Splats side by side under the body; `splats * spacing` ≈ the column width. */
  splats: number;
  spacing: number;
  radius: number;
  /** Distance below the body's bottom edge (forces inside solid cells are discarded). */
  gap: number;
  accel: number;
  dye: Rgb;
  /** Per splat. */
  dyeRate: number;
}

// ---------------------------------------------------------------------------
// 1-5 Sunspot: sways, blows a downdraft, later drops bricks beneath itself.

export const SUNSPOT = {
  def: {
    id: 'sunspot',
    hp: 12,
    hw: 20,
    hh: 14,
    sprite: 'core_sunspot',
    animFrames: 2,
    animFps: 5,
    phases: [0.5],
    dye: [1.0, 0.5, 0.12],
  } satisfies CoreDef,
  /** Body center: x = swayX ± swayAmp, so the body spans 60–180. */
  y: 78,
  swayX: 120,
  swayAmp: 40,
  swayPeriod: 7,
  /** Indexed by phase. */
  downdraft: [
    { first: 3, every: 5, dur: 1.2 },
    { first: 3, every: 4, dur: 1.2 },
  ] as readonly AttackTiming[],
  /** A 50 px column; measured 150–250 px/s in the first 60 px under the core. */
  draft: {
    splats: 5,
    spacing: 10,
    radius: 10,
    gap: 8,
    accel: 7000,
    dye: [1.0, 0.45, 0.08],
    dyeRate: 6,
  } satisfies DowndraftDef,
  /** Phase 1 only: a row of `brickCount` bricks under the core, where the cells are empty. */
  bricks: { first: 4, every: 12, dur: 0 } satisfies AttackTiming,
  brickChar: 'a',
  brickRow: 6,
  brickCount: 3,
  /** Columns the row may use (the open middle). */
  brickColMin: 3,
  brickColMax: 8,
} as const;

// ---------------------------------------------------------------------------
// 2-5 Undertow: a drifting vortex that pulls, flings, and closes steel shutters.

export const UNDERTOW = {
  def: {
    id: 'undertow',
    hp: 16,
    hw: 20,
    hh: 14,
    sprite: 'core_undertow',
    animFrames: 4,
    animFps: 8,
    phases: [2 / 3, 1 / 3],
    dye: [0.1, 0.85, 0.75],
  } satisfies CoreDef,
  /**
   * Figure-eight: x = cx + ax·sin(wt), y = cy + ay·sin(2wt). The body spans
   * x 80–160, which leaves columns 3 and 8 free for the shutters.
   */
  cx: 120,
  cy: 94,
  ax: 20,
  ay: 14,
  period: 18,
  // --- The standing vortex: tangential splats on an ellipse just outside the body ---
  vortexSplats: 8,
  vortexRx: 38,
  vortexRy: 32,
  vortexRadius: 14,
  /** Measured 120–200 px/s around the ring: bends a 150–215 px/s ball without capturing it. */
  vortexAccel: 900,
  vortexFlipEvery: 8,
  /** Seconds the spin takes to build back up after a flip. */
  vortexRamp: 1.2,
  /** Per splat. */
  vortexDyeRate: 0.6,
  // --- Pull, then fling ---
  pulse: { first: 5, every: 7, dur: 1.1 } satisfies AttackTiming,
  /** The first `pullTime` of the pulse drags plasma in from both sides; the rest throws it back out. */
  pullTime: 0.8,
  /** Splat centers, px from the body center along x, and their radius. */
  pullOffset: 46,
  pullRadius: 18,
  pullAccel: 2200,
  flingOffset: 32,
  flingRadius: 14,
  flingAccel: 6500,
  pulseDye: [0.2, 1.0, 0.85] as Rgb,
  pulseDyeRate: 5,
  // --- Shutters: steel placed when the hp fraction first drops to each threshold ---
  shutterChar: '#',
  shutters: [
    {
      at: 2 / 3,
      cells: [
        { col: 3, row: 6 },
        { col: 8, row: 6 },
      ],
    },
    {
      at: 1 / 3,
      cells: [
        { col: 3, row: 4 },
        { col: 8, row: 4 },
      ],
    },
  ] as readonly { at: number; cells: readonly CellRef[] }[],
} as const;

// ---------------------------------------------------------------------------
// 3-5 Strobe: blinks between three sockets; only hittable while lit.

export const STROBE = {
  def: {
    id: 'strobe',
    hp: 14,
    // Narrower than the others so the outer sockets stay inside the open middle.
    hw: 12,
    hh: 14,
    sprite: 'core_strobe',
    animFrames: 2,
    animFps: 8,
    phases: [0.5],
    dye: [0.95, 0.2, 1.0],
  } satisfies CoreDef,
  sockets: [72, 120, 168] as readonly number[],
  y: 90,
  startSocket: 1,
  litTime: 3.5,
  darkTime: 1.2,
  ghostAlpha: 0.3,
  // --- Shockwave on landing: plasma thrown out sideways from both flanks ---
  shockTime: 0.25,
  shockAccel: 9000,
  shockRadius: 12,
  /** Distance of the splats beyond the body's side edges. */
  shockGap: 10,
  shockDyeRate: 8,
  // --- Its own bumpers, low between the sockets ---
  bumpers: [
    { x: 96, y: 112 },
    { x: 144, y: 112 },
  ] as readonly { x: number; y: number }[],
  bumperR: 7,
  bumperKick: 70,
  bumperFlash: 0.12,
} as const;

// ---------------------------------------------------------------------------
// 4-5 Mainframe: shielded until its batteries break, then vents, then rebuilds.

export const MAINFRAME = {
  def: {
    id: 'mainframe',
    hp: 24,
    hw: 20,
    hh: 14,
    sprite: 'core_mainframe',
    animFrames: 2,
    animFps: 4,
    // Phase 0 is the shield; these split the hp bar into phases 1 and 2.
    phases: [1 / 3],
    dye: [0.2, 1.0, 0.6],
  } satisfies CoreDef,
  y: 102,
  swayX: 120,
  swayAmp: 40,
  swayPeriod: 14,
  /**
   * The batteries are whatever plasma-cell bricks (`special: 'cell'`) the level
   * holds when the core spawns: the level file owns their positions. The shield
   * holds while any of those cells still has its cell brick; a level with none
   * starts unshielded. This is the most the core tracks.
   */
  maxBatteries: 16,
  shieldFlash: 0.15,
  // --- Paired side vents (phase 1+): a crossflow that reverses every cycle ---
  vent: { first: 1.5, every: 6, dur: 5 } satisfies AttackTiming,
  ventAccel: 1600,
  ventRadius: 14,
  /** Distance of each vent's splat beyond the body's side edges. */
  ventGap: 12,
  ventDye: [0.15, 0.6, 1.0] as Rgb,
  ventDyeRate: 3,
  /** Indexed by phase (0 = shielded). */
  downdraft: [
    { first: 5, every: 9, dur: 1.0 },
    { first: 4, every: 8, dur: 1.0 },
    { first: 2, every: 4.5, dur: 1.0 },
  ] as readonly AttackTiming[],
  draft: {
    splats: 5,
    spacing: 10,
    radius: 10,
    gap: 8,
    accel: 6000,
    dye: [0.2, 1.0, 0.55],
    dyeRate: 6,
  } satisfies DowndraftDef,
  /** Phase 2: a row of chrome over the core, where the cells are empty. */
  rebuild: { first: 3, every: 10, dur: 0 } satisfies AttackTiming,
  rebuildChar: '2',
  rebuildRow: 3,
  rebuildColMin: 3,
  rebuildColMax: 8,
} as const;

export const CORES: Readonly<Record<CoreId, CoreDef>> = {
  sunspot: SUNSPOT.def,
  undertow: UNDERTOW.def,
  strobe: STROBE.def,
  mainframe: MAINFRAME.def,
};

export function coreDef(id: string | undefined): CoreDef | null {
  return id !== undefined && Object.hasOwn(CORES, id) ? CORES[id as CoreId] : null;
}
