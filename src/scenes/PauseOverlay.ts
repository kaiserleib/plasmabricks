import { resumeAudio, suspendAudio } from '../audio';
import { CYAN } from '../gfx/palette';
import type { Renderer } from '../gfx/renderer';
import {
  BANDS_CYAN,
  dim,
  DIM,
  drawBigText,
  drawButton,
  drawPanel,
  MenuScene,
  sfx,
  type MenuItem,
} from '../ui';
import { flow } from './flow';
import type { GameScene } from './GameScene';

const LABELS: Readonly<Record<string, string>> = {
  resume: 'RESUME',
  restart: 'RESTART',
  settings: 'SETTINGS',
  quit: 'QUIT',
};
const ROW = 28;

/** Over a frozen GameScene: resume, restart the level, settings, or quit to the title. */
export class PauseOverlay extends MenuScene {
  private game: GameScene | null = null;
  private boxY = 0;
  private boxH = 0;
  private closing = false;

  constructor() {
    super();
    this.backdrop = null;
  }

  override enter(data?: unknown): void {
    this.game = (data as GameScene | undefined) ?? null;
    // Holds the song in place and mutes it; menu sounds keep playing.
    suspendAudio();
  }

  override exit(): void {
    resumeAudio();
  }

  protected layout(w: number, h: number): void {
    const ids = Object.keys(LABELS);
    this.boxH = 40 + ids.length * ROW + 8;
    this.boxY = Math.floor((h - this.boxH) / 2);
    this.menu.setItems(
      ids.map((id, i) => this.button(id, 52, this.boxY + 40 + i * ROW, w - 104, 22)),
    );
  }

  protected activate(it: MenuItem): void {
    if (this.closing) return;
    if (it.id === 'resume') {
      this.back();
      return;
    }
    sfx('ui_confirm');
    if (it.id === 'settings') {
      this.later(() => flow.settings());
      return;
    }
    this.closing = true;
    const levelIndex = this.game?.levelIndex ?? 0;
    if (it.id === 'restart') this.later(() => flow.launch({ levelIndex }));
    else this.later(() => flow.title());
  }

  protected override back(): void {
    if (this.closing) return;
    this.closing = true;
    sfx('ui_back');
    this.later(() => flow.closeOverlay());
  }

  protected draw(r: Renderer): void {
    dim(r, 0.55);
    const w = r.width;
    drawPanel(r, 38, this.boxY, w - 76, this.boxH, CYAN);
    drawBigText(r, 'PAUSED', w / 2, this.boxY + 11, 2, BANDS_CYAN);
    const level = this.game?.world?.level;
    if (level) {
      r.text(`${level.id} ${level.name}`.toUpperCase(), w / 2, this.boxY + 30, {
        align: 'center',
        font: 'small',
        color: DIM,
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
