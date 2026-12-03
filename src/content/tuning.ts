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
  /** Points for catching a capsule. */
  capsuleScore: 50,
  /** Level clear bonus: base + perLife × lives in hand. */
  clearBonus: 500,
  clearBonusPerLife: 100,
  /** Points for destroying a core. */
  bossBonus: 1000,
  /** Seconds between losing a life and the next ball appearing on the paddle. */
  serveDelay: 0.8,
  /** Seconds after a clear before a headless run (`autoAdvance`) loads the next level. */
  autoAdvanceDelay: 1,
  /** Safety net: seconds with no ball anywhere before the director serves a fresh one. */
  noBallTimeout: 2,
  /** `starScore` defaults to this × the sum of a level's brick scores. */
  starScoreFactor: 1.6,
} as const;
