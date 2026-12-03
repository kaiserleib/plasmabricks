import { attachAudio } from '../audio';
import { flags } from '../debug/flags';
import type { Scene } from '../engine/scene';
import { createGame, type Game } from '../game/game';
import type { Renderer } from '../gfx/renderer';
import { brickLeft, brickTop } from '../sim/bricks';
import { BRICK_COLS, BRICK_H, BRICK_ROWS, BRICK_W, WORLD_H, WORLD_W } from '../sim/types';
import type { World } from '../sim/world';

export interface GameSceneData {
  levelIndex?: number;
  seed?: string;
}

/** Runs one game world. Menus, pause and results arrive with T16. */
export class GameScene implements Scene {
  private game: Game | null = null;
  private detachAudio: (() => void) | null = null;

  get world(): World | null {
    return this.game?.world ?? null;
  }

  enter(data?: unknown): void {
    const d = (data ?? {}) as GameSceneData;
    this.game = createGame({
      levelIndex: d.levelIndex ?? 0,
      seed: d.seed ?? flags.seed ?? 'plasma',
    });
    this.detachAudio = attachAudio(this.game.world.events);
  }

  exit(): void {
    this.detachAudio?.();
    this.game?.world.events.clear();
    this.game = null;
  }

  update(dt: number): void {
    this.game?.step(dt);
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
