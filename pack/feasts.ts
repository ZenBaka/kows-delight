// The feasts, after Farmer's Delight's: big dishes made at a crafting table
// and set down whole (furniture pieces, in pieces.ts), then served a portion at a time by right-clicking them, with a
// bowl for the plated ones. A feast with some eaten gives nothing back when it's picked up.
import type { KitchenItem, Craft } from './kitchen';
import { FOOD, plate } from './dishes';
import { BITS, bowl } from './meals';
import { PIES } from './pieces';

/**
 * A feast: its piece, how many servings it holds, what each is (or each in turn, the rice roll medley's) and whether
 * it needs a bowl. `looks` are how it looks with 1, 2... eaten (pieces' EATEN_LOOKS); `leftovers` is what's left once
 * it's all gone (the bare tray, cleared by right-clicking it, which gives the tray's bowl back). A `pie` is eaten a
 * bite at a time by right-clicking it, or cut with a knife into slices.
 */
export interface Feast { piece: string; servings: number; serving: string; servingsInTurn?: string[]; bowl: boolean; looks?: string[]; leftovers?: string; pie?: boolean }
const stages = (piece: string, n = 3) => Array.from({ length: n }, (_, i) => `${piece}_stage${i + 1}`);
export const FEASTS: Feast[] = [
  { piece: 'roast_chicken_block', servings: 4, serving: 'roast_chicken', bowl: true, looks: stages('roast_chicken_block'), leftovers: 'roast_chicken_block_leftovers' },
  { piece: 'honey_glazed_ham_block', servings: 4, serving: 'honey_glazed_ham', bowl: true, looks: stages('honey_glazed_ham_block'), leftovers: 'honey_glazed_ham_block_leftovers' },
  { piece: 'stuffed_pumpkin_block', servings: 4, serving: 'stuffed_pumpkin', bowl: true, looks: stages('stuffed_pumpkin_block') },
  { piece: 'shepherds_pie_block', servings: 4, serving: 'shepherds_pie', bowl: true, looks: stages('shepherds_pie_block'), leftovers: 'shepherds_pie_block_leftovers' },
  { piece: 'gleaming_salad_block', servings: 4, serving: 'gleaming_salad', bowl: true, looks: stages('gleaming_salad_block'), leftovers: 'gleaming_salad_block_leftovers' },
  // Farmer's Delight's medley: the serving given with n left is the nth here, so kelp slices first, cod rolls last
  { piece: 'rice_roll_medley_block', servings: 8, serving: 'cod_roll', bowl: false, looks: stages('rice_roll_medley_block', 7), leftovers: 'rice_roll_medley_block_leftovers',
    servingsInTurn: ['cod_roll', 'cod_roll', 'salmon_roll', 'salmon_roll', 'salmon_roll', 'kelp_roll_slice', 'kelp_roll_slice', 'kelp_roll_slice'] },
  ...PIES.map((pie): Feast => ({ piece: pie, servings: 4, serving: `${pie}_slice`, bowl: false, pie: true, looks: [1, 2, 3].map(n => `${pie}_slice${n}`) })),
  { piece: 'pizza', servings: 8, serving: 'pizza_slice', bowl: false },
  { piece: 'kow_cheese_wheel', servings: 8, serving: 'cheese', bowl: false },
];

const PIZZA_SLICE = {
  palette: { o: [150, 90, 30], C: [226, 168, 84], c: [190, 120, 50], Y: [250, 210, 110], y: [230, 180, 80], R: [196, 50, 40], g: [70, 130, 50] },
  rows: [
    '................',
    '................',
    '.oooooooooooo...',
    '.oCCCCCCCCCCCo..',
    '.ocYYYYYYYYYYo..',
    '..oYRYYyYYgYo...',
    '..oYRRYYYRYo....',
    '...oYYYYRRYo....',
    '...oYyYYYYo.....',
    '....oYYgYo......',
    '....oYRYYo......',
    '.....oYYo.......',
    '.....oYo........',
    '......o.........',
    '................',
    '................',
  ],
} as const;

const plated = { nutrition: 14, saturation: 0.75, nourish: 300, remainder: 'BOWL' };

export const FEAST_ITEMS: KitchenItem[] = [
  { id: 'roast_chicken', name: 'Plate of Roast Chicken', stack: 16, food: plated,
    sprite: plate({ ...FOOD, R: [196, 120, 52], r: [150, 82, 32], h: [226, 160, 84] }, [[3, 6, ['.RRR.', 'RrRRR', 'RRRrR']], [9, 7, ['pp', 'cc']], [12, 8, ['E']]]) },
  { id: 'honey_glazed_ham', name: 'Plate of Honey Glazed Ham', stack: 16, food: plated,
    sprite: plate({ ...FOOD, H: [196, 96, 60], h: [150, 62, 36], a: [200, 30, 50] }, [[3, 7, ['HHHH', 'HhHH']], [8, 8, ['rr']], [10, 7, ['a.a', '.a.']]]) },
  { id: 'stuffed_pumpkin', name: 'Bowl of Stuffed Pumpkin', stack: 16, food: plated,
    sprite: bowl({ A: [236, 140, 40], B: [250, 180, 80], C: [196, 104, 24] }, BITS, [[4, 6, ['rw']], [8, 6, ['h']], [10, 7, ['o']], [6, 8, ['p']]]) },
  { id: 'shepherds_pie', name: "Bowl of Shepherd's Pie", stack: 16, food: plated,
    sprite: bowl({ A: [244, 224, 170], B: [255, 240, 200], C: [204, 150, 70] }, BITS, [[4, 6, ['.C', 'CA']], [9, 6, ['C.', 'AC']], [7, 8, ['b']]]) },
  { id: 'pizza_slice', name: 'Pizza Slice', food: { nutrition: 5, saturation: 0.6 }, sprite: PIZZA_SLICE as never },
];

