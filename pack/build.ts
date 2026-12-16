// Builds the custom blocks and furniture from pieces.ts:
//   kowsdelight-java.zip        the Java resource pack (offered to players on joining)
//   kowsdelight-bedrock.mcpack  the Bedrock pack (Geyser's packs folder)
//   geyser/kowsdelight-blocks.json, geyser/kowsdelight-items.json   Geyser's custom mappings
//   pieces.json              what the plugin reads: pieces, their note block states, woods and recipes
//   preview.png              (with --preview) the pieces drawn, for checking the art
//
//   bun pack/build.ts [--out dir] [--pack-format N] [--instruments file] [--preview] [--allocate]
//
// Block pieces each own one note block state, kept in states.json so they never move: --allocate gives new block
// pieces a state and rewrites states.json (commit it); without it a block piece with no state is an error, so the
// server can never give out states of its own. `--instruments` is the server's own list of note block instruments
// (the plugin writes it to its folder, instruments.txt), so Java's note block file covers every state there is.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { PIECES, PIECE_ALIASES, blocks, furniture, texturesOf, type Box, type Face, type FurniturePiece } from './pieces';
import { FD_LICENSE, FD_TEXTURES, fdAnimation, fdFullPixels, fdItemTexture, fdName, fdPng, fdTexture } from './fd';
import { WOODS } from './woods';
import { paint, pixels, planks, png, textureKeys, texturePixels } from './textures';
import { bedrockCubes, javaElements, renderBoxes, type Slot } from './models';
import { zip } from './zip';
import { COOKING, CRAFTS, CUT_RECIPES, FD, FEASTS, ITEM_ALIASES, SMITHING, CROPS, CROP_BLOCKS, ITEMS as KITCHEN_ITEMS, POT_RECIPES, spritePixels, type KitchenItem } from './kitchen';
import { TRIPWIRE_STATES, cropStates, stageKey, stringLook } from './crops';
import { COLONIES, KNIFE_DROPS, WILD_PLANTS, type Look } from './plants';
import { MODEL_STATES } from './building';

const HERE = import.meta.dir;
const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const OUT = opt('--out') ?? join(HERE, 'dist');
const PACK_FORMAT = Number(opt('--pack-format') ?? 75);

// ---------------------------------------------------------------------------------------------------- note block states

/** The game's note block instruments (1.21); the server's own list replaces it when given. */
const DEFAULT_INSTRUMENTS = ['harp', 'basedrum', 'snare', 'hat', 'bass', 'flute', 'bell', 'guitar', 'chime', 'xylophone', 'iron_xylophone',
  'cow_bell', 'didgeridoo', 'bit', 'banjo', 'pling', 'zombie', 'skeleton', 'creeper', 'dragon', 'wither_skeleton', 'piglin', 'custom_head'];
/**
 * The states pieces may take: powered ones of instruments that come from the block underneath (not mob heads, not
 * harp). Real note blocks stay at harp, note 0, unpowered (the plugin keeps them there and plays them itself), and a
 * note block is only powered while its redstone is on, so these are as good as free.
 */
const POOL_INSTRUMENTS = ['basedrum', 'snare', 'hat', 'bass', 'flute', 'bell', 'guitar', 'chime', 'xylophone', 'iron_xylophone', 'cow_bell', 'didgeridoo', 'bit', 'banjo', 'pling'];
export const stateKey = (instrument: string, note: number, powered: boolean) => `instrument=${instrument},note=${note},powered=${powered}`;

const instrumentsFile = opt('--instruments');
const INSTRUMENTS = instrumentsFile && existsSync(instrumentsFile)
  ? readFileSync(instrumentsFile, 'utf8').split(/\s+/).filter(Boolean)
  : DEFAULT_INSTRUMENTS;

const STATES_FILE = join(HERE, 'states.json');
const states: Record<string, string> = existsSync(STATES_FILE) ? JSON.parse(readFileSync(STATES_FILE, 'utf8')) : {};
{
  const taken = new Set(Object.values(states));
  const free = POOL_INSTRUMENTS.flatMap(i => Array.from({ length: 25 }, (_, n) => stateKey(i, n, true))).filter(s => !taken.has(s));
  let changed = false;
  for (const piece of blocks()) {
    if (states[piece.key]) continue;
    if (!args.includes('--allocate')) throw new Error(`${piece.key} has no note block state: run with --allocate and commit states.json`);
    const next = free.shift();
    if (!next) throw new Error('No note block states left');
    states[piece.key] = next;
    changed = true;
  }
  if (changed) writeFileSync(STATES_FILE, JSON.stringify(states, null, 2) + '\n');
  if (new Set(Object.values(states)).size !== Object.values(states).length) throw new Error('Two pieces share a note block state');
}

const cropState = cropStates(args.includes('--allocate'));

// ---------------------------------------------------------------------------------------------------- shared

/** A crop stage's texture name, and how tall its plant is (for Bedrock's outline). */
const cropTex = (crop: string, stage: number) => cropTexName(crop, stage);
const cropHeight = (rows: number) => Math.max(2, Math.min(16, rows));
/** The game's saturation for a food: nutrition x the mod's modifier x 2. */
const saturationOf = (food: NonNullable<KitchenItem['food']>) => Math.round(food.nutrition * food.saturation * 2 * 10) / 10;

