// The kitchen and crops: crops grown on farmland, the foods they make and the cooking
// pot's recipes. Everything is drawn here at Minecraft's own 16x16, a pixel at a time from letter maps, in the game's
// style: no outlines on plants, a darker rim on items, light from the top left.
//
// Crops are string (tripwire) block states, each stage its own state (tripwire.json keeps them fixed), drawn with
// the game's crop shape (four planes, like wheat). Keys are stored in worlds and items: keep them stable.
import type { Rgb } from './textures';
import { PIECES } from './pieces';
import { fdRecipes, type Tool } from './fdrecipes';
import * as G from './garden';
import * as B from './bushes';
import * as T from './tall';
import { PLANT_BLOCKS, PLANT_ITEMS, STAND_IN, type Look } from './plants';
import { MORE_FOODS } from './morefoods';
import { BUILDING_ITEMS, MODEL_STATES } from './building';
import type { Box } from './pieces';
import { MEAL_CRAFTS, MEAL_ITEMS, MEAL_RECIPES } from './meals';
import { COOKING as CUT_COOKING, CUT_ITEMS, CUT_RECIPES as BOARD_CUTS } from './cuts';
import { FEAST_CRAFTS, FEAST_ITEMS, FEASTS, SOIL_CRAFTS, SOIL_CUTS, SOIL_ITEMS } from './feasts';
import { DISH_COOKING, DISH_CRAFTS, DISH_CUTS, DISH_ITEMS, DISH_RECIPES } from './dishes';

export type Sprite = { rows: string[]; palette: Record<string, Rgb> };

/** A letter map as 16x16 RGBA ('.' is clear). Rows are padded to 16 and the map sits on the bottom row. */
export function spritePixels(sprite: Sprite): Uint8ClampedArray {
  const data = new Uint8ClampedArray(16 * 16 * 4);
  const top = 16 - sprite.rows.length;
  sprite.rows.forEach((row, r) => {
    if (row.length !== 16) throw new Error(`A sprite row is ${row.length} wide, not 16: "${row}"`);
    for (let x = 0; x < 16; x++) {
      const ch = row[x]!;
      if (ch === '.') continue;
      const c = sprite.palette[ch];
      if (!c) throw new Error(`No colour for "${ch}"`);
      const i = ((top + r) * 16 + x) * 4;
      data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
    }
  });
  return data;
}

// ---------------------------------------------------------------------------------------------------- palettes

const LEAF = {
  D: [42, 84, 36], d: [61, 112, 44], g: [88, 146, 56], l: [124, 180, 74], L: [160, 206, 98],
  s: [104, 132, 58], // stem
} satisfies Record<string, Rgb>;
const CABBAGE = {
  ...LEAF,
  p: [176, 214, 118], P: [206, 232, 150], w: [228, 244, 186], v: [150, 196, 104], // the pale head, its veins
} satisfies Record<string, Rgb>;

// ---------------------------------------------------------------------------------------------------- crops

export interface Crop {
  key: string;
  name: string;
  /** Minutes from planting to ripe on wet farmland in good light (the game's wheat is about 30). */
  grow: number;
  /** Four stages, planted to ripe. */
  stages: [Sprite, Sprite, Sprite, Sprite];
  seed: string;
  produce: string;
  /** Seeds back from a ripe crop, [least, most]. */
  seedsBack: [number, number];
  /** Bushes: right-clicked ripe, they give this many of their produce [least, most] and go back to flowering (stage 2). */
  pick?: [number, number];
  /** Tall crops (corn, the climbers): the top half standing above them at stages 2 and 3. */
  top?: [Sprite, Sprite];
  /** Planted in water one block deep (rice): it stands on the water, drawn a little lower so its stems dip in. */
  water?: boolean;
  /**
   * Climbs rope (Farmer's Delight's tomatoes): its top half grows only into rope above it, up to 3 blocks high in all,
   * and goes back to rope when the plant goes.
   */
  rope?: boolean;
  /** Harvested by breaking its ripe top half (rice's panicles), which grows again; the plant stays. */
  topHarvest?: boolean;
}

