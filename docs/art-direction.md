# Art Direction — Plasmabricks

**Neon vaporwave.** Late-night arcade, chrome and magenta, a sun that never finishes setting. Two layers with different rules:

1. **Plasma (soft).** The fluid dye, drawn from the 60×100 grid and scaled up *with smoothing*, additive, glowing. This is the only soft thing on screen.
2. **Everything else (crisp).** Pixel art at 240×400 logical px, integer positions, nearest-neighbor. Sprites are string-grid pixel maps in code (`src/gfx/sprite.ts`). No image files.

## Palette

Colors go through `snes()` (5 bits per channel) like the sibling project.

| Role | Hex (pre-quantize) |
|---|---|
| Void (background base) | `#0d0221` |
| Deep indigo | `#261447` |
| Grid purple | `#541388` |
| Hot pink | `#ff2a9d` |
| Magenta | `#d400ff` |
| Sunset orange | `#ff6c11` |
| Sun yellow | `#f9c80e` |
| Mint | `#3dffb0` |
| Cyan | `#2de2e6` |
| Electric blue | `#3a6bff` |
| Violet | `#9d4dff` |
| Chrome light / mid / dark | `#f0f4ff` / `#9aa6c8` / `#4a5078` |
| White hot | `#ffffff` |

Each brick color is a 4-step ramp (dark edge, base, light, hot highlight). Neon objects get a 1 px darker outline of their own hue, not black, so they read as glowing.

## Sprite list (ids are a contract)

| Id | Size | Notes |
|---|---|---|
| `brick_pink` `brick_orange` `brick_yellow` `brick_mint` `brick_cyan` `brick_violet` | 20×12 | 1 px gap baked in on right and bottom (art is 19×11), bevel, top-left light |
| `brick_chrome` | 20×12, 2 frames | frame 1 cracked |
| `brick_obsidian` | 20×12, 3 frames | frames 1, 2 progressively cracked |
| `brick_steel` | 20×12 | riveted, dull |
| `brick_cell` | 20×12, 4 frames | plasma swirling inside, animated |
| `brick_bomb` | 20×12, 2 frames | pulsing warning mark |
| `brick_prism` | 20×12, 4 frames | rainbow shimmer |
| `brick_cache` | 20×12, 2 frames | capsule visible inside |
| `paddle_l` `paddle_m` `paddle_r` | 6×8, 1×8 (tiled), 6×8 | chrome body, neon nozzle strip on top; drawn as caps plus a stretched middle |
| `ball` | 7×7 | white-hot core, cyan rim |
| `ball_fire` | 9×9, 2 frames | orange/pink |
| `capsule_multiball` `capsule_wide` `capsule_overcharge` `capsule_barrier` `capsule_slow` `capsule_fire` `capsule_catch` `capsule_life` | 14×8, 4 frames | pill with a letter, rolling highlight |
| `device_vent` | 12×12, 4 frames | drawn pointing right; rotated by the renderer |
| `device_vortex` | 16×16, 4 frames | spinning |
| `device_bumper` | 14×14, 2 frames | frame 1 = lit on hit |
| `core_sunspot` `core_undertow` `core_strobe` `core_mainframe` | about 40×28, 2+ frames | made by the boss ticket |
| `icon_life` `icon_energy` `icon_pause` `icon_star` `icon_star_empty` `icon_lock` | 7×7 to 9×9 | HUD and menus |

## Backgrounds

Dim (never brighter than 35% so plasma and bricks pop), slow, per zone: (1) striped sun over a perspective grid, (2) water horizon with chrome palm silhouettes, (3) skyline with sweeping laser fans, (4) circuit traces with travelling pulses. Drawn procedurally to a cached canvas with a small animated part.

## Plasma look

- Dye → color: additive RGB straight from the three channels, then a soft tone curve so dense plasma goes white-hot at the core instead of clipping flat.
- Slight bloom is welcome if it is cheap (draw the plasma layer twice, the second time larger-blurred at low alpha). No per-pixel shaders at display resolution.
- Solid cells show no dye.

## Motion and juice

Brick breaks: 4–6 pixel shards in the brick's color plus a dye puff. Ball: short neon trail. Paddle nozzle glows with throttle. Screen shake is small (≤ 3 px) and rare (bombs, cores, life lost). Score popups in the small font, colored by combo.

## UI

Bitmap fonts from `src/gfx/font.ts`. Title logo: "PLASMA" in chrome with a pink-to-cyan gradient, "BRICKS" in outlined neon. Menus are centered lists with ≥ 44 CSS px tap targets, a pink selection bar, and the title background behind them.
