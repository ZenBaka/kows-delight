// The meals, batch one: the cooking pot's soups, stews and rice dishes, its drinks
// and jars, and the basics (salt, butter, cheese, flour). The pictures share a bowl, a bottle and a jar, each filled
// with its dish's colours and topped with what's in it, so the set reads as one.
import type { Rgb } from './textures';
import type { Sprite, KitchenItem, PotRecipe } from './kitchen';

type Pal = Record<string, Rgb>;

function stamp(rows: string[], x: number, y: number, art: string[]): string[] {
  const out = rows.slice();
  art.forEach((line, dy) => {
    const r = out[y + dy];
    if (r === undefined) return;
    const row = r.split('');
    [...line].forEach((ch, dx) => { if (ch !== '.' && row[x + dx] !== undefined) row[x + dx] = ch; });
    out[y + dy] = row.join('');
  });
  return out;
}
const stamps = (rows: string[], list: [number, number, string[]][]) => list.reduce((r, [x, y, a]) => stamp(r, x, y, a), rows);

/** A dish's three tones: A its colour, B lit, C shaded. */
const tones = (a: Rgb, b: Rgb, c: Rgb): Pal => ({ A: a, B: b, C: c });

// ---------------------------------------------------------------------------------------------------- bowls

const WOOD_BOWL: Pal = { k: [74, 46, 26], m: [116, 74, 40], n: [150, 100, 56], N: [182, 128, 74] };
const BOWL_ROWS = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '..kkkkkkkkkkkk..',
  '.kNBAABAAAABANk.',
  '.kmAABAAAACAAmk.',
  '.kmmAAACAAACmmk.',
  '..kmnmmmmmmnmk..',
  '..kmnNnnnnNnmk..',
  '...kmnnnnnnmk...',
  '....kkmmmmkk....',
  '.....kkkkkk.....',
  '................',
];
/** A bowl of `soup` with `bits` (chunks, garnish) on top, which can heap above the rim. */
export const bowl = (soup: Pal, bits: Pal, toppings: [number, number, string[]][]): Sprite =>
  ({ palette: { ...WOOD_BOWL, ...soup, ...bits }, rows: stamps(BOWL_ROWS, toppings) });

export const BITS: Pal = {
  t: [232, 64, 48], T: [255, 128, 104], // tomato
  e: [96, 150, 58], E: [140, 192, 84], // green veg
  o: [236, 210, 150], // onion
  p: [226, 196, 120], // potato
  c: [240, 140, 40], // carrot
  y: [250, 214, 88], // corn
  b: [120, 62, 34], B: [160, 92, 54], // beef
  w: [244, 232, 206], // chicken, rice
  r: [250, 248, 240], // rice light
  f: [228, 156, 120], // fish
  q: [150, 92, 186], // eggplant
  h: [70, 44, 30], // mushroom dark
  H: [180, 60, 50], // red mushroom
  s: [130, 180, 60], // pea
  x: [250, 220, 140], // cheese
  g: [238, 222, 96], // egg yolk
  m: [176, 128, 82], // pasta (dark)
};

// ---------------------------------------------------------------------------------------------------- bottles and jars

const GLASS: Pal = { g: [158, 196, 212], w: [232, 244, 250], c: [140, 98, 60], C: [178, 134, 88] };
const BOTTLE_ROWS = [
  '................',
  '.......cc.......',
  '.......cC.......',
  '......gwwg......',
  '.......gg.......',
  '......gwAg......',
  '.....gwAAAg.....',
  '....gwBAAAAg....',
  '....gwAAAAAg....',
  '....gBAAAACg....',
  '....gAAAAACg....',
  '....gAAAACCg....',
  '.....gCCCCg.....',
  '......gggg......',
  '................',
  '................',
];
const bottle = (drink: Pal, extra: [number, number, string[]][] = [], more: Pal = {}): Sprite =>
  ({ palette: { ...GLASS, ...drink, ...more }, rows: stamps(BOTTLE_ROWS, extra) });

