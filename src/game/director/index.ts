import { pentatonicPitch } from '../../audio';
import { BRICKS } from '../../content/bricks';
import { LEVELS } from '../../content/levels';
import { TUNING } from '../../content/tuning';
import { brickAt, damageBrick, loadBricks } from '../../sim/bricks';
import { spawnStuckBall } from '../../sim/spawn';
import { BRICK_COLS, BRICK_ROWS, WORLD_H, WORLD_W } from '../../sim/types';
import type { World } from '../../sim/world';
import type { GameModule } from '../module';

interface DirectorState {
  bossAlive: boolean;
  /** Seconds until the next ball appears after a lost life; 0 = nothing pending. */
  serveT: number;
  /** Seconds until `autoAdvance` loads the next level; 0 = nothing pending. */
  advanceT: number;
  auto: boolean;
  /** `run.score` when the level started: the second star counts from here. */
  levelStartScore: number;
  /** Seconds the field has had no ball at all. */
  noBallT: number;
}

const states = new WeakMap<World, DirectorState>();

function stateOf(w: World): DirectorState {
  let s = states.get(w);
  if (!s) {
    s = {
      bossAlive: false,
      serveT: 0,
      advanceT: 0,
      auto: false,
      levelStartScore: w.run.score,
      noBallT: 0,
    };
    states.set(w, s);
  }
  return s;
}

/**
 * Loads a campaign level into the world and puts a ball on the paddle. Keeps
 * score and lives, unless the run is over: then it starts a fresh run (full
 * lives, score 0) on that level. The scene calls this to move on after
 * `levelCleared`.
 */
export function startLevel(w: World, levelIndex: number): void {
  const s = stateOf(w);
  const n = LEVELS.length;
  const level = LEVELS[((levelIndex % n) + n) % n]!;
  const run = w.run;
  if (w.phase === 'over') {
    run.score = 0;
    run.lives = TUNING.startLives;
    run.bricksBroken = 0;
  }
  run.levelIndex = levelIndex;
  run.livesLostThisLevel = 0;
  run.levelTime = 0;
  run.combo = 1;
  s.bossAlive = false;
  s.serveT = 0;
  s.advanceT = 0;
  s.noBallT = 0;
  s.levelStartScore = run.score;
  w.level = level;
  w.colliders.length = 0;
  w.balls.clear();
  w.capsules.clear();
  w.fluid.clear();
  loadBricks(w, level.rows);
  w.phase = 'serve';
  w.events.emit('levelStarted', { levelIndex });
  w.events.emit('songRequested', { id: level.boss ? 'core' : level.song });
  spawnStuckBall(w);
}

/** Headless runs (bots, balance): the director loads the next level itself after a clear. */
export function autoAdvance(w: World, on: boolean): void {
  stateOf(w).auto = on;
}

/** Score gained on the current level so far (after a clear: without the clear bonus). */
export function levelScore(w: World): number {
  const s = stateOf(w);
  const bonus = w.phase === 'clear' ? clearBonus(w) : 0;
  return w.run.score - s.levelStartScore - bonus;
}

/** Score gained on the current level, clear bonus included: the level's "best score" figure. */
export function levelTotal(w: World): number {
  return w.run.score - stateOf(w).levelStartScore;
}

function clearBonus(w: World): number {
  return TUNING.clearBonus + TUNING.clearBonusPerLife * w.run.lives;
}

function addScore(w: World, delta: number, x: number, y: number, combo: number): void {
  w.run.score += delta;
  w.events.emit('scoreChanged', { score: w.run.score, delta, x, y, combo });
}

function setCombo(w: World, combo: number): void {
  if (w.run.combo === combo) return;
  w.run.combo = combo;
  w.events.emit('comboChanged', { combo });
}

function hasBall(w: World): boolean {
  const items = w.balls.items;
  for (let i = 0; i < w.balls.count; i++) if (items[i]!.active) return true;
  return false;
}

function releaseAll(w: World): void {
  const balls = w.balls;
  for (let i = 0; i < balls.count; i++) balls.release(balls.items[i]!);
  const caps = w.capsules;
  for (let i = 0; i < caps.count; i++) caps.release(caps.items[i]!);
}

function loseLife(w: World, s: DirectorState): void {
  const run = w.run;
  run.lives--;
  run.livesLostThisLevel++;
  setCombo(w, 1);
  w.events.emit('lifeLost', { livesLeft: run.lives });
  w.events.emit('sfx', { id: 'life_lost' });
  if (run.lives > 0) {
    w.phase = 'serve';
    s.serveT = TUNING.serveDelay;
    return;
  }
  w.phase = 'over';
  s.serveT = 0;
  w.events.emit('runOver', { victory: false });
  w.events.emit('sfx', { id: 'game_over' });
  w.events.emit('songRequested', { id: 'gameover' });
}

