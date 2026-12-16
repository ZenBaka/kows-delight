// Kow's Delight's building blocks, all Farmer's Delight's own, with its art:
//
// - Tatami: a full block (a note block state, like our other blocks).
// - Canvas rug, safety net, half and full tatami mats: thin things you walk over or through, so string states (like
//   the crops) rather than furniture on a barrier. A full mat is two blocks, head and foot.
// - Rope fence (joined to its neighbours: one look for each of the 16 ways it can be) and rope fence gate (furniture
//   while shut; open, a string state you walk through).
// - Canvas signs in the canvas's own colour and the 16 dyes, each set on the floor or a wall, and hanging canvas signs
//   hung from a ceiling or off a wall. They're furniture on a string state of their own, so you walk through them, and
//   their words are a text display Kow's Delight puts in front.
//
// Keys are stored in worlds and items, and piece numbers in Bedrock's furniture property: keep both stable.
import type { Box, BoxFace, Face, FurniturePiece, Piece } from './pieces';
import { fdBlockFaces, fdBoxes, fdName, fdTexture } from './fd';
import type { KitchenItem } from './kitchen';
import { STAND_IN } from './plants';

// ---------------------------------------------------------------------------------------------------- canvas signs

/** The canvas's own colour (no dye) and the 16 dyes, in the game's order. */
export const SIGN_COLOURS = ['', 'white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'];
export type SignKind = 'standing' | 'wall' | 'ceiling' | 'wall_hanging';

/**
 * One box of the game's sign models (entity models: y points down, sizes in texture pixels, the texture laid out as the
 * game's box UVs) placed in our block: `pivot` is where the game's renderer puts the model's origin (in 16ths), `scale`
 * its size, and the model is turned half round so the sign's front faces north, the way pieces are built.
 */
function signBox(tex: string, size: [number, number], [u, v]: [number, number], origin: [number, number, number], dims: [number, number, number],
                 pivot: [number, number, number], scale: number, turn?: { at: [number, number, number]; angle: number }): Box {
  const [w, h, d] = dims;
  const at = turn?.at ?? [0, 0, 0];
  const point = (x: number, y: number, z: number): [number, number, number] =>
    [pivot[0] - scale * (at[0] + x), pivot[1] - scale * (at[1] + y), pivot[2] + scale * (at[2] + z)];
  const a = point(origin[0], origin[1], origin[2]), b = point(origin[0] + w, origin[1] + h, origin[2] + d);
  const from: [number, number, number] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])];
  const to: [number, number, number] = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])];
  // texture pixels to Java's 16ths of the whole texture
  const r = (u0: number, v0: number, u1: number, v1: number): BoxFace['uv'] => [u0 * 16 / size[0], v0 * 16 / size[1], u1 * 16 / size[0], v1 * 16 / size[1]];
  const faces: Partial<Record<Face, BoxFace>> = {
    north: { tex, uv: r(u + d, v + d, u + d + w, v + d + h) },
    south: { tex, uv: r(u + 2 * d + w, v + d, u + 2 * d + 2 * w, v + d + h) },
  };
  if (d > 0) {
    faces.west = { tex, uv: r(u, v + d, u + d, v + d + h) };
    faces.east = { tex, uv: r(u + d + w, v + d, u + 2 * d + w, v + d + h) };
    faces.up = { tex, uv: r(u + d, v, u + d + w, v + d) };
    faces.down = { tex, uv: r(u + d + w, v, u + d + 2 * w, v + d) };
  }
  const pivotAt = point(0, 0, 0);
  return { from, to, tex, faces, ...(turn ? { rotation: { origin: pivotAt, axis: 'y' as const, angle: -turn.angle } } : {}) };
}

