// The cutting board: knives, what the board cuts things into, and the
// cooked versions of those cuts (furnace, smoker and campfire), drawn a pixel at a time like the rest of the kitchen.
import type { Rgb } from './textures';
import type { Sprite, KitchenItem } from './kitchen';

type Pal = Record<string, Rgb>;

const tones = (a: Rgb, b: Rgb, c: Rgb, o: Rgb): Pal => ({ A: a, B: b, C: c, o });

// ---------------------------------------------------------------------------------------------------- shapes

// a little heap (minced beef, chicken cuts)
const HEAP = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '......oooo......',
  '....ooBBAAoo....',
  '...oBBAAWAACo...',
  '..oBAAWAAAAACo..',
  '..oAAAAACAWACo..',
  '.oBAWAAAAAAACCo.',
  '.oAAAACAAWACCCo.',
  '..ooCCCCCCCCoo..',
  '....oooooooo....',
  '................',
  '................',
];
// a strip with a wave (bacon)
const STRIP = [
  '................',
  '................',
  '................',
  '..........ooo...',
  '........ooBAAo..',
  '......ooBAWWAo..',
  '.....oBAWWAAo...',
  '....oAWWAACo....',
  '...oAAAACCo.....',
  '..oBWWACo.......',
  '.oBWWAACo.......',
  '.oAAACCo........',
  '.oCCCoo.........',
  '..ooo...........',
  '................',
  '................',
];
// a chop with its bone (mutton chops)
const CHOP = [
  '................',
  '................',
  '................',
  '.......oooo.....',
  '.....ooBAAAoo...',
  '....oBAAAWAAo...',
  '...oBAWWWAAACo..',
  '...oAAWAAAAACo..',
  '...oAAAAAACCo...',
  '....oAACCCCo....',
  '.....ooooWWo....',
  '.........oWWo...',
  '..........oWWo..',
  '...........ooo..',
  '................',
  '................',
];
// a fish fillet, skin along its back (cod and salmon slices)
const FILLET = [
  '................',
  '................',
  '................',
  '................',
  '..........ooo...',
  '.......oooSSSo..',
  '....oooSSBBAAo..',
  '..ooSSBBAAWAAo..',
  '.oSBBAAWAAAACo..',
  '.oBAAWAAAAACCo..',
  '.oAAAAAACCCCo...',
  '..oCCCCCCooo....',
  '...ooooooo......',
  '................',
  '................',
  '................',
];
// a round patty
const PATTY = [
  '................',
  '................',
  '................',
  '................',
  '.....oooooo.....',
  '...ooBBAAAAoo...',
  '..oBAAWAAAWACo..',
  '..oAWAAAAAAACo..',
  '..oAAAAWAAAACo..',
  '..oCAAAAAAACCo..',
  '...ooCCCCCCoo...',
  '.....oooooo.....',
  '................',
  '................',
  '................',
  '................',
];
// a wedge (pumpkin and cake slices)
const WEDGE = [
  '................',
  '................',
  '................',
  '................',
  '..oo............',
  '..oSoo..........',
  '..oSSSoo........',
  '..oBBSSSoo......',
  '..oAABBSSSoo....',
  '..oAAAABBBSSoo..',
  '..oAAAAAAABBBSo.',
  '..oCAAAAAAAAACo.',
  '..oCCCCCCCCCCCo.',
  '..ooooooooooooo.',
  '................',
  '................',
];
// a leaf (cabbage leaf)
const LEAF = [
  '................',
  '..........oooo..',
  '........ooBBBo..',
  '......ooBBAABo..',
  '.....oBBAAWAAo..',
  '....oBAAWAAAAo..',
  '...oBAAWAAAACo..',
  '...oBAWAAAACo...',
  '..oBAWAAAACCo...',
  '..oAWAAAACCo....',
  '..oAWAACCoo.....',
  '.oWAACCoo.......',
  '.oWoooo.........',
  'oWo.............',
  'oo..............',
  '................',
];
// a ball (dough)
const BALL = [
  '................',
  '................',
  '................',
  '................',
  '......oooo......',
  '....ooBBAAoo....',
  '...oBBWAAAACo...',
  '...oBWAAAAACo...',
  '..oAAAAAAAACCo..',
  '..oAAAAAAACCCo..',
  '..oCAAAAACCCCo..',
  '...oCCCCCCCCo...',
  '....oooooooo....',
  '................',
  '................',
  '................',
];
// a nest of strands (raw pasta)
const NEST = [
  '................',
  '................',
  '................',
  '................',
  '.....oooooo.....',
  '...ooBAoBAAoo...',
  '..oBAoBAAoBACo..',
  '..oAoBAAoBACoo..',
  '.oBAoAACoBAoACo.',
  '.oAoBACoBACoACo.',
  '..oAACoBACoACCo.',
  '..oCCoACCoCCo...',
  '...ooCCooCCoo...',
  '.....oooooo.....',
  '................',
  '................',
];
const shape = (rows: string[], pal: Pal, extra: Pal = {}): Sprite => ({ palette: { W: pal.B!, S: pal.C!, ...pal, ...extra }, rows });

