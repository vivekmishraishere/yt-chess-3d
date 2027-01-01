import { describe, expect, it } from 'vitest';
import {
  ChessClock, Game, Position, START_FEN, captionFor, parseSan, parseSq, selectBestMoments, toSan,
  isInsufficientMaterial, QUEEN, KNIGHT, BLACK, WHITE,
} from '../src/core';

const play = (g: Game, sans: string[]) => {
  for (const s of sans) {
    const m = parseSan(g.pos, s);
    if (!m) throw new Error(`Bad SAN ${s} in ${g.pos.fen()}`);
    g.play(m);
  }
};

describe('FEN', () => {
  it('round-trips', () => {
    const fens = [
      START_FEN,
      'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
      'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR b KQkq d6 0 3',
      '8/8/8/8/8/8/8/K6k w - - 57 99',
    ];
    for (const f of fens) expect(new Position(f).fen()).toBe(f);
  });
  it('rejects invalid FEN', () => {
    expect(() => new Position('8/8/8 w - - 0 1')).toThrow();
    expect(() => new Position('8/8/8/8/8/8/8/8 w - - 0 1')).toThrow();
  });
});

describe('SAN', () => {
  it('generates castling, captures, promotion, check and mate', () => {
    const p = new Position('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    const sans = p.legalMoves().map((m) => toSan(p, m));
    expect(sans).toContain('O-O');
    expect(sans).toContain('O-O-O');
    expect(sans).toContain('Rxa8+');

    const promo = new Position('8/4P3/8/8/8/8/k7/4K3 w - - 0 1');
    const ps = promo.legalMoves().map((m) => toSan(promo, m));
    expect(ps).toEqual(expect.arrayContaining(['e8=Q', 'e8=R', 'e8=B', 'e8=N']));

    const mate = new Position('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1');
    expect(mate.legalMoves().map((m) => toSan(mate, m))).toContain('Ra8#');
  });

  it('disambiguates by file, rank and square', () => {
    const p = new Position('k7/8/8/8/8/8/8/1N1NK3 w - - 0 1');
    const sans = p.legalMoves().map((m) => toSan(p, m));
    expect(sans).toContain('Nbc3');
    expect(sans).toContain('Ndc3');
    const r = new Position('7k/8/8/R7/8/8/8/R3K3 w - - 0 1');
    const rs = r.legalMoves().map((m) => toSan(r, m));
    expect(rs).toContain('R5a3');
    expect(rs).toContain('R1a3');
    const q = new Position('7k/8/8/8/Q1Q5/8/Q7/4K3 w - - 0 1');
    const qs = q.legalMoves().map((m) => toSan(q, m));
    expect(qs).toContain('Qa4b3');
  });

  it('parses SAN and UCI', () => {
    const p = new Position();
    expect(parseSan(p, 'e4')).not.toBeNull();
    expect(parseSan(p, 'g1f3')).not.toBeNull();
    expect(parseSan(p, 'e5')).toBeNull();
    expect(parseSan(p, 'Ke2')).toBeNull();
  });
});

describe('Special moves', () => {
  it('en passant only immediately after the double push', () => {
    const g = new Game();
    play(g, ['e4', 'a6', 'e5', 'd5']);
    expect(g.legalMoves().some((m) => toSan(g.pos, m) === 'exd6')).toBe(true);
    play(g, ['exd6']);
    expect(g.pos.pieceAt(parseSq('d5'))).toBe(0);
    const g2 = new Game();
    play(g2, ['e4', 'a6', 'e5', 'd5', 'Nf3', 'h6']);
    expect(g2.legalMoves().some((m) => toSan(g2.pos, m) === 'exd6')).toBe(false);
  });

  it('en passant illegal when it exposes the king on the rank', () => {
    const p = new Position('8/8/8/K2pP2r/8/8/8/7k w - d6 0 1');
    expect(p.legalMoves().some((m) => toSan(p, m) === 'exd6')).toBe(false);
  });

  it('castling is blocked through check, out of check, and after rights are lost', () => {
    const through = new Position('r3k2r/8/8/8/8/8/5r2/R3K2R w KQkq - 0 1');
    const t = through.legalMoves().map((m) => toSan(through, m));
    expect(t).not.toContain('O-O');
    const inCheck = new Position('r3k2r/8/8/8/8/8/4r3/R3K2R w KQkq - 0 1');
    expect(inCheck.legalMoves().map((m) => toSan(inCheck, m))).not.toContain('O-O-O');
    // b1 attacked does not prevent queenside castling.
    const b1 = new Position('r3k2r/8/8/8/8/8/1r6/R3K2R w KQkq - 0 1');
    expect(b1.legalMoves().map((m) => toSan(b1, m))).toContain('O-O-O');
    const g = new Game('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    play(g, ['Ke2', 'Ke7', 'Ke1', 'Ke8']);
    expect(g.legalMoves().map((m) => toSan(g.pos, m))).not.toContain('O-O');
    const g2 = new Game('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    play(g2, ['Rxa8+']);
    expect(g2.pos.fen().split(' ')[2]).toBe('Kk');
  });

  it('promotion offers all four pieces and places the chosen one', () => {
    const g = new Game('8/4P3/8/8/8/8/k7/4K3 w - - 0 1');
    expect(g.needsPromotion(parseSq('e7'), parseSq('e8'))).toBe(true);
    g.play({ from: parseSq('e7'), to: parseSq('e8'), promotion: KNIGHT });
    expect(g.pos.pieceAt(parseSq('e8'))).toBe(KNIGHT);
    expect(() => new Game('8/4P3/8/8/8/8/k7/4K3 w - - 0 1').play({ from: parseSq('e7'), to: parseSq('e8') })).toThrow();
  });
});

describe('Game end rules', () => {
  it("scholar's mate is checkmate", () => {
    const g = new Game();
    play(g, ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']);
    expect(g.result).toEqual({ winner: WHITE, reason: 'checkmate' });
    expect(g.history.at(-1)!.san).toBe('Qxf7#');
    expect(() => play(g, ['Ke7'])).toThrow();
  });

  it('stalemate', () => {
    const g = new Game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(g.result).toEqual({ winner: null, reason: 'stalemate' });
  });

  it('threefold repetition (automatic)', () => {
    const g = new Game();
    play(g, ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1']);
    expect(g.result).toBeNull();
    play(g, ['Ng8']);
    expect(g.result).toEqual({ winner: null, reason: 'threefold' });
    g.undo();
    expect(g.result).toBeNull();
  });

  it('positions differing only by castling rights are not repetitions', () => {
    const g = new Game('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    play(g, ['Ke2', 'Ke7', 'Ke1', 'Ke8', 'Ke2', 'Ke7', 'Ke1', 'Ke8']);
    // start (with rights) seen once; rights-lost position seen twice -> not over
    expect(g.result).toBeNull();
    play(g, ['Ke2', 'Ke7']);
    expect(g.result?.reason).toBe('threefold');
  });

  it('50-move rule', () => {
    const g = new Game('k7/8/8/8/8/8/8/K6R w - - 99 80');
    expect(g.result).toBeNull();
    play(g, ['Rh2']);
    expect(g.result).toEqual({ winner: null, reason: 'fifty-move' });
  });

  it('checkmate on the 100th half-move beats the 50-move rule', () => {
    const g = new Game('k7/8/1K6/8/8/8/8/7R w - - 99 80');
    play(g, ['Rh8#']);
    expect(g.result?.reason).toBe('checkmate');
  });

  it('insufficient material', () => {
    expect(isInsufficientMaterial(new Position('8/8/8/8/8/8/8/K6k w - - 0 1'))).toBe(true);
    expect(isInsufficientMaterial(new Position('8/8/8/8/8/8/8/KN5k w - - 0 1'))).toBe(true);
    expect(isInsufficientMaterial(new Position('8/8/8/8/8/8/8/KB5k w - - 0 1'))).toBe(true);
    expect(isInsufficientMaterial(new Position('8/8/8/8/8/8/1b6/KB5k w - - 0 1'))).toBe(false); // opposite colours
    expect(isInsufficientMaterial(new Position('8/8/8/8/8/8/2b5/KB5k w - - 0 1'))).toBe(true); // same colour
    expect(isInsufficientMaterial(new Position('8/8/8/8/8/8/8/KNN4k w - - 0 1'))).toBe(false);
    expect(isInsufficientMaterial(new Position('8/8/8/8/8/8/P7/K6k w - - 0 1'))).toBe(false);
    const g = new Game('8/8/8/8/8/8/1q6/K6k w - - 0 1');
    play(g, ['Kxb2']);
    expect(g.result).toEqual({ winner: null, reason: 'insufficient' });
  });

  it('timeout vs insufficient material is a draw', () => {
    const g2 = new Game('8/8/8/8/8/8/p7/KN5k w - - 0 1');
    g2.flag(BLACK);
    expect(g2.result).toEqual({ winner: WHITE, reason: 'timeout' }); // helpmate possible vs pawn
    const g3 = new Game('8/8/8/8/8/8/1p6/K6k w - - 0 1');
    g3.flag(BLACK);
    expect(g3.result).toEqual({ winner: null, reason: 'timeout-insufficient' });
  });

  it('resign and draw agreement; undo clears them', () => {
    const g = new Game();
    play(g, ['e4']);
    g.resign(BLACK);
    expect(g.result).toEqual({ winner: WHITE, reason: 'resignation' });
    g.undo();
    expect(g.result).toBeNull();
    g.agreeDraw();
    expect(g.result?.reason).toBe('agreement');
  });

  it('undo restores the exact position', () => {
    const g = new Game();
    const fens: string[] = [g.pos.fen()];
    const line = ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'c6', 'Nf3', 'Bg4', 'Bf4', 'e6', 'h3', 'Bxf3', 'Qxf3', 'Bb4', 'Be2', 'Nd7', 'a3', 'O-O-O'];
    for (const s of line) { play(g, [s]); fens.push(g.pos.fen()); }
    for (let i = line.length; i > 0; i--) { expect(g.pos.fen()).toBe(fens[i]); g.undo(); }
    expect(g.pos.fen()).toBe(START_FEN);
  });

  it('move text', () => {
    const g = new Game();
    play(g, ['e4', 'e5', 'Nf3']);
    expect(g.moveText()).toBe('1. e4 e5 2. Nf3');
  });
});

describe('Clock', () => {
  it('counts down the active side and flags', () => {
    const c = new ChessClock(5);
    c.start(WHITE);
    expect(c.tick(1000)).toBeNull();
    expect(c.remaining[0]).toBe(299_000);
    c.switchTo(BLACK);
    c.tick(500);
    expect(c.remaining[1]).toBe(299_500);
    c.pause(); c.tick(10_000); expect(c.remaining[1]).toBe(299_500); c.resume();
    const snap = c.snapshot();
    expect(c.tick(400_000)).toBe(BLACK);
    c.restore(snap);
    expect(c.remaining[1]).toBe(299_500);
    expect(c.flagged).toBeNull();
  });
  it('formats', () => {
    expect(ChessClock.format(300_000)).toBe('5:00');
    expect(ChessClock.format(9_500)).toBe('9.5');
  });
});

describe('Best moments', () => {
  it('captures the mate and writes captions', () => {
    const g = new Game();
    play(g, ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qe5+', 'Be2', 'Qxe4'].slice(0, 6));
    play(g, ['Qe2', 'Qxe2+', 'Bxe2']);
    const m = selectBestMoments(g.history);
    expect(m.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < m.length; i++) expect(m[i].ply).toBeGreaterThan(m[i - 1].ply);
    const cap = captionFor(m.find((x) => x.san === 'Qxe2+')!, ['Vivek', 'Pratik']);
    expect(cap).toBe("Move 4 — Pratik's queen takes Vivek's queen with check");
    const s = new Game();
    play(s, ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']);
    const sm = selectBestMoments(s.history);
    expect(sm.at(-1)!.kinds).toContain('mate');
    expect(captionFor(sm.at(-1)!, ['Vivek', 'Pratik'])).toBe("Move 4 — Vivek's queen takes Pratik's pawn — checkmate!");
    void QUEEN;
  });
});
