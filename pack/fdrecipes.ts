// Farmer's Delight's own recipes, read from its data files in ./farmersdelight/recipes and
// turned into ours: crafting (shaped and shapeless), the cutting board (any tool, several results, chances), the
// cooking pot, furnace/smoker/campfire cooking and smithing. Items are named as ours: a kitchen item by its ID, a piece
// as `piece:<key>`, the game's own as `minecraft:<id>`, and an ingredient with several choices as `a|b|c`. A recipe
// that needs or makes anything Kow's Delight doesn't have yet is left out (and counted), and comes in by itself once
// that thing is added.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const DATA = join(import.meta.dir, 'farmersdelight', 'recipes');

/** What a recipe needs to know about Kow's Delight: its items and pieces, and what a food's bowl or bottle is. */
export interface Known { items: Set<string>; pieces: Set<string>; containerOf: (id: string) => string | null }

export interface FdCraft { key: string; result: string; makes?: number; ingredients?: string[]; shape?: string[]; keys?: Record<string, string> }
export interface FdCut { key: string; input: string; tool: Tool; results: { id: string; count: number; chance: number }[] }
export interface FdPot { key: string; result: string; makes?: number; ingredients: string[]; container: string | null; seconds: number }
export interface FdCooking { key: string; input: string; result: string; how: ('furnace' | 'smoker' | 'campfire' | 'blast')[] }
export interface FdSmithing { result: string; template: string | null; base: string; addition: string }
export type Tool = 'knife' | 'axe' | 'pickaxe' | 'shovel' | 'hoe' | 'shears';

// ---------------------------------------------------------------------------------------------------- tags

const COLOURS = ['white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'];
const WOOD_NAMES = ['oak', 'spruce', 'birch', 'jungle', 'acacia', 'dark_oak', 'mangrove', 'cherry', 'pale_oak', 'bamboo', 'crimson', 'warped'];
const mc = (...ids: string[]) => ids.map(i => `minecraft:${i}`);

/**
 * Tags Farmer's Delight's recipes use that come from the game or from NeoForge (the loader's shared "c" tags), not
 * from Farmer's Delight itself: what each holds of the game's own items. Farmer's Delight's own tag files add theirs.
 */
const SHARED_TAGS: Record<string, string[]> = {
  'c:crops/wheat': mc('wheat'), 'c:crops/carrot': mc('carrot'), 'c:crops/potato': mc('potato'), 'c:crops/beetroot': mc('beetroot'),
  'c:eggs': mc('egg'), 'c:foods/bread': mc('bread'), 'c:drinks/milk': mc('milk_bucket'), 'c:ingots/iron': mc('iron_ingot'),
  'c:foods/berry': mc('sweet_berries', 'glow_berries'), 'c:mushrooms': mc('brown_mushroom', 'red_mushroom'),
  'c:buckets/water': mc('water_bucket'), 'c:bones': mc('bone'),
  'c:foods/raw_beef': mc('beef'), 'c:foods/raw_pork': mc('porkchop'), 'c:foods/raw_chicken': mc('chicken'), 'c:foods/raw_mutton': mc('mutton'),
  'c:foods/raw_cod': mc('cod'), 'c:foods/raw_salmon': mc('salmon'), 'c:foods/raw_fish': mc('cod', 'salmon', 'tropical_fish', 'pufferfish'),
  'c:foods/safe_raw_fish': mc('cod', 'salmon', 'tropical_fish'),
  'c:foods/raw_meat': mc('beef', 'porkchop', 'chicken', 'mutton', 'rabbit'),
  'c:foods/cooked_beef': mc('cooked_beef'), 'c:foods/cooked_pork': mc('cooked_porkchop'), 'c:foods/cooked_chicken': mc('cooked_chicken'),
  'c:foods/cooked_mutton': mc('cooked_mutton'), 'c:foods/cooked_cod': mc('cooked_cod'), 'c:foods/cooked_salmon': mc('cooked_salmon'),
  'c:foods/cooked_fish': mc('cooked_cod', 'cooked_salmon'), 'c:foods/cooked_meat': mc('cooked_beef', 'cooked_porkchop', 'cooked_chicken', 'cooked_mutton', 'cooked_rabbit'),
  'c:foods/vegetable': mc('carrot', 'potato', 'beetroot'), 'c:foods/cookie': mc('cookie'), 'c:foods/soup': mc('mushroom_stew', 'rabbit_stew', 'beetroot_soup'),
  'c:foods/pie': mc('pumpkin_pie'), 'c:seeds': mc('wheat_seeds', 'beetroot_seeds', 'melon_seeds', 'pumpkin_seeds'),
  'c:tools/knife': [], 'c:tools/shear': mc('shears'),
  'minecraft:planks': mc(...WOOD_NAMES.filter(w => w !== 'bamboo' && w !== 'crimson' && w !== 'warped').map(w => `${w}_planks`), 'bamboo_planks', 'crimson_planks', 'warped_planks'),
  'minecraft:logs': mc(...WOOD_NAMES.filter(w => !['bamboo', 'crimson', 'warped'].includes(w)).flatMap(w => [`${w}_log`, `${w}_wood`, `stripped_${w}_log`, `stripped_${w}_wood`]),
    'crimson_stem', 'warped_stem', 'crimson_hyphae', 'warped_hyphae'),
  ...Object.fromEntries(COLOURS.map(c => [`c:dyes/${c}`, mc(`${c}_dye`)])),
};

