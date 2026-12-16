// The custom blocks and furniture, the kitchen's from Farmer's Delight's own models
// (fd.ts).
//
// Two kinds:
// - block: a full block, a note block state with its own textures (Java's pack and Geyser's block mappings). Full
//   blocks only: Java treats a note block as solid, so anything smaller would leave holes in the blocks around it.
// - furniture: anything else. Java shows the piece as an item display (our model) over a barrier block for bumping
//   into; Bedrock shows it as our custom entity (the Geyser add-on), its piece and wood picked by properties.
//   Furniture faces any of 8 ways and needs no block states, so it comes in every wood.
//
// Boxes are in the block's 16ths (Java's model space: x and z 0-16, y up from the floor, up to 32 for tall pieces),
// built facing north (the side a player looks at when they place it facing them). A box's texture is "wood" (the
// piece's wood, the game's own planks) or one of textures.ts. Keys are stored in worlds and items: keep them stable.

import { fdBlockFaces, fdBoxes, fdCube, fdName } from './fd';
import { BUILDING_PIECES } from './building';

/** Farmer's Delight's cabinet woods, in its order. */
export const CABINET_WOODS = ['oak', 'spruce', 'birch', 'jungle', 'acacia', 'dark_oak', 'mangrove', 'cherry', 'bamboo', 'crimson', 'warped'];
function woodName(w: string): string { return w.split('_').map(x => x[0]!.toUpperCase() + x.slice(1)).join(' '); }

export type Face = 'north' | 'south' | 'east' | 'west' | 'up' | 'down';
/**
 * A box: one texture over Java's automatic UVs (`tex`), or, for models read from Farmer's Delight (fd.ts), its own
 * texture and UVs per face (`faces`: a face left out isn't drawn) and a rotation about one axis.
 */
export interface Box {
  from: [number, number, number]; to: [number, number, number]; tex: string;
  faces?: Partial<Record<Face, BoxFace>>;
  rotation?: { angle: number; axis: 'x' | 'y' | 'z'; origin: [number, number, number] };
}
export interface BoxFace { tex: string; uv: [number, number, number, number]; rotation?: number }

/** What making one costs at a workbench: planks of its wood, and other items by their Bukkit names. */
export interface Recipe { planks?: number; items?: Record<string, number>; makes?: number }

interface Common { key: string; name: string; recipe?: Recipe }
export interface BlockPiece extends Common { kind: 'block'; faces: BlockFaces }
/** A full block's textures: up, down and the sides, or each side of its own. */
export interface BlockFaces { up: string; down: string; side: string; north?: string; south?: string; east?: string; west?: string }
export interface FurniturePiece extends Common {
  kind: 'furniture';
  /** Its number in the Bedrock entity's piece property (stable: new pieces take new numbers). */
  index: number;
  /** false for a piece with no wood in it (one item, not one per wood) */
  woods?: false;
  /** Where a sitter sits, in 16ths above the floor; none for pieces you can't sit on. */
  seat?: number;
  boxes: Box[];
  /**
   * A look another piece switches to (a lit stove, an open cabinet, a basket on its side), never an item of its own:
   * not sold, given or shown in the catalog.
   */
  look?: true;
  /** Placed facing one of 4 ways rather than 8 (cabinets, the stove: they're boxes against a wall). */
  square?: true;
  /** Tipped forward this many degrees about its east-west axis (a basket opening sideways or down), on Bedrock. */
  tilt?: number;
  /** Stands on a string state you walk through, not a barrier (signs). */
  passable?: true;
  /** Its inventory picture is this flat Farmer's Delight item texture, not the model (signs). */
  icon?: string;
  /** The look it takes set against the side of a block (a wall sign); `hangs` pieces hang from a ceiling, not stand. */
  wall?: string;
  hangs?: true;
  /** A sign (its words shown in front) or a hanging sign: where the words go differs. */
  sign?: 'sign' | 'hanging';
  /** Always faces the same way (a fence: its looks are which neighbours it joins). */
  fixed?: true;
  /** A rope fence (joins its neighbours), a rope fence gate (opens into a string state). */
  fence?: true;
  gate?: true;
}
export type Piece = BlockPiece | FurniturePiece;

const box = (from: [number, number, number], to: [number, number, number], tex = 'wood'): Box => ({ from, to, tex });

// feasts (the kitchen's): set down whole, served a portion at a time
const pizzaBoxes: Box[] = [
  box([1, 0, 1], [15, 1, 15], 'pizza_crust'), box([1.5, 1, 1.5], [14.5, 1.5, 14.5], 'pizza_top'),
];
const cheeseWheelBoxes: Box[] = [
  box([2, 0, 2], [14, 6, 14], 'kow_print'), box([2.5, 6, 2.5], [13.5, 6.25, 13.5], 'cheese_cut'),
];

