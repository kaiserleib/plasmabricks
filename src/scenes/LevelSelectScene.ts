import type { LevelDef } from '../content/levels';
import type { ScenePointer } from '../engine/scene';
import { PINK, VOID, WHITE } from '../gfx/palette';
import type { Renderer } from '../gfx/renderer';
import { getSave } from '../meta';
import {
  campaign,
  DEMO_LINE,
  DIM,
  dim,
  drawBigText,
  drawButton,
  drawSelectBar,
  drawStars,
  formatScore,
  GOLD,
  isLevelUnlocked,
  ITEM,
  MenuScene,
  pageOfLevel,
  playableCount,
  playTarget,
  rampBands,
  sfx,
  zoneInfo,
  zonePages,
  type MenuItem,
  type ZonePage,
} from '../ui';
import { flow } from './flow';

const TILE_H = 40;
const TILE_GAP = 4;
const SLIDE_TIME = 0.16;
/** Logical px a horizontal drag must cover to turn the page. */
const SWIPE_DIST = 28;

/** Four zone pages of five level tiles; swipe, arrows or the side buttons turn the page. */
export class LevelSelectScene extends MenuScene {
  private levels: readonly LevelDef[] = [];
  /** Levels that can be launched: fewer than `levels` in the web demo. */
  private playable = 0;
  private pages: ZonePage[] = [];
  private page = 0;
  private top = 0;
  /** Page-turn animation: seconds left and the direction the new page came from. */
  private slideT = 0;
  private slideDir = 1;
  /** Seconds left on the "locked" shake, and which tile. */
  private deniedT = 0;
  private deniedId = '';
  private leaving = false;
  private swipeId = -1;
  private swipeX = 0;
  private swipeY = 0;
  private swiped = false;

  override enter(data?: unknown): void {
    this.levels = campaign();
    this.pages = zonePages(this.levels);
    this.playable = playableCount(this.levels);
    const unlocked = getSave().progress.unlocked;
    const focus = typeof data === 'number' ? data : playTarget(unlocked, this.playable);
    this.page = pageOfLevel(this.pages, focus);
    this.setBackdrop();
    this.pendingFocus = `level:${focus}`;
  }

  private pendingFocus: string | undefined;

  private setBackdrop(): void {
    const first = this.pages[this.page]?.levels[0];
    this.backdrop = (first !== undefined ? this.levels[first]?.bg : null) ?? 'title';
  }

  protected layout(w: number, h: number): void {
    const p = this.pages[this.page];
    const n = p?.levels.length ?? 0;
    const listH = n * TILE_H + (n - 1) * TILE_GAP;
    // Header (zone label, name, arrows) above; BACK below.
    const blockH = 54 + listH + 36;
    this.top = Math.max(4, Math.floor((h - blockH) / 2));
    const y0 = this.top + 54;
    const items: MenuItem[] = [];
    p?.levels.forEach((index, i) => {
      items.push(this.button(`level:${index}`, 10, y0 + i * (TILE_H + TILE_GAP), w - 20, TILE_H));
    });
    if (this.pages.length > 1) {
      items.push(this.button('prev', 8, this.top + 2, 26, 24));
      items.push(this.button('next', w - 34, this.top + 2, 26, 24));
    }
    items.push(this.button('back', (w - 96) / 2, y0 + listH + 12, 96, 22));
    this.menu.setItems(items, this.pendingFocus);
    this.pendingFocus = undefined;
  }

  protected override tick(dt: number): void {
    this.slideT = Math.max(0, this.slideT - dt);
    this.deniedT = Math.max(0, this.deniedT - dt);
  }

  private turn(dir: number): void {
    const next = this.page + dir;
    if (next < 0 || next >= this.pages.length) return;
    sfx('ui_move');
    // Keep the row: the same slot on the new page, or BACK / the arrow that was used.
    const cur = this.menu.focused?.id ?? '';
    const row = this.pages[this.page]?.levels.findIndex((i) => `level:${i}` === cur) ?? -1;
    this.page = next;
    const target = this.pages[next]?.levels;
    this.pendingFocus =
      row >= 0 && target ? `level:${target[Math.min(row, target.length - 1)]}` : cur;
    this.slideT = SLIDE_TIME;
    this.slideDir = dir;
    this.setBackdrop();
    this.relayout();
  }

  protected override nav(dx: number, dy: number): void {
    if (dx !== 0) this.turn(dx);
    else this.menu.nav(dx, dy);
  }

  override onPointer(e: ScenePointer): void {
    if (e.type === 'down') {
      this.swipeId = e.id;
      this.swipeX = e.x;
      this.swipeY = e.y;
      this.swiped = false;
    } else if (e.id === this.swipeId) {
      if (e.type === 'move' && !this.swiped) {
        const dx = e.x - this.swipeX;
        const dy = e.y - this.swipeY;
        if (Math.abs(dx) >= SWIPE_DIST && Math.abs(dx) > Math.abs(dy) * 1.5) {
          this.swiped = true;
          // The press belongs to the swipe now, not to the tile under it.
          this.menu.pointer({ ...e, type: 'cancel' });
          this.turn(dx < 0 ? 1 : -1);
        }
      } else if (e.type === 'up' || e.type === 'cancel') {
        this.swipeId = -1;
        if (this.swiped) return;
      }
    }
    super.onPointer(e);
  }