const cabbage: Crop['stages'] = [
  { palette: LEAF, rows: [
    '.....l....l.....',
    '....lgl..lgl....',
    '.....s....s.....',
    '.....s....s.....',
  ] },
  { palette: LEAF, rows: [
    '......l..l......',
    '...l..lg.gl..l..',
    '..lgl.dgldg.lgl.',
    '..dggldgsgdlggd.',
    '...dgggdsdgggd..',
    '....ddd.s.ddd...',
  ] },
  { palette: CABBAGE, rows: [
    '.l............l.',
    '.lgl...ll...lgl.',
    '..lgl.lppl.lgl..',
    '.dlggdpPPpdggld.',
    '.dgggdpPwPdgggd.',
    '..dggdppPpdggd..',
    '..ddgdvppvdgdd..',
    '...dDdgvvgdDd...',
    '....DDdddddD....',
  ] },
  { palette: CABBAGE, rows: [
    '..l..........l..',
    '.lgl........lgl.',
    'lggl..lPPl..lggl',
    'lgggllPwwPllgggl',
    '.dggpPwwPPPpggd.',
    'ldggpPwPPvPpggdl',
    'lddgpPvPPPvpgddl',
    '.ddgpvPPPPPpgdd.',
    '..dgppvPPvppgd..',
    'ldDdgpvppvpgdDdl',
    '.dDDdggvvggdDDd.',
    '..DDDddddddDDD..',
  ] },
];

export const CROPS: Crop[] = [
  { key: 'cabbage', name: 'Cabbage', grow: 30, stages: cabbage, seed: 'cabbage_seeds', produce: 'cabbage', seedsBack: [1, 2] },
  { key: 'lettuce', name: 'Lettuce', grow: 25, stages: G.lettuce, seed: 'lettuce_seeds', produce: 'lettuce', seedsBack: [1, 2] },
  { key: 'radish', name: 'Radish', grow: 15, stages: G.radish, seed: 'radish_seeds', produce: 'radish', seedsBack: [1, 2] },
  // onions and garlic are planted as themselves, like the game's carrots and potatoes
  { key: 'onion', name: 'Onion', grow: 30, stages: G.onion, seed: 'onion', produce: 'onion', seedsBack: [0, 2] },
  { key: 'garlic', name: 'Garlic', grow: 35, stages: G.garlic, seed: 'garlic', produce: 'garlic', seedsBack: [0, 2] },
  { key: 'broccoli', name: 'Broccoli', grow: 35, stages: G.broccoli, seed: 'broccoli_seeds', produce: 'broccoli', seedsBack: [1, 2] },
  { key: 'eggplant', name: 'Eggplant', grow: 40, stages: G.eggplant, seed: 'eggplant_seeds', produce: 'eggplant', seedsBack: [1, 2] },
  // bushes: picked and stay planted (picking takes them back to flowering, about a third of their growing time)
  { key: 'strawberry', name: 'Strawberry', grow: 30, stages: B.strawberry, seed: 'strawberry_seeds', produce: 'strawberry', seedsBack: [0, 1], pick: [2, 3] },
  { key: 'blueberry', name: 'Blueberry', grow: 35, stages: B.blueberry, seed: 'blueberries', produce: 'blueberries', seedsBack: [0, 0], pick: [2, 4] },
  { key: 'chili_pepper', name: 'Chili Pepper', grow: 35, stages: B.chiliPepper, seed: 'chili_seeds', produce: 'chili_pepper', seedsBack: [0, 1], pick: [1, 3] },
  { key: 'bell_pepper', name: 'Bell Pepper', grow: 40, stages: B.bellPepper, seed: 'bell_pepper_seeds', produce: 'bell_pepper', seedsBack: [0, 1], pick: [1, 2] },
  { key: 'coffee', name: 'Coffee', grow: 45, stages: B.coffee, seed: 'coffee_beans', produce: 'coffee_beans', seedsBack: [0, 0], pick: [2, 3] },
  { key: 'tea', name: 'Tea', grow: 40, stages: B.tea, seed: 'tea_seeds', produce: 'tea_leaves', seedsBack: [0, 1], pick: [2, 3] },
  // tall crops: two blocks high from stage 2 (they need the space above them to grow on)
  { key: 'corn', name: 'Corn', grow: 40, stages: T.corn, top: T.cornTop, seed: 'corn_seeds', produce: 'corn', seedsBack: [1, 2] },
  { key: 'tomato', name: 'Tomato', grow: 35, stages: T.tomato.stages, top: T.tomato.top, seed: 'tomato_seeds', produce: 'tomato', seedsBack: [0, 1], pick: [2, 3], rope: true },
  { key: 'peas', name: 'Peas', grow: 30, stages: T.peas.stages, top: T.peas.top, seed: 'peas', produce: 'peas', seedsBack: [0, 0], pick: [2, 4] },
  { key: 'cucumber', name: 'Cucumber', grow: 35, stages: T.cucumberCrop.stages, top: T.cucumberCrop.top, seed: 'cucumber_seeds', produce: 'cucumber', seedsBack: [0, 1], pick: [1, 3] },
  { key: 'grapes', name: 'Grapes', grow: 50, stages: T.grapes.stages, top: T.grapes.top, seed: 'grape_seeds', produce: 'grapes', seedsBack: [0, 1], pick: [2, 3] },
  // Farmer's Delight's rice: grows in water, then panicles on top, broken off ripe (and growing again) to cut into rice
  { key: 'rice', name: 'Rice', grow: 40, stages: T.rice, top: [T.rice[2], T.rice[3]], water: true, seed: 'rice', produce: 'rice_panicle', seedsBack: [1, 2], topHarvest: true },
  { key: 'pineapple', name: 'Pineapple', grow: 60, stages: T.pineapple, seed: 'pineapple_seeds', produce: 'pineapple', seedsBack: [1, 1] },
];

