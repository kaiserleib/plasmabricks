import { BRICKS } from '../../content/bricks';
import type { GameEvents } from '../../engine/events';
import { TAU } from '../../engine/math';
import { createRng, type Rng } from '../../engine/rng';
import { platform, type HapticKind } from '../../platform';
import { BRICK_H, BRICK_W, WORLD_H, WORLD_W, type CapsuleKind } from '../../sim/types';
import type { DrawLayer, System, World } from '../../sim/world';
import { BRICK_RAMPS, CYAN, MINT, NEON, WHITE } from '../palette';
import type { Renderer, TextOpts } from '../renderer';
import { requestHitstop } from './hitstop';
import { NEON_RAMPS, PK, ParticlePool, RAMP, rampIdOf, type RampId } from './particles';
import { ScorePopups } from './popups';
import { Shake } from './shake';
import { Toasts } from './toasts';

export const FX_Z = 70;
/** Above the playfield, below the HUD (100): toasts never shake. */
export const FX_OVERLAY_Z = 95;

export const SHARDS_PER_BRICK = 5;
export const BRICK_FLASH_TICKS = 2;
export const BOSS_BURST_TIME = 0.6;
export const BOSS_BURST_PARTICLES = 48;
export const CONFETTI_COUNT = 48;
/** The barrier line and floor flash sit here. */
export const FLOOR_Y = WORLD_H - 4;

const FLASH_CAPACITY = 16;
const FLOOR_FLASH_TIME = 0.2;
const COMBO_TIME = 0.6;
const COMBO_Y = 190;
const SHARD_GRAVITY = 420;

let hapticsEnabled = true;

/** The settings screen (T16) flips this; on by default. */
export function setHapticsEnabled(on: boolean): void {
  hapticsEnabled = on;
}

export function hapticsAreEnabled(): boolean {
  return hapticsEnabled;
}

export interface FxOptions {
  /** Default: `platform.haptics.impact`, when haptics are enabled. */
  haptic?: (kind: HapticKind) => void;
  /** Default: `requestHitstop` (gated, wired to the loop by main.ts). */
  hitstop?: (dur: number) => void;
}

function defaultHaptic(kind: HapticKind): void {
  if (hapticsEnabled) platform.haptics.impact(kind);
}

function defaultHitstop(dur: number): void {
  requestHitstop(dur);
}

// Brick type index → particle ramp, resolved once.
const BRICK_RAMP_IDS: readonly RampId[] = BRICKS.map((b) =>
  b ? rampIdOf(BRICK_RAMPS[b.id]) : RAMP.white,
);

/** Matches the capsule sprites (art/capsules.sprites.ts). */
const CAPSULE_RAMPS: Readonly<Record<CapsuleKind, RampId>> = {
  multiball: RAMP.cyan,
  wide: RAMP.blue,
  overcharge: RAMP.yellow,
  barrier: RAMP.mint,
  slow: RAMP.violet,
  fire: RAMP.orange,
  catch: RAMP.magenta,
  life: RAMP.pink,
};

export const CAPSULE_TOASTS: Readonly<Record<CapsuleKind, string>> = {
  multiball: 'MULTIBALL',
  wide: 'WIDE',
  overcharge: 'OVERCHARGE',
  barrier: 'BARRIER',
  slow: 'SLOW',
  fire: 'FIRE',
  catch: 'CATCH',
  life: 'EXTRA LIFE',
};

const COMBO_TEXT_OPTS: TextOpts = { font: 'ui', color: WHITE, align: 'center' };

function comboText(combo: number): string {
  return combo === 4 ? '×4' : combo === 8 ? '×8' : combo === 16 ? '×16' : '';
}

/**
 * Listens to world events and draws the juice. Never writes world state and
 * never touches `world.rng`: it has its own rng, so having fx attached can't
 * change the sim.
 */
export class Fx {
  readonly particles = new ParticlePool();
  readonly shake = new Shake();
  readonly toasts = new Toasts();
  readonly popups = new ScorePopups();

  /** Brick flashes still showing. */
  flashCount = 0;
  /** The combo flourish on screen ('' when none). */
  comboText = '';
  /** Seconds left on the floor flash. */
  floorFlash = 0;

  private rng: Rng = createRng('fx');
  private world: World | null = null;
  private offs: (() => void)[] = [];
  private tick = 0;
  private readonly flashX = new Float32Array(FLASH_CAPACITY);
  private readonly flashY = new Float32Array(FLASH_CAPACITY);
  private readonly flashBorn = new Int32Array(FLASH_CAPACITY);
  private comboT = 0;
  private comboColor: string = WHITE;
  private bossT = -1;
  private bossX = 0;
  private bossY = 0;
  private bossEmitted = 0;
  private readonly haptic: (kind: HapticKind) => void;
  private readonly hitstop: (dur: number) => void;