const itemId = (key: string, wood?: string) => (wood ? `${key}_${wood}` : key);
const itemName = (name: string, woodName?: string) => (woodName ? `${woodName} ${name}` : name);
/** Every item a player can hold: one per block piece, one per furniture piece and wood. */
const ITEMS = [
  ...blocks().map(p => ({ id: itemId(p.key), name: p.name, piece: p, wood: undefined as (typeof WOODS)[number] | undefined })),
  ...furniture().flatMap(p => p.woods === false
    ? [{ id: itemId(p.key), name: p.name, piece: p, wood: WOODS[0] as (typeof WOODS)[number] | undefined }]
    : WOODS.map(w => ({ id: itemId(p.key, w.key), name: itemName(p.name, w.name), piece: p, wood: w as (typeof WOODS)[number] | undefined }))),
];

// ---------------------------------------------------------------------------------------------------- Farmer's Delight's art

/** Each kitchen item's picture: Farmer's Delight's own where it has one, else ours. */
const itemArt = new Map(KITCHEN_ITEMS.map(k => [k.id, fdItemTexture(k.id)]));
const itemPng = (k: KitchenItem): Uint8Array => { const fd = itemArt.get(k.id); return fd ? fdPng(fd) : png(spritePixels(k.sprite), 16, 16); };
/** Names are Farmer's Delight's where it has the thing. */
const kitchenName = (k: KitchenItem) => fdName(k.id) ?? k.name;

/** Crop stages drawn with Farmer's Delight's crop textures (picked to match our stages); the rest are ours. */
const FD_CROP_ART: Record<string, string[]> = {
  cabbage: ['cabbages_stage1', 'cabbages_stage3', 'cabbages_stage5', 'cabbages_stage7'],
  onion: ['onions_stage0', 'onions_stage1', 'onions_stage2', 'onions_stage3'],
  tomato: ['budding_tomatoes_stage1', 'budding_tomatoes_stage3', 'tomatoes_stage1', 'tomatoes_stage3'],
  tomato_top: ['tomatoes_on_rope_stage0', 'tomatoes_on_rope_stage3'],
  rice: ['rice_stage0', 'rice_stage1', 'rice_stage2', 'rice_stage3'],
  rice_top: ['rice_panicles_stage1', 'rice_panicles_stage3'],
  // rope, wild crops, mushroom colonies (plants.ts)
  ...Object.fromEntries(CROP_BLOCKS.filter(b => b.fd).map(b => [b.key, b.fd!])),
};
const cropArt = new Map<string, string>();
for (const [crop, list] of Object.entries(FD_CROP_ART)) list.forEach((t, n) => cropArt.set(cropTexName(crop, n), fdTexture(`farmersdelight:block/${t}`)));
function cropTexName(crop: string, stage: number) { return `crop_${crop}_${stage}`; }
const cropPng = (crop: string, n: number, sprite: Parameters<typeof spritePixels>[0]): Uint8Array => {
  const fd = cropArt.get(cropTexName(crop, n));
  return fd ? fdPng(fd) : png(spritePixels(sprite), 16, 16);
};

/**
 * Old item IDs still drawn (renamed pieces and kitchen items): an item a player still holds under its old name shows
 * the new one's model until Kow's Delight swaps it. Old names that are now another item's are left to that item.
 */
const LEGACY_MODELS: [string, string, string][] = [];
{
  const taken = new Set([...ITEMS.map(i => i.id), ...KITCHEN_ITEMS.map(k => k.id)]);
  const add = (old: string, model: string, icon: string) => { if (!taken.has(old)) { taken.add(old); LEGACY_MODELS.push([old, model, icon]); } };
  for (const [old, now] of Object.entries(ITEM_ALIASES)) add(old, `kowsdelight:item/${now}`, now);
  for (const [old, now] of Object.entries(PIECE_ALIASES)) {
    const p = PIECES.find(x => x.key === now)!;
    add(old, p.kind === 'block' ? `kowsdelight:block/${now}` : `kowsdelight:item/${now}`, now);
  }
  for (const w of WOODS) add(`cutting_board_${w.key}`, 'kowsdelight:item/cutting_board', 'cutting_board');
}

// (a texture is only in the packs if it's asked for before this list is made: these are named further down, the rope a
// crop climbs and the signs' flat pictures, and were once missing in game)
for (const t of ['tomatoes_coiled_rope', 'rope_top']) fdTexture(`farmersdelight:block/${t}`);
for (const p of furniture()) if (p.icon) fdTexture(p.icon);
const OWN_TEXTURES = textureKeys();
{
  const clash = KITCHEN_ITEMS.find(k => ITEMS.some(i => i.id === k.id));
  if (clash) throw new Error(`${clash.id} is both a piece and a kitchen item`);
}
const plankPixels = new Map(WOODS.map((w, i) => [w.key, pixels(planks(w.colour), 100 + i)]));

/** A piece drawn as a picture (16x16 RGBA textures in, `size` square out). */
function picture(id: (typeof ITEMS)[number], size: number): Uint8ClampedArray {
  const piece = id.piece;
  if (piece.kind === 'block') {
    const texOf = (f: Face) => piece.faces[f] ?? piece.faces.side;
    return renderBoxes([{ from: [0, 0, 0], to: [16, 16, 16], tex: 'cube' }], (_t, f) => texturePixels(texOf(f)), size);
  }
  return renderBoxes(piece.boxes, t => (t === 'wood' ? plankPixels.get(id.wood!.key)! : texturePixels(t)), size);
}

// ---------------------------------------------------------------------------------------------------- Java

