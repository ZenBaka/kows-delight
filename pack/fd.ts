// Farmer's Delight's own art: its textures, block models and names, read from the copy in
// ./farmersdelight (MIT, vectorwing; see its README). Textures become pack textures named `fd_<name>` (block
// textures) or `fd_<folder>_<name>` (the rest); models become our pieces' boxes, every face keeping its own texture
// and UVs, and an element's rotation carried over.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import type { Box, BoxFace, Face } from './pieces';

const ROOT = join(import.meta.dir, 'farmersdelight');
const ASSETS = join(ROOT, 'assets', 'farmersdelight');
const FACES: Face[] = ['north', 'south', 'east', 'west', 'up', 'down'];

/** The licence that ships in every pack and the plugin. */
export const FD_LICENSE = readFileSync(join(ROOT, 'LICENSE'), 'utf8');
const LANG: Record<string, string> = JSON.parse(readFileSync(join(ASSETS, 'lang', 'en_us.json'), 'utf8'));

/** The English name Farmer's Delight gives an item or block, if it has one. */
export function fdName(id: string): string | undefined {
  return LANG[`item.farmersdelight.${id}`] ?? LANG[`block.farmersdelight.${id}`];
}

/** A texture reference ("farmersdelight:block/x", "block/x") as our texture key, or null for one that isn't FD's. */
export function fdKey(ref: string): string | null {
  if (ref.includes(':') && !ref.startsWith('farmersdelight:')) return null;
  const path = ref.replace(/^farmersdelight:/, '');
  if (!existsSync(join(ASSETS, 'textures', `${path}.png`))) return null;
  return path.startsWith('block/') ? `fd_${path.slice(6)}` : `fd_${path.replace(/\//g, '_')}`;
}

/** Every FD texture used so far, by key: the pack builder writes these. */
export const FD_TEXTURES = new Map<string, string>();

/** Takes a texture into the pack and gives its key. */
export function fdTexture(ref: string): string {
  const key = fdKey(ref);
  if (!key) throw new Error(`No Farmer's Delight texture ${ref}`);
  FD_TEXTURES.set(key, join(ASSETS, 'textures', `${ref.replace(/^farmersdelight:/, '')}.png`));
  return key;
}

/** An item's own picture in Farmer's Delight, as a texture key, or null if it has none. */
export function fdItemTexture(id: string): string | null {
  if (existsSync(join(ASSETS, 'textures', 'item', `${id}.png`))) return fdTexture(`farmersdelight:item/${id}`);
  // block items drawn flat with a block's texture (wild crops, mushroom colonies): the item model's picture
  const model = join(ASSETS, 'models', 'item', `${id}.json`);
  if (!existsSync(model)) return null;
  const layer = JSON.parse(readFileSync(model, 'utf8'))?.textures?.layer0 as string | undefined;
  return layer ? fdTexture(layer.includes(':') ? layer : `farmersdelight:${layer}`) : null;
}

export const fdPng = (key: string): Uint8Array => new Uint8Array(readFileSync(FD_TEXTURES.get(key)!));
/** A texture's animation file (the lit stove's flames), if it has one: Java needs it beside a strip of frames. */
export const fdAnimation = (key: string): Uint8Array | null => {
  const file = `${FD_TEXTURES.get(key)}.mcmeta`;
  return FD_TEXTURES.has(key) && existsSync(file) ? new Uint8Array(readFileSync(file)) : null;
};