  constructor(opts: FxOptions = {}) {
    this.haptic = opts.haptic ?? defaultHaptic;
    this.hitstop = opts.hitstop ?? defaultHitstop;
  }

  /** Subscribes to `w.events` and resets all effects. Returns an unsubscribe. */
  attach(w: World): () => void {
    this.detach();
    this.world = w;
    // Seeded from the run so replays look the same, but a separate stream from world.rng.
    this.rng = createRng(`${w.run.seed}#fx`);
    this.clear();
    const ev = w.events;
    this.offs = [
      ev.on('brickDestroyed', this.onBrickDestroyed),
      ev.on('brickHit', this.onBrickHit),
      ev.on('ballPaddle', this.onBallPaddle),
      ev.on('ballWall', this.onBallWall),
      ev.on('ballCollider', this.onBallCollider),
      ev.on('scoreChanged', this.onScoreChanged),
      ev.on('comboChanged', this.onComboChanged),
      ev.on('capsuleCollected', this.onCapsuleCollected),
      ev.on('ballLost', this.onBallLost),
      ev.on('lifeLost', this.onLifeLost),
      ev.on('barrierSaved', this.onBarrierSaved),
      ev.on('bossHit', this.onBossHit),
      ev.on('bossDefeated', this.onBossDefeated),
      ev.on('levelCleared', this.onLevelCleared),
      ev.on('shake', this.onShake),
      ev.on('hitstop', this.onHitstop),
      ev.on('haptic', this.onHaptic),
      ev.on('toast', this.onToast),
    ];
    return () => this.detach();
  }

  detach(): void {
    for (const off of this.offs) off();
    this.offs = [];
    this.world = null;
  }

  clear(): void {
    this.particles.clear();
    this.shake.reset();
    this.toasts.clear();
    this.popups.clear();
    this.flashCount = 0;
    this.comboText = '';
    this.comboT = 0;
    this.floorFlash = 0;
    this.bossT = -1;
  }

  update(dt: number): void {
    this.tick++;
    this.particles.update(dt);
    this.popups.update(dt);
    this.toasts.update(dt);
    this.shake.update(dt, this.rng);
    this.updateFlashes();
    if (this.floorFlash > 0) this.floorFlash = Math.max(0, this.floorFlash - dt);
    if (this.comboText) {
      this.comboT += dt;
      if (this.comboT >= COMBO_TIME) this.comboText = '';
    }
    if (this.bossT >= 0) this.updateBossBurst(dt);
  }

  /** Playfield effects: everything that shakes with the world. */
  draw(w: World, r: Renderer, alpha = 1): void {
    if (w.run.effects.barrier > 0) this.drawBarrier(w, r);
    if (this.floorFlash > 0) {
      const hot = this.floorFlash > FLOOR_FLASH_TIME / 2;
      r.rect(0, FLOOR_Y - 1, WORLD_W, 3, hot ? WHITE : MINT.light);
    }
    for (let i = 0; i < this.flashCount; i++) {
      r.rect(
        (this.flashX[i] as number) - BRICK_W / 2,
        (this.flashY[i] as number) - BRICK_H / 2,
        BRICK_W,
        BRICK_H,
        WHITE,
      );
    }
    // Seconds behind the latest tick this frame shows (0 at alpha 1).
    this.particles.draw(r, this.tick, (1 - alpha) / 60);
    this.popups.draw(r, this.tick);
  }

  /** Banners: drawn unshaken, over everything but the HUD. */
  drawOverlay(r: Renderer): void {
    if (this.comboText) {
      const k = this.comboT / COMBO_TIME;
      if (!(k > 0.7 && (this.tick & 2) !== 0)) {
        COMBO_TEXT_OPTS.color = k < 0.15 ? WHITE : this.comboColor;
        // Pops up a few px, then hangs.
        const rise = 6 * (1 - (1 - k) * (1 - k));
        r.text(this.comboText, WORLD_W / 2, COMBO_Y - rise, COMBO_TEXT_OPTS);
      }
    }
    this.toasts.draw(r, WORLD_W);
  }

  private drawBarrier(w: World, r: Renderer): void {
    // Two-step pulse at ~3 Hz: stepped colors, not alpha, to keep the pixel look.
    const p = Math.sin(w.time * TAU * 3);
    r.rect(0, FLOOR_Y - 1, WORLD_W, 3, p > 0 ? CYAN.dark : CYAN.outline);
    r.rect(0, FLOOR_Y, WORLD_W, 1, p > 0.5 ? CYAN.hot : p > -0.5 ? CYAN.light : CYAN.base);
  }

  private updateFlashes(): void {
    let i = 0;
    while (i < this.flashCount) {
      if (this.tick - (this.flashBorn[i] as number) > BRICK_FLASH_TICKS) {
        const last = --this.flashCount;
        this.flashX[i] = this.flashX[last] as number;
        this.flashY[i] = this.flashY[last] as number;
        this.flashBorn[i] = this.flashBorn[last] as number;
      } else i++;
    }
  }