const JAR_ROWS = [
  '................',
  '................',
  '....LLLLLLLL....',
  '...LlLlLlLlLL...',
  '....kkkkkkkk....',
  '....gwAAAAAg....',
  '...gwBAAAAAAg...',
  '...gwAAAAAAAg...',
  '...gAAAAAAACg...',
  '...gAAAAAACCg...',
  '...gAAAAACCCg...',
  '...gAACCCCCCg...',
  '....gggggggg....',
  '................',
  '................',
  '................',
];
const CLOTH: Pal = { L: [214, 72, 64], l: [246, 236, 220], k: [196, 160, 80] };
const jar = (filling: Pal, extra: [number, number, string[]][] = [], lid: Pal = CLOTH): Sprite =>
  ({ palette: { ...GLASS, ...lid, ...filling }, rows: stamps(JAR_ROWS, extra) });

// ---------------------------------------------------------------------------------------------------- the basics

const saltSprite: Sprite = { palette: { o: [120, 112, 104], W: [255, 255, 255], w: [232, 230, 226], c: [196, 192, 186], b: [160, 120, 80], B: [196, 156, 108], d: [120, 86, 52] }, rows: [
  '................',
  '................',
  '......dbbd......',
  '.....dBBBbd.....',
  '......dbbd......',
  '.....dbBBbd.....',
  '....dbBBBBbd....',
  '...dbBWWwwBbd...',
  '...dBWWwwwcBd...',
  '...dBWwwwccbd...',
  '...dbBwwccBbd...',
  '....dbBBBBbd....',
  '.....dddddd.....',
  '................',
  '................',
  '................',
] };
const butterSprite: Sprite = { palette: { o: [150, 118, 40], Y: [255, 236, 140], y: [250, 214, 96], j: [222, 180, 64], P: [246, 244, 236], p: [214, 210, 200] }, rows: [
  '................',
  '................',
  '................',
  '................',
  '.......oooooo...',
  '.....ooYYYYYYo..',
  '....oYYYYYYYyo..',
  '...oYYYYYYYyjo..',
  '...oyyyyyyyyjo..',
  '...oyyyyyyyjjo..',
  '..PoyyyyyyyjoP..',
  '.PPpooooooooppP.',
  '..PPPPPPPPPPPP..',
  '................',
  '................',
  '................',
] };
const cheeseSprite: Sprite = { palette: { o: [150, 108, 20], Y: [255, 230, 120], y: [246, 202, 72], j: [210, 160, 40], h: [190, 140, 30] }, rows: [
  '................',
  '................',
  '................',
  '..........oo....',
  '........ooYYo...',
  '......ooYYYYo...',
  '....ooYYYYYYYo..',
  '..ooYYYYYYYYYYo.',
  '..oyyyyyyyyyyjo.',
  '..oyyhyyyyyhyjo.',
  '..oyhhyyyhyyyjo.',
  '..oyyyyyyhhyyjo.',
  '..oyyyhyyyyyjjo.',
  '..oooooooooooo..',
  '................',
  '................',
] };
const flourSprite: Sprite = { palette: { o: [120, 98, 68], S: [236, 222, 190], s: [212, 194, 156], d: [176, 154, 112], W: [255, 255, 255], w: [240, 238, 230], t: [150, 110, 60] }, rows: [
  '................',
  '......tttt......',
  '.....owWwwo.....',
  '......otto......',
  '.....oSSSso.....',
  '....oSSSSSso....',
  '...oSSSSSSSso...',
  '...oSSttSSSdo...',
  '...oSStSStSdo...',
  '...oSSttSStdo...',
  '...oSSSSSSddo...',
  '...osssssdddo...',
  '....ooooooooo...',
  '................',
  '................',
  '................',
] };

// ---------------------------------------------------------------------------------------------------- the dishes