function javaPack(): Map<string, Uint8Array | string> {
  const files = new Map<string, Uint8Array | string>();
  const json = (path: string, value: unknown) => files.set(path, JSON.stringify(value, null, 1));
  json('pack.mcmeta', { pack: { description: "Kow's Delight, a Farmer's Delight port", pack_format: PACK_FORMAT, min_format: PACK_FORMAT, max_format: 999 } });
  for (const key of OWN_TEXTURES) {
    files.set(`assets/kowsdelight/textures/block/${key}.png`, paint(key));
    const animation = fdAnimation(key);
    if (animation) files.set(`assets/kowsdelight/textures/block/${key}.png.mcmeta`, animation);
  }
  files.set('LICENSE-FarmersDelight.txt', FD_LICENSE);

  // every note block state: ours get their piece, the rest the game's own note block
  const ours = new Map(blocks().map(p => [states[p.key]!, p.key]));
  const variants: Record<string, { model: string }> = {};
  for (const instrument of INSTRUMENTS) for (let note = 0; note < 25; note++) for (const powered of [false, true]) {
    const key = stateKey(instrument, note, powered);
    const piece = ours.get(key);
    variants[key] = { model: piece ? `kowsdelight:block/${piece}` : 'minecraft:block/note_block' };
  }
  json('assets/minecraft/blockstates/note_block.json', { variants });

  for (const p of blocks()) {
    const t = (k: string) => `kowsdelight:block/${k}`;
    json(`assets/kowsdelight/models/block/${p.key}.json`, {
      parent: 'minecraft:block/cube',
      textures: { particle: t(p.faces.side), up: t(p.faces.up), down: t(p.faces.down), north: t(p.faces.north ?? p.faces.side), south: t(p.faces.south ?? p.faces.side), east: t(p.faces.east ?? p.faces.side), west: t(p.faces.west ?? p.faces.side) },
    });
  }
  for (const p of furniture()) for (const w of p.woods === false ? [undefined] : WOODS) {
    const own = texturesOf(p);
    const textures: Record<string, string> = w ? { particle: w.java, wood: w.java } : { particle: `kowsdelight:block/${own[0]}` };
    for (const k of own) textures[k] = `kowsdelight:block/${k}`;
    json(`assets/kowsdelight/models/item/${itemId(p.key, w?.key)}.json`, { parent: 'minecraft:block/block', textures, elements: javaElements(p.boxes) });
  }
  for (const item of ITEMS) {
    const model = item.piece.kind === 'block' ? `kowsdelight:block/${item.piece.key}` : `kowsdelight:item/${item.id}`;
    const icon = item.piece.kind === 'furniture' ? item.piece.icon : undefined;
    if (!icon) { json(`assets/kowsdelight/items/${item.id}.json`, { model: { type: 'minecraft:model', model } }); continue; }
    // a piece with a flat picture of its own (a sign): that in hand and in the inventory, the model where it's placed
    const flat = fdTexture(icon);
    json(`assets/kowsdelight/models/item/${item.id}_icon.json`, { parent: 'minecraft:item/generated', textures: { layer0: `kowsdelight:block/${flat}` } });
    json(`assets/kowsdelight/items/${item.id}.json`, { model: { type: 'minecraft:select', property: 'minecraft:display_context',
      cases: [{ when: ['none', 'fixed'], model: { type: 'minecraft:model', model } }], fallback: { type: 'minecraft:model', model: `kowsdelight:item/${item.id}_icon` } } });
  }

  // crops: every string state, ours to a crop stage (the game's crop shape), the rest to the game's own string
  const stageOf = new Map(Object.entries(cropState).map(([k, st]) => [st, k]));
  for (const crop of CROP_BLOCKS) crop.stages.forEach((sprite, n) => {
    files.set(`assets/kowsdelight/textures/block/crop/${cropTex(crop.key, n)}.png`, cropPng(crop.key, n, sprite));
    const tex = `kowsdelight:block/crop/${cropTex(crop.key, n)}`;
    json(`assets/kowsdelight/models/block/crop/${cropTex(crop.key, n)}.json`, crop.look === 'model' ? javaBoxModel(crop.boxes ?? []) : javaPlantModel(crop.look ?? 'crop', tex, crop.water));
  });
  // Farmer's Delight's rope: a post down the middle of the block; a crop climbing it is the post with the crop's cross
  const ropePost = (side: string, top: string) => ({ from: [7, 0, 7], to: [9, 16, 9], faces: {
    north: { uv: [9, 0, 7, 16], texture: side }, east: { uv: [7, 0, 9, 16], texture: side }, south: { uv: [9, 0, 7, 16], texture: side },
    west: { uv: [7, 0, 9, 16], texture: side }, up: { uv: [7, 7, 9, 9], texture: top }, down: { uv: [7, 7, 9, 9], texture: top } } });
  const cross = (y = 0) => [
    { from: [0.8, y, 8], to: [15.2, 16 + y, 8], rotation: { origin: [8, 8, 8], axis: 'y', angle: 45, rescale: true }, shade: false, faces: { north: { uv: [0, 0, 16, 16], texture: '#crop' }, south: { uv: [0, 0, 16, 16], texture: '#crop' } } },
    { from: [8, y, 0.8], to: [8, 16 + y, 15.2], rotation: { origin: [8, 8, 8], axis: 'y', angle: 45, rescale: true }, shade: false, faces: { west: { uv: [0, 0, 16, 16], texture: '#crop' }, east: { uv: [0, 0, 16, 16], texture: '#crop' } } },
  ];
  json('assets/kowsdelight/models/block/rope.json', { ambientocclusion: false, textures: { particle: '#rope', rope: 'kowsdelight:block/fd_rope' }, elements: [ropePost('#rope', '#rope')] });
  json('assets/kowsdelight/models/block/crop_with_rope.json', { ambientocclusion: false,
    textures: { particle: '#crop', rope_side: 'kowsdelight:block/fd_tomatoes_coiled_rope', rope_top: 'kowsdelight:block/fd_rope_top' },
    elements: [ropePost('#rope_side', '#rope_top'), ...cross(-1)] });
  // the game's crop shape, 4 pixels lower, for crops standing on water (rice): their stems dip into it
  const wetPlane = (from: number[], to: number[], a: string, b: string) => ({ from, to, shade: false, faces: { [a]: { uv: [0, 0, 16, 16], texture: '#crop' }, [b]: { uv: [0, 0, 16, 16], texture: '#crop' } } });
  json('assets/kowsdelight/models/block/crop_wet.json', { ambientocclusion: false, textures: { particle: '#crop' }, elements: [
    wetPlane([4, -4, 0], [4, 12, 16], 'west', 'east'), wetPlane([12, -4, 0], [12, 12, 16], 'west', 'east'),
    wetPlane([0, -4, 4], [16, 12, 4], 'north', 'south'), wetPlane([0, -4, 12], [16, 12, 12], 'north', 'south'),
  ] });
  json('assets/minecraft/blockstates/tripwire.json', { variants: Object.fromEntries(TRIPWIRE_STATES.map(st => {
    const k = stageOf.get(st);
    if (!k) return [st, stringLook(st)];
    const [crop, n] = k.split(':');
    const turn = CROP_BLOCKS.find(c => c.key === crop)?.turn ?? 0;
    return [st, { model: `kowsdelight:block/crop/${cropTex(crop!, Number(n))}`, ...(turn ? { y: turn } : {}) }];
  })) });

  // kitchen items: flat pictures, like the game's own food
  for (const k of KITCHEN_ITEMS) {
    files.set(`assets/kowsdelight/textures/item/${k.id}.png`, itemPng(k));
    json(`assets/kowsdelight/models/item/${k.id}.json`, { parent: 'minecraft:item/generated', textures: { layer0: `kowsdelight:item/${k.id}` } });
    json(`assets/kowsdelight/items/${k.id}.json`, { model: { type: 'minecraft:model', model: `kowsdelight:item/${k.id}` } });
  }
  for (const [old, now] of LEGACY_MODELS) json(`assets/kowsdelight/items/${old}.json`, { model: { type: 'minecraft:model', model: now } });
  return files;
}

