import { afterEach, describe, expect, it } from 'vitest';
import type { Renderer } from '../gfx/renderer';
import type { Intent } from '../sim/types';
import { createWorld } from '../sim/world';
import { InputManager, type UiEvent } from './input';
import { cssLengthToLogical, type PointerMapper } from './pointer';
import { DEFAULT_INPUT_SETTINGS, setInputSettingsProvider } from './settings';

// 2 CSS px per logical px, with a 20 px top HUD band.
const OFFSET = 20;
const mapper: PointerMapper = {
  toLogical: (x, y, out) => {
    out.x = x / 2;
    out.y = y / 2;
    return out;
  },
  playfieldOffsetY: () => OFFSET,
  cssLength: (px) => px / 2,
};

/** Client y for a playfield y. */
const cy = (playY: number): number => (playY + OFFSET) * 2;

function make(): { im: InputManager; intent: Intent; clock: { t: number } } {
  const im = new InputManager();
  const clock = { t: 1000 };
  im.setMapper(mapper);
  im.now = () => clock.t;
  return { im, intent: { moveX: 0, targetX: null, emit: 0, launch: false }, clock };
}

/** Runs one tick the way the game does: system, then the game's own launch reset. */
function tick(im: InputManager, w = createWorld()): Intent {
  im.system.update(w, 1 / 60);
  const snap = { ...w.input };
  w.input.launch = false;
  im.endTick();
  return snap;
}

afterEach(() => setInputSettingsProvider(() => DEFAULT_INPUT_SETTINGS));

describe('keys', () => {
  it('move and emit at full strength, with no target', () => {
    const { im, intent } = make();
    im.handleKey('ArrowLeft', true, false);
    im.writeIntent(intent);
    expect(im.mode).toBe('keys');
    expect(intent).toEqual({ moveX: -1, targetX: null, emit: 0, launch: false });
    im.handleKey('KeyW', true, false);
    im.writeIntent(intent);
    // Not normalized: move and plasma are independent axes.
    expect(intent).toMatchObject({ moveX: -1, emit: 1 });
    im.handleKey('KeyW', false, false);
    im.handleKey('ArrowLeft', false, false);
    im.handleKey('KeyD', true, false);
    im.handleKey('ArrowDown', true, false);
    im.writeIntent(intent);
    expect(intent).toMatchObject({ moveX: 1, emit: -1 });
  });

  it('opposing keys cancel and releasing stops', () => {
    const { im, intent } = make();
    im.handleKey('ArrowUp', true, false);
    im.handleKey('KeyS', true, false);
    im.writeIntent(intent);
    expect(intent.emit).toBe(0);
    im.handleKey('KeyS', false, false);
    im.handleKey('ArrowUp', false, false);
    im.writeIntent(intent);
    expect(intent).toEqual({ moveX: 0, targetX: null, emit: 0, launch: false });
  });

  it('Space and Enter launch for exactly one tick; repeats do not', () => {
    const { im } = make();
    const w = createWorld();
    im.handleKey('Space', true, false);
    im.handleKey('Space', true, true);
    expect(tick(im, w).launch).toBe(true);
    im.handleKey('Space', true, true);
    expect(tick(im, w).launch).toBe(false);
    im.handleKey('Space', false, false);
    im.handleKey('Enter', true, false);
    expect(tick(im, w).launch).toBe(true);
    expect(tick(im, w).launch).toBe(false);
  });

  it('held keys override the mouse, which takes back over on release', () => {
    const { im, intent } = make();
    im.handlePointer('move', 1, 'mouse', 200, cy(150));
    im.handleKey('KeyD', true, false);
    // A zero-distance move (layout/scroll) must not switch back.
    im.handlePointer('move', 1, 'mouse', 200, cy(150));
    expect(im.mode).toBe('keys');
    // A real move switches the mode, but the held key still wins.
    im.handlePointer('move', 1, 'mouse', 202, cy(150));
    expect(im.mode).toBe('mouse');
    im.writeIntent(intent);
    expect(intent).toEqual({ moveX: 1, targetX: null, emit: 0, launch: false });
    im.handleKey('KeyD', false, false);
    im.writeIntent(intent);
    expect(intent.moveX).toBe(0);
    expect(intent.targetX).toBe(101);
    expect(intent.emit).toBe(1);
  });
});

