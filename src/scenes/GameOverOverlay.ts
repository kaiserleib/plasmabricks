import { playSong, setJetEmit } from '../audio';
import { PINK } from '../gfx/palette';
import type { Renderer } from '../gfx/renderer';
import {
  BANDS_PINK,
  dim,
  DIM,
  drawBigText,
  drawButton,
  drawPanel,
  formatScore,
  MenuScene,
  sfx,
  TEXT,
  type MenuItem,
} from '../ui';
import { flow, type GameOverData } from './flow';

const LABELS: Readonly<Record<string, string>> = { retry: 'RETRY', menu: 'MENU' };
const ROW = 26;

/** Out of lives: retry the level with a fresh run, or go back to the title. */
export class GameOverOverlay extends MenuScene {
  private data: GameOverData | null = null;
  private boxY = 0;
  private boxH = 0;
  private closing = false;

  constructor() {
    super();
    this.backdrop = null;
  }

  override enter(data?: unknown): void {
    this.data = (data as GameOverData | undefined) ?? null;
    setJetEmit(0);
    playSong('gameover');
  }

  protected layout(w: number, h: number): void {
    const ids = Object.keys(LABELS);
    this.boxH = 76 + ids.length * ROW + 8;
    this.boxY = Math.floor((h - this.boxH) / 2);
    this.menu.setItems(
      ids.map((id, i) => this.button(id, 52, this.boxY + 76 + i * ROW, w - 104, 22)),
    );
  }

  protected activate(it: MenuItem): void {
    const d = this.data;
    if (!d || this.closing) return;
    this.closing = true;
    sfx('ui_confirm');
    if (it.id === 'retry') this.later(() => flow.launch({ levelIndex: d.levelIndex }));
    else this.later(() => flow.title());
  }

  protected override back(): void {
    const it = this.menu.items.find((i) => i.id === 'menu');
    if (it) this.activate(it);
  }

  protected draw(r: Renderer): void {
    const d = this.data;
    if (!d) return;
    // Fades in, so the last ball's exit isn't cut off.
    dim(r, Math.min(0.65, this.t * 2));
    const w = r.width;
    const y = this.boxY;
    drawPanel(r, 30, y, w - 60, this.boxH, PINK);
    drawBigText(r, 'GAME OVER', w / 2, y + 11, 2, BANDS_PINK);
    if (d.level) {
      r.text(`${d.level.id} ${d.level.name}`.toUpperCase(), w / 2, y + 32, {
        align: 'center',
        font: 'small',
        color: DIM,
      });
    }
    r.text('SCORE', 48, y + 52, { color: DIM });
    r.text(formatScore(d.score), w - 48, y + 52, { align: 'right', color: TEXT });
    for (const it of this.menu.items) {
      drawButton(r, it, LABELS[it.id] ?? it.id, {
        focused: this.focused(it.id),
        pressed: this.pressed(it.id),
        t: this.t,
      });
    }
  }
}
