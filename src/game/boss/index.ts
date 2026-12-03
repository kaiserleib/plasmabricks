import { CORE, coreDef, STROBE } from '../../content/bosses';
import { lerp } from '../../engine/math';
import { CHROME, CYAN, WHITE } from '../../gfx/palette';
import type { Renderer } from '../../gfx/renderer';
import { hasSprite } from '../../gfx/sprite';
import type { World } from '../../sim/world';
import type { GameModule } from '../module';
import { BEHAVIORS } from './behaviors';
import {
  attachCoreState,
  coreStateOf,
  resetCoreState,
  syncSolid,
  TELL,
  updateDeath,
  type CoreState,
} from './core';

/** Spawns the level's core, if it has one. Runs on every `levelStarted`. */
function spawn(w: World, s: CoreState): void {
  resetCoreState(s);
  const def = coreDef(w.level?.boss);
  if (!def) return;
  s.def = def;
  s.alive = true;
  s.hp = def.hp;
  const c = s.collider;
  c.hw = def.hw;
  c.hh = def.hh;
  BEHAVIORS[def.id].spawn(w, s);
  s.prevX = c.x = s.x;
  s.prevY = c.y = s.y;
  c.active = true;
  w.colliders.push(c);
  syncSolid(w, s, true);
  w.events.emit('bossSpawned', { id: def.id, maxHp: def.hp });
}

function update(w: World, dt: number): void {
  const s = coreStateOf(w);
  if (!s || !s.def || w.phase === 'over') return;
  s.prevX = s.x;
  s.prevY = s.y;
  if (s.flash > 0) s.flash -= dt;
  if (!s.alive) {
    updateDeath(w, s, dt);
    return;
  }
  s.t += dt;
  BEHAVIORS[s.def.id].update(w, s, dt);
  s.collider.x = s.x;
  s.collider.y = s.y;
  s.collider.active = !s.ghost;
  syncSolid(w, s, !s.ghost);
}

function draw(w: World, r: Renderer, alpha: number): void {
  const s = coreStateOf(w);
  const def = s?.def;
  if (!s || !def) return;

  if (def.id === 'strobe') {
    for (let i = 0; i < s.bumpers.length; i++) {
      const b = s.bumpers[i as 0 | 1];
      if (b.active) {
        r.sprite('device_bumper', b.x, b.y, { frame: (s.bumperFlash[i] as number) > 0 ? 1 : 0 });
      }
    }
  }

  let x = lerp(s.prevX, s.x, alpha);
  let y = lerp(s.prevY, s.y, alpha);
  let flash = s.flash > 0;
  let a = 1;
  if (!s.alive) {
    // Shudders apart: a jitter from the tick counter (drawing never touches the sim rng).
    x += ((w.tick * 7) % 5) - 2;
    y += ((w.tick * 3) % 3) - 1;
    flash = flash || (w.tick & 2) === 0;
  } else if (s.ghost) {
    // The ghost firms up through the telegraph so the landing can be read.
    const k = 1 - Math.min(1, Math.max(0, s.stateT) / CORE.telegraph);
    a = STROBE.ghostAlpha + (0.7 - STROBE.ghostAlpha) * k;
  } else {
    // Charging: any attack in its telegraph makes the core blink.
    for (let i = 0; i < s.attacks.length; i++) {
      if (s.attacks[i as 0 | 1 | 2].stage === TELL && (w.tick & 4) === 0) flash = true;
    }
  }

  if (hasSprite(def.sprite)) {
    const tints = def.id === 'mainframe' ? def.phases.length + 2 : def.phases.length + 1;
    let anim = Math.floor(s.t * def.animFps) % def.animFrames;
    // Undertow's turbine turns with its vortex.
    if (def.id === 'undertow' && s.dir < 0) anim = def.animFrames - 1 - anim;
    const frame = Math.min(s.phase, tints - 1) * def.animFrames + anim;
    r.sprite(def.sprite, x, y, { frame, flash, alpha: a });
  } else if (a === 1 || (w.tick & 1) === 0) {
    r.rect(x - def.hw, y - def.hh, def.hw * 2, def.hh * 2, flash ? WHITE : CHROME.base);
  }

  if (s.shielded) {
    const col = s.shieldFlash > 0 ? WHITE : (w.tick & 8) === 0 ? CYAN.light : CYAN.base;
    const sx = x - def.hw - 3;
    const sy = y - def.hh - 3;
    const sw = def.hw * 2 + 6;
    const sh = def.hh * 2 + 6;
    r.rect(sx + 1, sy, sw - 2, 1, col);
    r.rect(sx + 1, sy + sh - 1, sw - 2, 1, col);
    r.rect(sx, sy + 1, 1, sh - 2, col);
    r.rect(sx + sw - 1, sy + 1, 1, sh - 2, col);
  }
}

export const bossModule: GameModule = {
  name: 'boss',
  init(w) {
    const s = attachCoreState(w);
    w.events.on('levelStarted', () => spawn(w, s));
  },
  systems: [{ name: 'boss', update }],
  layers: [{ name: 'boss', z: 35, draw }],
};