/** What's drawn on string states: each crop's stages, and a tall crop's top half as `<key>_top` with two looks. */
export const CROP_BLOCKS: { key: string; stages: Sprite[]; water?: boolean; look?: Look; fd?: string[]; boxes?: Box[]; turn?: number }[] = [
  ...CROPS.flatMap(c => [
    { key: c.key, stages: c.stages as Sprite[], water: c.water },
    ...(c.top ? [{ key: `${c.key}_top`, stages: c.top as Sprite[], look: (c.rope ? 'rope_crop' : 'crop') as Look }] : []),
  ]),
  // rope, wild crops and mushroom colonies (plants.ts): drawn with Farmer's Delight's textures
  ...PLANT_BLOCKS.map(p => ({ key: p.key, stages: p.textures.map(() => STAND_IN), look: p.look, fd: p.textures })),
  // the thin things (rugs, nets, mats, an open gate) and what walk-through furniture stands on (building.ts)
  ...MODEL_STATES.map(m => ({ key: m.key, stages: [STAND_IN], look: 'model' as Look, boxes: m.boxes, turn: m.turn ?? 0 })),
];

// ---------------------------------------------------------------------------------------------------- items

export interface Food {
  nutrition: number;
  /** The game's saturation modifier (Farmer's Delight's numbers): the food gives nutrition x this x 2. */
  saturation: number;
  /** Seconds of Nourishment (hunger doesn't drain) it gives. */
  nourish?: number;
  /** What's left in your hand afterwards (a Bukkit material name). */
  remainder?: string;
  drink?: boolean;
  /** Effects it gives: [the game's effect name, seconds, level from 0, chance (1 when left out)]. */
  effects?: [string, number, number, number?][];
  /** Can be eaten when full (popsicles, custard, drinks). Nourishing foods always can. */
  always?: boolean;
  /** Seconds to eat: the game's 1.6, quick bites 0.8, a whole kelp roll 2.4. */
  eat?: number;
}

export interface KitchenItem {
  id: string; name: string; sprite: Sprite; food?: Food; stack?: number;
  /** A knife: how many cuts it lasts and how hard it hits (one to a stack). */
  tool?: { durability: number; damage: number };
}

