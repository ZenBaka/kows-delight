// The meals, batch two: sandwiches, burgers and wraps, plated meals, the pot's pasta
// dishes, dumplings and baking, made from the Cutting Board's cuts. Stacked foods (burgers, sandwiches) are built
// from layers by `stack`, so they share one shape; the rest share a plate, the soups' bowl and a few small shapes.
import type { Rgb } from './textures';
import type { Sprite, KitchenItem, PotRecipe, Craft } from './kitchen';
import { BITS, bowl } from './meals';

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
const blank = () => Array.from({ length: 16 }, () => '.'.repeat(16));

// ---------------------------------------------------------------------------------------------------- stacks

/**
 * One layer of a stacked food, top to bottom: its colours (lit, main, shaded), how many rows, how far in from each
 * side (the bread overhangs the filling), and its edge: flat, wavy (lettuce), drips (cheese) or a dome (a bun's top).
 */
interface Layer { light: Rgb; main: Rgb; dark: Rgb; rows: number; inset?: number; edge?: 'flat' | 'wavy' | 'drip' | 'dome' | 'round' }
const OUTLINE: Rgb = [58, 34, 18];

function stack(layers: Layer[], width = 13): Sprite {
  const grid = blank().map(r => r.split(''));
  const palette: Pal = { o: OUTLINE };
  const total = layers.reduce((n, l) => n + l.rows, 0);
  let y = Math.max(1, 15 - total);
  const left0 = Math.floor((16 - width) / 2);
  layers.forEach((layer, n) => {
    const [L, M, D] = [`${n}`, String.fromCharCode(65 + n), String.fromCharCode(97 + n)];
    palette[L] = layer.light; palette[M] = layer.main; palette[D] = layer.dark;
    const inset = layer.inset ?? 0;
    for (let r = 0; r < layer.rows; r++, y++) {
      let left = left0 + inset, right = left0 + width - 1 - inset;
      if (layer.edge === 'dome') { const shrink = Math.max(0, layer.rows - 1 - r) * (r === 0 ? 2 : 1); left += shrink; right -= shrink; }
      if (layer.edge === 'round' && (r === layer.rows - 1)) { left += 1; right -= 1; }
      for (let x = left; x <= right; x++) {
        let ch = r === 0 && layer.rows > 1 ? L : r === layer.rows - 1 && layer.rows > 1 ? D : M;
        if (x === left || x === right) ch = 'o';
        if (layer.edge === 'wavy' && r === layer.rows - 1 && (x - left) % 3 === 1) ch = '.';
        grid[y]![x] = ch;
      }
      if (layer.edge === 'drip' && r === layer.rows - 1) for (let x = left + 2; x < right; x += 4) if (y + 1 < 16) grid[y + 1]![x] = M;
      // outline the bottom of the whole stack
      if (n === layers.length - 1 && r === layer.rows - 1) for (let x = left; x <= right; x++) grid[y]![x] = x === left || x === right ? 'o' : D;
    }
  });
  // outline the top
  for (let x = 0; x < 16; x++) for (let r = 0; r < 16; r++) if (grid[r]![x] !== '.') { if (r > 0 && grid[r - 1]![x] === '.') grid[r - 1]![x] = 'o'; break; }
  return { palette, rows: grid.map(r => r.join('')) };
}

const BUN_TOP: Layer = { light: [236, 176, 92], main: [214, 138, 58], dark: [176, 104, 38], rows: 4, edge: 'dome' };
const BUN_BOTTOM: Layer = { light: [236, 196, 130], main: [214, 150, 74], dark: [170, 106, 44], rows: 2 };
const TOAST: Layer = { light: [240, 210, 150], main: [226, 184, 110], dark: [176, 118, 56], rows: 2 };
const PATTY: Layer = { light: [140, 86, 50], main: [110, 62, 32], dark: [78, 40, 20], rows: 2, inset: 1 };
const LETTUCE: Layer = { light: [170, 216, 100], main: [124, 184, 64], dark: [88, 146, 44], rows: 1, inset: 0, edge: 'wavy' };
const TOMATO: Layer = { light: [250, 120, 96], main: [222, 60, 44], dark: [170, 36, 28], rows: 1, inset: 1 };
const CHEESE: Layer = { light: [255, 232, 130], main: [250, 204, 70], dark: [214, 164, 40], rows: 1, inset: 0, edge: 'drip' };
const ONION: Layer = { light: [250, 240, 240], main: [226, 200, 220], dark: [190, 160, 186], rows: 1, inset: 2 };
const BACON: Layer = { light: [214, 136, 84], main: [176, 92, 52], dark: [134, 64, 34], rows: 1, inset: 0, edge: 'wavy' };
const CHICKEN: Layer = { light: [250, 214, 150], main: [222, 168, 92], dark: [180, 124, 60], rows: 2, inset: 1 };
const EGG: Layer = { light: [255, 255, 250], main: [246, 244, 236], dark: [214, 210, 196], rows: 1, inset: 1 };
const YOLK: Layer = { light: [255, 230, 120], main: [250, 196, 50], dark: [220, 160, 30], rows: 1, inset: 3 };
const MUTTON: Layer = { light: [190, 122, 76], main: [150, 84, 48], dark: [110, 58, 30], rows: 2, inset: 1 };

