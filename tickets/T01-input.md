# T01 — Input: stick, mouse, keys → Intent
Status: done
Wave: 1 · Depends on: T00 · Blocks: T08, T16

## Goal
Turn touch, mouse and keyboard into one `Intent` per tick (`src/sim/types.ts`), exactly as described in design.md "Screen and controls".

## Owns
`src/input/**`, `tools/sections/input.ts` (optional).

## Read first
`../captain-blastroid/src/input/` (InputManager, floating stick, pointer mapping, keyboard, settings provider, tests). Port it and reshape it. `src/input/pointer.ts` and `keyboard.ts` are already here.

## Requirements
- `src/input/index.ts` exports: `input` (the manager singleton), `attachInput(display): () => void`, `inputModule: GameModule` whose system writes `world.input` each tick, and a draw layer (z 90) for the floating stick.
- **Touch:** floating stick appears where the finger lands (anywhere on the canvas). x deflection → `moveX` (-1..1, small deadzone). y deflection → `emit`: up = positive, down = negative, with a deadzone of ~18% so pure sideways movement emits nothing, then a smooth ramp to ±1. `targetX = null`. A touch released within 200 ms and 6 CSS px of where it landed sets `launch = true` for one tick.
- **Mouse:** `targetX` = pointer playfield x; `moveX = 0`. `emit` from pointer y against a neutral line at playfield y = 300: above → jet rising to 1 at y ≤ 180; below → intake rising to -1 at y ≥ 380; ±12 px dead band. Mouse button down → `launch` for one tick, and while held `emit = max(emit, 1)`.
- **Keys:** ←/→/A/D → `moveX` ±1; ↑/W → emit 1; ↓/S → emit -1; Space/Enter → `launch`; Esc/P → emits a UI pause event. Keys override mouse while held.
- Mode follows the last device used. `launch` is edge-triggered: true for exactly one tick.
- Also expose what menus need, like the sibling: `input.onPointer` (logical-coordinate pointer events to forward to scenes) and `input.onUi` (`pause` / `confirm` / `nav` events), plus `input.endTick()`.
- Stick visuals: thin neon ring and knob, opacity and radius from a settings provider (`setInputSettingsProvider`), with a small up/down plasma indicator on the ring so players learn that vertical = plasma.
- DOM-free core with unit tests (stick math, emit curve, launch tap detection, key priority).

## Acceptance criteria
- [x] `world.input` reflects touch, mouse and keys as specified; unit tests cover each
- [x] `launch` fires once per tap/click/press
- [x] Stick draws only in touch mode while a finger is down
- [x] build, test, lint pass; committed

## Out of scope
Wiring into `main.ts` (the coordinator does it on merge; say exactly what to call). Paddle movement.

## Contract changes
None. No contract files changed; `pauseRequested` already existed in `GameEvents`. Everything is inside `src/input/**` and `tools/sections/input.ts`.
