// What each core does: where it sits and how it fights. `spawn` places it (the
// framework has already reset the state); `update` runs every tick it is alive.
import { brickTypeOf } from '../../content/bricks';
import {
  CORE,
  MAINFRAME,
  STROBE,
  SUNSPOT,
  UNDERTOW,
  type AttackTiming,
  type CellRef,
  type CoreId,
} from '../../content/bosses';
import { clamp, TAU } from '../../engine/math';
import { brickCenterX, brickCenterY, brickDef, colAt } from '../../sim/bricks';
import { BRICK_COLS } from '../../sim/types';
import type { World } from '../../sim/world';
import {
  ACTIVE,
  attackSfx,
  ballInBody,
  downdraft,
  downdraftTell,
  hpPhase,
  placeBrick,
  TELL,
  tellDye,
  tickAttack,
  type CoreState,
} from './core';

export interface Behavior {
  spawn(w: World, s: CoreState): void;
  update(w: World, s: CoreState, dt: number): void;
}

/** A one-shot attack is triggered by setting its `at`; until then it never comes due. */
const ONCE: AttackTiming = { first: Infinity, every: Infinity, dur: 0 };

/** Telegraph glows for placed bricks: pink row, steel shutters, chrome rebuild. */
const BRICK_TELL = [1.0, 0.25, 0.7] as const;
const SHUTTER_TELL = [0.7, 0.75, 0.9] as const;
const REBUILD_TELL = [0.8, 0.85, 1.0] as const;

// ---------------------------------------------------------------------------
// Sunspot. attacks[0] = downdraft, attacks[1] = brick row.

const sunspot: Behavior = {
  spawn(_w, s) {
    s.x = SUNSPOT.swayX;
    s.y = SUNSPOT.y;
  },
  update(w, s, dt) {
    s.phase = hpPhase(SUNSPOT.def, s.hp);
    s.x = SUNSPOT.swayX + SUNSPOT.swayAmp * Math.sin((s.t / SUNSPOT.swayPeriod) * TAU);

    const dd = s.attacks[0];
    tickAttack(dd, s.t, SUNSPOT.downdraft[s.phase] as AttackTiming);
    if (dd.fired) attackSfx(w, s);
    if (dd.stage === TELL) downdraftTell(w, s, SUNSPOT.draft, dt);
    else if (dd.stage === ACTIVE) downdraft(w, s, SUNSPOT.draft, dt);

    const br = s.attacks[1];
    tickAttack(br, s.t, SUNSPOT.bricks, s.phase >= 1);
    // The row is fixed when the telegraph starts, so the glow shows where it will land.
    if (br.told) {
      const half = (SUNSPOT.brickCount - 1) >> 1;
      s.targetCol = clamp(
        colAt(s.x) - half,
        SUNSPOT.brickColMin,
        SUNSPOT.brickColMax - SUNSPOT.brickCount + 1,
      );
    }
    const y = brickCenterY(SUNSPOT.brickRow);
    if (br.stage === TELL) {
      for (let i = 0; i < SUNSPOT.brickCount; i++) {
        tellDye(w, brickCenterX(s.targetCol + i), y, BRICK_TELL, dt);
      }
    }
    if (br.fired) {
      const type = brickTypeOf(SUNSPOT.brickChar);
      let placed = false;
      for (let i = 0; i < SUNSPOT.brickCount; i++) {
        if (placeBrick(w, s, s.targetCol + i, SUNSPOT.brickRow, type)) placed = true;
      }
      if (placed) attackSfx(w, s);
    }
  },
};

// ---------------------------------------------------------------------------
// Undertow. attacks[0] = pull-then-fling pulse, attacks[1] = shutters (one-shot).