describe('mouse', () => {
  it('targets the pointer x in playfield coords and never sets moveX', () => {
    const { im, intent } = make();
    im.handleKey('ArrowLeft', true, false);
    im.handleKey('ArrowLeft', false, false);
    im.handlePointer('move', 1, 'mouse', 200, cy(300));
    im.writeIntent(intent);
    expect(im.mode).toBe('mouse');
    expect(intent).toEqual({ moveX: 0, targetX: 100, emit: 0, launch: false });
  });

  it('clamps the target to the playfield', () => {
    const { im, intent } = make();
    im.handlePointer('move', 1, 'mouse', -50, 5);
    im.writeIntent(intent);
    expect(intent.targetX).toBe(0);
    im.handlePointer('move', 1, 'mouse', 9999, 5);
    im.writeIntent(intent);
    expect(intent.targetX).toBe(240);
  });

  it('emit follows pointer y above and below the neutral band', () => {
    const { im, intent } = make();
    const at = (y: number): number => {
      im.handlePointer('move', 1, 'mouse', 200, cy(y));
      im.writeIntent(intent);
      return intent.emit;
    };
    expect(at(300)).toBe(0);
    expect(at(271)).toBe(0);
    expect(at(361)).toBe(0);
    expect(at(220)).toBeCloseTo(0.5);
    expect(at(170)).toBe(1);
    expect(at(40)).toBe(1);
    expect(at(378)).toBeCloseTo(-0.5);
    expect(at(394)).toBe(-1);
    expect(at(399)).toBe(-1);
  });

  it('a click launches once and holding the button is a full jet', () => {
    const { im } = make();
    const w = createWorld();
    // Below the neutral band: intake until the button goes down.
    im.handlePointer('move', 1, 'mouse', 200, cy(396));
    expect(tick(im, w)).toMatchObject({ emit: -1, launch: false });
    expect(im.handlePointer('down', 1, 'mouse', 200, cy(396))).toBe(true);
    expect(tick(im, w)).toMatchObject({ emit: 1, launch: true });
    expect(tick(im, w)).toMatchObject({ emit: 1, launch: false });
    im.handlePointer('up', 1, 'mouse', 200, cy(396));
    expect(tick(im, w)).toMatchObject({ emit: -1, launch: false, targetX: 100 });
  });

  it('leaving the canvas stops everything', () => {
    const { im, intent } = make();
    im.handlePointer('down', 1, 'mouse', 200, cy(100));
    im.handleMouseLeave();
    im.writeIntent(intent);
    expect(intent).toEqual({ moveX: 0, targetX: null, emit: 0, launch: false });
  });
});

