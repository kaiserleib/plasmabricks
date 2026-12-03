import { playSong } from '../audio';
import { CYAN, VOID } from '../gfx/palette';
import type { Renderer } from '../gfx/renderer';
import { getSave } from '../meta';
import {
  campaign,
  DIM,
  drawButton,
  GAME_VERSION,
  logoCanvases,
  MenuScene,
  playableCount,
  playTarget,
  sfx,
  TitlePlasma,
  totalStars,
  type MenuItem,
} from '../ui';
import { flow } from './flow';

const SHEEN_PERIOD = 4.5;
const SHEEN_W = 12;
const LABELS: Readonly<Record<string, string>> = {
  play: 'PLAY',
  levels: 'LEVELS',
  settings: 'SETTINGS',
};

// Kept between visits so the plasma is already swirling when the title comes back.
let plasma: TitlePlasma | null = null;

export class TitleScene extends MenuScene {
  private logoY = 0;
  private sheen: HTMLCanvasElement | null = null;
  private leaving = false;

  override enter(): void {
    // Before the first gesture this is remembered and starts on unlock.
    playSong('title');
  }

  /** Buffer y of the logo's middle, where the plasma gathers. */
  private get plasmaY(): number {
    return this.logoY + 40;
  }

  protected layout(w: number, h: number): void {
    this.logoY = Math.round(h * 0.13);
    const y0 = Math.round(h * 0.54);
    const bw = 132;
    this.menu.setItems(
      Object.keys(LABELS).map((id, i) => this.button(id, (w - bw) / 2, y0 + i * 32, bw, 24)),
    );
    if (!plasma) {
      plasma = new TitlePlasma();
      plasma.prewarm(4, this.plasmaY);
    }
  }

  protected override tick(dt: number): void {
    plasma?.update(dt, this.plasmaY);
  }

  protected activate(it: MenuItem): void {
    if (this.leaving) return;
    sfx('ui_confirm');
    if (it.id === 'settings') {
      this.later(() => flow.settings());
      return;
    }
    this.leaving = true;
    if (it.id === 'play') {
      const levelIndex = playTarget(getSave().progress.unlocked, playableCount());
      this.later(() => flow.launch({ levelIndex }));
    } else {
      this.later(() => flow.levels());
    }
  }

  protected draw(r: Renderer): void {
    plasma?.draw(r);
    const logo = logoCanvases();
    const ctx = r.ctx;
    const cw = r.width;
    // The logo drops in over the first half second.
    const drop = Math.max(0, 1 - this.t / 0.5);
    const topY = this.logoY - Math.round(drop * drop * 70);
    const px = Math.round((cw - logo.plasma.width) / 2);
    const bx = Math.round((cw - logo.bricks.width) / 2);
    const by = topY + logo.plasma.height + 1;
    ctx.drawImage(logo.plasma, px, topY);
    this.drawSheen(r, px, topY);
    ctx.drawImage(logo.bricks, bx, by);
    this.drawFlicker(r, bx, by);

    const levels = campaign();
    const save = getSave();
    for (const it of this.menu.items) {
      drawButton(r, it, LABELS[it.id] ?? it.id, {
        focused: this.focused(it.id),
        pressed: this.pressed(it.id),
        t: this.t,
      });
    }
    const last = this.menu.items[this.menu.items.length - 1];
    if (last) {
      const next = levels[playTarget(save.progress.unlocked, playableCount(levels))];
      const y = last.y + last.h + 14;
      if (next) {
        r.text(`NEXT UP  ${next.id} ${next.name}`.toUpperCase(), cw / 2, y, {
          align: 'center',
          font: 'small',
          color: CYAN.base,
        });
      }
      const stars = totalStars(save, levels);
      if (stars > 0) {
        const label = `${stars}/${levels.length * 3}`;
        r.sprite('icon_star', cw / 2 - 14, y + 17);
        r.text(label, cw / 2 - 6, y + 13, { color: DIM });
      }
    }
    r.text(`v${GAME_VERSION}`, 4, r.height - 9, { font: 'small', color: VOID.haze });
  }

  /** A white band sweeps across PLASMA every few seconds. */
  private drawSheen(r: Renderer, x: number, y: number): void {
    const phase = (this.t % SHEEN_PERIOD) / 0.9;
    if (phase > 1) return;
    const m = logoCanvases().plasmaMask;
    if (!this.sheen) {
      this.sheen = document.createElement('canvas');
      this.sheen.width = m.width;
      this.sheen.height = m.height;
    }
    const s = this.sheen.getContext('2d');
    if (!s) return;
    s.globalCompositeOperation = 'source-over';
    s.clearRect(0, 0, m.width, m.height);
    s.fillStyle = '#ffffff';
    const x0 = Math.round(phase * (m.width + m.height + SHEEN_W)) - m.height - SHEEN_W;
    // Stepped diagonal so the band stays pixel-crisp.
    for (let row = 0; row < m.height; row++) s.fillRect(x0 + (m.height - row), row, SHEEN_W, 1);
    // Keep the band only where the lettering face is.
    s.globalCompositeOperation = 'destination-in';
    s.drawImage(m, 0, 0);
    r.ctx.globalAlpha = 0.8;
    r.ctx.drawImage(this.sheen, x, y);
    r.ctx.globalAlpha = 1;
  }

  /** BRICKS hums like a neon sign: the tube brightens on a slow pulse, with a rare stutter. */
  private drawFlicker(r: Renderer, x: number, y: number): void {
    const beat = this.t % 5.3;
    const stutter = beat > 5 && Math.floor(beat * 30) % 2 === 0;
    const pulse = 0.25 + 0.25 * Math.sin(this.t * 2.2);
    r.ctx.globalAlpha = stutter ? 0 : pulse;
    r.ctx.drawImage(logoCanvases().bricksMask, x, y);
    r.ctx.globalAlpha = 1;
  }
}