/** The feasts' recipes, at a crafting table (results are pieces). */
export const FEAST_CRAFTS: Craft[] = [
  { result: 'piece:roast_chicken_block', ingredients: ['minecraft:cooked_chicken', 'minecraft:bread', 'onion', 'onion', 'minecraft:carrot', 'minecraft:carrot', 'minecraft:baked_potato', 'minecraft:baked_potato', 'minecraft:bowl'] },
  { result: 'piece:honey_glazed_ham_block', ingredients: ['minecraft:cooked_porkchop', 'minecraft:cooked_porkchop', 'minecraft:honey_bottle', 'minecraft:sweet_berries', 'minecraft:sweet_berries', 'rice', 'minecraft:bowl'] },
  { result: 'piece:stuffed_pumpkin_block', ingredients: ['minecraft:pumpkin', 'rice', 'onion', 'minecraft:brown_mushroom', 'minecraft:potato', 'tomato'] },
  { result: 'piece:shepherds_pie_block', ingredients: ['cooked_mutton_chops', 'cooked_mutton_chops', 'minecraft:baked_potato', 'minecraft:baked_potato', 'onion', 'butter', 'minecraft:bowl'] },
  { result: 'piece:pizza', ingredients: ['wheat_dough', 'tomato', 'tomato', 'cheese', 'cheese', 'minecraft:brown_mushroom'] },
  { result: 'piece:kow_cheese_wheel', ingredients: ['cheese', 'cheese', 'cheese', 'cheese', 'cheese', 'cheese', 'cheese', 'cheese', 'minecraft:black_dye'] },
];

// ---------------------------------------------------------------------------------------------------- straw, soil, crates

const STRAW = {
  palette: { o: [150, 110, 40], A: [232, 200, 110], B: [250, 226, 150], C: [196, 156, 70], t: [150, 100, 52] },
  rows: [
    '................',
    '................',
    '..........o.....',
    '.....o...oBo..o.',
    '....oBo.oBAo.oBo',
    '....oAAooAAooAo.',
    '.....oAAoAAoAAo.',
    '......oAAAAAAo..',
    '......ottttto...',
    '......oAACAAo...',
    '.....oACAACAo...',
    '....oACAo.oCAo..',
    '...oCAo....oCAo.',
    '..oCo.......oCo.',
    '..oo.........oo.',
    '................',
  ],
} as const;

export const SOIL_ITEMS: KitchenItem[] = [
  { id: 'straw', name: 'Straw', sprite: STRAW as never },
  // woven from straw; baskets are made of it (Farmer's Delight's own picture: the sprite is only a stand-in)
  { id: 'canvas', name: 'Canvas', sprite: STRAW as never },
];

const CRATES: [string, string][] = [
  ['carrot', 'minecraft:carrot'], ['potato', 'minecraft:potato'], ['beetroot', 'minecraft:beetroot'],
  ['cabbage', 'cabbage'], ['tomato', 'tomato'], ['onion', 'onion'],
];

export const SOIL_CRAFTS: Craft[] = [
  { result: 'piece:organic_compost', ingredients: ['minecraft:dirt', 'minecraft:rotten_flesh', 'minecraft:rotten_flesh', 'straw', 'straw', 'straw', 'straw', 'minecraft:bone_meal', 'minecraft:bone_meal'] },
  { result: 'piece:straw_bale', ingredients: Array(9).fill('straw') },
  { result: 'straw', ingredients: ['piece:straw_bale'], makes: 9 },
  ...CRATES.flatMap(([k, item]): Craft[] => [
    { result: `piece:${k}_crate`, ingredients: Array(9).fill(item) },
    { result: item, ingredients: [`piece:${k}_crate`], makes: 9 },
  ]),
  { result: 'piece:rice_bag', ingredients: Array(9).fill('rice') },
  { result: 'rice', ingredients: ['piece:rice_bag'], makes: 9 },
];

export const SOIL_CUTS = [
  { input: 'minecraft:short_grass', result: 'straw', makes: 1 },
  { input: 'minecraft:tall_grass', result: 'straw', makes: 2 },
  { input: 'minecraft:wheat', result: 'straw', makes: 2 },
];