/** A PNG's pixels as RGBA (8-bit greyscale, RGB, palette or RGBA, any filter; palettes of 1-8 bits). */
export function decodePng(bytes: Uint8Array): { width: number; height: number; data: Uint8ClampedArray } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 8, width = 0, height = 0, depth = 8, type = 6;
  let palette: Uint8Array | null = null, alpha: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  while (pos < bytes.length) {
    const len = view.getUint32(pos), name = String.fromCharCode(...bytes.subarray(pos + 4, pos + 8)), body = bytes.subarray(pos + 8, pos + 8 + len);
    if (name === 'IHDR') { width = view.getUint32(pos + 8); height = view.getUint32(pos + 12); depth = body[8]!; type = body[9]!; }
    else if (name === 'PLTE') palette = body;
    else if (name === 'tRNS') alpha = body;
    else if (name === 'IDAT') idat.push(body);
    else if (name === 'IEND') break;
    pos += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const channels = type === 6 ? 4 : type === 2 ? 3 : type === 4 ? 2 : 1;
  const bits = depth * channels, stride = Math.ceil((width * bits) / 8), bpp = Math.max(1, Math.ceil(bits / 8));
  const lines = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!, src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? lines[dst + x - bpp]! : 0, b = y ? lines[dst - stride + x]! : 0, c = x >= bpp && y ? lines[dst - stride + x - bpp]! : 0;
      let v = raw[src + x]!;
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      lines[dst + x] = v & 255;
    }
  }
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const o = (y * width + x) * 4, row = y * stride;
    if (type === 3) {
      const per = 8 / depth, byte = lines[row + Math.floor(x / per)]!, idx = (byte >> (8 - depth * (x % per + 1))) & ((1 << depth) - 1);
      data[o] = palette![idx * 3]!; data[o + 1] = palette![idx * 3 + 1]!; data[o + 2] = palette![idx * 3 + 2]!; data[o + 3] = alpha && idx < alpha.length ? alpha[idx]! : 255;
    } else {
      const i = row + x * channels;
      const g = lines[i]!;
      if (type === 6) { data[o] = g; data[o + 1] = lines[i + 1]!; data[o + 2] = lines[i + 2]!; data[o + 3] = lines[i + 3]!; }
      else if (type === 2) { data[o] = g; data[o + 1] = lines[i + 1]!; data[o + 2] = lines[i + 2]!; data[o + 3] = 255; }
      else if (type === 4) { data[o] = data[o + 1] = data[o + 2] = g; data[o + 3] = lines[i + 1]!; }
      else { data[o] = data[o + 1] = data[o + 2] = g; data[o + 3] = 255; }
    }
  }
  return { width, height, data };
}

/** A texture's own size: 16x16 for blocks (a frame strip counts its first frame), 64x32 for a sign's. */
export function fdSize(key: string): { width: number; height: number } {
  const img = decodePng(readFileSync(FD_TEXTURES.get(key)!));
  return img.height > img.width && img.height % img.width === 0 ? { width: img.width, height: img.width } : { width: img.width, height: img.height };
}

/** A texture's pixels at their own size (first frame of a strip). */
export function fdFullPixels(key: string): { width: number; height: number; data: Uint8ClampedArray } {
  const img = decodePng(readFileSync(FD_TEXTURES.get(key)!));
  const { width, height } = fdSize(key);
  return { width, height, data: img.data.slice(0, width * height * 4) };
}

const decoded = new Map<string, Uint8ClampedArray>();
/** A texture's pixels at 16x16 (for our previews and icons), transparent pixels kept; a strip of frames shows its first. */
export function fdPixels(key: string): Uint8ClampedArray {
  let out = decoded.get(key);
  if (out) return out;
  const img = decodePng(readFileSync(FD_TEXTURES.get(key)!));
  out = new Uint8ClampedArray(16 * 16 * 4);
  // a strip of frames (taller than wide) shows its first square; anything else (a sign's 64x32) is squeezed to 16x16
  const strip = img.height > img.width && img.height % img.width === 0;
  const w = img.width, h = strip ? img.width : img.height;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const sx = Math.floor((x * w) / 16), sy = Math.floor((y * h) / 16), si = (sy * img.width + sx) * 4, o = (y * 16 + x) * 4;
    out[o] = img.data[si]!; out[o + 1] = img.data[si + 1]!; out[o + 2] = img.data[si + 2]!; out[o + 3] = img.data[si + 3]!;
  }
  decoded.set(key, out);
  return out;
}

// ---------------------------------------------------------------------------------------------------- models

interface Element {
  from: [number, number, number]; to: [number, number, number];
  rotation?: { angle: number; axis: 'x' | 'y' | 'z'; origin: [number, number, number] };
  faces: Partial<Record<Face, { uv?: [number, number, number, number]; texture: string; rotation?: number }>>;
}
interface Model { parent?: string; textures?: Record<string, string>; elements?: Element[] }

function readModel(name: string): Model | null {
  const path = name.replace(/^farmersdelight:/, '');
  if (name.includes(':') && !name.startsWith('farmersdelight:')) return null;
  const file = join(ASSETS, 'models', `${path}.json`);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
}