function tagFile(tag: string): string | null {
  const [ns, path] = tag.split(':') as [string, string];
  const file = join(DATA, ns, 'tags', 'item', `${path}.json`);
  return existsSync(file) ? file : null;
}

const tagCache = new Map<string, string[]>();
/** Every item in a tag, as namespaced IDs, nested tags followed. */
function tagItems(tag: string, seen = new Set<string>()): string[] {
  if (tagCache.has(tag)) return tagCache.get(tag)!;
  if (seen.has(tag)) return [];
  seen.add(tag);
  const out = new Set(SHARED_TAGS[tag] ?? []);
  const file = tagFile(tag);
  if (file) for (const v of JSON.parse(readFileSync(file, 'utf8')).values as (string | { id: string })[]) {
    const id = typeof v === 'string' ? v : v.id;
    if (id.startsWith('#')) tagItems(id.slice(1), seen).forEach(i => out.add(i));
    else out.add(id);
  }
  const list = [...out];
  tagCache.set(tag, list);
  return list;
}

// ---------------------------------------------------------------------------------------------------- names

/** A namespaced item as ours, or null if Kow's Delight hasn't got it. */
function ours(id: string, known: Known): string | null {
  if (id.startsWith('minecraft:')) return id;
  if (!id.startsWith('farmersdelight:')) return null;
  const key = id.slice('farmersdelight:'.length);
  if (known.items.has(key)) return key;
  if (known.pieces.has(key)) return `piece:${key}`;
  return null;
}

/** What a tag's ingredient is called in the recipe book: `c:foods/raw_beef` is Raw Beef, `minecraft:planks` Planks. */
const LABELS: Record<string, string> = {
  'c:foods/leafy_green': 'Cabbage or other greens', 'c:foods/vegetable': 'Any vegetable', 'c:foods/berry': 'Berries', 'c:mushrooms': 'A mushroom',
  'c:foods/raw_meat': 'Any raw meat', 'c:foods/cooked_meat': 'Any cooked meat', 'c:foods/raw_fish': 'Any raw fish', 'c:foods/safe_raw_fish': 'Raw cod, salmon or tropical fish',
  'c:foods/cooked_fish': 'Cooked cod or salmon', 'c:foods/pasta': 'Raw pasta', 'c:drinks/milk': 'Milk (a bucket or bottle)', 'minecraft:planks': 'Any planks', 'minecraft:logs': 'Any log',
};
const words = (id: string) => id.split('/').pop()!.split(':').pop()!.split('_').join(' ');
const capital = (t: string) => t[0]!.toUpperCase() + t.slice(1);
const labelOf = (tag: string) => LABELS[tag] ?? capital(words(tag));