/** A sign's boxes, after the game's sign and hanging sign models and where its renderers put them. */
export function signBoxes(tex: string, kind: SignKind): Box[] {
  const size: [number, number] = [64, 32];
  if (kind === 'standing' || kind === 'wall') {
    // the board 24x12x2 and the stick 2x14x2, at two thirds size; on a wall it sits low against the wall, no stick
    const pivot: [number, number, number] = kind === 'standing' ? [8, 8, 8] : [8, 3, 15];
    const boxes = [signBox(tex, size, [0, 0], [-12, -14, -1], [24, 12, 2], pivot, 2 / 3)];
    if (kind === 'standing') boxes.push(signBox(tex, size, [0, 14], [-1, -2, -1], [2, 14, 2], pivot, 2 / 3));
    return boxes;
  }
  // hanging: the board 14x10x2 under two chains; off a wall the chains hang straight from a bar along the top
  const pivot: [number, number, number] = [8, 10, 8];
  const boxes = [signBox(tex, size, [0, 12], [-7, 0, -1], [14, 10, 2], pivot, 1)];
  if (kind === 'wall_hanging') {
    boxes.push(signBox(tex, size, [0, 0], [-8, -6, -2], [16, 2, 4], pivot, 1));
    boxes.push(signBox(tex, size, [14, 6], [-6, -6, 0], [12, 6, 0], pivot, 1));
  } else {
    for (const side of [-5, 5]) for (const [uv, angle] of [[[0, 6], -45], [[6, 6], 45]] as [[number, number], number][]) {
      boxes.push(signBox(tex, size, uv, [-1.5, 0, 0], [3, 6, 0], pivot, 1, { at: [side, -6, 0], angle }));
    }
  }
  return boxes;
}

const signKey = (colour: string, hanging: boolean) => `${colour ? `${colour}_` : ''}${hanging ? 'hanging_' : ''}canvas_sign`;
const signTex = (colour: string, hanging: boolean) => fdTexture(`farmersdelight:entity/signs/${hanging ? 'hanging/' : ''}canvas${colour ? `_${colour}` : ''}`);

/** Each sign's piece and its wall look: 82 onwards, four numbers a colour. */
const SIGN_PIECES: Piece[] = SIGN_COLOURS.flatMap((colour, i) => [false, true].flatMap((hanging): Piece[] => {
  const key = signKey(colour, hanging), tex = signTex(colour, hanging), index = 82 + i * 4 + (hanging ? 2 : 0);
  const name = fdName(key) ?? key;
  return [
    { key, name, kind: 'furniture', index, woods: false, passable: true, icon: `farmersdelight:item/${key}`, wall: `${key}_wall`, hangs: hanging || undefined,
      sign: hanging ? 'hanging' : 'sign', boxes: signBoxes(tex, hanging ? 'ceiling' : 'standing') },
    { key: `${key}_wall`, name, kind: 'furniture', index: index + 1, woods: false, passable: true, square: true, look: true,
      sign: hanging ? 'hanging' : 'sign', boxes: signBoxes(tex, hanging ? 'wall_hanging' : 'wall') },
  ];
}));

// ---------------------------------------------------------------------------------------------------- rope fences

/** A box turned a quarter round clockwise seen from above (north to east), its faces with it. */
function quarterTurn(b: Box): Box {
  const turn = ([x, y, z]: [number, number, number]): [number, number, number] => [16 - z, y, x];
  const a = turn(b.from), c = turn(b.to);
  const next: Record<Face, Face> = { north: 'east', east: 'south', south: 'west', west: 'north', up: 'up', down: 'down' };
  const faces: Partial<Record<Face, BoxFace>> = {};
  for (const [f, face] of Object.entries(b.faces ?? {}) as [Face, BoxFace][]) {
    faces[next[f]] = f === 'up' || f === 'down' ? { ...face, rotation: ((face.rotation ?? 0) + 90) % 360 } : face;
  }
  return {
    from: [Math.min(a[0], c[0]), a[1], Math.min(a[2], c[2])], to: [Math.max(a[0], c[0]), c[1], Math.max(a[2], c[2])], tex: b.tex, faces,
    ...(b.rotation ? { rotation: { ...b.rotation, origin: turn(b.rotation.origin) } } : {}),
  };
}
const turned = (boxes: Box[], quarters: number): Box[] => boxes.map(b => { let out = b; for (let q = 0; q < quarters; q++) out = quarterTurn(out); return out; });