  protected activate(it: MenuItem): void {
    if (this.leaving) return;
    if (it.id === 'back') {
      this.back();
      return;
    }
    if (it.id === 'prev' || it.id === 'next') {
      this.turn(it.id === 'prev' ? -1 : 1);
      return;
    }
    const levelIndex = Number(it.id.slice('level:'.length));
    if (!isLevelUnlocked(levelIndex, getSave().progress.unlocked, this.playable)) {
      sfx('ui_back');
      this.deniedT = 0.3;
      this.deniedId = it.id;
      return;
    }
    this.leaving = true;
    sfx('ui_confirm');
    this.later(() => flow.launch({ levelIndex }));
  }

  protected override back(): void {
    if (this.leaving) return;
    this.leaving = true;
    sfx('ui_back');
    this.later(() => flow.title());
  }

  protected draw(r: Renderer): void {
    // The zone's own backdrop, pushed back so the tiles read.
    dim(r, 0.35);
    const w = r.width;
    const p = this.pages[this.page];
    if (!p) return;
    const zone = zoneInfo(p.zone);
    const save = getSave();
    const slide =
      this.slideT > 0 ? Math.round((this.slideT / SLIDE_TIME) ** 2 * 60) * this.slideDir : 0;

    r.text(`ZONE ${p.zone}`, w / 2 + slide, this.top + 4, { align: 'center', color: DIM });
    // Page dots.
    const dots = this.pages.length;
    if (dots > 1) {
      const dx0 = w / 2 - ((dots - 1) * 8) / 2;
      for (let i = 0; i < dots; i++) {
        const on = i === this.page;
        r.rect(dx0 + i * 8 - 1, this.top + 17, 3, 3, on ? zone.accent.light : VOID.grid);
      }
    }
    drawBigText(r, zone.name, w / 2 + slide, this.top + 28, 2, rampBands(zone.accent));

    for (const it of this.menu.items) {
      const o = { focused: this.focused(it.id), pressed: this.pressed(it.id), t: this.t };
      if (it.id === 'back') {
        drawButton(r, it, 'BACK', o);
      } else if (it.id === 'prev' || it.id === 'next') {
        const dir = it.id === 'prev' ? -1 : 1;
        const off = this.page + dir < 0 || this.page + dir >= this.pages.length;
        if (!off) drawButton(r, it, dir < 0 ? '<' : '>', o);
      } else {
        const index = Number(it.id.slice('level:'.length));
        const level = this.levels[index];
        if (!level) continue;
        const shake =
          this.deniedT > 0 && this.deniedId === it.id ? (Math.floor(this.t * 40) % 2) * 4 - 2 : 0;
        this.drawTile(r, it, level, index, save.progress.unlocked, slide + shake);
      }
    }
  }

  private drawTile(
    r: Renderer,
    it: MenuItem,
    level: LevelDef,
    index: number,
    unlocked: number,
    dx: number,
  ): void {
    const focused = this.focused(it.id);
    const open = isLevelUnlocked(index, unlocked, this.playable);
    const zone = zoneInfo(level.zone);
    const x = it.x + dx;
    const y = it.y + (this.pressed(it.id) ? 1 : 0);
    if (focused) {
      drawSelectBar(r, x, y, it.w, it.h, this.t);
    } else {
      r.ctx.globalAlpha = 0.72;
      r.rect(x + 1, y, it.w - 2, it.h, VOID.void);
      r.ctx.globalAlpha = 1;
      // Accent stripe down the left edge, dull while locked.
      r.rect(x + 1, y, 2, it.h, open ? zone.accent.base : VOID.grid);
      r.rect(x + 3, y + it.h - 1, it.w - 4, 1, VOID.indigo);
    }
    const rec = getSave().progress.levels[level.id];
    const idBands = focused ? [WHITE, WHITE, PINK.hot, PINK.hot] : rampBands(zone.accent);
    if (open) {
      drawBigText(r, level.id.toUpperCase(), x + 26, y + 12, 2, idBands, VOID.void);
    } else {
      r.sprite('icon_lock', x + 26, y + it.h / 2);
    }
    const nameColor = !open ? DIM : focused ? WHITE : ITEM;
    r.text(level.name.toUpperCase(), x + 52, y + 7, { color: nameColor });
    if (level.boss !== undefined) {
      r.text('CORE', x + it.w - 8, y + 7, {
        align: 'right',
        font: 'small',
        color: !open ? DIM : focused ? WHITE : PINK.light,
      });
    }
    if (!open) {
      const why = index >= this.playable ? DEMO_LINE : 'LOCKED';
      r.text(why, x + 52, y + 24, { font: 'small', color: VOID.haze });
      return;
    }
    drawStars(r, x + 52 + 15, y + 27, rec?.stars ?? 0);
    const best = rec ? formatScore(rec.best) : '-';
    r.text(best, x + it.w - 8, y + 23, {
      align: 'right',
      color: focused ? WHITE : rec ? GOLD : DIM,
    });
    r.text('BEST', x + it.w - 12 - Math.max(8, best.length * 5), y + 25, {
      align: 'right',
      font: 'small',
      color: focused ? PINK.hot : DIM,
    });
  }
}
