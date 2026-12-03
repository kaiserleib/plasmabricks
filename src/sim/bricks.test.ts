import { describe, expect, it } from 'vitest';
import { brickTypeOf } from '../content/bricks';
import { createHeadlessGame } from '../game/game';
import { brickAt, damageBrick, loadBricks } from './bricks';
import { createWorld } from './world';

describe('brick lattice', () => {
  it('loads a layout and counts only destructible bricks', () => {
    const w = createWorld();
    loadBricks(w, ['a#2', '...', 'P']);
    expect(w.bricks.remaining).toBe(3);
    expect(brickAt(w.bricks, 1, 0)).toBe(brickTypeOf('#'));
    expect(w.fluid.solid[420]).toBe(1);
  });

  it('damages, destroys and reports through events', () => {
    const w = createWorld();
    loadBricks(w, ['2#']);
    const seen: string[] = [];
    w.events.on('brickHit', (e) => seen.push(`hit${e.hpLeft}`));
    w.events.on('brickDestroyed', (e) => seen.push(`gone${e.col}`));
    expect(damageBrick(w, 0, 0, 1, 'ball')).toBe(true);
    expect(damageBrick(w, 1, 0, 1, 'ball')).toBe(true);
    expect(damageBrick(w, 0, 0, 1, 'ball')).toBe(true);
    expect(damageBrick(w, 0, 0, 1, 'ball')).toBe(false);
    expect(seen).toEqual(['hit1', 'hit-1', 'gone0']);
    expect(w.bricks.remaining).toBe(0);
    expect(w.fluid.solid[420]).toBe(0);
    expect(w.fluid.solid[425]).toBe(1);
  });
});

describe('headless game', () => {
  it('starts the first level with a ball on the paddle', () => {
    const g = createHeadlessGame({ seed: 't' });
    g.step(1 / 60);
    expect(g.world.level?.id).toBeDefined();
    expect(g.world.bricks.remaining).toBeGreaterThan(0);
    expect(g.world.balls.count).toBe(1);
    expect(g.world.phase).toBe('serve');
  });
});
