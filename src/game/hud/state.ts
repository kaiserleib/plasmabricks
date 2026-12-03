import type { Effects } from '../../sim/types';
import type { World } from '../../sim/world';

/** Timed effects in pip order. `barrier` is a count, drawn separately. */
export const TIMED_EFFECTS = ['wide', 'overcharge', 'slow', 'fire', 'catch'] as const;
export type TimedEffect = (typeof TIMED_EFFECTS)[number];

export const COMBO_POP_T = 0.15;
export const EMPTY_FLASH_T = 0.6;
export const BOSS_FLASH_T = 0.12;
export const LIFE_LOST_T = 0.8;

/**
 * Presentation state the HUD derives from the world and its events: things the
 * sim doesn't keep (a timer's starting length, a boss's max hp, flash timers).
 */
export class HudState {
  /** Seconds, for blinking. */
  t = 0;
  comboPopT = 0;
  emptyT = 0;
  lifeLostT = 0;
  /** Longest value seen since each effect last started; its bar shrinks against this. */
  readonly effectMax: Record<TimedEffect, number> = {
    wide: 0,
    overcharge: 0,
    slow: 0,
    fire: 0,
    catch: 0,
  };
  private readonly effectPrev: Record<TimedEffect, number> = {
    wide: 0,
    overcharge: 0,
    slow: 0,
    fire: 0,
    catch: 0,
  };
  private lastCombo = 1;

  bossActive = false;
  bossName = '';
  bossHp = 0;
  /** 0 until known (from `maxHp` on spawn, or the first hit). */
  bossMaxHp = 0;
  bossFlashT = 0;

  reset(): void {
    this.t = 0;
    this.comboPopT = 0;
    this.emptyT = 0;
    this.lifeLostT = 0;
    this.lastCombo = 1;
    for (const k of TIMED_EFFECTS) {
      this.effectMax[k] = 0;
      this.effectPrev[k] = 0;
    }
    this.clearBoss();
  }

  update(w: World, dt: number): void {
    this.t += dt;
    if (this.comboPopT > 0) this.comboPopT -= dt;
    if (this.emptyT > 0) this.emptyT -= dt;
    if (this.lifeLostT > 0) this.lifeLostT -= dt;
    if (this.bossFlashT > 0) this.bossFlashT -= dt;
    this.trackEffects(w.run.effects);
  }

  trackEffects(fx: Effects): void {
    for (let i = 0; i < TIMED_EFFECTS.length; i++) {
      const k = TIMED_EFFECTS[i] as TimedEffect;
      const v = fx[k];
      // Timers only count down, so any rise is a (re)start.
      if (v <= 0) this.effectMax[k] = 0;
      else if (v > this.effectPrev[k] || v > this.effectMax[k]) this.effectMax[k] = v;
      this.effectPrev[k] = v;
    }
  }

  onCombo(combo: number): void {
    if (combo > this.lastCombo) this.comboPopT = COMBO_POP_T;
    this.lastCombo = combo;
  }

  onEnergyEmpty(): void {
    this.emptyT = EMPTY_FLASH_T;
  }

  onLifeLost(): void {
    this.lifeLostT = LIFE_LOST_T;
  }

  onBossSpawned(id: string, maxHp: number | undefined): void {
    this.bossActive = true;
    this.bossName = id.toUpperCase();
    this.bossMaxHp = maxHp !== undefined && maxHp > 0 ? maxHp : 0;
    this.bossHp = this.bossMaxHp;
    this.bossFlashT = 0;
  }

  onBossHit(hpLeft: number): void {
    if (!this.bossActive) return;
    // No max on spawn: the first hit took one point off a full bar.
    if (this.bossMaxHp <= 0) this.bossMaxHp = hpLeft + 1;
    this.bossHp = Math.max(0, hpLeft);
    this.bossFlashT = BOSS_FLASH_T;
  }

  clearBoss(): void {
    this.bossActive = false;
    this.bossName = '';
    this.bossHp = 0;
    this.bossMaxHp = 0;
    this.bossFlashT = 0;
  }

  /** 0..1; a boss that hasn't been hit yet (max unknown) shows a full bar. */
  get bossFraction(): number {
    if (this.bossMaxHp <= 0) return 1;
    return Math.min(1, Math.max(0, this.bossHp / this.bossMaxHp));
  }
}