  private updateBossBurst(dt: number): void {
    this.bossT += dt;
    const k = Math.min(1, this.bossT / BOSS_BURST_TIME);
    const target = Math.ceil(k * BOSS_BURST_PARTICLES);
    const rng = this.rng;
    while (this.bossEmitted < target) {
      const i = this.bossEmitted++;
      const a = rng.range(0, TAU);
      const d = rng.range(0, 18);
      const s = rng.range(50, 150);
      this.particles.spawn(
        PK.shard,
        this.bossX + Math.cos(a) * d,
        this.bossY + Math.sin(a) * d,
        Math.cos(a) * s,
        Math.sin(a) * s - 30,
        rng.range(0.5, 0.9),
        i % 4 === 3 ? RAMP.white : (NEON_RAMPS[i % NEON_RAMPS.length] as RampId),
        rng.int(2, 3),
        SHARD_GRAVITY * 0.5,
        0.4,
      );
      // A shockwave every 12 shards, each from a different spot.
      if (i % 12 === 0) {
        this.ring(this.bossX + Math.cos(a) * d, this.bossY + Math.sin(a) * d, RAMP.white, 4, 90);
      }
    }
    if (k >= 1) {
      this.ring(this.bossX, this.bossY, RAMP.pink, 6, 160, 0.4);
      this.ring(this.bossX, this.bossY, RAMP.cyan, 2, 110, 0.4);
      this.bossT = -1;
    }
  }

  private ring(x: number, y: number, ramp: RampId, r0: number, grow: number, ttl = 0.22): void {
    this.particles.spawn(PK.ring, x, y, 0, 0, ttl, ramp, r0, 0, 1, grow);
  }

  /** `n` sparks fanned ±`spread` rad around direction `dir`. */
  private sparks(
    n: number,
    x: number,
    y: number,
    dir: number,
    spread: number,
    ramp: RampId,
    speed = 90,
  ): void {
    const rng = this.rng;
    for (let i = 0; i < n; i++) {
      const a = dir + rng.range(-spread, spread);
      const s = speed * rng.range(0.6, 1.4);
      this.particles.spawn(
        PK.spark,
        x,
        y,
        Math.cos(a) * s,
        Math.sin(a) * s,
        rng.range(0.12, 0.24),
        ramp,
        1,
        120,
        0.05,
      );
    }
  }

  // Listeners copy what they need off the payload and never keep it.

  private readonly onBrickDestroyed = (p: GameEvents['brickDestroyed']): void => {
    const rng = this.rng;
    const ramp = BRICK_RAMP_IDS[p.type] ?? RAMP.white;
    for (let i = 0; i < SHARDS_PER_BRICK; i++) {
      // One shard per fifth of the brick's width, so the burst keeps the brick's shape.
      const ox = ((i + 0.5) / SHARDS_PER_BRICK - 0.5) * (BRICK_W - 4);
      this.particles.spawn(
        PK.shard,
        p.x + ox,
        p.y + rng.range(-3, 3),
        ox * 5 + rng.range(-25, 25),
        rng.range(-110, -20),
        rng.range(0.3, 0.5),
        ramp,
        rng.int(2, 3),
        SHARD_GRAVITY,
      );
    }
    // When full, the oldest flash (about to end anyway) gives up its slot.
    const slot = this.flashCount < FLASH_CAPACITY ? this.flashCount++ : 0;
    this.flashX[slot] = p.x;
    this.flashY[slot] = p.y;
    this.flashBorn[slot] = this.tick;
  };

  private readonly onBrickHit = (p: GameEvents['brickHit']): void => {
    const steel = p.hpLeft < 0 || BRICKS[p.type]?.indestructible === true;
    const ramp = steel ? RAMP.steel : (BRICK_RAMP_IDS[p.type] ?? RAMP.white);
    // Balls mostly arrive from below, so sparks fall away downward.
    this.sparks(2, p.x, p.y + BRICK_H / 2, Math.PI / 2, 1.2, ramp);
  };

  private readonly onBallPaddle = (p: GameEvents['ballPaddle']): void => {
    const b = p.ball;
    this.sparks(3, b.x, b.y + b.r, -Math.PI / 2, 1.1, RAMP.cyan);
  };

  private readonly onBallWall = (p: GameEvents['ballWall']): void => {
    this.ring(p.x, p.y, RAMP.violet, 1, 30, 0.15);
  };

  private readonly onBallCollider = (p: GameEvents['ballCollider']): void => {
    const b = p.ball;
    // Away from the collider, along the line from the contact to the ball.
    const dir = Math.atan2(b.y - p.y, b.x - p.x);
    this.sparks(3, p.x, p.y, dir, 0.9, RAMP.yellow);
  };

