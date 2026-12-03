import { PINK, VIOLET } from '../gfx/palette';
import type { Renderer } from '../gfx/renderer';
import { getSettings, resetSave, updateSettings } from '../meta';
import { openExternal, platform } from '../platform';
import {
  BANDS_CYAN,
  BANDS_PINK,
  cycleQuality,
  dim,
  DIM,
  drawBigText,
  drawButton,
  drawPanel,
  drawPipRow,
  MenuScene,
  pipCount,
  pipRect,
  pipTotal,
  PRIVACY_URL,
  sfx,
  sliderDef,
  SLIDERS,
  snapSetting,
  stepSetting,
  type MenuItem,
  type SliderDef,
} from '../ui';
import { flow } from './flow';

const ROW = 26;

/** Every change is written immediately (`updateSettings`); main.ts applies them on save change. */
export class SettingsOverlay extends MenuScene {
  private boxY = 0;
  private boxH = 0;
  private closing = false;
  private confirming = false;
  /** Shown in place of the title for a moment after a reset. */
  private noteT = 0;

  constructor() {
    super();
    this.backdrop = null;
  }

  protected layout(w: number, h: number): void {
    const items: MenuItem[] = [];
    if (this.confirming) {
      this.boxH = 124;
      this.boxY = Math.floor((h - this.boxH) / 2);
      items.push(this.button('cancel', 40, this.boxY + 62, w - 80, 22));
      items.push(this.button('wipe', 40, this.boxY + 90, w - 80, 22));
      this.menu.setItems(items, 'cancel');
      return;
    }
    const rows = SLIDERS.length + 4;
    this.boxH = 34 + rows * ROW + 36;
    this.boxY = Math.max(2, Math.floor((h - this.boxH) / 2));
    let y = this.boxY + 34;
    const add = (id: string, kind: 'slider' | 'adjustable' | 'button'): void => {
      const it = this.button(id, 16, y, w - 32, 22);
      if (kind === 'slider') it.slider = true;
      else if (kind === 'adjustable') it.adjustable = true;
      items.push(it);
      y += ROW;
    };
    add('musicVolume', 'slider');
    add('sfxVolume', 'slider');
    add('haptics', 'adjustable');
    add('stickOpacity', 'slider');
    add('plasmaQuality', 'adjustable');
    add('privacy', 'button');
    add('reset', 'button');
    items.push(this.button('done', 62, y + 6, w - 124, 22));
    this.menu.setItems(items);
  }

  protected override tick(dt: number): void {
    this.noteT = Math.max(0, this.noteT - dt);
  }

  private setSlider(def: SliderDef, v: number): void {
    const next = snapSetting(def, v);
    if (next === getSettings()[def.key]) return;
    updateSettings({ [def.key]: next });
    // SFX gets an audible preview at the new level; music is already audible.
    sfx('ui_move');
  }

  protected override adjust(it: MenuItem, dx: number): void {
    const def = sliderDef(it.id);
    if (def) this.setSlider(def, stepSetting(def, getSettings()[def.key], dx));
    else this.toggle(it.id, dx);
  }

  protected override drag(it: MenuItem, x: number, _first: boolean): void {
    const def = sliderDef(it.id);
    if (!def) return;
    const total = pipTotal(def);
    const s = pipRect(it, total);
    // Left of the pips is the label: a press there only focuses the row.
    if (x < s.x - 10) return;
    const pips = Math.min(total, Math.max(0, Math.ceil(((x - s.x) / s.w) * total)));
    this.setSlider(def, def.min + pips * def.step);
  }

  private toggle(id: string, dx: number): void {
    const s = getSettings();
    if (id === 'haptics') {
      updateSettings({ haptics: !s.haptics });
      if (!s.haptics) platform.haptics.impact('light');
    } else if (id === 'plasmaQuality') {
      updateSettings({ plasmaQuality: cycleQuality(s.plasmaQuality, dx) });
    } else {
      return;
    }
    sfx('ui_confirm');
  }

  protected activate(it: MenuItem): void {
    if (this.closing) return;
    switch (it.id) {
      case 'done':
        this.back();
        break;
      case 'reset':
        sfx('ui_confirm');
        this.confirming = true;
        this.relayout();
        break;
      case 'cancel':
        this.back();
        break;
      case 'privacy':
        sfx('ui_confirm');
        openExternal(PRIVACY_URL);
        break;
      case 'wipe': {
        sfx('ui_confirm');
        // "Progress" is levels, stars and stats; the player's settings stay as they are.
        const keep = { ...getSettings() };
        void resetSave();
        updateSettings(keep);
        this.confirming = false;
        this.noteT = 2.5;
        this.relayout();
        break;
      }
      default:
        this.toggle(it.id, 1);
    }
  }

  protected override back(): void {
    if (this.closing) return;
    sfx('ui_back');
    if (this.confirming) {
      this.confirming = false;
      this.relayout();
      return;
    }
    this.closing = true;
    this.later(() => flow.closeOverlay());
  }

  protected draw(r: Renderer): void {
    dim(r, 0.6);
    const s = getSettings();
    const w = r.width;
    if (this.confirming) {
      drawPanel(r, 24, this.boxY, w - 48, this.boxH, PINK);
      drawBigText(r, 'RESET?', w / 2, this.boxY + 11, 2, BANDS_PINK);
      r.text('All stars, scores and', w / 2, this.boxY + 32, { align: 'center', color: DIM });
      r.text('unlocks will be erased.', w / 2, this.boxY + 43, { align: 'center', color: DIM });
    } else {
      drawPanel(r, 8, this.boxY, w - 16, this.boxH, VIOLET);
      if (this.noteT > 0) drawBigText(r, 'PROGRESS RESET', w / 2, this.boxY + 11, 1, BANDS_PINK);
      else drawBigText(r, 'SETTINGS', w / 2, this.boxY + 9, 2, BANDS_CYAN);
    }
    for (const it of this.menu.items) {
      const o = { focused: this.focused(it.id), pressed: this.pressed(it.id), t: this.t };
      const def = sliderDef(it.id);
      if (def) {
        drawPipRow(r, it, def.label, pipCount(def, s[def.key]), pipTotal(def), o);
      } else if (it.id === 'haptics') {
        drawButton(r, it, 'HAPTICS', { ...o, value: s.haptics ? 'ON' : 'OFF' });
      } else if (it.id === 'plasmaQuality') {
        drawButton(r, it, 'PLASMA', { ...o, value: `< ${s.plasmaQuality.toUpperCase()} >` });
      } else if (it.id === 'privacy') {
        drawButton(r, it, 'PRIVACY POLICY', o);
      } else if (it.id === 'reset') {
        drawButton(r, it, 'RESET PROGRESS', { ...o, color: o.focused ? undefined : PINK.light });
      } else if (it.id === 'wipe') {
        drawButton(r, it, 'YES, RESET', { ...o, color: o.focused ? undefined : PINK.light });
      } else if (it.id === 'cancel') {
        drawButton(r, it, 'KEEP MY PROGRESS', o);
      } else {
        drawButton(r, it, 'DONE', o);
      }
    }
  }
}