describe('touch', () => {
  it('spawns the stick where the finger lands and captures the pointer', () => {
    const { im, intent } = make();
    expect(im.handlePointer('down', 7, 'touch', 200, cy(180))).toBe(true);
    expect(im.mode).toBe('touch');
    expect(im.stick).toMatchObject({ active: true, baseX: 100, baseY: 180 });
    // Ring radius 40 CSS = 20 logical; 16 logical (80%) is full deflection.
    im.handlePointer('move', 7, 'touch', 232, cy(180));
    im.writeIntent(intent);
    expect(intent).toEqual({ moveX: 1, targetX: null, emit: 0, launch: false });
    im.handlePointer('up', 7, 'touch', 232, cy(180));
    im.writeIntent(intent);
    expect(im.stick.active).toBe(false);
    expect(intent.moveX).toBe(0);
  });

  it('up is jet, down is intake, and sideways emits nothing', () => {
    const { im, intent } = make();
    im.handlePointer('down', 1, 'touch', 200, cy(200));
    im.handlePointer('move', 1, 'touch', 200, cy(200 - 16));
    im.writeIntent(intent);
    expect(intent).toMatchObject({ moveX: 0, emit: 1 });
    im.handlePointer('move', 1, 'touch', 200, cy(200 + 16));
    im.writeIntent(intent);
    expect(intent).toMatchObject({ moveX: 0, emit: -1 });
    // 3 logical px of vertical wobble on a 20 px ring is inside the 18% deadzone.
    im.handlePointer('move', 1, 'touch', 224, cy(200 + 3));
    im.writeIntent(intent);
    expect(intent.emit).toBe(0);
    expect(intent.moveX).toBeGreaterThan(0.5);
  });

  it('a quick still touch launches for exactly one tick, on release', () => {
    const { im, clock } = make();
    const w = createWorld();
    im.handlePointer('down', 1, 'touch', 200, 400);
    expect(tick(im, w).launch).toBe(false);
    clock.t += 150;
    // 5 CSS px away: inside the 6 px slop.
    im.handlePointer('up', 1, 'touch', 203, 404);
    expect(tick(im, w).launch).toBe(true);
    expect(tick(im, w).launch).toBe(false);
  });

  it('a slow or travelled touch is not a tap', () => {
    const { im, clock } = make();
    im.handlePointer('down', 1, 'touch', 200, 400);
    clock.t += 201;
    im.handlePointer('up', 1, 'touch', 200, 400);
    expect(tick(im).launch).toBe(false);

    im.handlePointer('down', 2, 'touch', 200, 400);
    clock.t += 50;
    im.handlePointer('up', 2, 'touch', 207, 400);
    expect(tick(im).launch).toBe(false);

    // Out and back is a flick of the stick, not a tap.
    im.handlePointer('down', 3, 'touch', 200, 400);
    im.handlePointer('move', 3, 'touch', 220, 400);
    clock.t += 50;
    im.handlePointer('up', 3, 'touch', 200, 400);
    expect(tick(im).launch).toBe(false);

    im.handlePointer('down', 4, 'touch', 200, 400);
    im.handlePointer('cancel', 4, 'touch', 200, 400);
    expect(tick(im).launch).toBe(false);
  });

  it('keeps the stick base off the side edges so a touch there can still steer outward', () => {
    const { im, intent } = make();
    im.handlePointer('down', 3, 'touch', 2, 400);
    // 16 CSS px = 8 logical.
    expect(im.stick.baseX).toBe(8);
    im.handlePointer('move', 3, 'touch', 0, 400);
    im.writeIntent(intent);
    expect(intent.moveX).toBeLessThan(-0.15);
    im.handlePointer('up', 3, 'touch', 0, 400);
    im.handlePointer('down', 4, 'touch', 479, 400);
    expect(im.stick.baseX).toBe(240 - 8);
  });

  it('secondary touches do not move the stick but still reach the UI', () => {
    const { im } = make();
    const seen: number[] = [];
    im.onPointer = (e) => seen.push(e.id);
    im.handlePointer('down', 1, 'touch', 100, 100);
    expect(im.handlePointer('down', 2, 'touch', 300, 300)).toBe(false);
    im.handlePointer('move', 2, 'touch', 400, 400);
    im.handlePointer('up', 2, 'touch', 400, 400);
    expect(im.stick).toMatchObject({ active: true, pointerId: 1, moveX: 0, emit: 0 });
    expect(seen).toEqual([1, 2, 2, 2]);
    expect(tick(im).launch).toBe(false);
  });

  it('reads the stick radius scale from settings', () => {
    const { im, intent } = make();
    setInputSettingsProvider(() => ({ stickOpacity: 0.5, stickRadiusScale: 2 }));
    im.handlePointer('down', 1, 'touch', 100, 0);
    im.handlePointer('move', 1, 'touch', 140, 0);
    im.writeIntent(intent);
    // Radius is now 40 logical; 20 logical out is 0.5 -> (0.5 - 0.08) / (0.8 - 0.08).
    expect(intent.moveX).toBeCloseTo(0.42 / 0.72);
  });

  it('releaseStick() lets a UI widget claim the press', () => {
    const { im } = make();
    im.handlePointer('down', 1, 'touch', 200, 400);
    im.releaseStick();
    im.handlePointer('up', 1, 'touch', 200, 400);
    expect(tick(im).launch).toBe(false);
    im.handlePointer('down', 1, 'mouse', 200, cy(300));
    im.releaseStick();
    expect(tick(im)).toMatchObject({ launch: false, emit: 0 });
  });
});

