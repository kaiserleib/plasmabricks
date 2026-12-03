import { describe, expect, it } from 'vitest';
import { PADDLE } from '../../content/paddle';
import { PADDLE_BASE_W, PADDLE_Y, WORLD_W } from '../../sim/types';
import { createHeadlessGame, type Game } from '../game';

const DT = 1 / 60;

function setup(): Game {
  const game = createHeadlessGame({ seed: 'paddle' });
  // The first tick loads the level, which refills the reserve and clears the plasma.
  game.step(DT);
  return game;
}

function run(game: Game, seconds: number): void {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) game.step(DT);
}

function emits(game: Game): number[] {
  const out: number[] = [];
  game.world.events.on('plasmaChanged', (e) => out.push(e.emit));
  return out;
}

describe('paddle movement', () => {
  it('follows the stick, reaching full speed quickly', () => {
    const game = setup();
    const p = game.world.paddle;
    game.world.input.moveX = 1;
    run(game, 0.1);
    expect(p.vx).toBeCloseTo(PADDLE.maxSpeed, 3);
    expect(p.x).toBeGreaterThan(WORLD_W / 2 + 15);
    expect(p.prevX).toBeCloseTo(p.x - p.vx * DT, 3);

    game.world.input.moveX = -0.5;
    run(game, 0.2);
    expect(p.vx).toBeCloseTo(-PADDLE.maxSpeed / 2, 3);
  });

  it('does not jump to full speed in one tick', () => {
    const game = setup();
    game.world.input.moveX = 1;
    game.step(DT);
    expect(game.world.paddle.vx).toBeGreaterThan(0);
    expect(game.world.paddle.vx).toBeLessThan(PADDLE.maxSpeed * 0.5);
  });

  it('clamps at both walls and stops there', () => {
    const game = setup();
    const p = game.world.paddle;
    game.world.input.moveX = 1;
    run(game, 1.5);
    expect(p.x).toBe(WORLD_W - PADDLE_BASE_W / 2);
    expect(p.vx).toBe(0);
    game.world.input.moveX = -1;
    run(game, 1.5);
    expect(p.x).toBe(PADDLE_BASE_W / 2);
    expect(p.vx).toBe(0);
  });

  it('chases the mouse target at a capped speed and clamps it to the field', () => {
    const game = setup();
    const p = game.world.paddle;
    game.world.input.targetX = 200;
    game.step(DT);
    expect(p.x).toBeCloseTo(WORLD_W / 2 + PADDLE.mouseSpeed * DT, 3);
    expect(p.vx).toBeCloseTo(PADDLE.mouseSpeed, 3);
    run(game, 0.2);
    expect(p.x).toBe(200);
    expect(p.vx).toBe(0);

    game.world.input.targetX = -50;
    run(game, 0.5);
    expect(p.x).toBe(PADDLE_BASE_W / 2);
  });

  it('holds still with no stick and no target', () => {
    const game = setup();
    run(game, 0.5);
    expect(game.world.paddle.x).toBe(WORLD_W / 2);
  });

  it('widens smoothly under the wide effect and stays inside the field', () => {
    const game = setup();
    const p = game.world.paddle;
    game.world.input.moveX = 1;
    run(game, 1.5);
    game.world.run.effects.wide = 5;
    game.step(DT);
    expect(p.w).toBeGreaterThan(PADDLE_BASE_W);
    expect(p.w).toBeLessThan(PADDLE.wideW);
    run(game, 0.2);
    expect(p.w).toBe(PADDLE.wideW);
    expect(p.x).toBe(WORLD_W - PADDLE.wideW / 2);
    game.world.run.effects.wide = 0;
    run(game, 0.2);
    expect(p.w).toBe(PADDLE_BASE_W);
  });
});

/** Seconds of full jet a full reserve lasts. */
const FULL = 1 / PADDLE.jetDrain;

describe('plasma energy', () => {
  it('drains a full jet in 1 / jetDrain seconds, then blocks emission and says so once', () => {
    const game = setup();
    const w = game.world;
    let empty = 0;
    const sfx: string[] = [];
    w.events.on('energyEmpty', () => empty++);
    w.events.on('sfx', (e) => sfx.push(e.id));
    w.input.emit = 1;
    run(game, FULL / 2);
    expect(w.paddle.emit).toBe(1);
    expect(w.paddle.energy).toBeCloseTo(0.5, 1);
    run(game, FULL / 2 - 0.1);
    expect(w.paddle.energy).toBeGreaterThan(0);
    run(game, 0.2);
    expect(w.paddle.energy).toBe(0);
    expect(w.paddle.emit).toBe(0);
    expect(empty).toBe(1);
    expect(sfx.filter((id) => id === 'energy_empty')).toHaveLength(1);
  });

  it('intake costs half as much', () => {
    const game = setup();
    game.world.input.emit = -1;
    run(game, FULL);
    expect(game.world.paddle.emit).toBe(-1);
    expect(game.world.paddle.energy).toBeCloseTo(0.5, 1);
  });

  it('recharges only after the idle delay', () => {
    const game = setup();
    const p = game.world.paddle;
    game.world.input.emit = 1;
    run(game, FULL * 0.6);
    game.world.input.emit = 0;
    const after = p.energy;
    run(game, PADDLE.rechargeDelay - 0.05);
    expect(p.energy).toBe(after);
    run(game, 1.05);
    expect(p.energy).toBeCloseTo(after + PADDLE.recharge, 1);
    run(game, 4);
    expect(p.energy).toBe(1);
  });

  it('a held throttle sputters back on once some reserve has built up', () => {
    const game = setup();
    const w = game.world;
    w.input.emit = 1;
    run(game, FULL + 0.2);
    expect(w.paddle.emit).toBe(0);
    run(game, 0.5);
    expect(w.paddle.emit).toBe(0);
    run(game, PADDLE.rechargeDelay + PADDLE.resumeAt / PADDLE.recharge - 0.4);
    expect(w.paddle.emit).toBe(1);
  });

  it('releasing the throttle after running dry reopens the nozzle at once', () => {
    const game = setup();
    const w = game.world;
    w.input.emit = 1;
    run(game, 3.4);
    w.input.emit = 0;
    run(game, 0.5);
    w.input.emit = 1;
    game.step(DT);
    expect(w.paddle.emit).toBe(1);
  });

  it('overcharge does not drain', () => {
    const game = setup();
    const w = game.world;
    w.run.effects.overcharge = 10;
    w.input.emit = 1;
    // Short of anything that ends the effect early (the jet serves the ball; losing it would).
    run(game, 2);
    expect(w.paddle.energy).toBe(1);
    expect(w.paddle.emit).toBe(1);
  });

  it('works, and costs, while waiting to serve', () => {
    const game = setup();
    const w = game.world;
    expect(w.phase).toBe('serve');
    w.input.emit = 1;
    run(game, 1);
    expect(w.paddle.emit).toBe(1);
    expect(w.paddle.energy).toBeLessThan(0.9);
  });

  it('ignores a throttle inside the dead zone and clamps one beyond full', () => {
    const game = setup();
    const w = game.world;
    w.input.emit = 0.01;
    game.step(DT);
    expect(w.paddle.emit).toBe(0);
    w.input.emit = 3;
    game.step(DT);
    expect(w.paddle.emit).toBe(1);
  });
});

