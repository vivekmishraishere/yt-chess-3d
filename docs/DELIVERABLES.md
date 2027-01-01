# Deliverables by phase

> The screenshots and videos listed below are not in this repository because of their size (about 500 MB); only `media/overview-all-arenas.jpg` is. The scripts in `tools/qa/` regenerate them.

## Phase 1 — Rules engine
- `src/core/` — pure TypeScript engine (no chess.js). Tests: `tests/perft.test.ts`, `tests/rules.test.ts`, `tests/qa-lines.test.ts`.
- Test output: `docs/phase1-test-output.txt` — start position d1–d5 = 20 / 400 / 8,902 / 197,281 / 4,865,609;
  Kiwipete d1–d4 = 48 / 2,039 / **97,862** / 4,085,603; plus Positions 3, 4, 4-mirrored, 5, 6.

## Phase 2 — Board, pieces, materials (Traditional arena)
- 3 angles: `media/arena-traditional-overview.png`, `media/arena-traditional-low.png`, `media/arena-traditional-black-side.png`
- Material picker: `media/ui-01-start-screen.png`, `media/ui-02-material-picker-diamond-obsidian.png`
- Selection + legal dots: `media/ui-06-select-legal-moves.png`; promotion picker: `media/ui-13-promotion-picker.png`

## Phase 3 — Eight arenas + arena select
- Each arena, 3 angles: `media/arena-<id>-{overview,low,black-side}.png` (esports, traditional, japan, india, usa, egypt, royal, shadow)
- Arena select with live preview: `media/ui-03-arena-select-traditional.png`, `media/ui-04-arena-select-japan.png`, `media/ui-04-arena-select-shadow.png`

| Arena | Arena triangles (High) | Whole scene (High) |
| --- | --- | --- |
| Chess Arena | 45,926 | 132,974 |
| Traditional | 30,310 | 117,358 |
| Japan | 51,729 | 138,777 |
| India | 55,598 | 142,646 |
| USA | 36,684 | 123,732 |
| Egypt | 46,716 | 133,764 |
| Royal Kingdom | 42,818 | 129,866 |
| Shadow Dungeon | 45,878 | 132,926 |

## Phase 4 — Cinematics + recorded test games
Test line in every arena: `1. e4 Nf6 2. e5 d5 3. exd6 (en passant) Nc6 4. dxc7 Bf5 5. cxd8=Q+ (capture-promotion) Rxd8 6. Bb5 e6 7. Bxc6+ bxc6`
(6 capture cinematics each). Canvas + game audio, 1280×720:

| Arena | File | Length | Avg fps | En passant | Promotion | Captures | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- |
| esports | `videos/test-game-esports.mp4` | 29.5 s | 60 | ✅ | ✅ | 6 | 0 |
| traditional | `videos/test-game-traditional.mp4` | 29.5 s | 60 | ✅ | ✅ | 6 | 0 |
| japan | `videos/test-game-japan.mp4` | 29.6 s | 60 | ✅ | ✅ | 6 | 0 |
| india | `videos/test-game-india.mp4` | 29.6 s | 60 | ✅ | ✅ | 6 | 0 |
| usa | `videos/test-game-usa.mp4` | 29.6 s | 60 | ✅ | ✅ | 6 | 0 |
| egypt | `videos/test-game-egypt.mp4` | 29.5 s | 60 | ✅ | ✅ | 6 | 0 |
| royal | `videos/test-game-royal.mp4` | 29.5 s | 60 | ✅ | ✅ | 6 | 0 |
| shadow | `videos/test-game-shadow.mp4` | 29.5 s | 60 | ✅ | ✅ | 6 | 0 |

- Full-UI screencast of Scholar's Mate → checkmate orbit → Best Moments reel → end panel: `media/videos/qa-scholars-mate-full-flow.mp4`
- Cinematic stills: `media/ui-07-cinematic-crouch.png`, `media/ui-08-cinematic-slowmo-impact.png`, `media/ui-09-cinematic-shatter.png`

## Phase 5 — Polish + QA
- Bug list with status and fps tables: `docs/QA_REPORT.md`
- Phone: `media/mobile-0*.png`; top-down 2D: `media/ui-11-top-down-2d.png`, settings: `media/ui-12-settings.png`
