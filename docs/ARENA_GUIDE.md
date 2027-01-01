# Chess Realms — Arena authoring guide

Project: `chess-realms/` (Vite + TypeScript strict + Three.js r186). Dev server: http://localhost:5199
(already running — do NOT start another). Typecheck: `npx tsc --noEmit` (must pass, no unused locals/params).

## What an arena is
A file `src/arenas/<id>.ts` exporting `export const <id>: ArenaDef` (see `src/arenas/types.ts`).
Study `src/arenas/traditional.ts` as the reference implementation, and `src/arenas/kit/index.ts` (the kit:
`mat`, `glow`, `skyDome`, `starField`, `buildEnvironment`, `keyLight`, `mesh`, `box`, `boxUp`, `cyl`, `cone`,
`pyramid`, `sphere`, `dome`, `lathe`, `squareRoof`, `archBlock`, `extrude`, `instanced`, `mergeStatic`, `rng`,
`ringPositions`, `baseInstance`). Particles: `src/fx/Particles.ts` (`ParticleSystem`, `ParticlePreset`, ambient
& burst modes; sprites: dot, petal, ember, square, leaf, spark, rune). Procedural textures:
`src/render/textures/procedural.ts` (`PatternSpec` styles: wood, marble, stone, sand, solid, led, glass, felt, jade, tile).

## World layout / coordinates
- 1 unit = one board square. Board is centred at origin, playing surface at y = 0, spans x,z ∈ [-4, 4];
  the frame extends to ±4.72; the board slab bottom is y ≈ -0.38.
- White's side is +z, black's side is -z. The camera orbits radius 7.5–22 at polar angles 0–1.36 rad
  (from vertical), so mostly looking down at the board from 45–75°; the background is seen above/behind the
  board edges. Cinematic cameras go LOW (y 0.4–2.5) within radius ~7 of the centre, looking across the board,
  so the horizon/landmarks are very visible in cinematics — make them read well from low angles too.
- The board must rest on something (table, dais, pedestal, stage) whose top is at y ≈ -0.38 and must not
  extend above y = -0.38 within |x|,|z| < 5.2.
- NOTHING may be placed within radius 9 of the centre above y = -0.3 (keeps cinematic cameras clear).
  Props near the board (radius 9–20) should be modest; landmarks go further out (radius 25–200) and can be
  BIG (tens of units tall) — they must be recognisable in silhouette against the sky. Use fog to sell depth.
- Keep the whole arena under **60,000 triangles** on 'high' quality (the full scene incl. board+pieces must
  stay < 150k). Use `q.detail` (1 / 0.75 / 0.5) to scale instance counts. Use `mergeStatic` to batch static
  meshes (one draw call per material) and `instanced` for repeated items (crowds, lanterns, trees, windows).
  Aim for < 60 draw calls for the arena.
- Lights: one shadow-casting `keyLight(q, color, intensity, dir)` aimed at the board (required, return it as
  keyLight), plus a HemisphereLight and at most 2–3 extra point/spot lights. No per-frame light add/remove.
- `buildEnvironment(ctx.pmrem, sky, panels)` gives PMREM reflections — choose colours matching the mood; this
  is what metals/gems reflect, so it matters a lot.
- Use `skyDome` for outdoor skies (gradient + sun glow) and `starField` for night.
- Board theme (`board` in ArenaDef): light/dark squares MUST keep strong contrast (light squares clearly light,
  dark squares clearly dark) while matching the arena style. `marker` = selection/legal-dot colour (must be
  visible on both square colours), `lastMove` = last move highlight, `coord` = label colour on the frame.
- `captureFx`: themed burst particles when a piece shatters (e.g. petals, sand, blue embers). Use 'burst'
  fields: burstCount (~80–140), speed, gravity, drag, life, upward, spin, sway/swayFreq for fluttering.
- `ui`: colours/fonts for the HUD. Available Google fonts: Inter, Cormorant Garamond, Orbitron,
  Noto Serif JP, Yatra One, Bebas Neue, Cinzel, Cinzel Decorative, Uncial Antiqua. `backdrop` is a CSS
  background used on menu cards (gradient evoking the arena).
- `update(dt, time)`: animate particles, flicker lights, sway, rotate things. Cheap work only.
- Dispose: `baseInstance` disposes the root tree + env; dispose particle systems in `onDispose`.
- Everything procedural in code: no external model/texture files, no network loads.
- Landmarks are stylised low-poly, built from primitives, recognisable in silhouette, placed AROUND (never on)
  the board. Respect originality (no copyrighted characters/IP).

## Interiors (rooms, halls, dungeons, stages with roofs)
The orbit camera can reach radius 22 from the board centre at ANY polar angle 0–1.36 rad (including straight
overhead at y≈22, and the top-down 2D view at radius ~14.5 overhead). An interior must not trap the camera
inside walls/ceilings: either make the room big enough (walls beyond radius ~24, ceiling above y≈23) or set
the optional `camera: { maxDistance: N }` field on the ArenaDef (min allowed ~15) and keep walls beyond N+2
and the ceiling above N+1. Check with `view(N, 0.01, 0)` and `view(N, 1.36, a)` for several azimuths a.

## Verifying
Open in the built-in browser (create your OWN tab with tabs_create, don't touch other tabs):
`http://localhost:5199/debug.html?arena=<id>` (also `&q=low`). The overlay shows arena triangles, total,
draw calls, fps. In the page, `view(radius, polarRad, azimuthRad, targetY)` positions the camera, e.g.
`view(14, 0.95, 0)` (default player view), `view(7, 1.45, 0.6, 1)` (low cinematic angle),
`view(16, 1.2, Math.PI)` (black's side). Take screenshots (wait ~1–2 s after view changes; screenshots can lag
one frame) and iterate until it looks great from all these angles. Check the console for errors.

Your arena is already registered (`src/arenas/all.ts` imports a placeholder `src/arenas/<id>.ts` — replace
that file's contents). Do NOT edit shared files (kit, types, registry, all.ts, Particles, procedural, World,
Stage, BoardView, etc.) — other people are working in parallel. If you need helpers, put them in your own
file(s) e.g. `src/arenas/<id>-landmarks.ts`. If you believe a shared file has a bug, describe it in your final
report instead of editing it.