const ITEM_EDGE = { o: [36, 62, 30] } satisfies Record<string, Rgb>;
const SEED = { o: [72, 82, 40], a: [150, 168, 82], b: [196, 206, 120], c: [112, 128, 58] } satisfies Record<string, Rgb>;
const BOWL = { k: [74, 46, 26], m: [116, 74, 40], n: [150, 100, 56], N: [182, 128, 74] } satisfies Record<string, Rgb>;
const SOUP = { r: [182, 92, 40], R: [214, 126, 58], y: [236, 168, 82], e: [96, 150, 58], E: [136, 188, 80], t: [226, 210, 160] } satisfies Record<string, Rgb>;

/**
 * Kitchen items renamed to Farmer's Delight's IDs: old items in worlds and inventories are
 * swapped for the new by Kow's Delight, and the pack still draws the old item models until they are.
 */
export const ITEM_ALIASES: Record<string, string> = {
};

export const ITEMS: KitchenItem[] = [
  { id: 'rice', name: 'Rice', sprite: T.riceItem },
  { id: 'corn_seeds', name: 'Corn Seeds', sprite: T.cornSeeds },
  { id: 'corn', name: 'Corn', food: { nutrition: 3, saturation: 0.4 }, sprite: T.cornItem },
  { id: 'tomato_seeds', name: 'Tomato Seeds', sprite: T.tomatoSeeds },
  { id: 'tomato', name: 'Tomato', food: { nutrition: 2, saturation: 0.4 }, sprite: T.tomatoItem },
  { id: 'peas', name: 'Peas', food: { nutrition: 1, saturation: 0.3 }, sprite: T.peasItem },
  { id: 'cucumber_seeds', name: 'Cucumber Seeds', sprite: T.cucumberSeeds },
  { id: 'cucumber', name: 'Cucumber', food: { nutrition: 2, saturation: 0.3 }, sprite: T.cucumberItem },
  { id: 'grape_seeds', name: 'Grape Seeds', sprite: T.grapeSeeds },
  { id: 'grapes', name: 'Grapes', food: { nutrition: 2, saturation: 0.3 }, sprite: T.grapesItem },
  { id: 'pineapple_seeds', name: 'Pineapple Seeds', sprite: T.pineappleSeeds },
  { id: 'pineapple', name: 'Pineapple', food: { nutrition: 4, saturation: 0.6 }, sprite: T.pineappleItem },
  { id: 'strawberry_seeds', name: 'Strawberry Seeds', sprite: B.strawberrySeeds },
  { id: 'strawberry', name: 'Strawberry', food: { nutrition: 2, saturation: 0.3 }, sprite: B.strawberryItem },
  { id: 'blueberries', name: 'Blueberries', food: { nutrition: 2, saturation: 0.2 }, sprite: B.blueberriesItem },
  { id: 'chili_seeds', name: 'Chili Seeds', sprite: B.chiliSeeds },
  { id: 'chili_pepper', name: 'Chili Pepper', sprite: B.chiliItem },
  { id: 'bell_pepper_seeds', name: 'Bell Pepper Seeds', sprite: B.bellPepperSeeds },
  { id: 'bell_pepper', name: 'Bell Pepper', food: { nutrition: 3, saturation: 0.4 }, sprite: B.bellPepperItem },
  { id: 'coffee_beans', name: 'Coffee Beans', sprite: B.coffeeBeansItem },
  { id: 'tea_seeds', name: 'Tea Seeds', sprite: B.teaSeeds },
  { id: 'tea_leaves', name: 'Tea Leaves', sprite: B.teaLeavesItem },
  { id: 'lettuce_seeds', name: 'Lettuce Seeds', sprite: G.lettuceSeeds },
  { id: 'lettuce', name: 'Lettuce', food: { nutrition: 2, saturation: 0.4 }, sprite: G.lettuceItem },
  { id: 'radish_seeds', name: 'Radish Seeds', sprite: G.radishSeeds },
  { id: 'radish', name: 'Radish', food: { nutrition: 2, saturation: 0.3 }, sprite: G.radishItem },
  { id: 'onion', name: 'Onion', food: { nutrition: 2, saturation: 0.4 }, sprite: G.onionItem },
  { id: 'garlic', name: 'Garlic', food: { nutrition: 1, saturation: 0.3 }, sprite: G.garlicItem },
  { id: 'broccoli_seeds', name: 'Broccoli Seeds', sprite: G.broccoliSeeds },
  { id: 'broccoli', name: 'Broccoli', food: { nutrition: 3, saturation: 0.5 }, sprite: G.broccoliItem },
  { id: 'eggplant_seeds', name: 'Eggplant Seeds', sprite: G.eggplantSeeds },
  { id: 'eggplant', name: 'Eggplant', food: { nutrition: 3, saturation: 0.4 }, sprite: G.eggplantItem },
  { id: 'cabbage_seeds', name: 'Cabbage Seeds', sprite: { palette: SEED, rows: [
    '................',
    '................',
    '................',
    '.........oo.....',
    '........obao....',
    '...oo...oaco....',
    '..obao...oo.....',
    '..oaco.....oo...',
    '...oo.....obao..',
    '.....oo...oaco..',
    '....obao...oo...',
    '....oaco........',
    '.....oo.........',
    '................',
    '................',
    '................',
  ] } },
  { id: 'cabbage', name: 'Cabbage', food: { nutrition: 2, saturation: 0.4 }, sprite: { palette: { ...CABBAGE, ...ITEM_EDGE }, rows: [
    '................',
    '.....oooooo.....',
    '...oollPPllo....',
    '..olgpPwwPpgo...',
    '.olgpPwwPPpggo..',
    '.ogpPPwPPvPpgo..',
    'olgpPvPPPPvpggo.',
    'oggpvPPPPPPvpgo.',
    'ogdpPPPvvPPpdgo.',
    'ogdpPPvPPvPpdgo.',
    '.odgpvPPPPvpdo..',
    '.oddgppvvppgdo..',
    '..oDddgppgddDo..',
    '...ooDDddDDoo...',
    '.....oooooo.....',
    '................',
  ] } },
  { id: 'vegetable_soup', name: 'Vegetable Soup', stack: 16, food: { nutrition: 12, saturation: 0.8, nourish: 180, remainder: 'BOWL' }, sprite: { palette: { ...BOWL, ...SOUP }, rows: [
    '................',
    '................',
    '................',
    '................',
    '....e...........',
    '...eEe..y.......',
    '..kkeEkkkkkkk...',
    '.kNRyRrREtyRrNk.',
    '.kmRrEeRrryRrmk.',
    '.kmmrRyrtRrrmmk.',
    '..kmnmmmmmmnmk..',
    '..kmnNnnnnNnmk..',
    '...kmnnnnnnmk...',
    '....kkmmmmkk....',
    '.....kkkkkk.....',
    '................',
  ] } },
  ...MEAL_ITEMS,
  ...CUT_ITEMS,
  ...DISH_ITEMS,
  ...FEAST_ITEMS,
  ...SOIL_ITEMS,
  ...PLANT_ITEMS,
  ...MORE_FOODS,
  ...BUILDING_ITEMS,
];