// ---------------------------------------------------------------------------------------------------- knives

const KNIFE = [
  '................',
  '............oo..',
  '...........oBAo.',
  '..........oBAAo.',
  '.........oBAACo.',
  '........oBAACo..',
  '.......oBAACo...',
  '......oBAACo....',
  '.....oBAACo.....',
  '....ooACCo......',
  '...ohHoCo.......',
  '..ohHhoo........',
  '.ohHho..........',
  '.oHho...........',
  '..oo............',
  '................',
];
const HANDLE: Pal = { h: [150, 100, 56], H: [116, 74, 40] };
const knife = (blade: Pal): Sprite => ({ palette: { ...HANDLE, ...blade }, rows: KNIFE });

export const KNIVES: KitchenItem[] = [
  { id: 'flint_knife', name: 'Flint Knife', tool: { durability: 131, damage: 2.5 }, sprite: knife(tones([92, 92, 96], [140, 140, 146], [60, 60, 64], [32, 32, 36])) },
  { id: 'iron_knife', name: 'Iron Knife', tool: { durability: 250, damage: 3.5 }, sprite: knife(tones([200, 204, 210], [246, 248, 250], [140, 146, 154], [52, 56, 62])) },
  { id: 'golden_knife', name: 'Golden Knife', tool: { durability: 32, damage: 2.5 }, sprite: knife(tones([246, 208, 70], [255, 244, 150], [200, 150, 30], [96, 66, 10])) },
  { id: 'diamond_knife', name: 'Diamond Knife', tool: { durability: 1561, damage: 4.5 }, sprite: knife(tones([90, 220, 210], [180, 250, 244], [40, 160, 156], [16, 72, 70])) },
  { id: 'netherite_knife', name: 'Netherite Knife', tool: { durability: 2031, damage: 5.5 }, sprite: knife(tones([76, 66, 70], [118, 106, 110], [50, 42, 46], [22, 18, 20])) },
];

// ---------------------------------------------------------------------------------------------------- cuts and their cooked versions

const RAW_BEEF = tones([196, 52, 52], [228, 96, 90], [150, 32, 34], [86, 16, 18]);
const COOKED_BEEF = tones([132, 76, 40], [170, 106, 62], [96, 52, 26], [52, 26, 12]);
const RAW_PORK = tones([236, 150, 150], [250, 196, 190], [206, 110, 112], [120, 52, 56]);
const COOKED_PORK = tones([176, 92, 52], [214, 136, 84], [134, 64, 34], [70, 30, 14]);
const RAW_CHICKEN = tones([240, 196, 176], [252, 224, 210], [212, 156, 140], [130, 80, 70]);
const COOKED_CHICKEN = tones([214, 156, 80], [240, 196, 120], [176, 116, 50], [96, 58, 20]);
const RAW_MUTTON = tones([206, 70, 70], [236, 120, 112], [160, 44, 46], [90, 20, 22]);
const COOKED_MUTTON = tones([150, 84, 48], [190, 122, 76], [110, 58, 30], [58, 28, 12]);
const BONE: Pal = { W: [240, 236, 222] };
const RAW_COD = tones([236, 226, 210], [252, 246, 236], [206, 190, 170], [110, 96, 80]);
const COOKED_COD = tones([240, 214, 160], [252, 236, 196], [208, 176, 112], [116, 88, 40]);
const RAW_SALMON = tones([240, 120, 80], [252, 164, 126], [204, 86, 56], [120, 44, 26]);
const COOKED_SALMON = tones([226, 140, 92], [246, 182, 136], [186, 104, 62], [104, 54, 26]);
const COD_SKIN: Pal = { S: [130, 124, 110] };
const SALMON_SKIN: Pal = { S: [150, 60, 50] };