/** A string state drawn with boxes (the rugs, nets, mats and open gate), or nothing at all (walk-through furniture's). */
function javaBoxModel(boxes: Box[]): unknown {
  if (!boxes.length) return { textures: { particle: 'minecraft:block/white_wool' } };
  const own = [...new Set(boxes.flatMap(b => Object.values(b.faces ?? {}).map(f => f.tex)))];
  return { ambientocclusion: false, textures: { particle: `kowsdelight:block/${own[0]}`, ...Object.fromEntries(own.map(t => [t, `kowsdelight:block/${t}`])) }, elements: javaElements(boxes) };
}

/** A string state's Java model, by how it's drawn. */
function javaPlantModel(look: Look, tex: string, water?: boolean): unknown {
  if (look === 'cross') return { parent: 'minecraft:block/cross', textures: { cross: tex } };
  if (look === 'rope') return { parent: 'kowsdelight:block/rope' };
  if (look === 'rope_crop') return { parent: 'kowsdelight:block/crop_with_rope', textures: { crop: tex } };
  return { parent: water ? 'kowsdelight:block/crop_wet' : 'minecraft:block/crop', textures: { crop: tex } };
}

// ---------------------------------------------------------------------------------------------------- Bedrock

/** Bedrock texture short names: ours, and each wood's planks under a name of our own. */
const bedrockTex = (key: string) => `kowsdelight_${key}`;