/** A model with its parents' textures and elements folded in (the game's own parents add nothing we use). */
function resolve(name: string): { textures: Record<string, string>; elements: Element[]; parents: string[] } {
  const m = readModel(name);
  if (!m) return { textures: {}, elements: [], parents: [name] };
  const up = m.parent ? resolve(m.parent.includes(':') || !m.parent.startsWith('block/') ? m.parent : `farmersdelight:${m.parent}`) : { textures: {}, elements: [], parents: [] };
  return { textures: { ...up.textures, ...m.textures }, elements: m.elements ?? up.elements, parents: [name, ...up.parents] };
}

/** Java's automatic UVs for a face with none given. */
function autoUv(e: Element, face: Face): [number, number, number, number] {
  const [x0, y0, z0] = e.from, [x1, y1, z1] = e.to;
  switch (face) {
    case 'north': return [16 - x1, 16 - y1, 16 - x0, 16 - y0];
    case 'south': return [x0, 16 - y1, x1, 16 - y0];
    case 'west': return [z0, 16 - y1, z1, 16 - y0];
    case 'east': return [16 - z1, 16 - y1, 16 - z0, 16 - y0];
    case 'up': return [x0, z0, x1, z1];
    default: return [x0, 16 - z1, x1, 16 - z0];
  }
}

/** A Farmer's Delight block model ("cooking_pot", "roast_chicken_block_stage0") as boxes for a furniture piece. */
export function fdBoxes(model: string): Box[] {
  const { textures, elements } = resolve(`farmersdelight:block/${model}`);
  if (!elements.length) throw new Error(`Farmer's Delight's ${model} has no elements`);
  const ref = (t: string): string => {
    let r = t;
    for (let i = 0; i < 8 && r.startsWith('#'); i++) r = textures[r.slice(1)] ?? r;
    return fdTexture(r);
  };
  return elements.map(e => {
    const faces: Partial<Record<Face, BoxFace>> = {};
    for (const f of FACES) {
      const face = e.faces[f];
      if (!face) continue;
      faces[f] = { tex: ref(face.texture), uv: face.uv ?? autoUv(e, f), ...(face.rotation ? { rotation: face.rotation } : {}) };
    }
    const first = Object.values(faces)[0]!;
    return { from: e.from, to: e.to, tex: first.tex, faces, ...(e.rotation && e.rotation.angle ? { rotation: e.rotation } : {}) };
  });
}

/** A full-block FD model (the stove, a cabinet) as one box for a piece of furniture. */
export function fdCube(model: string): Box[] {
  const f = fdBlockFaces(model);
  const faces = Object.fromEntries(FACES.map(face => [face, { tex: f[face], uv: [0, 0, 16, 16] as [number, number, number, number] }])) as Record<Face, BoxFace>;
  return [{ from: [0, 0, 0], to: [16, 16, 16], tex: f.north, faces }];
}

/** A full-block FD model's six faces, as texture keys (cube, cube_all, cube_column, cube_bottom_top). */
export function fdBlockFaces(model: string): Record<Face, string> {
  const { textures: t, parents } = resolve(`farmersdelight:block/${model}`);
  const k = (r: string | undefined) => fdTexture(r!);
  const base = parents[parents.length - 1] ?? '';
  // orientable: its front faces north (the way pieces are built), with a bottom of its own or the top again
  if (t.front && t.side && t.top) { const s = k(t.side); return { north: k(t.front), south: s, east: s, west: s, up: k(t.top), down: k(t.bottom ?? t.top) }; }
  if (t.all) { const a = k(t.all); return { north: a, south: a, east: a, west: a, up: a, down: a }; }
  if (t.end && t.side) { const e = k(t.end), s = k(t.side); return { north: s, south: s, east: s, west: s, up: e, down: e }; }
  if (t.top && t.bottom && t.side) { const s = k(t.side); return { north: s, south: s, east: s, west: s, up: k(t.top), down: k(t.bottom) }; }
  if (t.north) return { north: k(t.north), south: k(t.south), east: k(t.east), west: k(t.west), up: k(t.up), down: k(t.down) };
  throw new Error(`Can't read ${model} (${base}) as a full block`);
}
