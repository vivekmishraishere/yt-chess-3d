// "Best moments": every capture, check and promotion is a candidate; pick the top few.
import type { HistoryEntry } from './game';
import { PIECE_NAME, PIECE_VALUE, type Color, typeOf } from './types';

export type MomentKind = 'capture' | 'check' | 'mate' | 'promotion';

export interface Moment {
  ply: number;
  moveNumber: number;
  color: Color;
  san: string;
  kinds: MomentKind[];
  score: number;
  entry: HistoryEntry;
}

export function collectMoments(history: HistoryEntry[], startFullmove = 1, startBlack = false): Moment[] {
  const out: Moment[] = [];
  const total = history.length;
  history.forEach((h, i) => {
    const kinds: MomentKind[] = [];
    const m = h.move;
    let score = 0;
    if (m.captured) {
      kinds.push('capture');
      const cv = PIECE_VALUE[typeOf(m.captured)];
      const av = PIECE_VALUE[typeOf(m.piece)] || 1;
      score += cv * 10;
      if (cv > av) score += (cv - av) * 4; // underdog capture
    }
    if (h.mate) { kinds.push('mate'); score += 200; }
    else if (h.check) { kinds.push('check'); score += 6 + (m.captured ? 4 : 0); }
    if (m.promotion) { kinds.push('promotion'); score += 20 + PIECE_VALUE[m.promotion] * 2; }
    if (!kinds.length) return;
    score += (i / Math.max(1, total)) * 5; // later moments are a little more dramatic
    const idx = i + (startBlack ? 1 : 0);
    out.push({ ply: h.ply, moveNumber: startFullmove + Math.floor(idx / 2), color: h.color, san: h.san, kinds, score, entry: h });
  });
  return out;
}

/** Top 3–5 moments, replayed in chronological order. The mate (if any) is always included. */
export function selectBestMoments(history: HistoryEntry[], max = 5, startFullmove = 1, startBlack = false): Moment[] {
  const all = collectMoments(history, startFullmove, startBlack);
  const ranked = [...all].sort((a, b) => b.score - a.score);
  let pick = ranked.filter((m, i) => i < 3 || m.score >= 25).slice(0, max);
  const mate = all.find((m) => m.kinds.includes('mate'));
  if (mate && !pick.includes(mate)) pick = [...pick.slice(0, max - 1), mate];
  return pick.sort((a, b) => a.ply - b.ply);
}

/** "Move 23 — Vivek's knight takes Pratik's queen" */
export function captionFor(m: Moment, names: [string, string]): string {
  const me = names[m.color], them = names[m.color ^ 1];
  const piece = PIECE_NAME[typeOf(m.entry.move.piece)];
  const mv = m.entry.move;
  let text: string;
  if (mv.captured) text = `${me}'s ${piece} takes ${them}'s ${PIECE_NAME[typeOf(mv.captured)]}`;
  else if (mv.promotion) text = `${me}'s pawn promotes to a ${PIECE_NAME[mv.promotion]}`;
  else text = `${me}'s ${piece} gives check`;
  if (mv.captured && mv.promotion) text += ` and promotes to a ${PIECE_NAME[mv.promotion]}`;
  if (m.kinds.includes('mate')) text += ' — checkmate!';
  else if (m.kinds.includes('check') && (mv.captured || mv.promotion)) text += ' with check';
  return `Move ${m.moveNumber} — ${text}`;
}
