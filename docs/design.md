# Plasmabricks — Game Design

A mobile-first neon brick-breaker where the paddle breathes plasma. The plasma is a real fluid: it swirls, curls around bricks, and carries the ball. You don't just bounce the ball, you steer the weather it flies through.

Inspirations: the fluid-driven ball of the lost freeware game Plasma Pong, and the brick-breaking genre. Plasmabricks is its own game: original levels, names, art and music.

## Pillars

1. **The plasma is the game.** Every interesting decision is about the flow: blast the ball back up, bend its path into a gap, hold it in an eddy, pull it home.
2. **One thumb.** A floating touch stick (or the mouse) is the only control. Horizontal moves the paddle; vertical is the plasma throttle.
3. **Hypnotic.** Neon vaporwave visuals, house music, a ball that never quite does the same thing twice. Losing should feel like "one more".
4. **Readable.** The ball, paddle and bricks are crisp pixel art on top of soft glowing plasma. The plasma never hides the ball.

## Screen and controls

- Portrait, 240×400 logical px playfield, HUD in bands above/below when the screen is tall (same display rules as Captain Blastroid).
- **Touch:** floating stick, appears where the thumb lands. Stick x → paddle velocity. Stick y → plasma: up = **jet** (blow plasma upward from the paddle), down = **intake** (pull plasma, and the ball, toward the paddle). Deflection = strength. A quick tap serves the ball.
- **Mouse:** paddle follows the pointer's x. Pointer y sets the plasma: above y = 270 playfield px it jets, harder the higher (full at 170); below the paddle line (y > 362) it intakes. The band in between, where a pointer rests while tracking the ball, is neutral. Click serves. Holding the mouse button doubles as full jet for players who don't want to aim with y.
- **Keys:** ←/→ or A/D move; ↑/W jet, ↓/S intake; Space/Enter serves; Esc/P pauses.
- A served ball also launches on the first jet.

## The plasma

- A stable-fluids solver on a 60×100 grid (4 px cells) with three dye channels. Bricks and bosses are solid cells: currents flow around them, and breaking a brick opens a channel.
- **Jet** (emit > 0): pushes fluid upward from a nozzle spanning the paddle top, up to ~520 px/s at the nozzle, with a little sideways lean from paddle motion so a moving paddle throws a slanted jet. Dye is cyan at low power shading to hot pink at full.
- **Intake** (emit < 0): pulls fluid toward the paddle from a cone above it. Dye is violet. Use it to drag a wandering ball home or to cancel an unlucky current.
- **Energy:** the paddle has a plasma reserve (0..1). Full jet drains it in ~3.2 s; intake costs half. It recharges fully in ~4 s after 0.35 s without emitting. At zero the nozzle sputters (no force). The HUD shows the reserve.
- **Everything stirs the pot:** the ball drags a little fluid along, broken bricks puff their color, plasma-cell bricks burst, devices blow and swirl.
- The fluid slowly loses energy (velocity damping ≈ 0.6/s, dye fade ≈ 0.35/s) so the field calms when left alone.

## The ball

- Radius 3. Each level has a base speed (175 px/s on level 1 rising to 232 px/s on the last).
- **Flow coupling:** each tick the ball's velocity is pulled toward the local fluid velocity (drag coefficient ≈ 2.2/s), so a full jet visibly lifts and bends it. Speed never exceeds 1.7× the base speed and relaxes back toward it (≈ 0.8/s). The lower bound (0.7×) is soft: a headwind may slow the ball right down and turn it, and it picks its speed back up within half a second once the wind lets go.
- **Jet lift:** on top of the fluid, a ball inside the jet's cone above the paddle is pushed up directly (strongest right over the nozzle, fading out ~170 px up and toward the cone's edge; grows with throttle squared). A full jet under a falling ball stops it and sends it back up without a paddle touch, which is how combos are kept alive. Half throttle is only a soft updraft.
- **No dry spells:** after 5 s without damaging anything, a rising ball starts to bend gently toward the nearest breakable brick (or the core), harder the longer the drought lasts. The last few bricks never take forever.
- **Never boring:** if the ball's vertical speed stays under 25 px/s for 1.5 s, it gets a gentle nudge toward the nearest brick row or the paddle. No infinite horizontal loops.
- **Paddle bounce:** the outgoing angle depends on where it hits (center = straight up, edges = ±65°), plus a share of paddle velocity. A ball can't be trapped below the paddle top.
- **Bricks:** swept circle-vs-lattice collision; one brick damaged per bounce (fire balls pierce).
- A ball that leaves the bottom is lost. Lose the last ball and you lose a life.

## Bricks

12 columns × up to 18 rows of 20×12 px bricks, top edge at y = 28.