function bedrockPack(): Map<string, Uint8Array | string> {
  const files = new Map<string, Uint8Array | string>();
  const json = (path: string, value: unknown) => files.set(path, JSON.stringify(value, null, 1));

  for (const key of OWN_TEXTURES) files.set(`textures/blocks/kowsdelight/${key}.png`, fdAnimation(key) ? png(texturePixels(key), 16, 16) : paint(key));
  files.set('LICENSE-FarmersDelight.txt', FD_LICENSE);
  const cropTextures = CROP_BLOCKS.flatMap(c => c.stages.map((sprite, n) => ({ name: cropTex(c.key, n), crop: c.key, n, sprite })));
  for (const t of cropTextures) files.set(`textures/blocks/kowsdelight/crop/${t.name}.png`, cropPng(t.crop, t.n, t.sprite));
  json('textures/terrain_texture.json', {
    resource_pack_name: 'kowsdelight', texture_name: 'atlas.terrain', padding: 8, num_mip_levels: 4,
    texture_data: {
      ...Object.fromEntries(OWN_TEXTURES.map(k => [bedrockTex(k), { textures: `textures/blocks/kowsdelight/${k}` }])),
      ...Object.fromEntries(cropTextures.map(t => [bedrockTex(t.name), { textures: `textures/blocks/kowsdelight/crop/${t.name}` }])),
    },
  });

  // the rope's post, its sides and ends named when they take their own texture (a crop climbing it)
  const ropeCube = (side?: string, top?: string) => {
    const face = (u: number, v: number, w: number, h: number, m?: string) => ({ uv: [u, v], uv_size: [w, h], ...(m ? { material_instance: m } : {}) });
    return { origin: [-1, 0, -1], size: [2, 16, 2], uv: {
      north: face(7, 0, 2, 16, side), south: face(7, 0, 2, 16, side), east: face(7, 0, 2, 16, side), west: face(7, 0, 2, 16, side),
      up: face(7, 7, 2, 2, top), down: face(7, 7, 2, 2, top) } };
  };
  // the crop shape: four planes, like the game's own crops, a pixel down into the farmland
  const plane = (axis: 'x' | 'z', at: number, y = -1) => axis === 'x'
    ? { origin: [at, y, -8], size: [0, 16, 16], uv: { east: { uv: [0, 0], uv_size: [16, 16] }, west: { uv: [16, 0], uv_size: [-16, 16] } } }
    : { origin: [-8, y, at], size: [16, 16, 0], uv: { north: { uv: [0, 0], uv_size: [16, 16] }, south: { uv: [16, 0], uv_size: [-16, 16] } } };
  json('models/blocks/kowsdelight_crop.geo.json', {
    format_version: '1.12.0',
    'minecraft:geometry': [{
      description: { identifier: 'geometry.kowsdelight.crop', texture_width: 16, texture_height: 16 },
      bones: [{ name: 'crop', pivot: [0, 0, 0], cubes: [plane('x', -4), plane('x', 4), plane('z', -4), plane('z', 4)] }],
    }, {
      // crops standing on water (rice), 4 pixels lower so their stems dip into it
      description: { identifier: 'geometry.kowsdelight.crop_wet', texture_width: 16, texture_height: 16 },
      bones: [{ name: 'crop', pivot: [0, 0, 0], cubes: [plane('x', -4, -4), plane('x', 4, -4), plane('z', -4, -4), plane('z', 4, -4)] }],
    }, {
      // a cross, like the game's flowers (wild crops, mushroom colonies): two planes turned 45 degrees
      description: { identifier: 'geometry.kowsdelight.cross', texture_width: 16, texture_height: 16 },
      bones: [{ name: 'cross', pivot: [0, 0, 0], rotation: [0, 45, 0], cubes: [plane('x', 0, 0), plane('z', 0, 0)] }],
    }, {
      // Farmer's Delight's rope: a post down the middle
      description: { identifier: 'geometry.kowsdelight.rope', texture_width: 16, texture_height: 16 },
      bones: [{ name: 'rope', pivot: [0, 0, 0], cubes: [ropeCube()] }],
    }, {
      // a crop climbing rope: the post (its own textures) and the crop's cross
      description: { identifier: 'geometry.kowsdelight.rope_crop', texture_width: 16, texture_height: 16 },
      bones: [
        { name: 'rope', pivot: [0, 0, 0], cubes: [ropeCube('rope_side', 'rope_top')] },
        { name: 'cross', pivot: [0, 0, 0], rotation: [0, 45, 0], cubes: [plane('x', 0, -1), plane('z', 0, -1)] },
      ],
    },
    // the thin things, each with its own boxes, turned as the game's block states turn them
    ...CROP_BLOCKS.filter(c => c.look === 'model').map(c => ({
      description: { identifier: `geometry.kowsdelight.state_${c.key}`, texture_width: 16, texture_height: 16 },
      bones: [{ name: 'model', pivot: [0, 8, 0], ...(c.turn ? { rotation: [0, c.turn, 0] } : {}), cubes: bedrockCubes(c.boxes ?? [], undefined, undefined, true) }],
    }))],
  });

  // inventory icons, drawn from the models
  for (const item of ITEMS) {
    const icon = item.piece.kind === 'furniture' ? item.piece.icon : undefined;
    files.set(`textures/items/kowsdelight/${item.id}.png`, icon ? fdPng(fdTexture(icon)) : png(picture(item, 32), 32, 32));
  }
  for (const k of KITCHEN_ITEMS) files.set(`textures/items/kowsdelight/${k.id}.png`, itemPng(k));
  json('textures/item_texture.json', {
    resource_pack_name: 'kowsdelight', texture_name: 'atlas.items',
    texture_data: Object.fromEntries([
      ...[...ITEMS.map(i => i.id), ...KITCHEN_ITEMS.map(k => k.id)].map(id => [bedrockTex(id), { textures: `textures/items/kowsdelight/${id}` }]),
      ...LEGACY_MODELS.map(([old, , icon]) => [bedrockTex(old), { textures: `textures/items/kowsdelight/${icon}` }]),
    ]),
  });

  // the furniture entity: per piece, one geometry in its wood (drawn with the wood's planks) and one with everything
  // else on a sheet of the piece's own textures side by side, so the entity needs two render controllers, not one per
  // texture
  const geometries: unknown[] = [{ description: { identifier: 'geometry.kowsdelight.empty', texture_width: 16, texture_height: 16 }, bones: [{ name: 'root', pivot: [0, 0, 0] }] }];
  const geoNames: Record<string, string> = { empty: 'geometry.kowsdelight.empty' };
  const sheets: Record<string, string> = {};
  const geometry = (p: FurniturePiece, kind: string, cubes: unknown[], width: number, height = 16) => {
    const id = `geometry.kowsdelight.${p.key}.${kind}`;
    geoNames[`${p.key}_${kind}`] = id;
    geometries.push({
      description: { identifier: id, texture_width: width, texture_height: height, visible_bounds_width: 3, visible_bounds_height: 3, visible_bounds_offset: [0, 1, 0] },
      // a tipped piece turns about the middle of its block
      bones: [{ name: 'root', pivot: [0, 8, 0], ...(p.tilt ? { rotation: [-p.tilt, 0, 0] } : {}), cubes }],
    });
  };
  for (const p of furniture()) {
    const wood = bedrockCubes(p.boxes, 'wood');
    if (wood.length) geometry(p, 'wood', wood, 16);
    const own = texturesOf(p);
    if (!own.length) continue;
    // each texture at its own size (a sign's is 64x32), side by side
    const art = own.map(t => (FD_TEXTURES.has(t) ? fdFullPixels(t) : { width: 16, height: 16, data: texturePixels(t) }));
    const atlas = new Map<string, Slot>();
    let x = 0;
    own.forEach((t, i) => { atlas.set(t, { x, w: art[i]!.width, h: art[i]!.height }); x += art[i]!.width; });
    const width = x, height = Math.max(...art.map(a => a.height));
    geometry(p, 'own', bedrockCubes(p.boxes, undefined, atlas), width, height);
    const sheet = new Uint8ClampedArray(width * height * 4);
    own.forEach((t, i) => {
      const a = art[i]!, at = atlas.get(t)!.x;
      for (let y = 0; y < a.height; y++) sheet.set(a.data.subarray(y * a.width * 4, (y + 1) * a.width * 4), (y * width + at) * 4);
    });
    files.set(`textures/entity/kowsdelight/${p.key}.png`, png(sheet, width, height));
    sheets[p.key] = `textures/entity/kowsdelight/${p.key}`;
  }
  json('models/entity/kowsdelight_furniture.geo.json', { format_version: '1.12.0', 'minecraft:geometry': geometries });

  const byIndex = Math.max(...furniture().map(p => p.index)) + 1;
  const pieceAt = (i: number) => furniture().find(f => f.index === i);
  const controllers: Record<string, unknown> = {
    'controller.render.kowsdelight.wood': {
      arrays: {
        geometries: { 'Array.geo': Array.from({ length: byIndex }, (_, i) => { const p = pieceAt(i); return p && geoNames[`${p.key}_wood`] ? `Geometry.${p.key}_wood` : 'Geometry.empty'; }) },
        textures: { 'Array.wood': WOODS.map(w => `Texture.${w.key}`) },
      },
      geometry: "Array.geo[query.property('kowsdelight:piece')]",
      materials: [{ '*': 'Material.default' }],
      textures: ["Array.wood[query.property('kowsdelight:wood')]"],
    },
    'controller.render.kowsdelight.own': {
      arrays: {
        geometries: { 'Array.geo': Array.from({ length: byIndex }, (_, i) => { const p = pieceAt(i); return p && geoNames[`${p.key}_own`] ? `Geometry.${p.key}_own` : 'Geometry.empty'; }) },
        textures: { 'Array.sheet': Array.from({ length: byIndex }, (_, i) => { const p = pieceAt(i); return p && sheets[p.key] ? `Texture.${p.key}` : `Texture.${WOODS[0]!.key}`; }) },
      },
      geometry: "Array.geo[query.property('kowsdelight:piece')]",
      materials: [{ '*': 'Material.default' }],
      textures: ["Array.sheet[query.property('kowsdelight:piece')]"],
    },
  };
  json('render_controllers/kowsdelight_furniture.render_controllers.json', { format_version: '1.8.0', render_controllers: controllers });
  json('entity/kowsdelight_furniture.entity.json', {
    format_version: '1.10.0',
    'minecraft:client_entity': {
      description: {
        identifier: 'kowsdelight:furniture',
        materials: { default: 'entity_alphatest' },
        textures: {
          ...Object.fromEntries(WOODS.map(w => [w.key, w.bedrock])),
          ...sheets,
        },
        geometry: geoNames,
        render_controllers: ['controller.render.kowsdelight.wood', 'controller.render.kowsdelight.own'],
      },
    },
  });

  // the manifest last, its version taken from everything else, so a changed pack is fetched again
  const hash = createHash('sha256');
  for (const k of [...files.keys()].sort()) hash.update(k).update(files.get(k)!);
  const h = hash.digest();
  const version = [1, h.readUInt16BE(0) % 1000, h.readUInt16BE(2) % 1000];
  json('manifest.json', {
    format_version: 2,
    header: { name: "Kow's Delight", description: "A Farmer's Delight port", uuid: 'b1f7a2d4-90c3-4e7b-8d15-3c6a5e0f7b21', version, min_engine_version: [1, 21, 0] },
    modules: [{ type: 'resources', uuid: 'e4c80b6f-27da-4f39-a6b2-d90f1c53ae22', version }],
  });
  return files;
}