// ---------------------------------------------------------------------------------------------------- the cooking pot

/**
 * A recipe: up to six ingredients (our item ids, or `minecraft:<item>`), whether it's served in a bowl, and how long
 * it cooks (the mod's pot takes 10 seconds).
 */
export interface PotRecipe { result: string; ingredients: string[]; container?: 'bowl' | 'bottle'; seconds: number; makes?: number }

const OWN_POT: PotRecipe[] = [
  { result: 'vegetable_soup', ingredients: ['minecraft:carrot', 'minecraft:potato', 'minecraft:beetroot', 'cabbage'], container: 'bowl', seconds: 10 },
  ...MEAL_RECIPES,
  ...DISH_RECIPES,
];

/**
 * Crafting-table recipes: shapeless (`ingredients`) or shaped (`shape` rows, `keys` naming each letter), of our items
 * and the game's (`minecraft:<item>`).
 */
export interface Craft { result: string; ingredients?: string[]; shape?: string[]; keys?: Record<string, string>; makes?: number }
const knifeCraft = (result: string, material: string): Craft => ({ result, shape: ['M', 'S'], keys: { M: material, S: 'minecraft:stick' } });
const OWN_CRAFTS: Craft[] = [
  ...MEAL_CRAFTS,
  { result: 'wheat_dough', ingredients: ['flour', 'flour', 'minecraft:water_bucket'], makes: 3 },
  knifeCraft('flint_knife', 'minecraft:flint'),
  knifeCraft('iron_knife', 'minecraft:iron_ingot'),
  knifeCraft('golden_knife', 'minecraft:gold_ingot'),
  knifeCraft('diamond_knife', 'minecraft:diamond'),
  ...DISH_CRAFTS,
  ...FEAST_CRAFTS,
  ...SOIL_CRAFTS,
];
export { FEASTS };
/** The smithing table: a diamond knife and netherite make a netherite knife, as with the game's tools. */
const OWN_SMITHING = [{ result: 'netherite_knife', template: 'minecraft:netherite_upgrade_smithing_template', base: 'diamond_knife', addition: 'minecraft:netherite_ingot' }];
const OWN_CUTS = [...BOARD_CUTS, ...DISH_CUTS, ...SOIL_CUTS];
const OWN_COOKING = [...CUT_COOKING, ...DISH_COOKING];

