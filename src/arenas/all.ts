// Side-effect module: registers every arena.
import { registerArena } from './registry';
import { esports } from './esports';
import { traditional } from './traditional';
import { japan } from './japan';
import { india } from './india';
import { usa } from './usa';
import { egypt } from './egypt';
import { royal } from './royal';
import { shadow } from './shadow';

for (const a of [esports, traditional, japan, india, usa, egypt, royal, shadow]) registerArena(a);
