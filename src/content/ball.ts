/** Tunables for the ball (src/game/ball). The speed band itself is in TUNING. */
export const BALL = {
  /** Base speed when no level is loaded, px/s. */
  defaultSpeed: 150,
  /** `effects.slow` scales the base speed by this. */
  slowFactor: 0.7,

  /** 1/s: how fast the ball's velocity is pulled toward the plasma's. */
  drag: 2.2,
  /**
   * Flow speed, px/s, at and above which the full drag law `v += (flow - v) * drag * dt`
   * applies. In slower plasma the `- v` part is scaled down in proportion, so calm
   * plasma leaves the ball at its base speed.
   */
  gripFlow: 120,
  /**
   * The jet's direct push on a ball in the cone above the paddle (on top of what
   * the plasma does to it). `accel` px/s² at full throttle right over the nozzle,
   * ∝ emit^curve, fading linearly to 0 at `reach` px up. The cone is the paddle's
   * width plus `margin` px a side, widening by `spread` px per px of height.
   */
  jetLift: {
    accel: 1100,
    curve: 2,
    reach: 170,
    margin: 10,
    spread: 0.2,
    overcharge: 1.4,
    /** How firmly the blast holds the ball against the plasma's sideways shove (0 = not at all). */
    hold: 5,
  },
  /** px/s²: how fast a ball slowed below the speed band is brought back up to its floor. */
  minRecover: 500,
  /** 1/s: how fast the speed relaxes back to the base speed. */
  relax: 0.8,
  /** 1/s: the same for a ball below the base speed that nothing is holding back. */
  relaxUp: 2.5,

  /** 1/s: share of the ball's velocity pushed into the plasma (0.06 per tick at 60 Hz). */
  stir: 3.6,
  stirRadius: 6,
  /** White dye left behind, per second, and its splat radius. */
  trailDye: 1.5,
  trailDyeRadius: 5,

  /** Jet strength that serves a stuck ball. */
  serveEmit: 0.3,
  /** Degrees from vertical at the paddle's edge (center = straight up). */
  edgeAngle: 65,
  /** Share of the paddle's velocity added to a bounce or serve. */
  paddleVxShare: 0.25,
  /** A serve is never flatter than this many degrees from horizontal. */
  minAngle: 30,
  /** Same for a paddle bounce (the edge angle alone is 25), however fast the paddle moves. */
  minBounceAngle: 15,
  /** Degrees: a dead-center serve from a still paddle leans this far, side picked by the rng. */
  serveLean: 8,
  /** px the ball's underside may already be below the paddle top and still bounce. */
  paddleGrace: 2,

  /**
   * No level drags: after `after` seconds without a brick breaking (or a core being
   * hit) every ball rising above `maxY` leans toward the nearest thing left to
   * break, turning at up to `turn` rad/s once `ramp` more seconds have passed.
   * A brick with no steel in the way is preferred. With `few` bricks or fewer left it
   * starts after `afterFew` seconds instead.
   */
  seek: { after: 5, ramp: 4, turn: 2.2, maxY: 330, few: 10, afterFew: 2.5 },

  /** Anti-stall: |vy| under `stallVy` px/s for `stallTime` s gets a vertical kick. */
  stallVy: 25,
  stallTime: 1.5,
  /** The kick, as a share of the base speed. */
  stallKick: 0.5,
  /** Balls above this y are kicked down toward the paddle, others up. */
  stallMidY: 200,

  /** Farthest a ball travels per collision sub-step, as a share of its radius (must be ≤ 1). */
  subStep: 0.8,
  /** Sub-steps per tick are capped here; a ball kicked absurdly fast just covers less ground. */
  maxSubSteps: 24,
  /** px a resolved ball is left clear of the surface it hit. */
  skin: 0.01,
  /** The barrier floor sits this far above the bottom edge. */
  barrierInset: 6,

  /** Draw: positions in the trail, ticks between them, alpha of the newest. */
  trailLength: 4,
  trailEvery: 2,
  trailAlpha: 0.4,
  /** Seconds per `ball_fire` frame. */
  fireFrameTime: 0.08,
} as const;
