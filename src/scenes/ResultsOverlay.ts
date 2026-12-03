import { setJetEmit } from '../audio';
import { YELLOW } from '../gfx/palette';
import type { Renderer } from '../gfx/renderer';
import {
  BANDS_CYAN,
  BANDS_GOLD,
  countUp,
  DEMO_LINE,
  dim,
  DIM,
  drawBigText,
  drawButton,
  drawPanel,
  drawSpriteScaled,
  formatScore,
  GOLD,
  MenuScene,
  sfx,
  starsShown,
  TEXT,
  zoneInfo,
  type MenuItem,
} from '../ui';
import { flow, type ResultsData } from './flow';

const LABELS: Readonly<Record<string, string>> = {
  next: 'NEXT LEVEL',
  retry: 'RETRY',
  menu: 'MENU',
  title: 'CONTINUE',
};
const STAR_DELAY = 0.45;
const STAR_INTERVAL = 0.38;
const COUNT_TIME = 0.9;
const ROW = 26;

/**
 * Level clear, over the frozen field: score, stars landing one by one, best score, then
 * NEXT / RETRY / MENU. After the last level it is the victory screen instead. The result
 * is already saved by the time this opens.
 */
export class ResultsOverlay extends MenuScene {
  private data: ResultsData | null = null;
  private boxY = 0;
  private boxH = 0;
  private closing = false;
  private landed = 0;

  constructor() {
    super();
    this.backdrop = null;
  }

  override enter(data?: unknown): void {
    this.data = (data as ResultsData | undefined) ?? null;
    // The sim is frozen mid-jet; nothing will tell the whoosh to stop.
    setJetEmit(0);
  }

  protected layout(w: number, h: number): void {
    const d = this.data;
    const ids = d?.victory ? ['title'] : d?.demoEnd ? ['retry', 'menu'] : ['next', 'retry', 'menu'];
    const extra = d?.victory ? 28 : d?.demoEnd ? 14 : 0;
    this.boxH = 124 + extra + ids.length * ROW + 8;
    this.boxY = Math.floor((h - this.boxH) / 2);
    const y0 = this.boxY + 124 + extra;
    this.menu.setItems(ids.map((id, i) => this.button(id, 44, y0 + i * ROW, w - 88, 22)));
  }

  protected override tick(): void {
    const d = this.data;
    if (!d) return;
    const n = starsShown(d.summary.stars, this.t, STAR_DELAY, STAR_INTERVAL);
    if (n > this.landed) {
      this.landed = n;
      sfx('ui_move');
    }
  }

  protected activate(it: MenuItem): void {
    const d = this.data;
    if (!d || this.closing) return;
    this.closing = true;
    sfx('ui_confirm');
    switch (it.id) {
      case 'next':
        this.later(() => {
          flow.closeOverlay();
          d.game.nextLevel();
        });
        break;
      case 'retry':
        this.later(() => flow.launch({ levelIndex: d.levelIndex }));
        break;
      default:
        this.later(() => flow.title());
    }
  }

  protected override back(): void {
    const id = this.data?.victory ? 'title' : 'menu';
    const it = this.menu.items.find((i) => i.id === id);
    if (it) this.activate(it);
  }

  protected draw(r: Renderer): void {
    const d = this.data;
    if (!d) return;
    dim(r, 0.5);
    const w = r.width;
    const y = this.boxY;
    const zone = zoneInfo(d.level.zone);
    drawPanel(r, 16, y, w - 32, this.boxH, d.victory ? YELLOW : zone.accent);
    if (d.victory) drawBigText(r, 'CAMPAIGN COMPLETE', w / 2, y + 11, 2, BANDS_GOLD);
    else drawBigText(r, 'LEVEL CLEAR', w / 2, y + 11, 2, BANDS_CYAN);
    r.text(`${d.level.id} ${d.level.name}`.toUpperCase(), w / 2, y + 32, {
      align: 'center',
      font: 'small',
      color: DIM,
    });

    // Stars land one at a time, each with a one-frame-big pop.
    const shown = starsShown(d.summary.stars, this.t, STAR_DELAY, STAR_INTERVAL);
    for (let i = 0; i < 3; i++) {
      const sx = w / 2 + (i - 1) * 36;
      const since = this.t - STAR_DELAY - i * STAR_INTERVAL;
      const lit = i < shown;
      const pop = lit && since < 0.09;
      drawSpriteScaled(r, lit ? 'icon_star' : 'icon_star_empty', sx, y + 62, pop ? 4 : 3);
    }

    const lx = 34;
    const rx = w - 34;
    const score = countUp(d.summary.score, this.t - 0.2, COUNT_TIME);
    r.text('SCORE', lx, y + 88, { color: DIM });
    r.text(formatScore(score), rx, y + 88, { align: 'right', color: TEXT });
    const counted = this.t - 0.2 >= COUNT_TIME;
    r.text('BEST', lx, y + 102, { color: DIM });
    if (d.summary.newBest && counted && Math.floor(this.t * 3) % 2 === 0) {
      r.text('NEW BEST!', lx + 30, y + 102, { color: zone.accent.light });
    }
    r.text(formatScore(counted ? d.summary.best : d.summary.prevBest), rx, y + 102, {
      align: 'right',
      color: GOLD,
    });
    if (d.victory) {
      r.text('RUN TOTAL', lx, y + 116, { color: DIM });
      r.text(formatScore(d.runScore), rx, y + 116, { align: 'right', color: TEXT });
      r.text('STARS', lx, y + 130, { color: DIM });
      r.text(`${d.totalStars}/${d.maxStars}`, rx, y + 130, { align: 'right', color: GOLD });
    } else if (d.demoEnd) {
      r.text(DEMO_LINE, w / 2, y + 119, {
        align: 'center',
        font: 'small',
        color: zone.accent.light,
      });
    }

    for (const it of this.menu.items) {
      drawButton(r, it, LABELS[it.id] ?? it.id, {
        focused: this.focused(it.id),
        pressed: this.pressed(it.id),
        t: this.t,
      });
    }
  }
}