// ---------------------------------------------------------------------------------------------------- plates

// digits, so no food's colours can take the plate's
const PLATE_PAL: Pal = { '1': [246, 246, 242], '2': [220, 220, 214], '3': [180, 180, 172], '4': [120, 120, 114] };
const PLATE = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '..444444444444..',
  '.41111111111114.',
  '4122222222222214',
  '4311111111111334',
  '.43333333333334.',
  '..444444444444..',
  '................',
];
export const plate = (food: Pal, items: [number, number, string[]][]): Sprite => ({ palette: { ...PLATE_PAL, ...food }, rows: stamps(PLATE, items) });

export const FOOD: Pal = {
  ...BITS,
  s: [120, 70, 36], S: [160, 104, 58], // steak
  u: [180, 130, 70], U: [222, 176, 110], // baked potato
  E: [140, 192, 84], e: [88, 146, 56], // greens
  L: [214, 136, 84], l: [150, 80, 40], // bacon
  y: [250, 200, 60], Y: [255, 255, 248], // egg yolk and white
  r: [240, 140, 100], R: [210, 96, 66], // salmon
};

// ---------------------------------------------------------------------------------------------------- small shapes

const shaped = (rows: string[], palette: Pal): Sprite => ({ palette, rows });

const friedEgg = shaped([
  '................',
  '................',
  '................',
  '................',
  '.....oooo.......',
  '...ooWWWWoo.....',
  '..oWWWWWWWWoo...',
  '..oWWWyyWWWWWo..',
  '.oWWWyYyyWWWWo..',
  '.oWWWyyyyWWWWo..',
  '..oWWWyyWWWWo...',
  '..ooWWWWWWWo....',
  '....oooWWoo.....',
  '.......oo.......',
  '................',
  '................',
], { o: [190, 180, 160], W: [252, 250, 244], y: [250, 196, 50], Y: [255, 236, 150] });

const cob = (kernel: Pal): Sprite => shaped([
  '................',
  '................',
  '...........oo...',
  '..........oYYo..',
  '.........oYyYYo.',
  '........oYyYyYo.',
  '.......oYyYyYyo.',
  '......oYyYyYyo..',
  '.....oYyYyYyo...',
  '....oYyYyYyo....',
  '...oyYyYyYo.....',
  '..ohoyYyYo......',
  '.ohHooyyo.......',
  '.oHho.oo........',
  '..oo............',
  '................',
], { o: [110, 70, 20], h: [176, 140, 90], H: [130, 100, 60], ...kernel });

const cookie = (dots: Rgb): Sprite => shaped([
  '................',
  '................',
  '................',
  '................',
  '.....oooooo.....',
  '...ooBBAAAAoo...',
  '..oBAAdAAAdACo..',
  '..oAAAAAAAAACo..',
  '..oAdAAAdAAACo..',
  '..oAAAAAAAdCCo..',
  '...ooCCCCCCoo...',
  '.....oooooo.....',
  '................',
  '................',
  '................',
  '................',
], { o: [110, 70, 30], A: [214, 160, 90], B: [236, 196, 130], C: [176, 120, 60], d: dots });

const muffin = shaped([
  '................',
  '................',
  '................',
  '......oooo......',
  '....ooAbAAoo....',
  '...oAAAAbAAAo...',
  '..oAbAAAAAAbAo..',
  '..oAAAAbAAAAAo..',
  '...oooooooooo...',
  '...oPpPpPpPpo...',
  '...oPpPpPpPpo...',
  '....oPpPpPpo....',
  '....oPpPpPpo....',
  '.....oooooo.....',
  '................',
  '................',
], { o: [100, 60, 30], A: [222, 172, 100], b: [70, 70, 160], P: [240, 236, 226], p: [214, 206, 190] });