// ---------------------------------------------------------------------------------------------------- Geyser

function geyserBlocks(): unknown {
  const overrides: Record<string, unknown> = {};
  for (const p of blocks()) {
    overrides[states[p.key]!] = {
      geometry: 'minecraft:geometry.full_block',
      material_instances: {
        '*': { texture: bedrockTex(p.faces.side), render_method: 'opaque' },
        up: { texture: bedrockTex(p.faces.up), render_method: 'opaque' },
        down: { texture: bedrockTex(p.faces.down), render_method: 'opaque' },
        // Bedrock's model is Java's mirrored, so its east is Java's west
        ...(p.faces.north ? { north: { texture: bedrockTex(p.faces.north), render_method: 'opaque' }, south: { texture: bedrockTex(p.faces.south!), render_method: 'opaque' },
          east: { texture: bedrockTex(p.faces.west!), render_method: 'opaque' }, west: { texture: bedrockTex(p.faces.east!), render_method: 'opaque' } } : {}),
      },
    };
  }
  const crops: Record<string, unknown> = {};
  for (const crop of CROP_BLOCKS) crop.stages.forEach((sprite, n) => {
    const look = crop.look ?? 'crop';
    const material = (tex: string) => ({ texture: bedrockTex(tex), render_method: 'alpha_test', face_dimming: false, ambient_occlusion: false });
    crops[cropState[stageKey(crop.key, n)]!] = {
      geometry: look === 'crop' ? (crop.water ? 'geometry.kowsdelight.crop_wet' : 'geometry.kowsdelight.crop') : look === 'model' ? `geometry.kowsdelight.state_${crop.key}` : `geometry.kowsdelight.${look}`,
      material_instances: look === 'model' ? modelMaterials(crop.boxes ?? [], material)
        : look === 'rope' ? { '*': material('fd_rope') }
        : look === 'rope_crop' ? { '*': material(cropTex(crop.key, n)), rope_side: material('fd_tomatoes_coiled_rope'), rope_top: material('fd_rope_top') }
        : { '*': material(cropTex(crop.key, n)) },
      selection_box: look === 'model' ? modelSelection(crop.boxes ?? [], crop.turn ?? 0) : look === 'rope' ? { origin: [-2, 0, -2], size: [4, 16, 4] } : { origin: [-8, 0, -8], size: [16, look === 'crop' ? cropHeight(sprite.rows.length) : 16, 16] },
    };
  });
  return {
    format_version: 1,
    blocks: {
      'minecraft:note_block': { name: 'kowsdelight_block', display_name: 'KowsDelight block', only_override_states: true, included_in_creative_inventory: false, state_overrides: overrides },
      'minecraft:tripwire': { name: 'kowsdelight_crop', display_name: 'KowsDelight crop', only_override_states: true, included_in_creative_inventory: false, state_overrides: crops },
    },
  };
}

