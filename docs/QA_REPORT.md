# Chess Realms — QA report

All runs used Google Chrome (headless, GPU via Metal) driven by `tools/shot.mjs` + the scripts in `tools/qa/`,
plus the in-app browser for interactive checks. Headless Chrome is vsync-capped at **60 fps**, so 60 = "at cap".

## Summary

| Check | Result |
| --- | --- |
| Rules engine unit tests (incl. 7 perft suites) | **55 / 55 pass** — `docs/phase1-test-output.txt` |
| Scholar's Mate, real mouse clicks, full UI flow (`tools/qa/scholar.mjs`) | ✅ checkmate → mate cinematic → "Vivek wins · Checkmate · 4 moves" → Best Moments reel → end panel → rematch swaps sides |
| Long game to threefold repetition (47 plies, `tools/qa/features.mjs`) | ✅ auto-draw on the 3rd occurrence, banner "Draw · Threefold repetition" |
| Undo (button + Ctrl/⌘+Z), clocks restored | ✅ |
| Draw offer decline / accept, resign confirm, clock flag → timeout | ✅ |
| Cinematics off, Space-skip (263 ms back to play, board in sync) | ✅ |
| Top-down 2D (T), auto-rotate (R), settings persist across reload | ✅ |
| Phone 390×844 @3x, touch taps, portrait layout, Low tier auto-selected | ✅ |
| Arena switch leak test (3 full cycles of 8 arenas) | ✅ textures 56→55→53, geometries 59→54→53, heap 42–55 MB |
| Test game with en passant + promotion + captures in **every** arena (recorded) | ✅ 8/8 |
| Console errors across all QA runs | **0** |
| Production build smoke test (`tools/qa/prod.mjs`) | ✅ |

## Performance (1440×900 @2× = 2880×1800 render, `tools/qa/fps.mjs`)

| Arena | Tier | Idle fps | Idle p95 ms | Capture-cinematic fps | Worst frame ms | Scene triangles |
| --- | --- | --- | --- | --- | --- | --- |
| esports | high | 60 | 17.6 | 60 | 22.3 | 130,610 |
| traditional | high | 59 | 19.2 | 58 | 25 | 114,994 |
| japan | high | 55 | 21 | 60 | 20.1 | 136,413 |
| india | high | 60 | 19.1 | 54 | 255.6 | 140,282 |
| usa | high | 60 | 17.5 | 60 | 17.9 | 121,368 |
| egypt | high | 60 | 17.5 | 60 | 18 | 131,400 |
| royal | high | 53 | 28.7 | 60 | 18.6 | 127,502 |
| shadow | high | 52 | 21.7 | 60 | 21 | 130,562 |
| esports | low | 60 | 17.2 | 60 | 20.2 | 91,302 |
| traditional | low | 60 | 16.9 | 60 | 18 | 81,194 |
| japan | low | 60 | 17 | 60 | 17.9 | 96,201 |
| india | low | 60 | 17.4 | 60 | 24.1 | 105,022 |
| usa | low | 60 | 17.6 | 60 | 18.4 | 88,780 |
| egypt | low | 60 | 17.7 | 60 | 18.1 | 90,902 |
| royal | low | 60 | 17.7 | 60 | 18.4 | 96,706 |
| shadow | low | 60 | 17.4 | 60 | 18.1 | 99,204 |

Every arena is **< 56k triangles** on its own and **< 143k** for the whole scene (board + 32 pieces + arena) on
High (budget 150k). Low tier is 60 fps everywhere; Auto quality steps down a tier if fps stays < 38 for 5 s.

## Bug list