const cornbread = shaped([
  '................',
  '................',
  '................',
  '................',
  '................',
  '...oooooooooo...',
  '..oBBBBBBBBBBo..',
  '..oBAAAAAAAACo..',
  '..oAAAAAAAAACo..',
  '..oAAAAAAAACCo..',
  '..oCCCCCCCCCCo..',
  '...oooooooooo...',
  '................',
  '................',
  '................',
  '................',
], { o: [130, 90, 20], A: [246, 200, 80], B: [255, 228, 140], C: [214, 160, 40] });

const shortcake = shaped([
  '................',
  '................',
  '......Rr........',
  '.....oRro.......',
  '...ooWWWWoo.....',
  '..oWWWWWWWWWo...',
  '..oAAAAAAAAAo...',
  '..oWWRrWWRrWo...',
  '..oWWWWWWWWWo...',
  '..oAAAAAAAAAo...',
  '..oCCCCCCCCCo...',
  '...ooooooooo....',
  '................',
  '................',
  '................',
  '................',
], { o: [130, 90, 50], A: [236, 196, 120], C: [196, 150, 80], W: [252, 250, 244], R: [240, 70, 70], r: [190, 30, 40] });

const popcornBowl = bowl({ A: [255, 248, 220], B: [255, 255, 255], C: [240, 220, 160] }, { ...BITS, y: [250, 220, 120], w: [255, 255, 250] },
  [[3, 4, ['.ww.', 'wwyww']], [8, 3, ['.w.', 'wywww']], [5, 5, ['yww']]]);

const dumplings = shaped([
  '................',
  '................',
  '................',
  '................',
  '................',
  '...oo....oo.....',
  '..oWWo..oWWo....',
  '.oWAWAo.oWAWo...',
  '.oAWAWAooAWAWo..',
  '.oAAAAAAoAAAAo..',
  '..ooooooooooo...',
  '..kkkkkkkkkkkk..',
  '.kppppppppppppk.',
  '..kkkkkkkkkkkk..',
  '................',
  '................',
], { o: [176, 150, 110], W: [252, 248, 236], A: [236, 226, 200], k: [120, 120, 114], p: [246, 246, 242] });

const cabbageRolls = shaped([
  '................',
  '................',
  '................',
  '................',
  '................',
  '..ooooo.ooooo...',
  '.oBAeAAoBAeAAo..',
  '.oAeAAAoAeAAAo..',
  '.oAAeACoAAeACo..',
  '..ooooo.ooooo...',
  '..kkkkkkkkkkkk..',
  '.kppppppppppppk.',
  '..kkkkkkkkkkkk..',
  '................',
  '................',
  '................',
], { o: [52, 96, 36], A: [124, 180, 74], B: [170, 214, 110], C: [96, 150, 58], e: [206, 232, 160], k: [120, 120, 114], p: [246, 246, 242] });

const pineappleSlice = shaped([
  '................',
  '................',
  '................',
  '................',
  '.....oooooo.....',
  '...ooYYYYYYoo...',
  '..oYyYYYYYYyYo..',
  '..oYYYoooYYYYo..',
  '..oYYo...oYYYo..',
  '..oYYYoooYYyYo..',
  '..oyYYYYYYYYyo..',
  '...ooyyyyyyoo...',
  '.....oooooo.....',
  '................',
  '................',
  '................',
], { o: [150, 100, 20], Y: [252, 222, 100], y: [226, 176, 50] });

const cornmeal = shaped([
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '.......oo.......',
  '.....ooYYoo.....',
  '....oYYyYYyo....',
  '...oYyYYyYYyo...',
  '..oYYyYYYyYYyo..',
  '..oyyyyyyyyyyo..',
  '...oooooooooo...',
  '................',
  '................',
  '................',
], { o: [160, 120, 30], Y: [250, 214, 100], y: [222, 176, 60] });

const wrap = (filling: Pal): Sprite => shaped([
  '................',
  '................',
  '................',
  '..........oo....',
  '.........oeLo...',
  '........oTeMWo..',
  '.......oWWWWWo..',
  '......oWWWWWWo..',
  '.....oWWWWWWo...',
  '....oWWWWWWo....',
  '...oWWWWWWo.....',
  '...oWWWWWo......',
  '...ooWWWo.......',
  '.....ooo........',
  '................',
  '................',
], { o: [150, 110, 60], W: [240, 220, 170], ...filling });

