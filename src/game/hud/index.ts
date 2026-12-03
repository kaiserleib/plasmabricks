import type { LevelDef } from '../../content/levels';
import type { Layout } from '../../engine/display';
import type { Renderer } from '../../gfx/renderer';
import { PADDLE_Y, WORLD_W } from '../../sim/types';
import type { World } from '../../sim/world';
import type { GameModule } from '../module';
import {
  computeHudLayout,
  defaultViewport,
  inRect,
  viewportFromLayout,
  type HudLayout,
} from './layout';
import { HudState } from './state';
import {
  drawBand,
  drawBossBar,
  drawBottomRow,
  drawJetHint,
  drawServeHint,
  drawTopRow,
  formatScore,
  NumberText,
} from './widgets';

export { computeHudLayout, type HudLayout, type HudViewport } from './layout';

/** Seconds of play on the first level during which the controls hint shows. */
const JET_HINT_T = 6;
/** Hints sit this far above the paddle line, clear of a ball waiting on it. */
const HINT_DY = 30;
const HINT_MARGIN = 28;

const state = new HudState();
const score = new NumberText(formatScore);
let layout: HudLayout = computeHudLayout(defaultViewport(WORLD_W, 400, 0));
let labelLevel: LevelDef | null = null;
let label = '';

/** The coordinator forwards every display layout here (`display.onResize(setHudViewport)`). */
export function setHudViewport(l: Layout): void {
  layout = computeHudLayout(viewportFromLayout(l));
}

/** True when a tap at logical buffer (x, y) lands on the pause button's hit area. */
export function hudPauseHit(x: number, y: number): boolean {
  return inRect(layout.pauseHit, x, y);
}

/** The layout the HUD is drawing with (for tools and tests). */
export function hudLayout(): HudLayout {
  return layout;
}

function levelLabel(level: LevelDef | null): string {
  if (level !== labelLevel) {
    labelLevel = level;
    label = level ? `${level.id} ${level.name}`.toUpperCase() : '';
  }
  return label;
}

function draw(w: World, r: Renderer): void {
  // A renderer the display layout doesn't describe (gallery, tests): overlay defaults.
  if (layout.height !== r.height || layout.pfTop !== r.offsetY || layout.width !== r.width) {
    layout = computeHudLayout(defaultViewport(r.width, r.height, r.offsetY));
  }
  const l = layout;
  const run = w.run;

  // The HUD works in buffer coordinates and never shakes.
  const oy = r.offsetY;
  const sx = r.shakeX;
  const sy = r.shakeY;
  r.offsetY = 0;
  r.shakeX = 0;
  r.shakeY = 0;

  if (l.topBand) drawBand(r, l.topBandRect, l.pfTop - 1, l.pfTop - 2);
  if (l.bottomBand) drawBand(r, l.bottomBandRect, l.pfBottom, l.pfBottom + 1);

  drawTopRow(r, l, state, score.get(run.score), levelLabel(w.level), run.lives);
  if (state.bossActive) drawBossBar(r, l, state);
  drawBottomRow(r, l, state, w.paddle.energy, run.combo, run.effects);

  const hx = Math.min(WORLD_W - HINT_MARGIN, Math.max(HINT_MARGIN, w.paddle.x));
  const hy = l.pfTop + PADDLE_Y - HINT_DY;
  if (w.phase === 'serve') drawServeHint(r, state, hx, hy);
  else if (w.phase === 'play' && run.levelIndex === 0 && run.levelTime < JET_HINT_T) {
    drawJetHint(r, hx, hy);
  }

  r.offsetY = oy;
  r.shakeX = sx;
  r.shakeY = sy;
}

export const hudModule: GameModule = {
  name: 'hud',
  init(w) {
    state.reset();
    // Listeners are dropped by the scene's events.clear() on exit.
    w.events.on('comboChanged', (e) => state.onCombo(e.combo));
    w.events.on('energyEmpty', () => state.onEnergyEmpty());
    w.events.on('lifeLost', () => state.onLifeLost());
    // T17 may add an optional `maxHp`; without it the first hit sets the scale.
    w.events.on('bossSpawned', (e) => state.onBossSpawned(e.id, (e as { maxHp?: number }).maxHp));
    w.events.on('bossHit', (e) => state.onBossHit(e.hpLeft));
    w.events.on('bossDefeated', () => state.clearBoss());
    // The boss module may spawn from its own levelStarted listener before this one
    // runs, so only clear the bar for levels that have no boss.
    w.events.on('levelStarted', () => {
      if (!w.level?.boss) state.clearBoss();
    });
  },
  // Only advances HUD timers; never writes the world.
  systems: [{ name: 'hud', update: (w, dt) => state.update(w, dt) }],
  layers: [{ name: 'hud', z: 100, draw }],
};