describe('plasmaChanged', () => {
  it('fires on start, stop, sign flips and steps of 0.1 or more', () => {
    const game = setup();
    const w = game.world;
    const log = emits(game);
    w.input.emit = 0.5;
    run(game, 0.1);
    expect(log).toEqual([0.5]);
    w.input.emit = 0.55;
    game.step(DT);
    expect(log).toEqual([0.5]);
    w.input.emit = 0.62;
    game.step(DT);
    expect(log).toEqual([0.5, 0.62]);
    w.input.emit = -0.62;
    game.step(DT);
    w.input.emit = 0;
    run(game, 0.1);
    expect(log).toEqual([0.5, 0.62, -0.62, 0]);
  });

  it('reports the stop when the reserve runs out', () => {
    const game = setup();
    const log = emits(game);
    game.world.input.emit = 1;
    run(game, FULL + 0.3);
    expect(log).toEqual([1, 0]);
  });
});

describe('plasma flow', () => {
  const ABOVE = PADDLE_Y - 3 - 40;

  it('a full jet blows the plasma upward above the paddle and dyes it', () => {
    const game = setup();
    const { fluid, paddle } = game.world;
    game.world.input.emit = 1;
    run(game, 1);
    expect(fluid.sampleV(paddle.x, ABOVE)).toBeLessThan(-250);
    const c = Math.floor(paddle.x / fluid.cell) + Math.floor(ABOVE / fluid.cell) * fluid.w;
    const r = fluid.r[c] as number;
    expect(r).toBeGreaterThan(0.2);
    // Hot pink at full throttle.
    expect(r).toBeGreaterThan(fluid.g[c] as number);
  });

  it('half throttle is a much gentler updraft', () => {
    const full = setup();
    const half = setup();
    full.world.input.emit = 1;
    half.world.input.emit = 0.5;
    run(full, 1);
    run(half, 1);
    const vFull = full.world.fluid.sampleV(WORLD_W / 2, ABOVE);
    const vHalf = half.world.fluid.sampleV(WORLD_W / 2, ABOVE);
    expect(vHalf).toBeLessThan(-60);
    expect(vHalf).toBeGreaterThan(vFull * 0.75);
  });

  it('overcharge makes the jet stronger', () => {
    const plain = setup();
    const boosted = setup();
    boosted.world.run.effects.overcharge = 10;
    plain.world.input.emit = 1;
    boosted.world.input.emit = 1;
    run(plain, 1);
    run(boosted, 1);
    expect(boosted.world.fluid.sampleV(WORLD_W / 2, ABOVE)).toBeLessThan(
      plain.world.fluid.sampleV(WORLD_W / 2, ABOVE) * 1.1,
    );
  });

  it('a moving paddle throws a slanted jet', () => {
    const game = setup();
    const { fluid, paddle } = game.world;
    game.world.input.emit = 1;
    game.world.input.moveX = 1;
    run(game, 0.25);
    expect(fluid.sampleU(paddle.x, PADDLE_Y - 3 - 12)).toBeGreaterThan(20);
  });

  it('intake pulls the plasma down toward the paddle', () => {
    const game = setup();
    const { fluid, paddle } = game.world;
    game.world.input.emit = -1;
    run(game, 1);
    expect(fluid.sampleV(paddle.x, ABOVE)).toBeGreaterThan(60);
    // Fluid off to the side of the cone is drawn inward.
    expect(fluid.sampleU(paddle.x - 20, PADDLE_Y - 3 - 55)).toBeGreaterThan(0);
    expect(fluid.sampleU(paddle.x + 20, PADDLE_Y - 3 - 55)).toBeLessThan(0);
  });

  it('adds nothing when the reserve is empty', () => {
    const game = setup();
    const w = game.world;
    w.paddle.energy = 0.001;
    w.input.emit = 1;
    run(game, 0.05);
    w.fluid.clear();
    run(game, 0.2);
    expect(w.paddle.emit).toBe(0);
    // Not exactly 0 (devices and the served ball stir the plasma), but nothing like a jet.
    expect(w.fluid.sampleV(w.paddle.x, PADDLE_Y - 3 - 10)).toBeGreaterThan(-40);
  });
});
