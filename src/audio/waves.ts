const HARMONICS = 48;
const cache = new WeakMap<BaseAudioContext, Map<number, PeriodicWave>>();

/** Pulse-wave Fourier coefficients for duty `d`: aₙ = 2·sin(πnd)/(πn). Pure, so it's testable. */
export function pulseCoefficients(duty: number, harmonics = HARMONICS): Float32Array {
  const real = new Float32Array(harmonics + 1);
  for (let n = 1; n <= harmonics; n++) real[n] = (2 * Math.sin(Math.PI * n * duty)) / (Math.PI * n);
  return real;
}

/** NES-style pulse wave (12.5 %, 25 %, 50 % duty), cached per context. */
export function pulseWave(ctx: BaseAudioContext, duty: number): PeriodicWave {
  let byDuty = cache.get(ctx);
  if (!byDuty) {
    byDuty = new Map();
    cache.set(ctx, byDuty);
  }
  let w = byDuty.get(duty);
  if (!w) {
    const real = pulseCoefficients(duty);
    w = ctx.createPeriodicWave(real, new Float32Array(real.length));
    byDuty.set(duty, w);
  }
  return w;
}

const kicks = new WeakMap<BaseAudioContext, PeriodicWave>();

/** Sine partials for the house kick: a sine with a little 2nd and 3rd harmonic so it reads on phone speakers. */
export const KICK_PARTIALS = [0, 1, 0.28, 0.12] as const;

export function kickWave(ctx: BaseAudioContext): PeriodicWave {
  let w = kicks.get(ctx);
  if (!w) {
    const imag = Float32Array.from(KICK_PARTIALS);
    w = ctx.createPeriodicWave(new Float32Array(imag.length), imag);
    kicks.set(ctx, w);
  }
  return w;
}