function geyserItems(): unknown {
  return {
    format_version: 2,
    items: {
      'minecraft:paper': (ITEMS.map(i => ({
        type: 'definition',
        model: `kowsdelight:${i.id}`,
        bedrock_identifier: `kowsdelight:${i.id}`,
        display_name: i.name,
        bedrock_options: { icon: bedrockTex(i.id), creative_category: 'none', allow_offhand: false },
      })) as unknown[]).concat(KITCHEN_ITEMS.map(k => ({
        type: 'definition',
        model: `kowsdelight:${k.id}`,
        bedrock_identifier: `kowsdelight:${k.id}`,
        display_name: kitchenName(k),
        bedrock_options: { icon: bedrockTex(k.id), creative_category: 'none', allow_offhand: true },
        components: {
          'minecraft:max_stack_size': k.tool ? 1 : k.stack ?? 64,
          ...(k.food ? {
            'minecraft:consumable': { consume_seconds: 1.6, animation: k.food.drink ? 'drink' : 'eat' },
            'minecraft:food': { nutrition: k.food.nutrition, saturation: saturationOf(k.food), can_always_eat: Boolean(k.food.nourish) },
          } : {}),
        },
      }))).concat(LEGACY_MODELS.map(([old]) => ({
        type: 'definition',
        model: `kowsdelight:${old}`,
        bedrock_identifier: `kowsdelight:${old}`,
        display_name: old,
        bedrock_options: { icon: bedrockTex(old), creative_category: 'none', allow_offhand: true },
      }))),
    },
  };
}

/** A boxed string state's textures on Bedrock: each face names its own (the first stands in for the rest). */
function modelMaterials(boxes: Box[], material: (tex: string) => unknown): Record<string, unknown> {
  const own = [...new Set(boxes.flatMap(b => Object.values(b.faces ?? {}).map(f => f.tex)))];
  if (!own.length) return { '*': material('fd_rope') };
  return { '*': material(own[0]!), ...Object.fromEntries(own.map(t => [t, material(t)])) };
}

/** Where a boxed string state can be pointed at on Bedrock: round its boxes, or the whole block when it has none. */
function modelSelection(boxes: Box[], turn: number): unknown {
  if (!boxes.length) return { origin: [-8, 0, -8], size: [16, 16, 16] };
  const lo = [0, 1, 2].map(i => Math.max(0, Math.min(...boxes.map(b => b.from[i]!))));
  const hi = [0, 1, 2].map(i => Math.min(16, Math.max(...boxes.map(b => b.to[i]!))));
  const h = Math.max(1, hi[1]! - lo[1]!);
  // a quarter turn swaps the two flat sides
  const [x0, x1, z0, z1] = turn % 180 ? [lo[2]!, hi[2]!, lo[0]!, hi[0]!] : [lo[0]!, hi[0]!, lo[2]!, hi[2]!];
  return { origin: [x0 - 8, lo[1], z0 - 8], size: [Math.max(1, x1 - x0), h, Math.max(1, z1 - z0)] };
}

