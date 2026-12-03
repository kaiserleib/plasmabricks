/**
 * Shared numbers more than one module reads. Module-private tunables live in
 * their own content file (content/paddle.ts, content/ball.ts, ...).
 */
export const TUNING = {
  startLives: 3,
  maxLives: 5,
  /** Combo multiplier cap. Combo rises by 1 per destroyed brick, resets on paddle contact. */
  maxCombo: 16,
  /** Ball speed is kept within these multiples of the level's ballSpeed. */
  ballSpeedMin: 0.7,
  ballSpeedMax: 1.7,
  maxBalls: 12,
  maxCapsules: 16,
} as const;
