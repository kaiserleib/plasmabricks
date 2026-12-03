# Plasmabricks

A neon vaporwave brick-breaker where the paddle breathes plasma. The plasma is a real fluid simulation: it swirls, curls around the bricks and carries the ball. Blow the ball back up with the jet, pull a stray one home with the intake, and keep it off the paddle to build the combo.

Twenty levels in four zones, each ending in a core (a boss that fights back through the plasma). Everything is code: pixel art from string grids, house music and sound effects synthesised at run time. Mobile first, playable on desktop.

## Run it

Needs Node 22.12 or newer.

```
npm install
npm run dev        # http://localhost:5173, also reachable from a phone on the same network
```

Other commands:

```
npm run build      # type-check and build to dist/
npm run test       # unit and behavior tests (Vitest, headless)
npm run lint       # eslint + prettier --check
npm run e2e        # Playwright smoke test
npm run balance    # bots play every level and print a balance table (slow)
npm run test:sim   # a bot clears every level and a whole campaign (slow)
```

## Controls

One thumb is enough.

| | Move | Jet (blow up) | Intake (pull in) | Serve | Pause |
|---|---|---|---|---|---|
| Touch | Drag anywhere: a stick appears under your thumb, left/right moves | Push the stick up | Pull the stick down | Tap | Pause button |
| Mouse | The paddle follows the pointer | Pointer in the upper part of the field (higher = harder), or hold the button | Pointer below the paddle | Click | Esc / P |
| Keys | ← → or A D | ↑ or W | ↓ or S | Space / Enter | Esc / P |

The jet and the intake drain the plasma reserve shown under the field; it refills when you let go. Run it dry and the nozzle sputters until it has recovered a little.

## How to play well

- A full jet under a falling ball turns it around before it touches the paddle. The combo only resets when the ball touches the paddle, so jetting is how big scores happen.
- The intake drags a ball that is about to miss back over the paddle, and pulls falling capsules in.
- Bricks are obstacles to the plasma too: open a channel and the current follows it.
- Stars per level: clear it, beat the star score, clear it without losing a life.

## Project layout

See `docs/design.md` (the game), `docs/tech-stack.md` (architecture, contracts, dev URL flags) and `docs/art-direction.md`. Tickets that built it are in `tickets/`.