describe('modes and lifecycle', () => {
  it('the mode follows the last device used', () => {
    const { im } = make();
    im.handlePointer('down', 1, 'touch', 100, 100);
    expect(im.mode).toBe('touch');
    im.handlePointer('move', 9, 'mouse', 50, 50);
    expect(im.mode).toBe('mouse');
    im.handleKey('KeyA', true, false);
    expect(im.mode).toBe('keys');
  });

  it('forwards pointers to scenes in logical buffer coords', () => {
    const { im } = make();
    let y = -1;
    im.onPointer = (e) => (y = e.y);
    im.handlePointer('down', 1, 'mouse', 10, 100);
    expect(y).toBe(50);
  });

  it('clear() drops keys, stick, mouse and pending edges', () => {
    const { im, intent } = make();
    im.handleKey('KeyW', true, false);
    im.handleKey('Space', true, false);
    im.clear();
    im.writeIntent(intent);
    expect(intent.emit).toBe(0);
    expect(im.consumeLaunch()).toBe(false);
    im.handlePointer('down', 1, 'touch', 0, 0);
    im.clear();
    expect(im.stick.active).toBe(false);
    im.handlePointer('down', 1, 'mouse', 100, 100);
    im.clear();
    im.writeIntent(intent);
    expect(intent).toEqual({ moveX: 0, targetX: null, emit: 0, launch: false });
  });

  it('endTick() drops a launch no game tick consumed', () => {
    const { im } = make();
    im.handleKey('Enter', true, false);
    im.endTick();
    expect(tick(im).launch).toBe(false);
  });
});

describe('UI keys', () => {
  it('pause is edge-triggered and emits pauseRequested from the system', () => {
    const { im } = make();
    const w = createWorld();
    let pauses = 0;
    w.events.on('pauseRequested', () => pauses++);
    expect(im.handleKey('Escape', true, false)).toBe(true);
    im.handleKey('Escape', true, true);
    im.system.update(w, 1 / 60);
    im.system.update(w, 1 / 60);
    expect(pauses).toBe(1);
  });

  it('drops a pause no game tick consumed', () => {
    const { im } = make();
    im.handleKey('KeyP', true, false);
    im.endTick();
    expect(im.consumePause()).toBe(false);
  });

  it('reports confirm and arrow navigation', () => {
    const { im } = make();
    const seen: string[] = [];
    im.onUi = (e: UiEvent) => seen.push(e.kind === 'nav' ? `nav${e.dx},${e.dy}` : e.kind);
    im.handleKey('Enter', true, false);
    im.handleKey('Space', true, true);
    im.handleKey('ArrowUp', true, false);
    im.handleKey('ArrowUp', true, true);
    im.handleKey('KeyW', true, false);
    im.handleKey('Escape', true, false);
    expect(seen).toEqual(['confirm', 'nav0,-1', 'nav0,-1', 'pause']);
  });

  it('ignores unrelated keys so the page keeps them', () => {
    const { im } = make();
    expect(im.handleKey('KeyQ', true, false)).toBe(false);
  });
});

describe('stick layer', () => {
  function fakeRenderer(): { r: Renderer; calls: () => number } {
    let n = 0;
    const r = {
      ctx: { globalAlpha: 1 },
      circle: () => void n++,
      rect: () => void n++,
    } as unknown as Renderer;
    return { r, calls: () => n };
  }

  it('draws only in touch mode while a finger is down', () => {
    const { im } = make();
    const w = createWorld();
    const { r, calls } = fakeRenderer();
    expect(im.stickLayer.z).toBe(90);
    im.stickLayer.draw(w, r, 0);
    im.handlePointer('down', 1, 'mouse', 100, 100);
    im.stickLayer.draw(w, r, 0);
    expect(calls()).toBe(0);

    im.handlePointer('down', 2, 'touch', 100, 100);
    im.stickLayer.draw(w, r, 0);
    const drawn = calls();
    expect(drawn).toBeGreaterThan(0);
    expect((r.ctx as { globalAlpha: number }).globalAlpha).toBe(1);

    im.handlePointer('up', 2, 'touch', 100, 100);
    im.stickLayer.draw(w, r, 0);
    expect(calls()).toBe(drawn);

    // Still down, but the mouse took over.
    im.handlePointer('down', 3, 'touch', 100, 100);
    im.handlePointer('move', 4, 'mouse', 30, 30);
    im.stickLayer.draw(w, r, 0);
    expect(calls()).toBe(drawn);
  });

  it('honors the opacity setting', () => {
    const { im } = make();
    const { r, calls } = fakeRenderer();
    setInputSettingsProvider(() => ({ stickOpacity: 0, stickRadiusScale: 1 }));
    im.handlePointer('down', 2, 'touch', 100, 100);
    im.stickLayer.draw(createWorld(), r, 0);
    expect(calls()).toBe(0);
  });
});

describe('cssLengthToLogical', () => {
  it('converts via dpr and the buffer scale', () => {
    // 390 CSS px wide phone at dpr 3, buffer drawn 1170 device px wide.
    expect(cssLengthToLogical({ dpr: 3, logicalW: 240, destW: 1170 }, 40)).toBeCloseTo(24.6, 1);
  });
});