/** A Farmer's Delight full block's faces as ours. */
function fdBlock(model: string): BlockFaces {
  const f = fdBlockFaces(model);
  return { up: f.up, down: f.down, side: f.north, north: f.north, south: f.south, east: f.east, west: f.west };
}

/**
 * Pieces renamed for Farmer's Delight's names: the old key is still read from worlds and items (Kow's Delight swaps
 * them for the new), and the pack still answers to the old item models.
 */
export const PIECE_ALIASES: Record<string, string> = {
};

/** Farmer's Delight's pies, set down whole: a bite each right-click, or a slice cut off with a knife. */
export const PIES = ['apple_pie', 'sweet_berry_cheesecake', 'chocolate_pie'];

/**
 * The eaten-down looks: [look, FD model, piece number]. Feasts go stage1, stage2... as they're served, then their
 * leftovers (the bare tray) if they have any; pies go slice1 to slice3.
 */
export const EATEN_LOOKS: [string, string, number][] = [
  ...(['roast_chicken_block', 'honey_glazed_ham_block', 'shepherds_pie_block'] as const).flatMap((f, i) => [
    ...[1, 2, 3].map((n): [string, string, number] => [`${f}_stage${n}`, `${f}_stage${n}`, 41 + i * 4 + n - 1]),
    [`${f}_leftovers`, `${f}_leftovers`, 44 + i * 4] as [string, string, number],
  ]),
  ...[1, 2, 3].map((n): [string, string, number] => [`stuffed_pumpkin_block_stage${n}`, `stuffed_pumpkin_block_stage${n}`, 52 + n]),
  ...[1, 2, 3].map((n): [string, string, number] => [`gleaming_salad_block_stage${n}`, `gleaming_salad_block_stage${n}`, 56 + n]),
  ['gleaming_salad_block_leftovers', 'gleaming_salad_block_leftovers', 60],
  ...[1, 2, 3, 4, 5, 6, 7].map((n): [string, string, number] => [`rice_roll_medley_block_stage${n}`, `rice_roll_medley_block_stage${n}`, 61 + n]),
  ['rice_roll_medley_block_leftovers', 'rice_roll_medley_block_leftovers', 69],
  ...PIES.flatMap((pie, i) => [1, 2, 3].map((n): [string, string, number] => [`${pie}_slice${n}`, `${pie}_slice${n}`, 70 + i * 4 + n])),
];