const taco = shaped([
  '................',
  '................',
  '................',
  '................',
  '................',
  '.....eTeYeTe....',
  '...oeYMeMYeMo...',
  '..oWMMMMMMMMWo..',
  '..oWWWWWWWWWWo..',
  '.oWWWWWWWWWWWWo.',
  '.oWWWWWWWWWWWWo.',
  '..ooooooooooooo.',
  '................',
  '................',
  '................',
  '................',
], { o: [160, 110, 30], W: [244, 204, 100], M: [120, 66, 34], e: [124, 184, 64], T: [222, 60, 44], Y: [250, 204, 70] });

// ---------------------------------------------------------------------------------------------------- the dishes

const big = (n: number, s: number, nourish?: number) => ({ nutrition: n, saturation: s, nourish, remainder: 'BOWL' });

export const DISH_ITEMS: KitchenItem[] = [
  // in hand
  { id: 'fried_egg', name: 'Fried Egg', food: { nutrition: 4, saturation: 0.4 }, sprite: friedEgg },
  { id: 'egg_sandwich', name: 'Egg Sandwich', food: { nutrition: 8, saturation: 0.8 }, sprite: stack([TOAST, EGG, YOLK, EGG, TOAST]) },
  { id: 'hamburger', name: 'Hamburger', food: { nutrition: 11, saturation: 0.8 }, sprite: stack([BUN_TOP, LETTUCE, TOMATO, ONION, PATTY, BUN_BOTTOM]) },
  { id: 'cheeseburger', name: 'Cheeseburger', food: { nutrition: 12, saturation: 0.8 }, sprite: stack([BUN_TOP, LETTUCE, TOMATO, CHEESE, PATTY, BUN_BOTTOM]) },
  { id: 'chicken_sandwich', name: 'Chicken Sandwich', food: { nutrition: 10, saturation: 0.8 }, sprite: stack([TOAST, LETTUCE, CHICKEN, TOAST]) },
  { id: 'blt', name: 'BLT', food: { nutrition: 10, saturation: 0.8 }, sprite: stack([TOAST, LETTUCE, TOMATO, BACON, BACON, TOAST]) },
  { id: 'mutton_wrap', name: 'Mutton Wrap', food: { nutrition: 10, saturation: 0.8 }, sprite: wrap({ e: [124, 184, 64], L: [150, 84, 48], T: [226, 200, 220], M: [150, 84, 48] }) },
  { id: 'burrito', name: 'Burrito', food: { nutrition: 12, saturation: 0.8 }, sprite: wrap({ e: [250, 204, 70], L: [120, 66, 34], T: [222, 60, 44], M: [246, 240, 226] }) },
  { id: 'taco', name: 'Taco', food: { nutrition: 8, saturation: 0.7 }, sprite: taco },
  { id: 'corn_on_the_cob', name: 'Corn on the Cob', food: { nutrition: 5, saturation: 0.6 }, sprite: cob({ Y: [255, 214, 90], y: [226, 160, 40] }) },
  { id: 'pineapple_slice', name: 'Pineapple Slice', food: { nutrition: 2, saturation: 0.3 }, sprite: pineappleSlice },
  { id: 'cornmeal', name: 'Cornmeal', sprite: cornmeal },
  { id: 'cornbread', name: 'Cornbread', food: { nutrition: 5, saturation: 0.6 }, sprite: cornbread },
  { id: 'blueberry_muffin', name: 'Blueberry Muffin', food: { nutrition: 5, saturation: 0.4 }, sprite: muffin },
  { id: 'strawberry_shortcake', name: 'Strawberry Shortcake', food: { nutrition: 6, saturation: 0.6, effects: [['speed', 30, 0]] }, sprite: shortcake },
  { id: 'honey_cookie', name: 'Honey Cookie', food: { nutrition: 2, saturation: 0.1 }, sprite: cookie([240, 170, 40]) },
  { id: 'sweet_berry_cookie', name: 'Sweet Berry Cookie', food: { nutrition: 2, saturation: 0.1 }, sprite: cookie([200, 30, 50]) },

  // in a bowl: salads give a little regeneration, plates Nourishment
  { id: 'mixed_salad', name: 'Mixed Salad', stack: 16, food: { ...big(6, 0.6), effects: [['regeneration', 5, 0]] },
    sprite: bowl({ A: [124, 184, 64], B: [170, 216, 100], C: [88, 146, 44] }, FOOD, [[3, 5, ['.E', 'EEe']], [7, 5, ['t']], [9, 4, ['.E.', 'EeE']], [11, 6, ['t']], [5, 7, ['c']]]) },
  { id: 'fruit_salad', name: 'Fruit Salad', stack: 16, food: { ...big(6, 0.6), effects: [['regeneration', 5, 0]] },
    sprite: bowl({ A: [246, 222, 160], B: [255, 240, 200], C: [214, 186, 110] }, { ...FOOD, a: [214, 40, 40], b: [66, 92, 178], m: [240, 90, 90], y: [252, 222, 100] }, [[3, 6, ['aa']], [6, 5, ['b']], [8, 6, ['mm']], [11, 6, ['y']], [5, 7, ['y']], [10, 7, ['b']]]) },
  { id: 'coleslaw', name: 'Coleslaw', stack: 16, food: big(5, 0.5),
    sprite: bowl({ A: [226, 236, 200], B: [246, 250, 230], C: [196, 210, 160] }, FOOD, [[4, 6, ['E']], [7, 7, ['c']], [10, 6, ['E']], [12, 7, ['c']]]) },
  { id: 'steak_and_potatoes', name: 'Steak and Potatoes', stack: 16, food: big(12, 0.8, 180),
    sprite: plate(FOOD, [[2, 7, ['.SSSS.', 'SsssssS', 'sssssss']], [10, 7, ['UU', 'uuu']], [11, 9, ['E']]]) },
  { id: 'bacon_and_eggs', name: 'Bacon and Eggs', stack: 16, food: big(10, 0.6, 120),
    sprite: plate(FOOD, [[2, 8, ['LlLlL', 'lLlLl']], [8, 7, ['.YYY.', 'YYyYY', '.YYY.']]]) },
  { id: 'grilled_salmon', name: 'Grilled Salmon', stack: 16, food: big(14, 0.8, 180),
    sprite: plate(FOOD, [[2, 8, ['rrrrRR', 'RRRRRR']], [9, 7, ['.E', 'EeE']], [12, 8, ['o']]]) },
  { id: 'pasta_with_meatballs', name: 'Pasta with Meatballs', stack: 16, food: big(12, 0.8, 300),
    sprite: bowl({ A: [250, 214, 110], B: [255, 236, 160], C: [214, 176, 70] }, FOOD, [[4, 6, ['bb', 'bB']], [9, 6, ['bb', 'Bb']], [7, 7, ['t']], [12, 7, ['t']]]) },
  { id: 'pasta_with_mutton_chop', name: 'Pasta with Mutton Chop', stack: 16, food: big(12, 0.8, 300),
    sprite: bowl({ A: [250, 214, 110], B: [255, 236, 160], C: [214, 176, 70] }, { ...FOOD, w: [240, 236, 222] }, [[3, 5, ['.SS', 'SsSw']], [9, 7, ['t']], [11, 6, ['E']]]) },
  { id: 'vegetable_noodles', name: 'Vegetable Noodles', stack: 16, food: big(12, 0.8, 300),
    sprite: bowl({ A: [250, 214, 110], B: [255, 236, 160], C: [214, 176, 70] }, FOOD, [[4, 6, ['c']], [6, 6, ['E', 'e']], [9, 7, ['h']], [11, 6, ['c']]]) },
  { id: 'squid_ink_pasta', name: 'Squid Ink Pasta', stack: 16, food: big(12, 0.8, 300),
    sprite: bowl({ A: [40, 40, 52], B: [76, 76, 92], C: [20, 20, 28] }, FOOD, [[5, 6, ['ff']], [9, 7, ['t']], [11, 6, ['f']]]) },
  { id: 'popcorn', name: 'Popcorn', stack: 16, food: big(4, 0.4), sprite: popcornBowl },
  { id: 'dumplings', name: 'Dumplings', food: { nutrition: 8, saturation: 0.8 }, sprite: dumplings },
  { id: 'cabbage_rolls', name: 'Cabbage Rolls', food: { nutrition: 5, saturation: 0.5 }, sprite: cabbageRolls },
];

