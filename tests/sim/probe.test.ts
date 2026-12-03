import { describe, it } from 'vitest';
import { BALL } from '../../src/content/ball';
import { PADDLE } from '../../src/content/paddle';
import { dropBall, type DropOptions } from './probe';

const env =
  (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};

function override(target: object, key: string, value: string | undefined): void {
  if (value !== undefined) (target as Record<string, number>)[key] = Number(value);
}

// PROBE=1 prints what the jet and the intake do to a falling ball over a sweep of
// offsets and timings. Tunables can be overridden for a quick comparison: DRAG, GRIP,
// LIFT, HOLD, REACH, SPREAD, MARGIN, RECOVER (ball), ACCEL, FLUTTER (jet), INTAKE.
// TRACE=<emit>,<from s>,<dx> prints one drop tick by tick. QUIET=1: the summary only.
describe.skipIf(env.PROBE !== '1')('plasma probe (prints)', () => {
  it('drops', () => {
    override(PADDLE.jet, 'flutter', env.FLUTTER);
    override(PADDLE.jet, 'accel', env.ACCEL);
    override(PADDLE.intake, 'accel', env.INTAKE);
    override(BALL, 'drag', env.DRAG);
    override(BALL, 'gripFlow', env.GRIP);
    override(BALL, 'minRecover', env.RECOVER);
    override(BALL.jetLift, 'accel', env.LIFT);
    override(BALL.jetLift, 'hold', env.HOLD);
    override(BALL.jetLift, 'reach', env.REACH);
    override(BALL.jetLift, 'spread', env.SPREAD);
    override(BALL.jetLift, 'margin', env.MARGIN);
    let lost = 0;
    let lifted = 0;
    let bounced = 0;
    let drift = 0;
    let n = 0;
    const base: DropOptions = { x: 120, y: 200, vx: 0, vy: 150, paddleX: 120, emit: 0, seconds: 2 };
    const line = (name: string, o: DropOptions): void => {
      const r = dropBall(o);
      if (o.emit > 0) {
        n++;
        if (r.lost) lost++;
        else if (r.paddle) bounced++;
        else lifted++;
        drift += Math.abs(r.endX - o.paddleX);
      }
      if (env.QUIET) return;
      console.log(
        name.padEnd(28),
        `maxY ${r.maxY.toFixed(0)} turn ${r.turnT.toFixed(2)} paddle ${r.paddle ? 'Y' : '.'} lost ${r.lost ? 'Y' : '.'} crossX ${r.crossX.toFixed(0)} end (${r.endX.toFixed(0)},${r.endY.toFixed(0)}) v (${r.endVx.toFixed(0)},${r.endVy.toFixed(0)})`,
      );
    };
    if (env.TRACE) {
      const [emit, from, dx] = env.TRACE.split(',').map(Number) as [number, number, number];
      dropBall({ ...base, x: 120 + dx, emit, emitFrom: from, trace: true });
      return;
    }
    line('no jet', base);
    for (const emit of [1, 0.75, 0.5])
      for (const from of [0, 0.3, 0.6, 0.9])
        for (const dx of [0, 10, 20, 28])
          line(`jet ${emit} from ${from}s dx ${dx}`, {
            ...base,
            x: 120 + dx,
            emit,
            emitFrom: from,
          });
    for (const from of [0, 0.5]) {
      // Aimed to land on the paddle center without a jet.
      const vy = Math.sqrt(150 * 150 - 60 * 60);
      const x = 120 - (60 * (366 - 200)) / vy;
      line(`diagonal, jet from ${from}`, { ...base, x, vx: 60, vy, emit: 1, emitFrom: from });
    }
    console.log(
      `JET SUMMARY n ${n} lost ${lost} lifted ${lifted} bounced ${bounced} drift ${(drift / n).toFixed(0)}`,
    );
    for (const emit of [-1, -0.5])
      for (const dx of [0, 25, 45, 60, 80, 100])
        line(`intake ${emit} dx ${dx}`, { ...base, x: 120 + dx, emit });
  });
});