/** Unit ring directions for the vortex splats, shared by every world. */
const RING_X = new Float32Array(UNDERTOW.vortexSplats);
const RING_Y = new Float32Array(UNDERTOW.vortexSplats);
/** Unit tangents of the ellipse at those points (clockwise on screen). */
const TAN_X = new Float32Array(UNDERTOW.vortexSplats);
const TAN_Y = new Float32Array(UNDERTOW.vortexSplats);
for (let i = 0; i < UNDERTOW.vortexSplats; i++) {
  const a = (i / UNDERTOW.vortexSplats) * TAU;
  RING_X[i] = Math.cos(a);
  RING_Y[i] = Math.sin(a);
  const tx = -Math.sin(a) * UNDERTOW.vortexRx;
  const ty = Math.cos(a) * UNDERTOW.vortexRy;
  const len = Math.hypot(tx, ty);
  TAN_X[i] = tx / len;
  TAN_Y[i] = ty / len;
}

const undertow: Behavior = {
  spawn(_w, s) {
    s.x = UNDERTOW.cx;
    s.y = UNDERTOW.cy;
    s.dir = 1;
    s.flipT = -UNDERTOW.vortexRamp;
  },
  update(w, s, dt) {
    const U = UNDERTOW;
    s.phase = hpPhase(U.def, s.hp);
    const a = (s.t / U.period) * TAU;
    s.x = U.cx + U.ax * Math.sin(a);
    s.y = U.cy + U.ay * Math.sin(2 * a);

    // The standing vortex. It dies down and builds back the other way on each flip.
    if (s.t - s.flipT >= U.vortexFlipEvery) {
      s.dir = -s.dir;
      s.flipT = s.t;
    }
    const ramp = Math.min(1, (s.t - s.flipT) / U.vortexRamp);
    const push = s.dir * ramp * U.vortexAccel * dt;
    const c = U.def.dye;
    const q = U.vortexDyeRate * dt;
    for (let i = 0; i < U.vortexSplats; i++) {
      const x = s.x + (RING_X[i] as number) * U.vortexRx;
      const y = s.y + (RING_Y[i] as number) * U.vortexRy;
      w.fluid.addForce(
        x,
        y,
        (TAN_X[i] as number) * push,
        (TAN_Y[i] as number) * push,
        U.vortexRadius,
      );
      w.fluid.addDye(x, y, c[0] * q, c[1] * q, c[2] * q, U.vortexRadius);
    }

    // Pull in along the horizontal axis, then throw back out along it. Plasma can't
    // be squeezed, so the pull vents up and down and the fling draws from there.
    const pulse = s.attacks[0];
    tickAttack(pulse, s.t, U.pulse);
    if (pulse.fired) attackSfx(w, s);
    if (pulse.stage === TELL) {
      tellDye(w, s.x - U.pullOffset, s.y, U.pulseDye, dt);
      tellDye(w, s.x + U.pullOffset, s.y, U.pulseDye, dt);
    } else if (pulse.stage === ACTIVE) {
      const pull = pulse.t < U.pullTime;
      const off = pull ? U.pullOffset : U.flingOffset;
      const r = pull ? U.pullRadius : U.flingRadius;
      // Positive = toward +x on the left side: inward for the pull, outward for the fling.
      const f = (pull ? U.pullAccel : -U.flingAccel) * dt;
      const d = U.pulseDyeRate * dt;
      w.fluid.addForce(s.x - off, s.y, f, 0, r);
      w.fluid.addForce(s.x + off, s.y, -f, 0, r);
      w.fluid.addDye(s.x - off, s.y, U.pulseDye[0] * d, U.pulseDye[1] * d, U.pulseDye[2] * d, r);
      w.fluid.addDye(s.x + off, s.y, U.pulseDye[0] * d, U.pulseDye[1] * d, U.pulseDye[2] * d, r);
    }

    // Shutters: each hp threshold telegraphs once, then the steel goes in as soon
    // as no ball is in the way.
    const sh = s.attacks[1];
    const set = U.shutters[s.shutterStage];
    if (set && !s.shutterPending && s.hp / U.def.hp <= set.at) {
      sh.armed = true;
      sh.at = s.t;
      s.shutterPending = true;
    }
    tickAttack(sh, s.t, ONCE);
    if (set && s.shutterPending) {
      if (sh.stage === TELL) {
        for (let i = 0; i < set.cells.length; i++) {
          const cell = set.cells[i] as CellRef;
          tellDye(w, brickCenterX(cell.col), brickCenterY(cell.row), SHUTTER_TELL, dt);
        }
      } else {
        if (sh.fired) attackSfx(w, s);
        const type = brickTypeOf(U.shutterChar);
        let open = 0;
        for (let i = 0; i < set.cells.length; i++) {
          const cell = set.cells[i] as CellRef;
          placeBrick(w, s, cell.col, cell.row, type);
          if (w.bricks.type[cell.col + cell.row * BRICK_COLS] === 0) open++;
        }
        if (open === 0) {
          s.shutterPending = false;
          s.shutterStage++;
        }
      }
    }
  },
};

