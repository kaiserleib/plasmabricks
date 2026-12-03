import type { Point } from '../engine/display';
import type { NoPayload } from '../engine/events';
import { clamp } from '../engine/math';
import type { ScenePointer } from '../engine/scene';
import type { Renderer } from '../gfx/renderer';
import { WORLD_H, WORLD_W, type Intent } from '../sim/types';
import type { DrawLayer, System, World } from '../sim/world';
import { mouseEmit } from './curves';
import { arrowNav, keyAction, KeyState } from './keyboard';
import type { InputSink, PointerMapper, PointerPhase } from './pointer';
import { getInputSettings } from './settings';
import {
  createStick,
  drawStick,
  STICK_EDGE_INSET_CSS,
  STICK_RADIUS_CSS,
  stickCancel,
  stickDown,
  stickMove,
  stickRelease,
  TAP_SLOP_CSS,
  type StickState,
} from './stick';

export type InputMode = 'keys' | 'mouse' | 'touch';

export type UiEvent =
  { kind: 'pause' } | { kind: 'confirm' } | { kind: 'nav'; dx: number; dy: number };

const NO_PAYLOAD: NoPayload = {};
const UI_PAUSE: UiEvent = { kind: 'pause' };
const UI_CONFIRM: UiEvent = { kind: 'confirm' };

/** Used until `attachInput()` provides the display mapping: identity, no HUD band. */
const IDENTITY_MAPPER: PointerMapper = {
  toLogical: (x, y, out) => {
    out.x = x;
    out.y = y;
    return out;
  },
  playfieldOffsetY: () => 0,
  cssLength: (px) => px,
};

/**
 * Turns keyboard, mouse/trackpad and touch into one Intent per tick. The mode
 * follows whichever device was used last. DOM-free: `bindDom` (pointer.ts) feeds
 * it, and tests call the handlers directly.
 */
export class InputManager implements InputSink {
  mode: InputMode = 'keys';
  readonly stick: StickState = createStick();
  /** Every pointer, in logical buffer coords. The object is reused: copy what you keep. */
  onPointer: ((e: ScenePointer) => void) | null = null;
  /** Menu keys: pause (Esc/P), confirm (Enter/Space), nav (arrows, repeats while held). */
  onUi: ((e: UiEvent) => void) | null = null;
  /** Milliseconds, for tap timing. Replaceable in tests. */
  now: () => number = () => performance.now();

  private mapper: PointerMapper = IDENTITY_MAPPER;
  private readonly keys = new KeyState();
  private mouseOver = false;
  private mouseHeld = false;
  private mouseX = 0;
  private mouseY = 0;
  private lastMouseClientX = NaN;
  private lastMouseClientY = NaN;
  private pausePending = false;
  private launchPending = false;
  private readonly pt: Point = { x: 0, y: 0 };
  private readonly scenePt: ScenePointer = {
    type: 'move',
    id: 0,
    pointerType: '',
    x: 0,
    y: 0,
  };
  private readonly keyVec = { x: 0, y: 0 };
  private readonly navDir = { x: 0, y: 0 };
  private readonly nav = { kind: 'nav' as const, dx: 0, dy: 0 };

  setMapper(mapper: PointerMapper): void {
    this.mapper = mapper;
  }

  /** Ring radius in logical px (40 CSS px x the settings scale). */
  get stickRadius(): number {
    return this.mapper.cssLength(STICK_RADIUS_CSS * getInputSettings().stickRadiusScale);
  }

  handlePointer(
    type: PointerPhase,
    id: number,
    pointerType: string,
    clientX: number,
    clientY: number,
  ): boolean {
    const p = this.mapper.toLogical(clientX, clientY, this.pt);
    const py = p.y - this.mapper.playfieldOffsetY();
    let capture = false;

    if (pointerType === 'mouse') {
      if (type === 'up' || type === 'cancel') {
        // Releasing a button doesn't take the mouse off the canvas.
        this.mouseHeld = false;
      } else {
        // Some browsers fire a zero-distance pointermove (e.g. on scroll or layout);
        // that mustn't steal control back from the keys.
        const moved = clientX !== this.lastMouseClientX || clientY !== this.lastMouseClientY;
        this.lastMouseClientX = clientX;
        this.lastMouseClientY = clientY;
        this.mouseOver = true;
        this.mouseX = clamp(p.x, 0, WORLD_W);
        this.mouseY = clamp(py, 0, WORLD_H);
        if (moved || type === 'down') this.mode = 'mouse';
        if (type === 'down') {
          this.mouseHeld = true;
          this.launchPending = true;
          // Captured so the release arrives even off-canvas and a held jet can't stick on.
          capture = true;
        }
      }
    } else {
      const s = this.stick;
      if (type === 'down') {
        // Secondary touches only reach the UI while a stick finger is down.
        if (!s.active) {
          const inset = this.mapper.cssLength(STICK_EDGE_INSET_CSS);
          stickDown(s, id, clamp(p.x, inset, WORLD_W - inset), py, this.now());
          // Tap slop is measured from the finger, not from the inset-clamped base.
          s.downX = p.x;
          this.mode = 'touch';
          capture = true;
        }
      } else if (s.active && id === s.pointerId) {
        if (type === 'move') stickMove(s, p.x, py, this.stickRadius);
        else if (type === 'cancel') stickCancel(s);
        else {
          // Count the lift position too: a fast flick may deliver no move before the up.
          stickMove(s, p.x, py, this.stickRadius);
          if (stickRelease(s, this.now(), this.mapper.cssLength(TAP_SLOP_CSS))) {
            this.launchPending = true;
          }
        }
      }
    }

    if (this.onPointer) {
      const e = this.scenePt;
      e.type = type;
      e.id = id;
      e.pointerType = pointerType;
      e.x = p.x;
      e.y = p.y;
      this.onPointer(e);
    }
    return capture;
  }

