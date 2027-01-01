// The scripted QA games must be legal and end the way the QA plan expects.
import { describe, expect, it } from 'vitest';
import { Game, parseSan } from '../src/core';

const TEST_LINE = ['e4', 'Nf6', 'e5', 'd5', 'exd6', 'Nc6', 'dxc7', 'Bf5', 'cxd8=Q+', 'Rxd8', 'Bb5', 'e6', 'Bxc6+', 'bxc6'];
const LONG = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6',
  'c3', 'O-O', 'h3', 'Nb8', 'd4', 'Nbd7', 'Nbd2', 'Bb7', 'Bc2', 'Re8', 'Nf1', 'Bf8', 'Ng3', 'g6', 'a4', 'c5',
  'd5', 'c4', 'Bg5', 'h6', 'Be3', 'Nc5', 'Qd2', 'h5', 'Bg5', 'Be7', 'Bh6', 'Bf8', 'Bg5', 'Be7', 'Bh6', 'Bf8',
  'Bg5'];

const run = (line: string[]) => {
  const g = new Game();
  for (const s of line) {
    const m = parseSan(g.pos, s);
    if (!m) throw new Error(`illegal ${s} at ${g.pos.fen()}`);
    g.play(m);
  }
  return g;
};

describe('QA scripted lines', () => {
  it('test line has en passant, captures and capture-promotion', () => {
    const g = run(TEST_LINE);
    expect(g.history.map((h) => h.san)).toEqual(TEST_LINE);
    expect(g.history.some((h) => h.move.flags & 4)).toBe(true); // EP flag
    expect(g.history.filter((h) => h.move.captured).length).toBe(6);
    expect(g.history.some((h) => h.move.promotion)).toBe(true);
    expect(g.result).toBeNull();
  });
  it('long game ends by threefold repetition exactly on the last move', () => {
    const g = run(LONG.slice(0, -1));
    expect(g.result).toBeNull();
    const m = parseSan(g.pos, LONG.at(-1)!)!;
    g.play(m);
    expect(g.result).toEqual({ winner: null, reason: 'threefold' });
  });
});
