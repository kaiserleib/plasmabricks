import { describe, expect, it } from 'vitest';
import { dropBall, type DropOptions } from './sim/probe';

// The plasma must matter: these drop one ball at 150 px/s from mid-field over a still
// paddle in an empty field, with the real fluid, and hold the throttle.
const base: DropOptions = { x: 120, y: 200, vx: 0, vy: 150, paddleX: 120, emit: 0, seconds: 2 };

describe('the jet', () => {
  it('without it, a ball over the paddle bounces and one 28 px off is lost', () => {
    const on = dropBall(base);
    expect(on.paddle).toBe(true);
    const off = dropBall({ ...base, x: 148 });
    expect(off.lost).toBe(true);
  });

  it.each([0, 10, 20])(
    'a full jet turns a falling ball %i px off center before it reaches the paddle',
    (dx) => {
      for (const emitFrom of [0, 0.3, 0.6]) {
        const r = dropBall({ ...base, x: 120 + dx, emit: 1, emitFrom });
        const label = `dx ${dx}, jet from ${emitFrom}s`;
        expect(r.lost, label).toBe(false);
        expect(r.paddle, label).toBe(false);
        // Turned with room to spare, and well on its way back up when the two seconds end.
        expect(r.maxY, label).toBeLessThan(340);
        expect(r.turnT, label).toBeLessThan(1.1);
      }
    },
  );

  it('a late full jet still saves the ball', () => {
    for (const dx of [0, 10, 20]) {
      const r = dropBall({ ...base, x: 120 + dx, emit: 1, emitFrom: 0.9 });
      expect(r.lost, `dx ${dx}`).toBe(false);
      expect(r.endVy, `dx ${dx}`).toBeLessThan(0);
    }
  });

  it('half throttle is a gentle updraft: the ball gets lower than under a full jet', () => {
    const full = dropBall({ ...base, emit: 1 });
    const half = dropBall({ ...base, emit: 0.5 });
    expect(half.lost).toBe(false);
    expect(half.maxY).toBeGreaterThan(full.maxY + 25);
  });
});

describe('the intake', () => {
  it.each([25, 40, 55])('pulls in a ball that would have missed by %i px', (dx) => {
    expect(dropBall({ ...base, x: 120 + dx }).lost).toBe(dx > 21);
    const r = dropBall({ ...base, x: 120 + dx, emit: -1 });
    expect(r.lost).toBe(false);
    expect(r.paddle).toBe(true);
  });

  it('is not a tractor beam: a ball 80 px away still gets past', () => {
    expect(dropBall({ ...base, x: 200, emit: -1 }).lost).toBe(true);
  });
});
