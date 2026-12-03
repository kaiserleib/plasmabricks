import { describe, expect, it } from 'vitest';
import { mouseEmit, STICK_EMIT_DEADZONE, stickEmit, stickMoveX } from './curves';
import { createStick, stickDown, stickMove, stickRelease } from './stick';

describe('stick curves', () => {
  it('moveX has a small deadzone, then ramps linearly to ±1', () => {
    expect(stickMoveX(0)).toBe(0);
    expect(stickMoveX(0.08)).toBe(0);
    expect(stickMoveX(-0.05)).toBe(0);
    expect(stickMoveX(0.44)).toBeCloseTo(0.5);
    expect(stickMoveX(-0.44)).toBeCloseTo(-0.5);
    expect(stickMoveX(0.8)).toBe(1);
    expect(stickMoveX(1)).toBe(1);
    expect(stickMoveX(-1)).toBe(-1);
  });

  it('emit: up is positive, down negative, nothing inside the 18% deadzone', () => {
    expect(STICK_EMIT_DEADZONE).toBeCloseTo(0.18);
    expect(stickEmit(0)).toBe(0);
    expect(stickEmit(-0.18)).toBe(0);
    expect(stickEmit(0.18)).toBe(0);
    expect(stickEmit(-0.3)).toBeGreaterThan(0);
    expect(stickEmit(0.3)).toBeLessThan(0);
    expect(stickEmit(-1)).toBe(1);
    expect(stickEmit(1)).toBe(-1);
  });

  it('emit ramps smoothly and monotonically, symmetric about zero', () => {
    let prev = 0;
    for (let i = 0; i <= 100; i++) {
      const v = stickEmit(-i / 100);
      expect(v).toBeGreaterThanOrEqual(prev);
      // No jump at the deadzone edge or anywhere else.
      expect(v - prev).toBeLessThan(0.03);
      expect(stickEmit(i / 100)).toBeCloseTo(-v);
      prev = v;
    }
    expect(prev).toBe(1);
    expect(stickEmit(-0.49)).toBeCloseTo(0.5);
  });

  it('a full diagonal still gives near-full move and plasma', () => {
    const d = Math.SQRT1_2;
    expect(stickMoveX(d)).toBeGreaterThan(0.85);
    expect(stickEmit(-d)).toBeGreaterThan(0.85);
  });
});

describe('mouse emit curve', () => {
  it('is neutral from y = 270 down to just below the paddle line', () => {
    expect(mouseEmit(270)).toBe(0);
    expect(mouseEmit(300)).toBe(0);
    expect(mouseEmit(362)).toBe(0);
    expect(mouseEmit(269)).toBeGreaterThan(0);
    expect(mouseEmit(363)).toBeLessThan(0);
  });

  it('jets to 1 at y <= 170 and intakes to -1 at y >= 394', () => {
    expect(mouseEmit(220)).toBeCloseTo(0.5);
    expect(mouseEmit(170)).toBe(1);
    expect(mouseEmit(0)).toBe(1);
    expect(mouseEmit(378)).toBeCloseTo(-0.5);
    expect(mouseEmit(394)).toBe(-1);
    expect(mouseEmit(400)).toBe(-1);
  });
});

describe('stick state', () => {
  const R = 20;

  it('tows the base once the finger passes the rim, so reversing is instant', () => {
    const s = createStick();
    stickDown(s, 1, 100, 200, 0);
    stickMove(s, 150, 200, R);
    expect(s.baseX).toBe(130);
    expect(s.knobX).toBe(150);
    expect(s.moveX).toBe(1);
    stickMove(s, 130, 200, R);
    expect(s.moveX).toBe(0);
    stickMove(s, 114, 200, R);
    expect(s.moveX).toBe(-1);
  });

  it('release reports a tap only when quick and still', () => {
    const s = createStick();
    stickDown(s, 1, 100, 200, 1000);
    expect(stickRelease(s, 1200, 3)).toBe(true);
    expect(s.active).toBe(false);
    // Releasing an idle stick is never a tap.
    expect(stickRelease(s, 1200, 3)).toBe(false);

    stickDown(s, 1, 100, 200, 1000);
    expect(stickRelease(s, 1201, 3)).toBe(false);

    stickDown(s, 1, 100, 200, 1000);
    stickMove(s, 103.5, 200, R);
    stickMove(s, 100, 200, R);
    expect(stickRelease(s, 1050, 3)).toBe(false);
    expect(s).toMatchObject({ moveX: 0, emit: 0, pointerId: -1 });
  });
});
