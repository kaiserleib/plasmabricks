import type { LevelDef } from '../content/levels/types';
import { TUNING } from '../content/tuning';
import { EventBus, type GameEvents } from '../engine/events';
import { Pool } from '../engine/pool';
import { createRng, type Rng } from '../engine/rng';
import type { Renderer } from '../gfx/renderer';
import { createBrickGrid, type BrickGrid } from './bricks';
import { createFluid } from './fluid';
import {
  BALL_R,
  PADDLE_BASE_W,
  PADDLE_H,
  PADDLE_Y,
  WORLD_W,
  type Ball,
  type Capsule,
  type Collider,
  type Effects,
  type EntityId,
  type Fluid,
  type Intent,
  type Paddle,
} from './types';

/** serve: a ball waits on the paddle. play: balls in flight. clear/over: level or run ended. */
export type Phase = 'serve' | 'play' | 'clear' | 'over';

export interface RunState {
  seed: string;
  levelIndex: number;
  score: number;
  lives: number;
  /** Multiplier, 1..TUNING.maxCombo. */
  combo: number;
  bricksBroken: number;
  /** Lives lost on the current level (third star needs 0). */
  livesLostThisLevel: number;
  /** Seconds of play on the current level. */
  levelTime: number;
  effects: Effects;
}

export interface World {
  tick: number;
  /** Seconds since the world was created. */
  time: number;
  /** The ONLY randomness source in the sim. */
  rng: Rng;
  events: EventBus<GameEvents>;
  /** Written before systems run. */
  input: Intent;
  phase: Phase;
  /** The level being played; set by the director before `levelStarted`. */
  level: LevelDef | null;
  fluid: Fluid;
  paddle: Paddle;
  balls: Pool<Ball>;
  capsules: Pool<Capsule>;
  bricks: BrickGrid;
  colliders: Collider[];
  run: RunState;
  nextId(): EntityId;
}

export interface System {
  name: string;
  update(w: World, dt: number): void;
}

export interface DrawLayer {
  name: string;
  /** background 0, plasma 10, devices 20, bricks 30, boss 35, capsules 40, paddle 50, balls 60, fx 70, hud 100 */
  z: number;
  draw(w: World, r: Renderer, alpha: number): void;
}

export interface WorldOptions {
  seed?: string;
  levelIndex?: number;
}

export function createWorld(opts: WorldOptions = {}): World {
  const seed = opts.seed ?? 'plasma';
  let id = 0;
  const body = { active: false, id: 0, x: 0, y: 0, prevX: 0, prevY: 0, vx: 0, vy: 0 };
  return {
    tick: 0,
    time: 0,
    rng: createRng(seed),
    events: new EventBus<GameEvents>(),
    input: { moveX: 0, targetX: null, emit: 0, launch: false },
    phase: 'serve',
    level: null,
    fluid: createFluid(),
    paddle: {
      x: WORLD_W / 2,
      y: PADDLE_Y,
      prevX: WORLD_W / 2,
      vx: 0,
      w: PADDLE_BASE_W,
      h: PADDLE_H,
      energy: 1,
      emit: 0,
    },
    balls: new Pool<Ball>('balls', TUNING.maxBalls, () => ({
      ...body,
      r: BALL_R,
      stuck: false,
      stuckDx: 0,
      age: 0,
    })),
    capsules: new Pool<Capsule>('capsules', TUNING.maxCapsules, () => ({
      ...body,
      r: 6,
      kind: 'multiball',
      t: 0,
    })),
    bricks: createBrickGrid(),
    colliders: [],
    run: {
      seed,
      levelIndex: opts.levelIndex ?? 0,
      score: 0,
      lives: TUNING.startLives,
      combo: 1,
      bricksBroken: 0,
      livesLostThisLevel: 0,
      levelTime: 0,
      effects: { wide: 0, overcharge: 0, slow: 0, fire: 0, catch: 0, barrier: 0 },
    },
    nextId: () => ++id,
  };
}