| Char | Brick | HP | Score | Notes |
|---|---|---|---|---|
| `a`–`f` | Pink, orange, yellow, mint, cyan, violet | 1 | 10 | The six neon standards |
| `2` | Chrome | 2 | 25 | Cracks once |
| `3` | Obsidian | 3 | 40 | Two crack states |
| `#` | Steel | — | 0 | Indestructible; shapes the flow |
| `P` | Plasma cell | 1 | 20 | Bursts: big dye puff and an outward shove in the fluid |
| `B` | Bomb | 1 | 20 | Takes its 8 neighbours with it (chains) |
| `M` | Prism | 1 | 30 | Splits the ball: one extra ball |
| `K` | Cache | 1 | 15 | Always drops a capsule |

A level is clear when every destructible brick is gone (and the boss, on core levels).

## Capsules

Destroyed bricks drop a capsule 12% of the time (level-tunable; caches always). Capsules fall at 55 px/s **and drift with the plasma**, so you can blow one back up or pull it in. Catch with the paddle.

| Capsule | Letter | Effect |
|---|---|---|
| Multiball | M | Every ball in play splits into three |
| Wide | W | Paddle 36 → 54 px for 20 s |
| Overcharge | O | Unlimited plasma, 40% stronger, for 10 s |
| Barrier | B | A neon floor that saves one ball |
| Slow | S | Balls move at 70% speed for 10 s |
| Fire | F | Balls pierce bricks for 8 s |
| Catch | C | Balls stick to the paddle for 15 s; tap or jet to serve. A ball still held when it ends is let go |
| Life | ♥ | +1 life (max 5), rare |

## Devices

Fixed machines in a level that move the plasma or the ball.

- **Vent:** a steady (or pulsing) jet in one direction. Rides the ball across the field, or fights your jet.
- **Vortex:** spins the plasma clockwise or counter-clockwise around itself. Balls curve through it.
- **Bumper:** a round post that kicks the ball away faster.

## Scoring, lives, stars

- Brick score × combo. Combo starts at ×1, +1 per brick destroyed, resets to ×1 when a ball touches the paddle, max ×16. Keeping the ball up with the jet is how you build big combos, and it costs energy: that is the core risk/reward.
- Capsule caught: 50. Level clear bonus: 500 + 100 per life in hand.
- 3 lives to start, max 5. Out of lives ends the run; you can retry the level from the menu.
- Stars per level: ★ clear it, ★★ beat the level's star score, ★★★ clear without losing a life.

## Campaign: 20 levels in 4 zones

Clearing a level unlocks the next. Each zone has its own palette, background, song, and a new idea; the fifth level of each zone is a **core**.

| Zone | Name | Look | Introduces |
|---|---|---|---|
| 1 | Sunset Strip | Pink/orange sun over a grid horizon | Jet, intake, plasma cells, chrome |
| 2 | Chrome Lagoon | Teal water, chrome palms | Vents, steel channels, caches |
| 3 | Laser Bazaar | Magenta/purple city, laser fans | Vortices, bombs, prisms, bumpers |
| 4 | Midnight Mainframe | Deep blue/green circuitry | Everything, pulsing devices, tight steel mazes |

### Cores (bosses)

A core is a machine that floats among the bricks, takes ball hits, and fights back **through the plasma**.

1. **Sunspot** (1-5): sways side to side; every few seconds it blows a downdraft that shoves the ball at the floor. Counter it with your jet.
2. **Undertow** (2-5): a slow vortex that drags the ball around itself and flings it out sideways; drops steel shutters.
3. **Strobe** (3-5): blinks between three sockets; only vulnerable while lit; flanked by bumpers.
4. **Mainframe** (4-5): three phases; rebuilds brick rows, runs paired vents that reverse, shielded until its plasma-cell batteries are broken.

Cores have HP bars, flash when hit, and die in a big dye burst. Killing the core clears the level: the bricks still standing blow up with it (and score), plus a 1000 point bonus. Defeating the zone 4 core wins the campaign.

## Menus and meta

- Title → Play (continues at the furthest unlocked level) / Level Select (4 zone pages × 5 levels, stars and best score shown) / Settings.
- Pause (Esc/P, the pause button, or backgrounding the page): Resume, Restart, Settings, Quit.
- Level clear: score, stars, Next / Retry / Menu. Game over: Retry / Menu.
- Settings: music volume, sfx volume, haptics, stick opacity, plasma quality (auto/high/low).
- Save: unlocked level count, per-level best score and stars, settings. Local only.

## Audio

- **Music:** hypnotic house. 118–126 BPM, four-on-the-floor kick, off-beat hats, a rolling bass, filtered chord stabs, long loops (60–90 s) that evolve by adding and dropping layers. One song per zone, plus title, core fight, level clear sting, game over sting.
- **SFX:** short, tuned, soft-edged. Brick breaks are pitched by combo so a long combo climbs a scale. The jet is a continuous filtered-noise whoosh that follows the throttle.

## Out of scope for the first release

Native app wrappers, online leaderboards, a level editor, an endless mode (a good first addition later).