const SOUP_TOMATO = tones([212, 60, 40], [240, 110, 80], [160, 36, 28]);
const SOUP_PEA = tones([128, 170, 60], [168, 204, 92], [96, 132, 44]);
const SOUP_CREAM = tones([240, 220, 150], [252, 240, 190], [214, 186, 110]);
const SOUP_GREEN_CREAM = tones([196, 210, 120], [222, 232, 160], [160, 178, 90]);
const SOUP_PUMPKIN = tones([236, 140, 40], [250, 180, 80], [196, 104, 24]);
const STEW_BROWN = tones([138, 76, 36], [176, 108, 56], [104, 54, 26]);
const BROTH = tones([226, 186, 110], [244, 214, 150], [196, 150, 80]);
const STEW_RED = tones([170, 50, 30], [210, 80, 50], [124, 34, 20]);
const STEW_RATATOUILLE = tones([196, 70, 44], [230, 110, 70], [150, 48, 30]);
const CURRY = tones([226, 160, 40], [246, 196, 80], [186, 122, 24]);
const RICE = tones([246, 240, 226], [255, 255, 250], [214, 206, 186]);
const RICE_FRIED = tones([228, 196, 120], [244, 222, 160], [196, 160, 86]);
const RICE_MUSHROOM = tones([200, 176, 140], [228, 210, 180], [164, 140, 104]);
const MAC = tones([248, 198, 60], [255, 228, 120], [214, 160, 36]);

