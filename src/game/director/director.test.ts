import { describe, expect, it } from 'vitest';
import { pentatonicPitch } from '../../audio';
import { BRICKS } from '../../content/bricks';
import { LEVELS } from '../../content/levels';
import { TUNING } from '../../content/tuning';
import type { GameEvents } from '../../engine/events';
import { brickAt, damageBrick } from '../../sim/bricks';
import { spawnCapsule } from '../../sim/spawn';
import { BRICK_COLS, BRICK_ROWS } from '../../sim/types';
import type { World } from '../../sim/world';
import { createGame, createHeadlessGame, type Game } from '../game';
import { autoAdvance, directorModule, levelScore, startLevel } from './index';

const DT = 1 / 60;

type Logged = { [K in keyof GameEvents]: { type: K; p: GameEvents[K] } }[keyof GameEvents];

// Only the director: the rules are tested by emitting what the other modules would.
function setup(levelIndex = 0): { game: Game; w: World; log: Logged[] } {
  const game = createGame({ levelIndex, modules: [directorModule] });
  const w = game.world;
  const log: Logged[] = [];
  const types: (keyof GameEvents)[] = [
    'levelStarted',
    'levelCleared',
    'lifeLost',
    'scoreChanged',
    'comboChanged',
    'runOver',
    'songRequested',
    'sfx',
  ];
  for (const type of types) w.events.on(type, (p) => log.push({ type, p } as Logged));
  game.step(DT);
  return { game, w, log };
}

function of<K extends keyof GameEvents>(log: Logged[], type: K): GameEvents[K][] {
  return log.filter((e) => e.type === type).map((e) => e.p as GameEvents[K]);
}

function run(game: Game, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) game.step(DT);
}

function serve(w: World): void {
  w.events.emit('ballServed', { ball: w.balls.items[0]! });
}

/** The last ball falls off the bottom. */
function dropBall(w: World): void {
  w.balls.clear();
  w.events.emit('ballLost', { x: 120, left: 0 });
}

/** Cells of destructible bricks, in reading order. */
function destructibles(w: World): { col: number; row: number }[] {
  const out: { col: number; row: number }[] = [];
  for (let row = 0; row < BRICK_ROWS; row++)
    for (let col = 0; col < BRICK_COLS; col++) {
      const def = BRICKS[brickAt(w.bricks, col, row)];
      if (def && !def.indestructible) out.push({ col, row });
    }
  return out;
}

function breakAll(w: World, resetCombo = false): void {
  for (const c of destructibles(w)) {
    if (resetCombo) w.events.emit('ballPaddle', { ball: w.balls.items[0]! });
    damageBrick(w, c.col, c.row, 99, 'script');
  }
}

describe('director: level start', () => {
  it('loads the run level on the first tick and waits for the serve', () => {
    const { w, log } = setup(2);
    expect(w.level).toBe(LEVELS[2]);
    expect(w.phase).toBe('serve');
    expect(w.bricks.remaining).toBeGreaterThan(0);
    expect(w.balls.count).toBe(1);
    expect(w.balls.items[0]!.stuck).toBe(true);
    expect(of(log, 'levelStarted')).toEqual([{ levelIndex: 2 }]);
    expect(of(log, 'songRequested')).toEqual([{ id: 'zone1' }]);
  });

  it('plays the core song on core levels', () => {
    const { log } = setup(4);
    expect(of(log, 'songRequested')).toEqual([{ id: 'core' }]);
  });

  it('enters play on serve and counts level time only then', () => {
    const { game, w } = setup();
    run(game, 0.5);
    expect(w.run.levelTime).toBe(0);
    serve(w);
    expect(w.phase).toBe('play');
    run(game, 0.5);
    expect(w.run.levelTime).toBeCloseTo(0.5, 5);
  });

  it('clears capsules, colliders and per-level counters', () => {
    const { w } = setup();
    spawnCapsule(w, 'wide', 50, 50);
    w.colliders.push({
      active: true,
      shape: 'circle',
      x: 0,
      y: 0,
      hw: 0,
      hh: 0,
      r: 5,
      kick: 0,
      onHit: null,
    });
    w.run.livesLostThisLevel = 2;
    w.run.combo = 5;
    w.run.score = 1234;
    startLevel(w, 1);
    expect(w.capsules.count).toBe(0);
    expect(w.colliders.length).toBe(0);
    expect(w.run.livesLostThisLevel).toBe(0);
    expect(w.run.combo).toBe(1);
    expect(w.run.score).toBe(1234);
    expect(w.level).toBe(LEVELS[1]);
    expect(levelScore(w)).toBe(0);
  });
});

