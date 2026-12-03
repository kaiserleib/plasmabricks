import { attachAudio } from '../audio';
import { flags } from '../debug/flags';
import type { Scene, ScenePointer } from '../engine/scene';
import { levelTotal, startLevel } from '../game/director';
import { createGame, type Game } from '../game/game';
import { hudPauseHit } from '../game/hud';
import { fxFor } from '../gfx/fx';
import type { Renderer } from '../gfx/renderer';
import { input } from '../input';
import { addStats, getSave, recordLevelResult } from '../meta';
import { brickLeft, brickTop } from '../sim/bricks';
import { BRICK_COLS, BRICK_H, BRICK_ROWS, BRICK_W, WORLD_H, WORLD_W } from '../sim/types';
import type { World } from '../sim/world';
import { afterClear, campaign, playableCount, summarizeResult, totalStars } from '../ui';
import { flow, type ResultsData } from './flow';

export interface GameSceneData {
  levelIndex?: number;
  seed?: string;
}

/** Seconds the cleared field stays on screen before the results overlay. */
export const CLEAR_DELAY = 1.2;
/** Seconds between the last life going and the game-over overlay. */
export const OVER_DELAY = 1.0;

type Pending = { kind: 'results'; data: ResultsData } | { kind: 'over' };

/**
 * Owns one run: a `Game` from the level it was launched at until the run ends or the
 * player leaves. Pause, results and game over are overlays pushed over this scene; it
 * doesn't update while one is up, which is what pauses the sim.
 */
export class GameScene implements Scene {
  /** The run in progress, also while an overlay is on top of it (dev hook, lifecycle). */
  static current: GameScene | null = null;
  private game: Game | null = null;
  private detachAudio: (() => void) | null = null;
  // Requests are acted on after the tick's systems, never mid-tick.
  private pauseWanted = false;
  private pending: Pending | null = null;
  private pendingT = 0;
  /** Bricks already added to the lifetime stats, out of `run.bricksBroken`. */
  private bankedBricks = 0;
  private bestCombo = 0;

  get world(): World | null {
    return this.game?.world ?? null;
  }

  /** The level being played (what RESTART and RETRY relaunch). */
  get levelIndex(): number {
    return this.game?.world.run.levelIndex ?? 0;
  }

  enter(data?: unknown): void {
    const d = (data ?? {}) as GameSceneData;
    this.game = createGame({
      levelIndex: d.levelIndex ?? 0,
      seed: d.seed ?? flags.seed ?? 'plasma',
    });
    const w = this.game.world;
    GameScene.current = this;
    this.detachAudio = attachAudio(w.events);
    this.pauseWanted = false;
    this.pending = null;
    this.bankedBricks = 0;
    this.bestCombo = 0;
    addStats({ runs: 1 });
    w.events.on('pauseRequested', () => {
      this.pauseWanted = true;
    });
    w.events.on('comboChanged', (e) => {
      if (e.combo > this.bestCombo) this.bestCombo = e.combo;
    });
    // `levelCleared.score` is the run total; the save keeps each level's own score.
    w.events.on('levelCleared', (e) => this.onCleared(e.levelIndex, levelTotal(w), e.stars));
    w.events.on('runOver', (e) => {
      if (this.pending) return;
      if (e.victory) {
        // A campaign win normally arrives as the last level's `levelCleared`; this covers
        // a director that only reports the run.
        this.onCleared(
          w.run.levelIndex,
          levelTotal(w),
          w.run.livesLostThisLevel === 0 ? 3 : 1,
          true,
        );
        return;
      }
      this.bankStats();
      this.pending = { kind: 'over' };
      this.pendingT = OVER_DELAY;
    });
  }

  exit(): void {
    if (GameScene.current === this) GameScene.current = null;
    this.bankStats();
    // Audio first: clearing the bus can't tell it to stop the jet whoosh.
    this.detachAudio?.();
    this.detachAudio = null;
    this.game?.world.events.clear();
    this.game = null;
  }