export const MEAL_ITEMS: KitchenItem[] = [
  // the basics
  { id: 'salt', name: 'Salt', sprite: saltSprite },
  { id: 'butter', name: 'Butter', sprite: butterSprite },
  { id: 'cheese', name: 'Cheese', food: { nutrition: 3, saturation: 0.5 }, sprite: cheeseSprite },
  { id: 'flour', name: 'Flour', sprite: flourSprite },

  // soups and stews, in a bowl: Nourishment as their reward (the mod's medium and long)
  { id: 'tomato_soup', name: 'Tomato Soup', stack: 16, food: { nutrition: 10, saturation: 0.7, nourish: 120, remainder: 'BOWL' },
    sprite: bowl(SOUP_TOMATO, BITS, [[4, 7, ['E']], [10, 7, ['e']], [7, 8, ['T']]]) },
  { id: 'pea_soup', name: 'Pea Soup', stack: 16, food: { nutrition: 10, saturation: 0.7, nourish: 120, remainder: 'BOWL' },
    sprite: bowl(SOUP_PEA, BITS, [[4, 7, ['s']], [7, 8, ['s']], [11, 7, ['s']], [9, 9, ['p']]]) },
  { id: 'corn_chowder', name: 'Corn Chowder', stack: 16, food: { nutrition: 12, saturation: 0.8, nourish: 180, remainder: 'BOWL' },
    sprite: bowl(SOUP_CREAM, BITS, [[4, 7, ['yy']], [9, 8, ['y']], [11, 7, ['y']], [6, 9, ['p']], [8, 6, ['e']]]) },
  { id: 'broccoli_cheese_soup', name: 'Broccoli Cheese Soup', stack: 16, food: { nutrition: 12, saturation: 0.8, nourish: 180, remainder: 'BOWL' },
    sprite: bowl(SOUP_GREEN_CREAM, BITS, [[4, 6, ['E.', 'ee']], [10, 6, ['EE', 'e.']], [7, 8, ['x']]]) },
  { id: 'pumpkin_soup', name: 'Pumpkin Soup', stack: 16, food: { nutrition: 12, saturation: 0.8, nourish: 180, remainder: 'BOWL' },
    sprite: bowl(SOUP_PUMPKIN, BITS, [[6, 7, ['oo']], [9, 8, ['e']], [4, 8, ['w']]]) },
  { id: 'beef_stew', name: 'Beef Stew', stack: 16, food: { nutrition: 12, saturation: 0.8, nourish: 300, remainder: 'BOWL' },
    sprite: bowl(STEW_BROWN, BITS, [[3, 6, ['Bb']], [7, 5, ['.c', 'cc']], [10, 6, ['pp']], [6, 7, ['B']], [12, 7, ['o']]]) },
  { id: 'chicken_soup', name: 'Chicken Soup', stack: 16, food: { nutrition: 14, saturation: 0.75, nourish: 300, remainder: 'BOWL' },
    sprite: bowl(BROTH, BITS, [[3, 6, ['ww']], [7, 7, ['c']], [9, 6, ['E', 'e']], [11, 7, ['p']], [5, 8, ['w']]]) },
  { id: 'fish_stew', name: 'Fish Stew', stack: 16, food: { nutrition: 12, saturation: 0.8, nourish: 300, remainder: 'BOWL' },
    sprite: bowl(STEW_RED, BITS, [[3, 6, ['ff']], [8, 6, ['f.', 'ff']], [11, 7, ['o']], [6, 8, ['E']]]) },
  { id: 'chili_con_carne', name: 'Chili con Carne', stack: 16, food: { nutrition: 14, saturation: 0.8, nourish: 300, remainder: 'BOWL', effects: [['fire_resistance', 60, 0]] },
    sprite: bowl(STEW_RED, BITS, [[3, 7, ['b']], [5, 6, ['bB']], [9, 7, ['b']], [11, 6, ['B']], [7, 8, ['t']], [12, 8, ['E']]]) },
  { id: 'ratatouille', name: 'Ratatouille', stack: 16, food: { nutrition: 10, saturation: 0.6, nourish: 300, remainder: 'BOWL' },
    sprite: bowl(STEW_RATATOUILLE, BITS, [[3, 6, ['qq']], [6, 7, ['E']], [8, 6, ['yy']], [11, 6, ['q']], [10, 8, ['e']], [5, 8, ['T']]]) },
  { id: 'curry_rice', name: 'Curry with Rice', stack: 16, food: { nutrition: 14, saturation: 0.8, nourish: 300, remainder: 'BOWL', effects: [['fire_resistance', 30, 0]] },
    sprite: bowl(CURRY, BITS, [[2, 5, ['.rr', 'rwww', 'wwww']], [10, 7, ['w']], [12, 7, ['c']], [8, 8, ['E']]]) },
  { id: 'fried_rice', name: 'Fried Rice', stack: 16, food: { nutrition: 14, saturation: 0.75, nourish: 300, remainder: 'BOWL' },
    sprite: bowl(RICE_FRIED, BITS, [[4, 5, ['.rr.', 'rwwr']], [9, 6, ['g']], [6, 7, ['c']], [11, 7, ['E']], [8, 8, ['e']], [4, 8, ['c']]]) },
  { id: 'mushroom_rice', name: 'Mushroom Rice', stack: 16, food: { nutrition: 14, saturation: 0.75, nourish: 300, remainder: 'BOWL' },
    sprite: bowl(RICE_MUSHROOM, BITS, [[4, 5, ['.rr', 'rww']], [8, 6, ['hh', '.h']], [11, 7, ['H']], [6, 8, ['h']]]) },
  { id: 'stuffed_peppers', name: 'Stuffed Peppers', stack: 16, food: { nutrition: 14, saturation: 0.8, nourish: 300, remainder: 'BOWL' },
    sprite: bowl(STEW_RED, { ...BITS, R: [234, 70, 56], z: [196, 36, 30], G: [70, 128, 50] }, [[3, 4, ['.G.', 'RwR', 'Rbz', 'Rzz']], [9, 4, ['.G.', 'RwR', 'RBz', 'Rzz']]]) },
  { id: 'mac_and_cheese', name: 'Mac and Cheese', stack: 16, food: { nutrition: 12, saturation: 0.8, nourish: 180, remainder: 'BOWL' },
    sprite: bowl(MAC, BITS, [[4, 6, ['m.m']], [8, 6, ['.m']], [6, 7, ['m']], [10, 7, ['m.m']], [3, 8, ['m']]]) },

  // drinks, in a bottle
  { id: 'hot_cocoa', name: 'Hot Cocoa', stack: 16, food: { nutrition: 4, saturation: 0.3, nourish: 60, remainder: 'GLASS_BOTTLE', drink: true },
    sprite: bottle(tones([120, 70, 40], [160, 104, 66], [86, 48, 26])) },
  { id: 'apple_cider', name: 'Apple Cider', stack: 16, food: { nutrition: 4, saturation: 0.3, remainder: 'GLASS_BOTTLE', drink: true, effects: [['absorption', 60, 0]] },
    sprite: bottle(tones([214, 140, 52], [240, 178, 90], [176, 104, 30])) },
  { id: 'coffee', name: 'Coffee', stack: 16, food: { nutrition: 2, saturation: 0.2, remainder: 'GLASS_BOTTLE', drink: true, effects: [['speed', 120, 0], ['haste', 120, 0]] },
    sprite: bottle(tones([74, 42, 24], [108, 66, 40], [50, 28, 16]), [[6, 5, ['.ww', 'w.']]], { w: [222, 200, 170] }) },
  { id: 'tea', name: 'Tea', stack: 16, food: { nutrition: 2, saturation: 0.2, remainder: 'GLASS_BOTTLE', drink: true, effects: [['regeneration', 8, 0]] },
    sprite: bottle(tones([176, 150, 60], [210, 190, 100], [138, 114, 40]), [[7, 8, ['e', 'E']]], { e: [96, 150, 58], E: [140, 192, 84] }) },
  { id: 'grape_juice', name: 'Grape Juice', stack: 16, food: { nutrition: 4, saturation: 0.4, remainder: 'GLASS_BOTTLE', drink: true },
    sprite: bottle(tones([110, 40, 120], [150, 72, 160], [76, 24, 86])) },

  // jars: jams to eat and pickles; tomato sauce (Farmer's Delight's) in a bowl
  { id: 'strawberry_jam', name: 'Strawberry Jam', stack: 16, food: { nutrition: 4, saturation: 0.4, remainder: 'GLASS_BOTTLE' },
    sprite: jar(tones([206, 40, 60], [240, 90, 100], [150, 24, 40]), [[6, 7, ['y']], [9, 9, ['y']]], ) },
  { id: 'blueberry_jam', name: 'Blueberry Jam', stack: 16, food: { nutrition: 4, saturation: 0.4, remainder: 'GLASS_BOTTLE' },
    sprite: jar(tones([66, 60, 150], [100, 100, 196], [44, 36, 104]), [], { L: [70, 110, 200], l: [246, 236, 220], k: [196, 160, 80] }) },
  { id: 'grape_jam', name: 'Grape Jam', stack: 16, food: { nutrition: 4, saturation: 0.4, remainder: 'GLASS_BOTTLE' },
    sprite: jar(tones([112, 40, 120], [150, 72, 160], [76, 24, 86]), [], { L: [150, 92, 186], l: [246, 236, 220], k: [196, 160, 80] }) },
  { id: 'tomato_sauce', name: 'Tomato Sauce', stack: 16, food: { nutrition: 4, saturation: 0.4, remainder: 'BOWL' }, sprite: jar(tones([196, 30, 24], [232, 70, 50], [140, 18, 16]), [], { L: [240, 240, 240], l: [214, 50, 40], k: [200, 200, 200] }) },
  { id: 'pickles', name: 'Pickles', stack: 16, food: { nutrition: 3, saturation: 0.3, remainder: 'GLASS_BOTTLE' },
    sprite: jar(tones([196, 210, 140], [222, 232, 180], [160, 176, 100]), [[5, 6, ['p', 'P', 'P', 'p']], [8, 7, ['pP', 'PP', 'Pp']], [11, 6, ['p', 'P', 'P']]], { L: [90, 150, 70], l: [246, 236, 220], k: [196, 160, 80], p: [62, 108, 46], P: [96, 150, 62] }) },
];
// the yellow seeds on strawberry jam
(MEAL_ITEMS.find(i => i.id === 'strawberry_jam')!.sprite.palette as Pal).y = [250, 220, 120];