function piecesJson(): unknown {
  return {
    woods: WOODS.map(w => ({ key: w.key, name: w.name, planks: w.planks })),
    pieces: PIECES.map(p => ({
      key: p.key, name: fdName(p.key) ?? p.name, kind: p.kind,
      ...(p.kind === 'block' ? { state: states[p.key] } : { index: p.index, seat: p.seat ?? null, woods: p.woods !== false, look: p.look ?? false, square: p.square ?? false, tilt: p.tilt ?? 0,
        passable: p.passable ?? false, wall: p.wall ?? null, hangs: p.hangs ?? false, sign: p.sign ?? null, fixed: p.fixed ?? false, fence: p.fence ?? false, gate: p.gate ?? false }),
      recipe: p.recipe ?? null,
    })),
    kitchen: {
      crops: CROPS.map(c => ({ key: c.key, name: c.name, grow: c.grow, seed: c.seed, produce: c.produce, seedsBack: c.seedsBack, pick: c.pick ?? null, water: c.water ?? false, rope: c.rope ?? false, topHarvest: c.topHarvest ?? false, top: c.top ? [0, 1].map(n => cropState[stageKey(`${c.key}_top`, n)]) : null, stages: c.stages.map((_, n) => cropState[stageKey(c.key, n)]) })),
      items: KITCHEN_ITEMS.map(k => ({
        id: k.id, name: kitchenName(k), stack: k.tool ? 1 : k.stack ?? 64, tool: k.tool ?? null,
        food: k.food ? { nutrition: k.food.nutrition, saturation: saturationOf(k.food), nourish: k.food.nourish ?? 0, remainder: k.food.remainder ?? null, drink: Boolean(k.food.drink), effects: k.food.effects ?? [], always: Boolean(k.food.always), eat: k.food.eat ?? 1.6 } : null,
      })),
      recipes: POT_RECIPES,
      crafts: CRAFTS,
      smithing: SMITHING,
      cuts: CUT_RECIPES,
      cooking: COOKING,
      feasts: FEASTS,
      aliases: ITEM_ALIASES,
      labels: FD.labels,
      // rope, wild crops, mushroom colonies, knife drops (plants.ts)
      plants: {
        rope: cropState[stageKey('rope', 0)],
        wild: WILD_PLANTS.map(w => ({ key: w.key, state: cropState[stageKey(w.key, 0)], drops: w.drops })),
        colonies: COLONIES.map(c => ({ key: c.key, mushroom: c.mushroom, stages: [0, 1, 2, 3].map(n => cropState[stageKey(c.key, n)]) })),
        knifeDrops: KNIFE_DROPS,
      },
    },
    aliases: PIECE_ALIASES,
    // the string states of the rugs, nets, mats, the open gate and walk-through furniture (building.ts)
    building: Object.fromEntries(MODEL_STATES.map(m => [m.key, cropState[stageKey(m.key, 0)]])),
  };
}

// ---------------------------------------------------------------------------------------------------- preview

function preview(only?: string): Uint8Array {
  // `--preview <ids, comma separated>` draws just those; plain `--preview` a sample of everything
  const shown = only ? only.split(',').map(id => ITEMS.find(i => i.id === id)).filter(i => i !== undefined) : [
    ...['cooking_pot', 'stove', 'skillet', 'cutting_board', 'oak_cabinet', 'wooden_basket', 'apple_pie', 'roast_chicken_block', 'rich_soil'].map(id => ITEMS.find(i => i.id === id)!),
  ];
  const tile = 240, cols = 4, rows = Math.ceil(shown.length / cols);
  const canvas = createCanvas(tile * cols, tile * rows);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#9fb7a0';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  shown.forEach((item, i) => {
    const art = picture(item, 120);
    const small = createCanvas(120, 120);
    const sctx = small.getContext('2d');
    const img = sctx.createImageData(120, 120);
    img.data.set(art);
    sctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, (i % cols) * tile, Math.floor(i / cols) * tile, tile, tile);
  });
  return new Uint8Array(canvas.toBuffer('image/png'));
}

// ---------------------------------------------------------------------------------------------------- write

mkdirSync(join(OUT, 'geyser'), { recursive: true });
const javaZip = zip(javaPack());
writeFileSync(join(OUT, 'kowsdelight-java.zip'), javaZip);
writeFileSync(join(OUT, 'kowsdelight-java.sha1'), createHash('sha1').update(javaZip).digest('hex') + '\n');
writeFileSync(join(OUT, 'kowsdelight-bedrock.mcpack'), zip(bedrockPack()));
writeFileSync(join(OUT, 'geyser', 'kowsdelight-blocks.json'), JSON.stringify(geyserBlocks(), null, 1));
writeFileSync(join(OUT, 'geyser', 'kowsdelight-items.json'), JSON.stringify(geyserItems(), null, 1));
writeFileSync(join(OUT, 'pieces.json'), JSON.stringify(piecesJson(), null, 1));
if (args.includes('--preview')) {
  const next = args[args.indexOf('--preview') + 1];
  writeFileSync(join(OUT, 'preview.png'), preview(next && !next.startsWith('--') ? next : undefined));
}
console.log(`Built ${ITEMS.length + KITCHEN_ITEMS.length} items, ${CROPS.length} crops, (${blocks().length} blocks, ${furniture().length} furniture in ${WOODS.length} woods) into ${OUT}`);