export const PIECES: readonly Piece[] = [
  {
    // the kitchen's cooking pot (made at a crafting table, Farmer's Delight's recipe): put it over a campfire and right-click it
    key: 'cooking_pot', name: 'Cooking Pot', kind: 'furniture', index: 2, woods: false, boxes: fdBoxes('cooking_pot'),
  },
  {
    // the kitchen's cutting board (crafting table): right-click it, put something in and cut it with a knife from your inventory
    key: 'cutting_board', name: 'Cutting Board', kind: 'furniture', index: 3, woods: false, boxes: fdBoxes('cutting_board'),
  },
  // the kitchen's blocks (made at a crafting table, not the workbench), Farmer's Delight's
  { key: 'organic_compost', name: 'Organic Compost', kind: 'block', faces: fdBlock('organic_compost_stage0') },
  { key: 'rich_soil', name: 'Rich Soil', kind: 'block', faces: fdBlock('rich_soil') },
  { key: 'straw_bale', name: 'Straw Bale', kind: 'block', faces: fdBlock('straw_bale') },
  { key: 'carrot_crate', name: 'Carrot Crate', kind: 'block', faces: fdBlock('carrot_crate') },
  { key: 'potato_crate', name: 'Potato Crate', kind: 'block', faces: fdBlock('potato_crate') },
  { key: 'beetroot_crate', name: 'Beetroot Crate', kind: 'block', faces: fdBlock('beetroot_crate') },
  { key: 'cabbage_crate', name: 'Cabbage Crate', kind: 'block', faces: fdBlock('cabbage_crate') },
  { key: 'tomato_crate', name: 'Tomato Crate', kind: 'block', faces: fdBlock('tomato_crate') },
  { key: 'onion_crate', name: 'Onion Crate', kind: 'block', faces: fdBlock('onion_crate') },
  { key: 'rice_bag', name: 'Rice Bag', kind: 'block', faces: fdBlock('rice_bag') },
  // nine rice panicles, a bale to keep them in
  { key: 'rice_bale', name: 'Rice Bale', kind: 'block', faces: fdBlock('rice_bale') },
  // feasts: made at a crafting table (the kitchen's recipes), not the workbench; the numbers stay their own
  { key: 'roast_chicken_block', name: 'Roast Chicken', kind: 'furniture', index: 4, woods: false, boxes: fdBoxes('roast_chicken_block_stage0') },
  { key: 'honey_glazed_ham_block', name: 'Honey Glazed Ham', kind: 'furniture', index: 5, woods: false, boxes: fdBoxes('honey_glazed_ham_block_stage0') },
  { key: 'stuffed_pumpkin_block', name: 'Stuffed Pumpkin', kind: 'furniture', index: 6, woods: false, boxes: fdBoxes('stuffed_pumpkin_block_stage0') },
  { key: 'shepherds_pie_block', name: "Shepherd's Pie", kind: 'furniture', index: 7, woods: false, boxes: fdBoxes('shepherds_pie_block_stage0') },
  // ours (Kow's Delight's extras)
  { key: 'pizza', name: 'Pizza', kind: 'furniture', index: 8, woods: false, boxes: pizzaBoxes },
  { key: 'kow_cheese_wheel', name: 'Kow Cheese Wheel', kind: 'furniture', index: 9, woods: false, boxes: cheeseWheelBoxes },
  // the stove (lit, it heats what's on or over it and cooks six things on its top)
  { key: 'stove', name: 'Stove', kind: 'furniture', index: 10, woods: false, square: true, boxes: fdCube('stove') },
  { key: 'stove_on', name: 'Stove', kind: 'furniture', index: 11, woods: false, square: true, look: true, boxes: fdCube('stove_on') },
  // the skillet: set down over heat it cooks a stack, one at a time; held, it cooks what's in your other hand
  { key: 'skillet', name: 'Skillet', kind: 'furniture', index: 12, woods: false, boxes: fdBoxes('skillet') },
  // cabinets: a chest's worth of room, their doors open while someone's looking inside
  ...CABINET_WOODS.flatMap((w, i): FurniturePiece[] => [
    { key: `${w}_cabinet`, name: `${woodName(w)} Cabinet`, kind: 'furniture', index: 13 + i * 2, woods: false, square: true, boxes: fdCube(`${w}_cabinet`) },
    { key: `${w}_cabinet_open`, name: `${woodName(w)} Cabinet`, kind: 'furniture', index: 14 + i * 2, woods: false, square: true, look: true, boxes: fdCube(`${w}_cabinet_open`) },
  ]),
  // baskets: a chest's worth of room that picks up what falls into its opening, which faces any of six ways
  ...['wooden', 'bamboo'].flatMap((k, i): FurniturePiece[] => [
    { key: `${k}_basket`, name: `${k === 'wooden' ? 'Wooden' : 'Bamboo'} Basket`, kind: 'furniture', index: 35 + i * 3, woods: false, square: true, boxes: fdBoxes(`${k}_basket`) },
    { key: `${k}_basket_side`, name: 'Basket', kind: 'furniture', index: 36 + i * 3, woods: false, square: true, look: true, tilt: 90, boxes: fdBoxes(`${k}_basket`) },
    { key: `${k}_basket_down`, name: 'Basket', kind: 'furniture', index: 37 + i * 3, woods: false, square: true, look: true, tilt: 180, boxes: fdBoxes(`${k}_basket`) },
  ]),
  // the other feasts and the pies (FD's), and how every feast and pie looks as it's eaten down (FEASTS' looks)
  { key: 'gleaming_salad_block', name: 'Gleaming Salad', kind: 'furniture', index: 56, woods: false, boxes: fdBoxes('gleaming_salad_block_stage0') },
  { key: 'rice_roll_medley_block', name: 'Rice Roll Medley', kind: 'furniture', index: 61, woods: false, boxes: fdBoxes('rice_roll_medley_block_stage0') },
  ...PIES.map((pie, i): Piece => ({ key: pie, name: fdName(pie) ?? pie, kind: 'furniture', index: 70 + i * 4, woods: false, boxes: fdBoxes(pie) })),
  // the building blocks (building.ts)
  ...BUILDING_PIECES,
  ...EATEN_LOOKS.map(([key, model, index]): Piece => ({ key, name: 'Feast', kind: 'furniture', index, woods: false, look: true, boxes: fdBoxes(model) })),
];

export const blocks = (): BlockPiece[] => PIECES.filter((p): p is BlockPiece => p.kind === 'block');
export const furniture = (): FurniturePiece[] => PIECES.filter((p): p is FurniturePiece => p.kind === 'furniture');

/** Every texture a piece uses other than its wood. */
export function texturesOf(piece: Piece): string[] {
  if (piece.kind === 'block') return [...new Set(Object.values(piece.faces).filter((t): t is string => !!t))];
  return [...new Set(piece.boxes.flatMap(b => b.faces ? Object.values(b.faces).map(f => f.tex) : [b.tex]).filter(t => t !== 'wood'))];
}
