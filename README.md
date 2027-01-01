# Chess Realms

Browser-based, two-player (same device, hot-seat) 3D chess. Vite + TypeScript + Three.js r186, no game engine,
no external models or textures — every piece, board, landmark, texture and sound is generated in code.

## Run

```bash
npm install
npm run dev        # http://localhost:5199
npm test           # rules engine unit tests incl. perft
npm run build      # type-check + production build into dist/
```

`debug.html?arena=<id>&q=high|medium|low&m=gold,silver` opens an arena on its own with triangle / draw-call / fps
stats (used for arena authoring).

## Controls

| Action | Mouse / touch | Keyboard |
| --- | --- | --- |
| Select / move | click or tap a piece, then a target square | — |
| Orbit / zoom | drag / wheel / pinch | — |
| Skip cinematic | click / tap anywhere | Space |
| Undo | Undo button | Ctrl/⌘ + Z |
| Top-down 2D view | grid button | T |
| Auto-rotate camera | rotate button | R |
| Mute | speaker button | M |
| Cancel / close | — | Esc |

## Architecture

```
src/
  core/        Pure rules engine (no DOM, no Three.js): move generation, make/unmake, SAN, FEN,
               Zobrist repetition, draw rules, clock, best-moment scoring.
  app/         App (screen flow), Match (one game: input → rules → presentation), World (3D world),
               settings (localStorage), quality tiers, event bus.
  render/      Stage (renderer, ACES, PMREM, bloom, grade/vignette/heat-haze), CameraRig, BoardView,
               PieceManager, Picker, procedural textures, piece geometry + 7 PBR materials, UI icons.
  cinematic/   Director (capture leap, slow-mo, shake, shatter, checkmate orbit), ReplayReel (Best Moments).
  fx/          Particle system (ambient + burst), pre-fractured piece shatter.
  arenas/      8 self-contained arenas + shared building kit.
  audio/       Web Audio synthesised SFX and per-arena procedural ambience.
  ui/          DOM overlay: start screen, arena select, HUD, modals, styles.
```

Principle: **the rules engine commits every move first; the 3D view only presents a state that already
exists.** Skipping a cinematic jumps to the final pose and re-syncs the board from the engine, so the view can
never drift from the game.

## Rules (all automatic)

Legal move generation (illegal moves cannot be made), check, checkmate, stalemate, castling (rights, empty path,
not out of / through / into check), en passant (only immediately, and only if it doesn't expose the king),
promotion with a piece picker, 50-move rule, threefold repetition (position + side + castling rights + *legal*
en passant), insufficient material, timeout (draw if the opponent cannot possibly mate).
Validated by perft against published counts — see `docs/phase1-test-output.txt`.

## Design decisions

- Draws by threefold repetition and the 50-move rule are applied automatically (casual hot-seat play).
- Both players cannot choose the same material; each set also has a team-coloured felt base (blue / orange).
- The clock pauses during cinematics and while a promotion choice is open; undo restores both clocks.
- Rematch swaps colours (each player keeps their name and material).
- Quality: Auto picks High/Medium/Low per device and steps down if the frame rate stays below ~38 fps.
  Low disables real refraction (Diamond/Ruby/Jade use reflective fallbacks), halves particles and resolution.

## Docs & QA

- `docs/DELIVERABLES.md` — per-phase deliverables (screenshots, triangle counts, recorded test games).
- `docs/QA_REPORT.md` — QA summary, fps tables and the bug list with status.
- `docs/ARENA_GUIDE.md` — how to author a new arena (contract, budgets, camera clearance).
- `tools/shot.mjs` + `tools/qa/*.mjs` — headless Chrome QA scripts (scripted games, recordings, fps, phone, leaks).
  Run them against the QA dev server: `npx vite --config vite.qa.config.ts` (port 5200).