describe('director: score and combo', () => {
  it('multiplies brick score by a rising combo', () => {
    const { w, log } = setup();
    const cells = destructibles(w).slice(0, 3);
    let expected = 0;
    cells.forEach((c, i) => {
      expected += BRICKS[brickAt(w.bricks, c.col, c.row)]!.score * (i + 1);
      damageBrick(w, c.col, c.row, 1, 'ball');
    });
    expect(w.run.score).toBe(expected);
    expect(w.run.combo).toBe(4);
    expect(of(log, 'scoreChanged').map((e) => e.combo)).toEqual([1, 2, 3]);
    expect(of(log, 'scoreChanged')[2]).toMatchObject({ score: expected, delta: 30 });
    expect(of(log, 'comboChanged').map((e) => e.combo)).toEqual([2, 3, 4]);
    expect(levelScore(w)).toBe(expected);
  });

  it('caps the combo, rings combo_max once and climbs the scale', () => {
    const { w, log } = setup();
    const cells = destructibles(w).slice(0, 20);
    for (const c of cells) damageBrick(w, c.col, c.row, 1, 'ball');
    expect(w.run.combo).toBe(TUNING.maxCombo);
    const sfx = of(log, 'sfx');
    expect(sfx.filter((e) => e.id === 'combo_max')).toHaveLength(1);
    const pitches = sfx.filter((e) => e.id === 'brick_break').map((e) => e.pitch!);
    expect(pitches).toHaveLength(20);
    expect(pitches[0]).toBe(1);
    expect(pitches[2]).toBeCloseTo(pentatonicPitch(1));
    expect(pitches[19]).toBeCloseTo(pentatonicPitch(7));
    for (let i = 1; i < pitches.length; i++)
      expect(pitches[i]!).toBeGreaterThanOrEqual(pitches[i - 1]!);
    expect(of(log, 'comboChanged')).toHaveLength(TUNING.maxCombo - 1);
  });

  it('resets the combo when a ball touches the paddle', () => {
    const { w, log } = setup();
    const [a, b] = destructibles(w);
    w.events.emit('ballPaddle', { ball: w.balls.items[0]! });
    expect(of(log, 'comboChanged')).toHaveLength(0);
    damageBrick(w, a!.col, a!.row, 1, 'ball');
    damageBrick(w, b!.col, b!.row, 1, 'ball');
    expect(w.run.combo).toBe(3);
    w.events.emit('ballPaddle', { ball: w.balls.items[0]! });
    expect(w.run.combo).toBe(1);
    expect(of(log, 'comboChanged').at(-1)).toEqual({ combo: 1 });
  });

  it('pays for a caught capsule', () => {
    const { w, log } = setup();
    w.events.emit('capsuleCollected', { kind: 'wide', x: 80, y: 370 });
    expect(w.run.score).toBe(TUNING.capsuleScore);
    expect(of(log, 'scoreChanged')[0]).toMatchObject({ delta: TUNING.capsuleScore, x: 80 });
  });
});