function clearLevel(w: World, s: DirectorState): void {
  const run = w.run;
  // Stars are judged on the play itself, so the flat bonus can't buy the second one.
  const gained = run.score - s.levelStartScore;
  let stars = 1;
  if (gained >= (w.level?.starScore ?? 0)) stars++;
  if (run.livesLostThisLevel === 0) stars++;
  w.phase = 'clear';
  s.serveT = 0;
  s.advanceT = TUNING.autoAdvanceDelay;
  releaseAll(w);
  setCombo(w, 1);
  addScore(w, clearBonus(w), WORLD_W / 2, WORLD_H / 2, 1);
  w.events.emit('levelCleared', { levelIndex: run.levelIndex, score: run.score, stars });
  w.events.emit('sfx', { id: 'level_clear' });
  w.events.emit('songRequested', { id: 'clear' });
  if (isLastLevel(run.levelIndex)) w.events.emit('runOver', { victory: true });
}

function isLastLevel(levelIndex: number): boolean {
  return levelIndex % LEVELS.length === LEVELS.length - 1;
}

function update(w: World, dt: number): void {
  if (w.level === null) {
    startLevel(w, w.run.levelIndex);
    return;
  }
  const s = stateOf(w);
  if (w.phase === 'clear') {
    if (s.auto && s.advanceT > 0 && !isLastLevel(w.run.levelIndex)) {
      s.advanceT -= dt;
      if (s.advanceT <= 0) startLevel(w, w.run.levelIndex + 1);
    }
    return;
  }
  if (w.phase === 'over') return;

  if (w.phase === 'play') w.run.levelTime += dt;

  // Checked here rather than in `brickDestroyed` so a bomb chain finishes first.
  if (w.bricks.remaining === 0 && !s.bossAlive) {
    clearLevel(w, s);
    return;
  }

  if (s.serveT > 0) {
    s.serveT -= dt;
    if (s.serveT <= 0) {
      s.serveT = 0;
      spawnStuckBall(w);
    }
    return;
  }

  // Should not happen: a ball vanished without `ballLost`. Costs no life.
  if (hasBall(w)) {
    s.noBallT = 0;
  } else {
    s.noBallT += dt;
    if (s.noBallT >= TUNING.noBallTimeout) {
      s.noBallT = 0;
      w.phase = 'serve';
      spawnStuckBall(w);
    }
  }
}

/** The rules of a run: score, combo, lives, serve, clear, game over. */
export const directorModule: GameModule = {
  name: 'director',
  init(w) {
    const s = stateOf(w);
    const ev = w.events;
    ev.on('ballServed', () => {
      if (w.phase === 'serve') w.phase = 'play';
    });
    ev.on('brickDestroyed', (e) => {
      const run = w.run;
      const combo = run.combo;
      addScore(w, (BRICKS[e.type]?.score ?? 0) * combo, e.x, e.y, combo);
      // Two bricks per scale step: ×16 lands an octave and a half up, not in the rafters.
      ev.emit('sfx', {
        id: 'brick_break',
        x: e.x,
        pitch: pentatonicPitch(Math.floor((combo - 1) / 2) % 10),
      });
      if (combo < TUNING.maxCombo) {
        setCombo(w, combo + 1);
        if (run.combo === TUNING.maxCombo) ev.emit('sfx', { id: 'combo_max', x: e.x });
      }
    });
    ev.on('ballPaddle', () => setCombo(w, 1));
    ev.on('capsuleCollected', (e) => addScore(w, TUNING.capsuleScore, e.x, e.y, 1));
    ev.on('ballLost', (e) => {
      if (e.left === 0 && w.phase === 'play') loseLife(w, s);
    });
    ev.on('bossSpawned', () => {
      s.bossAlive = true;
    });
    ev.on('bossDefeated', (e) => {
      s.bossAlive = false;
      addScore(w, TUNING.bossBonus, e.x, e.y, 1);
      // The core was the level: what is left of its bricks goes up with it.
      for (let row = 0; row < BRICK_ROWS; row++)
        for (let col = 0; col < BRICK_COLS; col++) {
          const def = BRICKS[brickAt(w.bricks, col, row)];
          if (def && !def.indestructible) damageBrick(w, col, row, 99, 'script');
        }
    });
  },
  systems: [{ name: 'director', update }],
};
