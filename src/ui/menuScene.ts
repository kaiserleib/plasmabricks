import { playSfx } from '../audio';
import { drawBackground } from '../backgrounds';
import type { Scene, ScenePointer } from '../engine/scene';
import type { Renderer } from '../gfx/renderer';
import { input, type UiEvent } from '../input';
import { Menu, type MenuItem } from './menu';

// One clock for every menu backdrop, so the animation doesn't jump between screens.
let backdropTime = 0;

/** Scenes that take menu keys; main.ts routes `input.onUi` and WASD to the top scene. */
export interface UiScene extends Scene {
  onUi(e: UiEvent): void;
}

export function isUiScene(s: Scene | undefined): s is UiScene {
  return !!s && typeof (s as Partial<UiScene>).onUi === 'function';
}

export function sfx(id: 'ui_move' | 'ui_confirm' | 'ui_back'): void {
  playSfx(id);
}

/**
 * Base for menu screens and overlays: drawn in buffer coordinates (no playfield offset,
 * no shake), laid out whenever the buffer size changes, and driven by a `Menu`.
 * Scene changes go through `later()` so they run in update(), never inside an input
 * handler: that keeps a key press from also reaching the scene underneath.
 */
export abstract class MenuScene implements UiScene {
  protected t = 0;
  protected width = 240;
  protected height = 0;
  /** Background theme for full-screen menus; null for overlays, which draw over the scene below. */
  protected backdrop: string | null = 'title';
  protected readonly menu: Menu;
  private next: (() => void) | null = null;

  constructor() {
    this.menu = new Menu({
      activate: (it) => this.activate(it),
      adjust: (it, dx) => this.adjust(it, dx),
      drag: (it, x, first) => this.drag(it, x, first),
      moved: () => sfx('ui_move'),
    });
  }

  /** The current items in buffer coordinates (dev `window.__scene` hook, e2e). */
  menuItems(): readonly MenuItem[] {
    return this.menu.items;
  }

  enter(_data?: unknown): void {}
  exit(): void {}

  update(dt: number): void {
    this.t += dt;
    backdropTime += dt;
    this.tick(dt);
    const n = this.next;
    if (n) {
      this.next = null;
      n();
    }
  }

  render(r: Renderer): void {
    const oy = r.offsetY;
    const sx = r.shakeX;
    const sy = r.shakeY;
    r.offsetY = 0;
    r.shakeX = 0;
    r.shakeY = 0;
    if (r.height !== this.height || r.width !== this.width) {
      this.width = r.width;
      this.height = r.height;
      this.layout(r.width, r.height);
    }
    if (this.backdrop !== null) drawBackground(r, this.backdrop, backdropTime);
    this.draw(r);
    r.offsetY = oy;
    r.shakeX = sx;
    r.shakeY = sy;
  }

  onPointer(e: ScenePointer): void {
    // The press that lands on a menu also started the stick (or a mouse jet and a
    // serve); it must not carry into the game.
    if (e.type === 'down') input.releaseStick();
    this.menu.pointer(e);
  }

  onUi(e: UiEvent): void {
    if (e.kind === 'pause') this.back();
    else if (e.kind === 'confirm') this.menu.confirm();
    else this.nav(e.dx, e.dy);
  }

  /** Re-runs layout on the next frame (after state that changes the item set). */
  protected relayout(): void {
    this.height = 0;
  }

  /** Runs `fn` at the end of this scene's next update. */
  protected later(fn: () => void): void {
    this.next = fn;
  }

  protected nav(dx: number, dy: number): void {
    this.menu.nav(dx, dy);
  }

  protected tick(_dt: number): void {}
  protected back(): void {}
  protected adjust(_it: MenuItem, _dx: number): void {}
  protected drag(_it: MenuItem, _x: number, _first: boolean): void {}

  protected abstract layout(w: number, h: number): void;
  protected abstract draw(r: Renderer): void;
  protected abstract activate(it: MenuItem): void;

  protected button(id: string, x: number, y: number, w: number, h: number): MenuItem {
    return { id, x, y, w, h };
  }

  protected focused(id: string): boolean {
    return this.menu.isFocused(id);
  }

  protected pressed(id: string): boolean {
    return this.menu.isPressed(id);
  }
}
