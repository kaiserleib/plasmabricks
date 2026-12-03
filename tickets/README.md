# Tickets

Each ticket is a self-contained brief for one subagent. Tickets inside a wave run **in parallel**, each in its own git worktree; the coordinator merges a wave before starting the next.

## Waves

```
Wave 0  T00 scaffold + contracts                                   (done by the coordinator)

Wave 1  T01 input        T02 fluid solver     T03 plasma renderer + backgrounds
        T04 art kit      T05 sound effects    T06 music      T07 save data

Wave 2  T08 paddle + plasma emission   T09 ball   T10 bricks   T11 capsules
        T12 fx / juice   T13 HUD       T14 devices

Wave 3  T15 director + 20 levels   T16 menus + flow   T17 cores (bosses)

Wave 4  T18 integration + bots + balance, then  T19 PWA + GitHub Pages  ∥  T20 e2e + perf
```

| ID | Title | Depends on | Status |
|---|---|---|---|
| T00 | Scaffold, contracts, module placeholders | — | done |
| [T01](T01-input.md) | Input: stick, mouse, keys → Intent | T00 | todo |
| [T02](T02-fluid.md) | Fluid solver | T00 | todo |
| [T03](T03-plasma-render-backgrounds.md) | Plasma renderer and zone backgrounds | T00 | todo |
| [T04](T04-art-kit.md) | Neon art kit: palette and sprites | T00 | todo |
| [T05](T05-sfx.md) | Sound effects | T00 | todo |
| [T06](T06-music.md) | House music | T00 | todo |
| [T07](T07-save-meta.md) | Save data and settings | T00 | todo |
| [T08](T08-paddle.md) | Paddle and plasma emission | T01 T02 | todo |
| [T09](T09-ball.md) | Ball physics | T02 | todo |
| [T10](T10-bricks.md) | Bricks: drawing and specials | T02 T04 | todo |
| [T11](T11-capsules.md) | Capsules and effects | T04 | todo |
| [T12](T12-fx.md) | FX and juice | T04 | todo |
| [T13](T13-hud.md) | HUD | T04 | todo |
| [T14](T14-devices.md) | Devices: vents, vortices, bumpers | T02 T04 | todo |
| [T15](T15-director-levels.md) | Director, rules and the 20 levels | wave 2 | todo |
| [T16](T16-menus-flow.md) | Menus and game flow | T07, wave 2 | todo |
| [T17](T17-cores.md) | Cores (bosses) | wave 2 | todo |
| [T18](T18-integration-balance.md) | Integration, bots, balance | wave 3 | todo |
| [T19](T19-pwa-pages.md) | PWA and GitHub Pages deploy | T18 | todo |
| [T20](T20-e2e-perf.md) | Browser smoke test and perf | T18 | todo |

## Rules for every ticket

1. Read `CLAUDE.md`, `docs/design.md`, `docs/tech-stack.md` (especially Environment, Contracts, Rules of the road), `docs/art-direction.md` if you draw anything, and your ticket.
2. Stay inside your ticket's **Owns** paths. Everything else is read-only. If you truly need a change elsewhere, make the smallest additive change and list it under "Contract changes" in your ticket file.
3. Port from `../captain-blastroid` (same engine) wherever it saves time; the ticket names the files worth reading.
4. Done means: `npm run build`, `npm run test` and `npm run lint` all pass; the acceptance boxes are ticked; the ticket's `Status:` says `done`; your work is **committed** on your branch (one or a few commits, message starting with the ticket id); and your final message lists what you built, any contract changes, and follow-ups for later tickets.
5. Don't push, don't touch other branches, don't install new dependencies.