export const DISH_RECIPES: PotRecipe[] = [
  { result: 'pasta_with_meatballs', ingredients: ['raw_pasta', 'minced_beef', 'tomato', 'tomato'], container: 'bowl', seconds: 10 },
  { result: 'pasta_with_mutton_chop', ingredients: ['raw_pasta', 'mutton_chops', 'tomato', 'onion'], container: 'bowl', seconds: 10 },
  { result: 'vegetable_noodles', ingredients: ['raw_pasta', 'minecraft:carrot', 'broccoli', 'minecraft:brown_mushroom'], container: 'bowl', seconds: 10 },
  { result: 'squid_ink_pasta', ingredients: ['raw_pasta', 'minecraft:ink_sac', 'cod_slice', 'tomato'], container: 'bowl', seconds: 10 },
  { result: 'popcorn', ingredients: ['corn', 'butter', 'salt'], container: 'bowl', seconds: 5 },
  { result: 'dumplings', ingredients: ['wheat_dough', 'cabbage_leaf', 'minced_beef', 'onion'], seconds: 10, makes: 2 },
  { result: 'cabbage_rolls', ingredients: ['cabbage_leaf', 'cabbage_leaf', 'minced_beef', 'rice'], seconds: 10, makes: 2 },
];

export const DISH_CRAFTS: Craft[] = [
  { result: 'egg_sandwich', ingredients: ['minecraft:bread', 'fried_egg', 'fried_egg'] },
  { result: 'hamburger', ingredients: ['minecraft:bread', 'beef_patty', 'cabbage_leaf', 'tomato', 'onion'] },
  { result: 'cheeseburger', ingredients: ['minecraft:bread', 'beef_patty', 'cheese', 'lettuce', 'tomato'] },
  { result: 'chicken_sandwich', ingredients: ['minecraft:bread', 'cooked_chicken_cuts', 'cooked_chicken_cuts', 'lettuce'] },
  { result: 'blt', ingredients: ['minecraft:bread', 'cooked_bacon', 'lettuce', 'tomato'] },
  { result: 'mutton_wrap', ingredients: ['minecraft:bread', 'cooked_mutton_chops', 'cabbage_leaf', 'onion'] },
  { result: 'burrito', ingredients: ['flour', 'rice', 'beef_patty', 'chili_pepper', 'cheese'] },
  { result: 'taco', ingredients: ['cornmeal', 'beef_patty', 'lettuce', 'tomato', 'cheese'], makes: 2 },
  { result: 'cornbread', ingredients: ['cornmeal', 'cornmeal', 'minecraft:egg', 'minecraft:milk_bucket'], makes: 3 },
  { result: 'blueberry_muffin', ingredients: ['flour', 'blueberries', 'minecraft:egg', 'minecraft:sugar'], makes: 2 },
  { result: 'strawberry_shortcake', ingredients: ['flour', 'strawberry', 'strawberry', 'minecraft:milk_bucket', 'minecraft:sugar'] },
  { result: 'honey_cookie', ingredients: ['flour', 'minecraft:honey_bottle'], makes: 4 },
  { result: 'sweet_berry_cookie', ingredients: ['flour', 'minecraft:sweet_berries'], makes: 4 },
  { result: 'mixed_salad', ingredients: ['lettuce', 'tomato', 'cucumber', 'minecraft:bowl'] },
  { result: 'fruit_salad', ingredients: ['minecraft:apple', 'minecraft:melon_slice', 'strawberry', 'blueberries', 'pineapple_slice', 'minecraft:bowl'] },
  { result: 'coleslaw', ingredients: ['cabbage_leaf', 'cabbage_leaf', 'minecraft:carrot', 'minecraft:bowl'] },
  { result: 'steak_and_potatoes', ingredients: ['minecraft:cooked_beef', 'minecraft:baked_potato', 'onion', 'minecraft:bowl'] },
  { result: 'bacon_and_eggs', ingredients: ['cooked_bacon', 'cooked_bacon', 'fried_egg', 'fried_egg', 'minecraft:bowl'] },
  { result: 'grilled_salmon', ingredients: ['cooked_salmon_slice', 'cooked_salmon_slice', 'cabbage_leaf', 'onion', 'minecraft:bowl'] },
];

export const DISH_CUTS = [
  { input: 'pineapple', result: 'pineapple_slice', makes: 4 },
  { input: 'corn', result: 'cornmeal', makes: 2 },
];

export const DISH_COOKING = [
  { input: 'minecraft:egg', result: 'fried_egg' },
  { input: 'corn', result: 'corn_on_the_cob' },
];