// ---------------------------------------------------------------------------------------------------- every recipe

/**
 * Farmer's Delight's own recipes (fdrecipes.ts) first; ours only for what it doesn't make (our extra crops and dishes)
 * or, on the cutting board and in the furnace, what it doesn't cut or cook. Ingredients with several choices are
 * written `a|b`; Kow's Delight reads them all the same way.
 */
const remainderOf = (id: string): string | null => {
  const r = ITEMS.find(i => i.id === id)?.food?.remainder;
  return r === 'BOWL' ? 'minecraft:bowl' : r === 'GLASS_BOTTLE' ? 'minecraft:glass_bottle' : null;
};
export const FD = fdRecipes({ items: new Set(ITEMS.map(i => i.id)), pieces: new Set(PIECES.map(p => p.key)), containerOf: remainderOf });
const fdMakes = new Set([...FD.crafts.map(c => c.result), ...FD.pot.map(r => r.result), ...FD.cooking.map(c => c.result), ...FD.smithing.map(s => s.result)]);
const choices = (i: string) => i.split('|');
const fdCuts = new Set(FD.cuts.flatMap(c => choices(c.input)));
const fdCooks = new Set(FD.cooking.flatMap(c => choices(c.input)));

export const CRAFTS: Craft[] = [...FD.crafts, ...OWN_CRAFTS.filter(c => !fdMakes.has(c.result))];
export const POT_RECIPES: (Omit<PotRecipe, 'container'> & { container: string | null })[] = [
  ...FD.pot,
  ...OWN_POT.filter(r => !fdMakes.has(r.result)).map(r => ({ ...r, container: r.container === 'bowl' ? 'minecraft:bowl' : r.container === 'bottle' ? 'minecraft:glass_bottle' : null })),
];
export const CUT_RECIPES: { input: string; tool: Tool; results: { id: string; count: number; chance: number }[] }[] = [
  ...FD.cuts,
  ...OWN_CUTS.filter(c => !fdCuts.has(c.input)).map(c => ({ input: c.input, tool: 'knife' as Tool, results: [{ id: c.result, count: c.makes, chance: 1 }] })),
];
export const COOKING: { input: string; result: string; how: string[] }[] = [
  ...FD.cooking,
  ...OWN_COOKING.filter(c => !fdCooks.has(c.input)).map(c => ({ ...c, how: ['furnace', 'smoker', 'campfire'] })),
];
export const SMITHING = [...FD.smithing, ...OWN_SMITHING.filter(s => !fdMakes.has(s.result))];