describe('director: lives', () => {
  it('takes a life and serves a new ball after a pause', () => {
    const { game, w, log } = setup();
    serve(w);
    dropBall(w);
    expect(w.run.lives).toBe(TUNING.startLives - 1);
    expect(w.run.livesLostThisLevel).toBe(1);
    expect(w.phase).toBe('serve');
    expect(of(log, 'lifeLost')).toEqual([{ livesLeft: TUNING.startLives - 1 }]);
    expect(of(log, 'sfx').some((e) => e.id === 'life_lost')).toBe(true);
    run(game, TUNING.serveDelay - 0.1);
    expect(w.balls.count).toBe(0);
    run(game, 0.2);
    expect(w.balls.count).toBe(1);
    expect(w.balls.items[0]!.stuck).toBe(true);
  });

  it('ignores a lost ball while others are in play or before the serve', () => {
    const { w } = setup();
    w.events.emit('ballLost', { x: 120, left: 0 });
    expect(w.run.lives).toBe(TUNING.startLives);
    serve(w);
    w.events.emit('ballLost', { x: 120, left: 1 });
    expect(w.run.lives).toBe(TUNING.startLives);
    expect(w.phase).toBe('play');
  });

  it('ends the run when the last life goes', () => {
    const { game, w, log } = setup();
    for (let i = 0; i < TUNING.startLives; i++) {
      serve(w);
      dropBall(w);
      run(game, 1);
    }
    expect(w.run.lives).toBe(0);
    expect(w.phase).toBe('over');
    expect(of(log, 'runOver')).toEqual([{ victory: false }]);
    expect(of(log, 'sfx').some((e) => e.id === 'game_over')).toBe(true);
    expect(of(log, 'songRequested').at(-1)).toEqual({ id: 'gameover' });
    expect(w.balls.count).toBe(0);
    run(game, 5);
    expect(w.balls.count).toBe(0);
    expect(w.phase).toBe('over');
  });

  it('starts a fresh run when a level is started after game over', () => {
    const { game, w } = setup();
    damageBrick(w, destructibles(w)[0]!.col, destructibles(w)[0]!.row, 1, 'ball');
    for (let i = 0; i < TUNING.startLives; i++) {
      serve(w);
      dropBall(w);
      run(game, 1);
    }
    startLevel(w, 0);
    expect(w.phase).toBe('serve');
    expect(w.run.lives).toBe(TUNING.startLives);
    expect(w.run.score).toBe(0);
  });

  it('serves a new ball for free if the field is somehow empty', () => {
    const { game, w } = setup();
    serve(w);
    w.balls.clear();
    run(game, TUNING.noBallTimeout - 0.2);
    expect(w.balls.count).toBe(0);
    run(game, 0.4);
    expect(w.balls.count).toBe(1);
    expect(w.phase).toBe('serve');
    expect(w.run.lives).toBe(TUNING.startLives);
  });
});