export const CUT_ITEMS: KitchenItem[] = [
  ...KNIVES,
  { id: 'minced_beef', name: 'Minced Beef', food: { nutrition: 2, saturation: 0.3 }, sprite: shape(HEAP, RAW_BEEF, { W: [246, 220, 210] }) },
  { id: 'beef_patty', name: 'Beef Patty', food: { nutrition: 4, saturation: 0.8 }, sprite: shape(PATTY, COOKED_BEEF, { W: [74, 40, 18] }) },
  { id: 'bacon', name: 'Bacon', food: { nutrition: 2, saturation: 0.3 }, sprite: shape(STRIP, RAW_PORK, { W: [252, 236, 228] }) },
  { id: 'cooked_bacon', name: 'Cooked Bacon', food: { nutrition: 4, saturation: 0.8 }, sprite: shape(STRIP, COOKED_PORK, { W: [236, 190, 140] }) },
  { id: 'chicken_cuts', name: 'Chicken Cuts', food: { nutrition: 1, saturation: 0.3 }, sprite: shape(HEAP, RAW_CHICKEN, { W: [255, 240, 232] }) },
  { id: 'cooked_chicken_cuts', name: 'Cooked Chicken Cuts', food: { nutrition: 3, saturation: 0.6 }, sprite: shape(HEAP, COOKED_CHICKEN, { W: [250, 222, 160] }) },
  { id: 'mutton_chops', name: 'Mutton Chops', food: { nutrition: 1, saturation: 0.3 }, sprite: shape(CHOP, RAW_MUTTON, BONE) },
  { id: 'cooked_mutton_chops', name: 'Cooked Mutton Chops', food: { nutrition: 3, saturation: 0.8 }, sprite: shape(CHOP, COOKED_MUTTON, BONE) },
  { id: 'cod_slice', name: 'Cod Slice', food: { nutrition: 1, saturation: 0.1 }, sprite: shape(FILLET, RAW_COD, COD_SKIN) },
  { id: 'cooked_cod_slice', name: 'Cooked Cod Slice', food: { nutrition: 3, saturation: 0.5 }, sprite: shape(FILLET, COOKED_COD, { S: [160, 120, 70] }) },
  { id: 'salmon_slice', name: 'Salmon Slice', food: { nutrition: 1, saturation: 0.1 }, sprite: shape(FILLET, RAW_SALMON, SALMON_SKIN) },
  { id: 'cooked_salmon_slice', name: 'Cooked Salmon Slice', food: { nutrition: 3, saturation: 0.8 }, sprite: shape(FILLET, COOKED_SALMON, { S: [130, 70, 50] }) },
  { id: 'cabbage_leaf', name: 'Cabbage Leaf', food: { nutrition: 1, saturation: 0.4 }, sprite: shape(LEAF, tones([136, 188, 84], [176, 214, 116], [96, 150, 58], [36, 72, 26]), { W: [210, 236, 170] }) },
  { id: 'pumpkin_slice', name: 'Pumpkin Slice', food: { nutrition: 3, saturation: 0.3 }, sprite: shape(WEDGE, tones([236, 140, 40], [250, 176, 76], [196, 104, 24], [110, 56, 10]), { S: [250, 210, 120] }) },
  { id: 'cake_slice', name: 'Cake Slice', food: { nutrition: 2, saturation: 0.1, effects: [['speed', 20, 0]] },
    sprite: shape(WEDGE, tones([236, 200, 140], [250, 228, 180], [200, 160, 100], [110, 80, 40]), { S: [252, 252, 250], B: [228, 54, 50] }) },
  { id: 'wheat_dough', name: 'Wheat Dough', sprite: shape(BALL, tones([236, 214, 170], [250, 236, 204], [206, 180, 130], [120, 98, 60])) },
  { id: 'raw_pasta', name: 'Raw Pasta', sprite: shape(NEST, tones([246, 214, 110], [255, 236, 160], [214, 176, 70], [120, 92, 30])) },
];

/** The cutting board: one of `input` (ours or `minecraft:<item>`) cut with a knife into `makes` of `result`. */
export interface CutRecipe { input: string; result: string; makes: number }
export const CUT_RECIPES: CutRecipe[] = [
  { input: 'minecraft:beef', result: 'minced_beef', makes: 2 },
  { input: 'minecraft:porkchop', result: 'bacon', makes: 2 },
  { input: 'minecraft:chicken', result: 'chicken_cuts', makes: 2 },
  { input: 'minecraft:mutton', result: 'mutton_chops', makes: 2 },
  { input: 'minecraft:cod', result: 'cod_slice', makes: 2 },
  { input: 'minecraft:salmon', result: 'salmon_slice', makes: 2 },
  { input: 'minecraft:cooked_porkchop', result: 'cooked_bacon', makes: 2 },
  { input: 'minecraft:cooked_chicken', result: 'cooked_chicken_cuts', makes: 2 },
  { input: 'minecraft:cooked_mutton', result: 'cooked_mutton_chops', makes: 2 },
  { input: 'minecraft:cooked_cod', result: 'cooked_cod_slice', makes: 2 },
  { input: 'minecraft:cooked_salmon', result: 'cooked_salmon_slice', makes: 2 },
  { input: 'cabbage', result: 'cabbage_leaf', makes: 2 },
  { input: 'minecraft:pumpkin', result: 'pumpkin_slice', makes: 4 },
  { input: 'minecraft:melon', result: 'minecraft:melon_slice', makes: 9 },
  { input: 'minecraft:cake', result: 'cake_slice', makes: 7 },
  { input: 'wheat_dough', result: 'raw_pasta', makes: 2 },
];

/** Cooked in a furnace (and twice as fast in a smoker, slowly on a campfire). */
export const COOKING: { input: string; result: string }[] = [
  { input: 'minced_beef', result: 'beef_patty' },
  { input: 'bacon', result: 'cooked_bacon' },
  { input: 'chicken_cuts', result: 'cooked_chicken_cuts' },
  { input: 'mutton_chops', result: 'cooked_mutton_chops' },
  { input: 'cod_slice', result: 'cooked_cod_slice' },
  { input: 'salmon_slice', result: 'cooked_salmon_slice' },
];