// ---------------------------------------------------------------------------
// Strobe. Lit in a socket, then a dark ghost that jumps to another and lands with
// a shockwave. `stateT` counts down the current state.

const strobe: Behavior = {
  spawn(w, s) {
    s.socket = STROBE.startSocket;
    s.x = STROBE.sockets[s.socket] as number;
    s.y = STROBE.y;
    s.stateT = STROBE.litTime;
    STROBE.bumpers.forEach((p, i) => {
      const b = s.bumpers[i as 0 | 1];
      b.active = true;
      b.x = p.x;
      b.y = p.y;
      b.r = STROBE.bumperR;
      b.kick = STROBE.bumperKick;
      w.colliders.push(b);
    });
  },
  update(w, s, dt) {
    const S = STROBE;
    s.phase = hpPhase(S.def, s.hp);
    s.stateT -= dt;
    const flank = S.def.hw + S.shockGap;
    if (!s.ghost) {
      if (s.stateT <= 0) {
        s.ghost = true;
        s.stateT = S.darkTime;
        s.socket = (s.socket + w.rng.int(1, S.sockets.length - 1)) % S.sockets.length;
        // A jump, not a slide: no interpolation between sockets.
        s.x = s.prevX = S.sockets[s.socket] as number;
      }
    } else {
      if (s.stateT <= CORE.telegraph) {
        tellDye(w, s.x - flank, s.y, S.def.dye, dt);
        tellDye(w, s.x + flank, s.y, S.def.dye, dt);
      }
      // It never lands on a ball: it waits for the socket to clear.
      if (s.stateT <= 0 && !ballInBody(w, s)) {
        s.ghost = false;
        s.stateT = S.litTime;
        s.shock = S.shockTime;
        s.flash = CORE.flash;
        attackSfx(w, s);
      }
    }
    if (s.shock > 0) {
      s.shock -= dt;
      const f = S.shockAccel * dt;
      const c = S.def.dye;
      const q = S.shockDyeRate * dt;
      w.fluid.addForce(s.x - flank, s.y, -f, 0, S.shockRadius);
      w.fluid.addForce(s.x + flank, s.y, f, 0, S.shockRadius);
      w.fluid.addDye(s.x - flank, s.y, c[0] * q, c[1] * q, c[2] * q, S.shockRadius);
      w.fluid.addDye(s.x + flank, s.y, c[0] * q, c[1] * q, c[2] * q, S.shockRadius);
    }
    for (let i = 0; i < s.bumperFlash.length; i++) {
      if ((s.bumperFlash[i] as number) > 0) s.bumperFlash[i] = (s.bumperFlash[i] as number) - dt;
    }
  },
};

// ---------------------------------------------------------------------------
// Mainframe. Phase 0 = shielded, 1 = open, 2 = below a third.
// attacks[0] = downdraft, attacks[1] = side vents, attacks[2] = rebuild.