  handleMouseLeave(): void {
    this.mouseOver = false;
    this.mouseHeld = false;
  }

  handleKey(code: string, down: boolean, repeat: boolean): boolean {
    const action = keyAction(code);
    if (action === null) return false;
    if (action === 'move') {
      this.keys.set(code, down);
      if (down) this.mode = 'keys';
      if (down && this.onUi && arrowNav(code, this.navDir)) {
        this.nav.dx = this.navDir.x;
        this.nav.dy = this.navDir.y;
        this.onUi(this.nav);
      }
      return true;
    }
    if (down && !repeat) {
      if (action === 'pause') {
        this.pausePending = true;
        this.onUi?.(UI_PAUSE);
      } else {
        this.launchPending = true;
        this.onUi?.(UI_CONFIRM);
      }
    }
    return true;
  }

  /** Drops held keys, the stick, the mouse and pending edges, so nothing sticks after blur. */
  clear(): void {
    this.keys.clear();
    stickCancel(this.stick);
    this.mouseOver = false;
    this.mouseHeld = false;
    this.pausePending = false;
    this.launchPending = false;
  }

  /**
   * For a UI widget (pause button, menu) that claims the press which just arrived:
   * cancels the stick, the held mouse jet and any launch that press queued.
   */
  releaseStick(): void {
    stickCancel(this.stick);
    this.mouseHeld = false;
    this.launchPending = false;
  }

  /** Fills everything but `launch`, which is an edge: see `consumeLaunch()`. */
  writeIntent(out: Intent): void {
    out.targetX = null;
    out.moveX = 0;
    out.emit = 0;
    // Held keys win over the mouse, which keeps reporting a position while it rests.
    if (this.mode === 'keys' || (this.mode === 'mouse' && this.keys.anyHeld)) {
      this.keys.vector(this.keyVec);
      // KeyState normalizes diagonals; here the two axes are independent controls.
      out.moveX = Math.sign(this.keyVec.x);
      out.emit = this.keyVec.y < 0 ? 1 : this.keyVec.y > 0 ? -1 : 0;
    } else if (this.mode === 'mouse') {
      if (this.mouseOver) {
        out.targetX = this.mouseX;
        out.emit = mouseEmit(this.mouseY);
      }
      if (this.mouseHeld) out.emit = Math.max(out.emit, 1);
    } else {
      out.moveX = this.stick.moveX;
      out.emit = this.stick.emit;
    }
  }

  /** True once per tap/click/Space/Enter, if a tick consumes it before `endTick()`. */
  consumeLaunch(): boolean {
    const l = this.launchPending;
    this.launchPending = false;
    return l;
  }

  /** True once per Esc/P press, if a tick consumes it before `endTick()`. */
  consumePause(): boolean {
    const p = this.pausePending;
    this.pausePending = false;
    return p;
  }

  /**
   * Call after every loop update, whether or not the game ticked. Drops unconsumed
   * edges so a press made while a menu was on top doesn't serve the ball or re-pause
   * the game the moment it resumes.
   */
  endTick(): void {
    this.pausePending = false;
    this.launchPending = false;
  }

  /** Whether a movement key is held (for tests and debug). */
  get keysHeld(): boolean {
    return this.keys.anyHeld;
  }

  /** First in system order: writes `world.input`, emits `pauseRequested`. */
  readonly system: System = {
    name: 'input',
    update: (w: World) => {
      this.writeIntent(w.input);
      w.input.launch = this.consumeLaunch();
      if (this.consumePause()) w.events.emit('pauseRequested', NO_PAYLOAD);
    },
  };

  readonly stickLayer: DrawLayer = {
    name: 'stick',
    z: 90,
    draw: (_w: World, r: Renderer) => {
      if (this.mode !== 'touch') return;
      drawStick(r, this.stick, this.stickRadius, getInputSettings().stickOpacity);
    },
  };
}