describe('director: clear', () => {
  it('clears with three stars on a clean combo run', () => {
    const { game, w, log } = setup();
    serve(w);
    spawnCapsule(w, 'wide', 50, 50);
    breakAll(w);
    const gained = w.run.score;
    expect(gained).toBeGreaterThanOrEqual(LEVELS[0]!.starScore!);
    expect(of(log, 'levelCleared')).toHaveLength(0);
    game.step(DT);
    const bonus = TUNING.clearBonus + TUNING.clearBonusPerLife * TUNING.startLives;
    expect(w.phase).toBe('clear');
    expect(w.run.score).toBe(gained + bonus);
    expect(levelScore(w)).toBe(gained);
    expect(of(log, 'levelCleared')).toEqual([{ levelIndex: 0, score: gained + bonus, stars: 3 }]);
    expect(of(log, 'sfx').some((e) => e.id === 'level_clear')).toBe(true);
    expect(of(log, 'songRequested').at(-1)).toEqual({ id: 'clear' });
    expect(of(log, 'runOver')).toHaveLength(0);
    expect(w.balls.count).toBe(0);
    expect(w.capsules.count).toBe(0);
    // No auto-advance by default: the scene decides.
    run(game, 3);
    expect(w.phase).toBe('clear');
    expect(w.run.levelIndex).toBe(0);
    expect(of(log, 'levelCleared')).toHaveLength(1);
  });

  it('gives two stars without the star score, one after losing a life too', () => {
    const a = setup();
    serve(a.w);
    breakAll(a.w, true);
    expect(a.w.run.score).toBeLessThan(LEVELS[0]!.starScore!);
    a.game.step(DT);
    expect(of(a.log, 'levelCleared')[0]!.stars).toBe(2);

    const b = setup();
    serve(b.w);
    dropBall(b.w);
    run(b.game, 1);
    serve(b.w);
    breakAll(b.w, true);
    b.game.step(DT);
    const cleared = of(b.log, 'levelCleared')[0]!;
    expect(cleared.stars).toBe(1);
    const bonus = TUNING.clearBonus + TUNING.clearBonusPerLife * (TUNING.startLives - 1);
    expect(cleared.score).toBe(b.w.run.score);
    expect(b.w.run.score - levelScore(b.w)).toBe(bonus);
  });

  it('gives two stars for the star score after losing a life', () => {
    const { game, w, log } = setup();
    serve(w);
    dropBall(w);
    run(game, 1);
    serve(w);
    breakAll(w);
    game.step(DT);
    expect(of(log, 'levelCleared')[0]!.stars).toBe(2);
  });

  it('waits for the core on core levels', () => {
    const { game, w, log } = setup(4);
    w.events.emit('bossSpawned', { id: 'sunspot' });
    serve(w);
    breakAll(w);
    run(game, 1);
    expect(w.phase).toBe('play');
    w.events.emit('bossDefeated', { id: 'sunspot', x: 120, y: 90 });
    game.step(DT);
    expect(w.phase).toBe('clear');
    expect(of(log, 'levelCleared')).toHaveLength(1);
    expect(of(log, 'runOver')).toHaveLength(0);
  });

  it('a dead core pays a bonus and takes the rest of its bricks with it', () => {
    const { game, w, log } = setup(4);
    w.events.emit('bossSpawned', { id: 'sunspot' });
    serve(w);
    run(game, 0.5);
    const before = w.run.score;
    expect(w.bricks.remaining).toBeGreaterThan(0);
    w.events.emit('bossDefeated', { id: 'sunspot', x: 120, y: 90 });
    expect(w.bricks.remaining).toBe(0);
    expect(w.run.score).toBeGreaterThanOrEqual(before + TUNING.bossBonus);
    game.step(DT);
    expect(w.phase).toBe('clear');
    expect(of(log, 'levelCleared')).toHaveLength(1);
  });

  it('wins the campaign on the last level', () => {
    const last = LEVELS.length - 1;
    const { game, w, log } = setup(last);
    w.events.emit('bossSpawned', { id: 'mainframe' });
    serve(w);
    w.events.emit('bossDefeated', { id: 'mainframe', x: 120, y: 90 });
    breakAll(w);
    game.step(DT);
    const types = log.map((e) => e.type);
    expect(of(log, 'runOver')).toEqual([{ victory: true }]);
    expect(types.indexOf('runOver')).toBeGreaterThan(types.indexOf('levelCleared'));
    autoAdvance(w, true);
    run(game, 3);
    expect(w.run.levelIndex).toBe(last);
    expect(w.phase).toBe('clear');
  });

  it('autoAdvance loads the next level a second after a clear, keeping score and lives', () => {
    const { game, w, log } = setup();
    autoAdvance(w, true);
    serve(w);
    dropBall(w);
    run(game, 1);
    serve(w);
    breakAll(w);
    game.step(DT);
    const score = w.run.score;
    run(game, TUNING.autoAdvanceDelay - 0.1);
    expect(w.run.levelIndex).toBe(0);
    run(game, 0.2);
    expect(w.run.levelIndex).toBe(1);
    expect(w.level).toBe(LEVELS[1]);
    expect(w.phase).toBe('serve');
    expect(w.run.score).toBe(score);
    expect(w.run.lives).toBe(TUNING.startLives - 1);
    expect(w.run.livesLostThisLevel).toBe(0);
    expect(w.balls.count).toBe(1);
    expect(of(log, 'levelStarted').at(-1)).toEqual({ levelIndex: 1 });
  });
});

describe('director in the headless game', () => {
  it('starts every campaign level', () => {
    const game = createHeadlessGame();
    game.step(DT);
    for (let i = 0; i < LEVELS.length; i++) {
      startLevel(game.world, i);
      game.step(DT);
      expect(game.world.level).toBe(LEVELS[i]);
      expect(game.world.phase).toBe('serve');
      expect(game.world.bricks.remaining).toBeGreaterThan(0);
    }
  });
});