const mainframe: Behavior = {
  spawn(w, s) {
    s.x = MAINFRAME.swayX;
    s.y = MAINFRAME.y;
    s.dir = 1;
    // The batteries are the plasma cells the level starts with.
    const types = w.bricks.type;
    for (let i = 0; i < types.length && s.batteryCount < s.batteries.length; i++) {
      if (brickDef(types[i] as number)?.special === 'cell') s.batteries[s.batteryCount++] = i;
    }
    s.shielded = s.batteryCount > 0;
  },
  update(w, s, dt) {
    const M = MAINFRAME;
    if (s.shieldFlash > 0) s.shieldFlash -= dt;
    if (s.shielded) {
      let left = 0;
      for (let i = 0; i < s.batteryCount; i++) {
        const type = w.bricks.type[s.batteries[i] as number] as number;
        if (brickDef(type)?.special === 'cell') left++;
      }
      if (left === 0) {
        s.shielded = false;
        s.flash = CORE.flash;
        w.events.emit('sfx', { id: 'cell_burst', x: s.x });
        w.events.emit('toast', { text: 'SHIELD DOWN' });
      }
    }
    s.phase = s.shielded ? 0 : 1 + hpPhase(M.def, s.hp);
    s.x = M.swayX + M.swayAmp * Math.sin((s.t / M.swayPeriod) * TAU);

    const dd = s.attacks[0];
    tickAttack(dd, s.t, M.downdraft[s.phase] as AttackTiming);
    if (dd.fired) attackSfx(w, s);
    if (dd.stage === TELL) downdraftTell(w, s, M.draft, dt);
    else if (dd.stage === ACTIVE) downdraft(w, s, M.draft, dt);

    // Both vents blow the same way, so the plasma sweeps across the field; the
    // glow during the telegraph sits on the side it is about to blow toward.
    const vent = s.attacks[1];
    tickAttack(vent, s.t, M.vent, s.phase >= 1);
    if (vent.told) s.dir = -s.dir;
    if (vent.fired) attackSfx(w, s);
    const side = M.def.hw + M.ventGap;
    if (vent.stage === TELL) {
      tellDye(w, s.x + s.dir * side, s.y, M.ventDye, dt);
    } else if (vent.stage === ACTIVE) {
      const f = s.dir * M.ventAccel * dt;
      const q = M.ventDyeRate * dt;
      const c = M.ventDye;
      w.fluid.addForce(s.x - side, s.y, f, 0, M.ventRadius);
      w.fluid.addForce(s.x + side, s.y, f, 0, M.ventRadius);
      w.fluid.addDye(s.x + s.dir * side, s.y, c[0] * q, c[1] * q, c[2] * q, M.ventRadius);
    }

    const rb = s.attacks[2];
    tickAttack(rb, s.t, M.rebuild, s.phase >= 2);
    if (rb.stage === TELL) {
      const y = brickCenterY(M.rebuildRow);
      tellDye(w, brickCenterX(M.rebuildColMin) + 10, y, REBUILD_TELL, dt);
      tellDye(w, brickCenterX(M.rebuildColMax) - 10, y, REBUILD_TELL, dt);
      tellDye(
        w,
        (brickCenterX(M.rebuildColMin) + brickCenterX(M.rebuildColMax)) / 2,
        y,
        REBUILD_TELL,
        dt,
      );
    }
    if (rb.fired) {
      const type = brickTypeOf(M.rebuildChar);
      let placed = false;
      for (let col = M.rebuildColMin; col <= M.rebuildColMax; col++) {
        if (placeBrick(w, s, col, M.rebuildRow, type)) placed = true;
      }
      if (placed) attackSfx(w, s);
    }
  },
};

export const BEHAVIORS: Readonly<Record<CoreId, Behavior>> = {
  sunspot,
  undertow,
  strobe,
  mainframe,
};