| # | Bug | Severity | Status |
| --- | --- | --- | --- |
| 1 | Perft "Position 6" off by one move — test FEN typo (missing black bishop g4); engine was correct | Low | ✅ Fixed (test data) |
| 2 | Piece meshes totalled 219k triangles (over budget) | High | ✅ Fixed — adaptive fillet sampling, 86k |
| 3 | Black screen in Traditional: orbit camera ended up inside the library ceiling | Critical | ✅ Fixed — bigger room + per-arena `camera.maxDistance`; same rule applied to Royal/Shadow/Chess Arena |
| 4 | Legal-move dots and selection nearly invisible on light squares | High | ✅ Fixed — HDR markers with dark underlay, glowing selection frame |
| 5 | Board partly hidden behind the move list on desktop | Medium | ✅ Fixed — projection view-offset centres the board |
| 6 | Cinematic camera blocked by pieces in front of the action | Medium | ✅ Fixed — shot chosen by line-of-sight scoring (2 sides × 3 heights) |
| 7 | Over-bright impact flash / bloom; gold blown out | Medium | ✅ Fixed |
| 8 | Diamond refracted the blue team base and read as blue glass | Medium | ✅ Fixed — neutral attenuation, higher dispersion, softer base glow |
| 9 | New game kept the previous camera close-up | Low | ✅ Fixed — camera reset on game start |
| 10 | Arena build / debug page hung in background tabs (waited on rAF) | Medium | ✅ Fixed |
| 11 | Screen fade-ins could stall when rAF is throttled | Low | ✅ Fixed — rAF-with-timeout helper |
| 12 | Console warning "parameter 'map' has value of undefined" ×3 per load | Low | ✅ Fixed |
| 13 | Shared particle sprite textures disposed on every arena switch | Low | ✅ Fixed |
| 14 | Sun glare blobs on the board (India, Japan, Egypt) | Medium | ✅ Fixed — pre-bloom HDR clamp, damped sun in env maps, matte board finishes |
| 15 | 50–70 ms frame hitches at every capture | High | ✅ Fixed — shader warm-up at load; view shift no longer reallocates render targets |
| 16 | Previous move's highlight visible during cinematics | Low | ✅ Fixed |
| 17 | Phone portrait: board cropped at the sides | High | ✅ Fixed — aspect-aware FOV + fitted zoom |
| 18 | Phone: action bar overflowed the screen | Medium | ✅ Fixed — Menu merged into Settings |
| 19 | Clicking a dot behind a tall piece selected that piece instead of moving | Medium | ✅ Fixed — legal target squares win the pick |
| 20 | GPU texture leak on arena switch (~6/switch: shadow maps + PMREM targets) | High | ✅ Fixed |
| 21 | Material picker tiles oversized at mid widths | Low | ✅ Fixed |
| 22 | Game-over banner hard to read over the board | Low | ✅ Fixed — soft scrim |
| 23 | Audio peaks reached 0 dBFS | Low | ✅ Fixed — headroom + compressor |
| 24 | Best Moments can show fewer than 3 clips (e.g. Scholar's Mate has only one eligible moment) | Low | ⚠️ By design — no filler clips; the reel shows top 3–5 when available |
| 25 | High tier dips to 52–55 fps idle in Japan / Royal / Shadow at 2880×1800 | Low | ⚠️ Open — Low/Medium hold 60; Auto quality steps down |
| 26 | One isolated 255 ms frame during an India capture (not reproducible in 3 reruns; likely GC) | Low | ⚠️ Monitoring |
| 27 | Egypt: soft sheen on the board when the camera faces the sun | Cosmetic | ⚠️ Accepted (reads as desert glare; blob removed) |
| 28 | FPS measured on this Mac (headless) — not on a mid-range laptop / real phone | — | ⚠️ Needs real-device check |
| 29 | Single 960 KB JS bundle (270 KB gzip) | Low | ⚠️ Open — arenas could be code-split |
| 30 | Random one-frame black flashes (≈3–7 per 30 s game, all arenas). Cause: zero-length normals (board inlay corners, piece lathe poles, 2 Japan roof meshes) → NaN in lighting → bloom spread the NaN pixel over the whole frame | High | ✅ Fixed — `src/render/normals.ts` repairs normals on load; clamp pass drops NaN/Inf before bloom. 0 black frames in ~16k re-recorded frames; all videos re-recorded |

## Re-running QA

```bash
npx vite --config vite.qa.config.ts   # QA dev server on :5200 (scripts target it)
node tools/shot.mjs tools/qa/scholar.mjs 1440 900 1
node tools/shot.mjs tools/qa/features.mjs 1440 900 1
node tools/shot.mjs tools/qa/fps.mjs 1440 900 2
node tools/shot.mjs tools/qa/mobile.mjs
node tools/shot.mjs tools/qa/record.mjs 1280 720 1
node tools/shot.mjs tools/qa/leak.mjs 1280 720 1
```