/** Which sides a fence joins (bits: north 1, east 2, south 4, west 8), as Farmer's Delight's own parts. */
export const FENCE_SIDES: [Face, number][] = [['north', 1], ['east', 2], ['south', 4], ['west', 8]];
function fenceBoxes(mask: number): Box[] {
  const boxes = fdBoxes('rope_fence_post');
  if (mask & 1) boxes.push(...fdBoxes('rope_fence_side'));
  if (mask & 2) boxes.push(...turned(fdBoxes('rope_fence_side'), 1));
  if (mask & 4) boxes.push(...fdBoxes('rope_fence_side_alt'));
  if (mask & 8) boxes.push(...turned(fdBoxes('rope_fence_side_alt'), 1));
  return boxes;
}

/** The rope fence (joined nowhere) and a look for each other way it joins: 150 to 165; the gate 166. */
const FENCE_PIECES: Piece[] = [
  { key: 'rope_fence', name: fdName('rope_fence') ?? 'Rope Fence', kind: 'furniture', index: 150, woods: false, fixed: true, fence: true, boxes: fenceBoxes(0) },
  ...Array.from({ length: 15 }, (_, m): Piece => ({ key: `rope_fence_${m + 1}`, name: 'Rope Fence', kind: 'furniture', index: 151 + m, woods: false, fixed: true, look: true, fence: true, boxes: fenceBoxes(m + 1) })),
  { key: 'rope_fence_gate', name: fdName('rope_fence_gate') ?? 'Rope Fence Gate', kind: 'furniture', index: 166, woods: false, square: true, gate: true, boxes: fdBoxes('rope_fence_gate') },
];

/** Every building piece. */
export const BUILDING_PIECES: Piece[] = [
  { key: 'tatami', name: fdName('tatami') ?? 'Tatami', kind: 'block', faces: (() => { const f = fdBlockFaces('tatami_half'); return { up: f.up, down: f.down, side: f.north }; })() },
  ...FENCE_PIECES,
  ...SIGN_PIECES,
];

// ---------------------------------------------------------------------------------------------------- string states

/**
 * The thin things, as string states drawn with a Farmer's Delight model turned `turn` degrees (as the game's block
 * states turn it), and the one state furniture you walk through stands on (drawn as nothing).
 */
export interface ModelState { key: string; model?: string; turn?: number; boxes: Box[] }
const modelState = (key: string, model: string, turn = 0): ModelState => ({ key, model, turn, boxes: fdBoxes(model) });
export const MODEL_STATES: ModelState[] = [
  modelState('canvas_rug', 'canvas_rug'),
  modelState('safety_net', 'safety_net'),
  // a half mat lies along one way or the other
  modelState('half_tatami_mat_z', 'tatami_mat_half'),
  modelState('half_tatami_mat_x', 'tatami_mat_half', 90),
  // a full mat's two halves, head and foot, lying north-south (head to the south) or east-west (head to the west)
  modelState('full_tatami_mat_head_z', 'tatami_mat_head'),
  modelState('full_tatami_mat_foot_z', 'tatami_mat_foot'),
  modelState('full_tatami_mat_head_x', 'tatami_mat_head', 90),
  modelState('full_tatami_mat_foot_x', 'tatami_mat_foot', 90),
  // an open gate, across a gap running north-south or east-west
  modelState('rope_fence_gate_open_z', 'rope_fence_gate_open'),
  modelState('rope_fence_gate_open_x', 'rope_fence_gate_open', 90),
  // what furniture you can walk through stands on (signs): nothing to see
  { key: 'passable', boxes: [] },
];

/** The items placed as string states (rugs, nets, mats); their pictures are Farmer's Delight's. */
export const BUILDING_ITEMS: KitchenItem[] = ['canvas_rug', 'safety_net', 'half_tatami_mat', 'full_tatami_mat']
  .map(id => ({ id, name: fdName(id) ?? id, sprite: STAND_IN }));
