// The crops as string (tripwire) block states. Paper's
// block-updates.disable-tripwire-updates stops the game changing string on its own (placed string stays in its
// default state, nothing walking through or a tripwire hook touches it), so every other state is ours: one per crop
// and stage, kept in tripwire.json so it never moves.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CROP_BLOCKS } from './kitchen';

const PROPS = ['attached', 'disarmed', 'east', 'north', 'powered', 'south', 'west'] as const;
/** Every string state, in Paper's spelling (properties in alphabetical order). */
export const TRIPWIRE_STATES: string[] = Array.from({ length: 128 }, (_, n) => PROPS.map((p, i) => `${p}=${Boolean(n & (1 << (6 - i)))}`).join(','));
/** The one state placed string has: never a crop. */
export const DEFAULT_STRING = TRIPWIRE_STATES[0]!;

/** The game's own string look for a state (its blockstate file, which only looks at these five). */
const LOOK: Record<string, [string, number]> = {
  '': ['ns', 0], w: ['n', 270], s: ['n', 180], sw: ['ne', 180], n: ['n', 0], nw: ['ne', 270], ns: ['ns', 0], nsw: ['nse', 180],
  e: ['n', 90], ew: ['ns', 90], es: ['ne', 90], esw: ['nse', 90], en: ['ne', 0], enw: ['nse', 270], ens: ['nse', 0], ensw: ['nsew', 0],
};
export function stringLook(state: string): { model: string; y?: number } {
  const on = (p: string) => state.includes(`${p}=true`);
  const dirs = ['e', 'n', 's', 'w'].filter(d => on({ e: 'east', n: 'north', s: 'south', w: 'west' }[d]!)).join('');
  const [shape, y] = LOOK[dirs]!;
  return { model: `minecraft:block/tripwire_${on('attached') ? 'attached_' : ''}${shape}`, ...(y ? { y } : {}) };
}

export const stageKey = (crop: string, stage: number) => `${crop}:${stage}`;

const FILE = join(import.meta.dir, 'tripwire.json');

/** Each crop stage's string state; `allocate` gives new ones a state and rewrites tripwire.json (commit it). */
export function cropStates(allocate: boolean): Record<string, string> {
  const states: Record<string, string> = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
  const taken = new Set(Object.values(states));
  // states nothing in a world has first: disarmed string (only there for the moment shears cut it), then powered
  // string (only while something stands on it), then the connected looks, which string placed before the switch
  // can have, and last of all a straight attached line (north and south, or east and west): a jungle temple's tripwire
  const line = (s: string) => s.includes('attached=true') && (/east=true.*north=false.*south=false.*west=true/.test(s) || /east=false.*north=true.*south=true.*west=false/.test(s));
  const rank = (s: string) => (s.includes('disarmed=true') ? 0 : s.includes('powered=true') ? 1 : line(s) ? 3 : 2);
  const free = TRIPWIRE_STATES.slice(1).filter(s => !taken.has(s)).sort((a, b) => rank(a) - rank(b));
  let changed = false;
  for (const crop of CROP_BLOCKS) for (let stage = 0; stage < crop.stages.length; stage++) {
    const key = stageKey(crop.key, stage);
    if (states[key]) continue;
    if (!allocate) throw new Error(`${key} has no string state: run with --allocate and commit tripwire.json`);
    const next = free.shift();
    if (!next) throw new Error('No string states left');
    states[key] = next;
    changed = true;
  }
  if (changed) writeFileSync(FILE, JSON.stringify(states, null, 2) + '\n');
  const values = Object.values(states);
  if (new Set(values).size !== values.length) throw new Error('Two crop stages share a string state');
  if (values.includes(DEFAULT_STRING)) throw new Error('A crop has placed string\'s own state');
  return states;
}
