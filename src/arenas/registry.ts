// Arena registry. Each arena module is self-contained.
import type { ArenaDef, ArenaId } from './types';
import { traditional } from './traditional';

const ARENAS: Partial<Record<ArenaId, ArenaDef>> = {
  traditional,
};

export function registerArena(def: ArenaDef) { ARENAS[def.id] = def; }
export function getArena(id: ArenaId): ArenaDef { return ARENAS[id] ?? traditional; }
export function availableArenas(): ArenaDef[] {
  const order: ArenaId[] = ['esports', 'traditional', 'japan', 'india', 'usa', 'egypt', 'royal', 'shadow'];
  return order.map((id) => ARENAS[id]).filter((a): a is ArenaDef => !!a);
}