  private readonly onScoreChanged = (p: GameEvents['scoreChanged']): void => {
    if (p.delta > 0) this.popups.spawn(p.x, p.y, p.delta, p.combo);
  };

  private readonly onComboChanged = (p: GameEvents['comboChanged']): void => {
    const text = comboText(p.combo);
    if (!text) return;
    this.comboText = text;
    this.comboT = 0;
    this.comboColor = p.combo >= 16 ? NEON.cyan : p.combo >= 8 ? NEON.yellow : NEON.pink;
  };

  private readonly onCapsuleCollected = (p: GameEvents['capsuleCollected']): void => {
    const ramp = CAPSULE_RAMPS[p.kind] ?? RAMP.white;
    this.ring(p.x, p.y, ramp, 3, 70, 0.3);
    this.ring(p.x, p.y, RAMP.white, 1, 45, 0.2);
    this.sparks(6, p.x, p.y, -Math.PI / 2, Math.PI, ramp, 70);
    this.toasts.push(CAPSULE_TOASTS[p.kind] ?? '');
    this.haptic('light');
  };

  private readonly onBallLost = (p: GameEvents['ballLost']): void => {
    const rng = this.rng;
    for (let i = 0; i < 5; i++) {
      this.particles.spawn(
        PK.streak,
        p.x + rng.range(-3, 3),
        WORLD_H - rng.range(4, 40),
        0,
        rng.range(160, 280),
        rng.range(0.2, 0.35),
        i === 0 ? RAMP.white : RAMP.pink,
        rng.int(6, 12),
      );
    }
  };

  private readonly onLifeLost = (): void => {
    this.shake.add(3, 0.25);
    this.haptic('heavy');
  };

  private readonly onBarrierSaved = (p: GameEvents['barrierSaved']): void => {
    this.floorFlash = FLOOR_FLASH_TIME;
    this.sparks(4, p.x, FLOOR_Y, -Math.PI / 2, 1.2, RAMP.mint, 110);
  };

  private readonly onBossHit = (p: GameEvents['bossHit']): void => {
    this.sparks(4, p.x, p.y, Math.PI / 2, 1.4, RAMP.white, 110);
  };

  private readonly onBossDefeated = (p: GameEvents['bossDefeated']): void => {
    this.bossT = 0;
    this.bossX = p.x;
    this.bossY = p.y;
    this.bossEmitted = 0;
    this.ring(p.x, p.y, RAMP.white, 4, 140, 0.3);
    this.shake.add(3, BOSS_BURST_TIME);
    this.hitstop(0.1);
    this.haptic('heavy');
  };

  private readonly onLevelCleared = (): void => {
    const rng = this.rng;
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      this.particles.spawn(
        PK.shard,
        rng.range(4, WORLD_W - 4),
        rng.range(-60, -2),
        rng.range(-20, 20),
        rng.range(60, 140),
        rng.range(1.4, 2.2),
        NEON_RAMPS[i % NEON_RAMPS.length] as RampId,
        rng.int(2, 3),
        60,
        0.6,
      );
    }
  };

  private readonly onShake = (p: GameEvents['shake']): void => this.shake.add(p.mag, p.dur);
  private readonly onHitstop = (p: GameEvents['hitstop']): void => this.hitstop(p.dur);
  private readonly onHaptic = (p: GameEvents['haptic']): void => this.haptic(p.kind);
  private readonly onToast = (p: GameEvents['toast']): void => this.toasts.push(p.text);
}

// One Fx per world: the module is a singleton, but tests and scenes make many worlds.
const instances = new WeakMap<World, Fx>();

/** The Fx attached to a world by `fxModule.init`, if any. */
export function fxFor(w: World): Fx | undefined {
  return instances.get(w);
}

export function initFx(w: World): void {
  const fx = new Fx();
  fx.attach(w);
  instances.set(w, fx);
}

export const fxSystem: System = {
  name: 'fx',
  update(w, dt) {
    instances.get(w)?.update(dt);
  },
};

export const fxLayers: readonly DrawLayer[] = [
  {
    // Before the background (z 0), so the whole playfield shakes together.
    name: 'fxShake',
    z: -1,
    draw(w, r) {
      const fx = instances.get(w);
      r.shakeX = fx ? fx.shake.x : 0;
      r.shakeY = fx ? fx.shake.y : 0;
    },
  },
  {
    name: 'fx',
    z: FX_Z,
    draw(w, r, alpha) {
      instances.get(w)?.draw(w, r, alpha);
    },
  },
  {
    name: 'fxOverlay',
    z: FX_OVERLAY_Z,
    draw(w, r) {
      r.shakeX = 0;
      r.shakeY = 0;
      instances.get(w)?.drawOverlay(r);
    },
  },
];