/** The pot's recipes for this batch (ingredients: our ids or `minecraft:<item>`; each fills one of six slots). */
export const MEAL_RECIPES: PotRecipe[] = [
  // the basics: a bucket in the pot gives its bucket back
  { result: 'salt', ingredients: ['minecraft:water_bucket'], seconds: 10, makes: 2 },
  { result: 'butter', ingredients: ['minecraft:milk_bucket'], seconds: 5, makes: 2 },
  { result: 'cheese', ingredients: ['minecraft:milk_bucket', 'salt'], seconds: 10, makes: 2 },

  { result: 'tomato_soup', ingredients: ['tomato', 'tomato', 'onion', 'salt'], container: 'bowl', seconds: 10 },
  { result: 'pea_soup', ingredients: ['peas', 'peas', 'onion', 'minecraft:potato'], container: 'bowl', seconds: 10 },
  { result: 'corn_chowder', ingredients: ['corn', 'corn', 'minecraft:potato', 'butter'], container: 'bowl', seconds: 10 },
  { result: 'broccoli_cheese_soup', ingredients: ['broccoli', 'cheese', 'butter', 'onion'], container: 'bowl', seconds: 10 },
  { result: 'pumpkin_soup', ingredients: ['minecraft:pumpkin', 'onion', 'butter', 'salt'], container: 'bowl', seconds: 10 },
  { result: 'beef_stew', ingredients: ['minecraft:beef', 'minecraft:carrot', 'minecraft:potato', 'onion'], container: 'bowl', seconds: 10 },
  { result: 'chicken_soup', ingredients: ['minecraft:chicken', 'minecraft:carrot', 'cabbage', 'minecraft:potato'], container: 'bowl', seconds: 10 },
  { result: 'fish_stew', ingredients: ['minecraft:cod', 'tomato', 'onion', 'salt'], container: 'bowl', seconds: 10 },
  { result: 'chili_con_carne', ingredients: ['minecraft:beef', 'tomato', 'chili_pepper', 'onion'], container: 'bowl', seconds: 10 },
  { result: 'ratatouille', ingredients: ['tomato', 'eggplant', 'bell_pepper', 'onion'], container: 'bowl', seconds: 10 },
  { result: 'curry_rice', ingredients: ['minecraft:chicken', 'rice', 'chili_pepper', 'onion'], container: 'bowl', seconds: 10 },
  { result: 'fried_rice', ingredients: ['rice', 'minecraft:egg', 'minecraft:carrot', 'onion'], container: 'bowl', seconds: 10 },
  { result: 'mushroom_rice', ingredients: ['rice', 'minecraft:brown_mushroom', 'minecraft:red_mushroom', 'minecraft:potato'], container: 'bowl', seconds: 10 },
  { result: 'stuffed_peppers', ingredients: ['bell_pepper', 'bell_pepper', 'rice', 'minecraft:beef', 'tomato'], container: 'bowl', seconds: 10 },
  { result: 'mac_and_cheese', ingredients: ['flour', 'cheese', 'butter', 'salt'], container: 'bowl', seconds: 10 },

  { result: 'hot_cocoa', ingredients: ['minecraft:milk_bucket', 'minecraft:sugar', 'minecraft:cocoa_beans'], container: 'bottle', seconds: 5 },
  { result: 'apple_cider', ingredients: ['minecraft:apple', 'minecraft:apple', 'minecraft:sugar'], container: 'bottle', seconds: 5 },
  { result: 'coffee', ingredients: ['coffee_beans', 'coffee_beans', 'minecraft:sugar'], container: 'bottle', seconds: 5 },
  { result: 'tea', ingredients: ['tea_leaves', 'tea_leaves'], container: 'bottle', seconds: 5 },
  { result: 'grape_juice', ingredients: ['grapes', 'grapes', 'grapes'], container: 'bottle', seconds: 5 },

  { result: 'strawberry_jam', ingredients: ['strawberry', 'strawberry', 'strawberry', 'minecraft:sugar'], container: 'bottle', seconds: 10 },
  { result: 'blueberry_jam', ingredients: ['blueberries', 'blueberries', 'blueberries', 'minecraft:sugar'], container: 'bottle', seconds: 10 },
  { result: 'grape_jam', ingredients: ['grapes', 'grapes', 'grapes', 'minecraft:sugar'], container: 'bottle', seconds: 10 },
  { result: 'tomato_sauce', ingredients: ['tomato', 'tomato'], container: 'bowl', seconds: 10 },
  { result: 'pickles', ingredients: ['cucumber', 'cucumber', 'salt'], container: 'bottle', seconds: 10 },
];

/** Things made at the crafting table from the game's own items (no kitchen items in them). */
export const MEAL_CRAFTS: { result: string; ingredients: string[]; makes?: number }[] = [
  { result: 'flour', ingredients: ['minecraft:wheat', 'minecraft:wheat'], makes: 2 },
];