/** A whole ingredient's label: a tag's, or several parts joined ("Raw beef, chicken or pork"). */
function labelFor(raw: unknown): string {
  if (Array.isArray(raw)) return joinLabels(raw.map(labelFor));
  const o = raw as Record<string, unknown>;
  if (typeof o.item === 'string') return capital(words(o.item));
  if (typeof o.tag === 'string') return labelOf(o.tag);
  if (o.type === 'neoforge:compound') return joinLabels((o.children as unknown[]).map(labelFor));
  if (o.type === 'neoforge:difference') return `${labelFor(o.base)}, but not ${labelFor(o.subtracted).toLowerCase()}`;
  return 'Something';
}
const joinLabels = (parts: string[]) => {
  const all = parts.map((p, i) => i ? p.toLowerCase() : p);
  return all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} or ${all[all.length - 1]}`;
};

/** Labels for the choices made from tags, filled in as recipes are read. */
let labels: Record<string, string> = {};

/** An ingredient as our choices (`a|b`), or null when none of them is had. */
function ingredient(raw: unknown, known: Known): string | null {
  const ids = new Set<string>();

  const add = (r: unknown): void => {
    if (Array.isArray(r)) { r.forEach(add); return; }
    const o = r as Record<string, unknown>;
    if (typeof o.item === 'string') ids.add(o.item);
    else if (typeof o.tag === 'string') tagItems(o.tag).forEach(i => ids.add(i));
    else if (o.type === 'neoforge:compound') add(o.children);
    else if (o.type === 'neoforge:difference') {
      const base = new Set<string>(), minus = new Set<string>();
      const into = (set: Set<string>, x: unknown) => { const before = new Set(ids); ids.clear(); add(x); ids.forEach(i => set.add(i)); ids.clear(); before.forEach(i => ids.add(i)); };
      into(base, o.base); into(minus, o.subtracted);
      base.forEach(i => { if (!minus.has(i)) ids.add(i); });
    }
  };
  add(raw);
  const mine = [...new Set([...ids].map(i => ours(i, known)).filter((i): i is string => i !== null))];
  if (!mine.length) return null;
  const choice = mine.join('|');
  if (mine.length > 1) labels[choice] ??= labelFor(raw);
  return choice;
}

const resultOf = (r: unknown): { id: string; count: number } => {
  const o = r as { id?: string; item?: string; count?: number };
  return { id: (o.id ?? o.item)!, count: o.count ?? 1 };
};

// ---------------------------------------------------------------------------------------------------- reading

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : p.endsWith('.json') ? [p] : []; });
}

const TOOLS: Record<string, Tool> = { knife_dig: 'knife', axe_strip: 'axe', axe_dig: 'axe', pickaxe_dig: 'pickaxe', shovel_dig: 'shovel', hoe_dig: 'hoe', shears_dig: 'shears' };
const HOW: Record<string, FdCooking['how'][number]> = { 'minecraft:smelting': 'furnace', 'minecraft:smoking': 'smoker', 'minecraft:campfire_cooking': 'campfire', 'minecraft:blasting': 'blast' };

export interface FdRecipes { crafts: FdCraft[]; cuts: FdCut[]; pot: FdPot[]; cooking: FdCooking[]; smithing: FdSmithing[]; labels: Record<string, string>; skipped: string[] }

export function fdRecipes(known: Known): FdRecipes {
  labels = {};
  const out: FdRecipes = { crafts: [], cuts: [], pot: [], cooking: [], smithing: [], labels, skipped: [] };
  const cookingBy = new Map<string, FdCooking>();
  const root = join(DATA, 'farmersdelight', 'recipe');
  for (const file of files(root)) {
    const key = relative(root, file).replace(/\\/g, '/').replace(/\.json$/, '');
    const r = JSON.parse(readFileSync(file, 'utf8'));
    const skip = () => out.skipped.push(key);
    const type: string = r.type;
    if (type === 'farmersdelight:food_serving') continue; // a feast served with a bowl: Kow's Delight does it itself
    if (type === 'farmersdelight:dough') {
      // wheat and a bucket of water: the same as from eggs, the bucket given back
      const dough = ours('farmersdelight:wheat_dough', known);
      if (dough) out.crafts.push({ key, result: dough, makes: 3, ingredients: ['minecraft:wheat', 'minecraft:wheat', 'minecraft:wheat', 'minecraft:water_bucket'] });
      else skip();
      continue;
    }
    if (type === 'minecraft:crafting_shapeless' || type === 'minecraft:crafting_shaped') {
      const res = resultOf(r.result), result = ours(res.id, known);
      if (!result) { skip(); continue; }
      if (type === 'minecraft:crafting_shapeless') {
        const ingredients = (r.ingredients as unknown[]).map(i => ingredient(i, known));
        if (ingredients.some(i => i === null)) { skip(); continue; }
        out.crafts.push({ key, result, makes: res.count, ingredients: ingredients as string[] });
      } else {
        const keys: Record<string, string> = {};
        let ok = true;
        for (const [k, v] of Object.entries(r.key as Record<string, unknown>)) { const i = ingredient(v, known); if (!i) ok = false; else keys[k] = i; }
        if (!ok) { skip(); continue; }
        out.crafts.push({ key, result, makes: res.count, shape: r.pattern, keys });
      }
      continue;
    }
    if (type === 'farmersdelight:cutting') {
      const input = ingredient(r.ingredients, known);
      // salvaging cuts take apart a whole wood's furniture: named after the recipe, not every piece it takes
      if (input?.includes('|') && key.startsWith('salvaging/')) labels[input] = capital(words(key));
      const ability = (r.tool as { type?: string; action?: string }[]).find(t => t.type === 'farmersdelight:item_ability')?.action ?? 'knife_dig';
      const results = (r.result as { item: unknown; chance?: number }[]).map(x => { const res = resultOf(x.item); return { id: ours(res.id, known), count: res.count, chance: x.chance ?? 1 }; });
      // a result Kow's Delight hasn't got is left off; the recipe stays if its main one is had
      if (!input || !results[0]!.id) { skip(); continue; }
      out.cuts.push({ key, input, tool: TOOLS[ability] ?? 'knife', results: results.filter(x => x.id).map(x => ({ id: x.id!, count: x.count, chance: x.chance })) });
      continue;
    }
    if (type === 'farmersdelight:cooking') {
      const res = resultOf(r.result), result = ours(res.id, known);
      const ingredients = (r.ingredients as unknown[]).map(i => ingredient(i, known));
      if (!result || ingredients.some(i => i === null)) { skip(); continue; }
      // the bowl, bottle or pumpkin it's served in: the recipe's own, else the food's own
      const container = r.container ? resultOf(r.container).id : known.containerOf(result);
      out.pot.push({ key, result, makes: res.count, ingredients: ingredients as string[], container, seconds: Math.round((r.cookingtime ?? 200) / 20) });
      continue;
    }
    if (HOW[type]) {
      const input = ingredient(r.ingredient, known), result = ours(resultOf(r.result).id, known);
      if (!input || !result) { skip(); continue; }
      const k = `${input}>${result}`;
      const had = cookingBy.get(k);
      if (had) { if (!had.how.includes(HOW[type]!)) had.how.push(HOW[type]!); }
      else { const c: FdCooking = { key, input, result, how: [HOW[type]!] }; cookingBy.set(k, c); out.cooking.push(c); }
      continue;
    }
    if (type === 'minecraft:smithing_transform') {
      const result = ours(resultOf(r.result).id, known), base = ingredient(r.base, known), addition = ingredient(r.addition, known);
      if (!result || !base || !addition) { skip(); continue; }
      out.smithing.push({ result, template: ingredient(r.template, known), base, addition });
      continue;
    }
    skip();
  }
  return out;
}