  /** Saves the result right away (a closed tab mustn't lose it) and queues the overlay. */
  private onCleared(levelIndex: number, score: number, stars: number, forceVictory = false): void {
    const w = this.world;
    if (!w || this.pending) return;
    const levels = campaign();
    // By campaign position first, so the record lands on the tile the menus show.
    const level = levels[levelIndex] ?? w.level;
    if (!level) return;
    const summary = summarizeResult(getSave().progress.levels[level.id], score, stars);
    recordLevelResult({
      levelId: level.id,
      levelIndex,
      score: summary.score,
      stars: summary.stars,
      campaignLength: levels.length,
    });
    this.bankStats();
    const victory = forceVictory || afterClear(levelIndex, levels.length).kind === 'victory';
    this.pending = {
      kind: 'results',
      data: {
        game: this,
        levelIndex,
        level,
        summary,
        runScore: w.run.score,
        victory,
        demoEnd: !victory && levelIndex + 1 >= playableCount(levels),
        totalStars: totalStars(getSave(), levels),
        maxStars: levels.length * 3,
      },
    };
    this.pendingT = CLEAR_DELAY;
  }

  /** Adds what this run has done since the last call to the lifetime stats. */
  private bankStats(): void {
    const w = this.world;
    if (!w) return;
    const bricks = w.run.bricksBroken - this.bankedBricks;
    if (bricks <= 0 && this.bestCombo <= getSave().stats.bestCombo) return;
    this.bankedBricks = w.run.bricksBroken;
    addStats({ bricksBroken: Math.max(0, bricks), bestCombo: this.bestCombo });
  }

  /** NEXT on the results overlay: the same run (score, lives) moves on to the next level. */
  nextLevel(): void {
    const w = this.world;
    if (!w) return;
    this.pending = null;
    this.pauseWanted = false;
    // Confetti and popups from the cleared level would otherwise hang over the new one.
    fxFor(w)?.clear();
    startLevel(w, w.run.levelIndex + 1);
  }

  /** Opens the pause overlay now (page hidden: no tick will run until it is back). */
  pauseNow(): void {
    this.pauseWanted = false;
    if (!this.game || this.pending) return;
    flow.pause(this);
  }

  onPointer(e: ScenePointer): void {
    if (e.type !== 'down' || this.pending || !hudPauseHit(e.x, e.y)) return;
    // The same press also started the stick (or a click-to-serve).
    input.releaseStick();
    this.pauseWanted = true;
  }

  update(dt: number): void {
    const game = this.game;
    if (!game) return;
    game.step(dt);
    const p = this.pending;
    if (p) {
      this.pauseWanted = false;
      this.pendingT -= dt;
      if (this.pendingT > 0) return;
      if (p.kind === 'results') {
        flow.results(p.data);
      } else {
        const w = game.world;
        flow.gameOver({ levelIndex: w.run.levelIndex, level: w.level, score: w.run.score });
      }
    } else if (this.pauseWanted) {
      this.pauseNow();
    }
  }

  render(r: Renderer, alpha: number): void {
    const game = this.game;
    if (!game) return;
    r.ctx.fillStyle = '#000';
    r.ctx.fillRect(0, 0, r.width, r.height);
    game.render(r, alpha);
    if (flags.debug) drawHitboxes(game.world, r);
  }
}

/** `?debug`: collision shapes straight from the sim, so a module can be seen before its art exists. */
function drawHitboxes(w: World, r: Renderer): void {
  for (let row = 0; row < BRICK_ROWS; row++)
    for (let col = 0; col < BRICK_COLS; col++) {
      if (!w.bricks.type[col + row * BRICK_COLS]) continue;
      r.rect(brickLeft(col), brickTop(row), BRICK_W - 1, 1, '#f0f');
      r.rect(brickLeft(col), brickTop(row), 1, BRICK_H - 1, '#f0f');
    }
  const p = w.paddle;
  r.rect(p.x - p.w / 2, p.y - p.h / 2, p.w, 1, '#0ff');
  r.rect(p.x - p.w / 2, p.y + p.h / 2, p.w, 1, '#0ff');
  w.balls.each((b) => r.circle(b.x, b.y, b.r, '#ff0'));
  w.capsules.each((c) => r.circle(c.x, c.y, c.r, '#0f0'));
  for (const c of w.colliders) {
    if (!c.active) continue;
    if (c.shape === 'circle') r.circle(c.x, c.y, c.r, '#f80');
    else r.rect(c.x - c.hw, c.y - c.hh, c.hw * 2, 1, '#f80');
  }
  r.rect(0, WORLD_H - 1, WORLD_W, 1, '#400');
}
