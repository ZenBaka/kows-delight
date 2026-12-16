// Kow's Delight's own block textures, painted pixel by pixel at the game's 16x16. Every painter is seeded, so a texture is
// the same on every build. Wooden parts of furniture aren't painted here: they use the game's own planks, so they match
// what players build with (`planks` below is only a stand-in for the preview pictures and Bedrock's inventory icons).
import { createCanvas } from '@napi-rs/canvas';

import { FD_TEXTURES, fdPixels, fdPng } from './fd';

export type Rgb = readonly [number, number, number];
type Put = (x: number, y: number, c: Rgb) => void;
type Painter = (px: Put, rnd: () => number) => void;

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const shade = (c: Rgb, k: number): Rgb =>
  [Math.max(0, Math.min(255, Math.round(c[0] * k))), Math.max(0, Math.min(255, Math.round(c[1] * k))), Math.max(0, Math.min(255, Math.round(c[2] * k)))];

const CREAM: Rgb = [236, 230, 214];
const INK: Rgb = [38, 34, 36];
const BRASS: Rgb = [214, 168, 72];

/** Is (x, y) inside one of the hide's dark patches? The patches wrap at the edges, so the texture tiles. */
function patch(x: number, y: number, blobs: { x: number; y: number; r: number }[], size = 16): boolean {
  for (const b of blobs) {
    const dx = Math.min(Math.abs(x + 0.5 - b.x), size - Math.abs(x + 0.5 - b.x));
    const dy = Math.min(Math.abs(y + 0.5 - b.y), size - Math.abs(y + 0.5 - b.y));
    const wobble = 0.85 + 0.3 * Math.sin(x * 1.7 + y * 2.3 + b.x);
    if (Math.hypot(dx * 1.1, dy) < b.r * wobble) return true;
  }
  return false;
}

const HIDE = [{ x: 3.5, y: 4, r: 3.6 }, { x: 12, y: 10.5, r: 3.2 }, { x: 13.5, y: 1.5, r: 1.6 }, { x: 4.5, y: 13, r: 1.9 }];

/** Kow print: cream hide with wandering dark patches and a faint hair grain. */
const kowPrint: Painter = (px, rnd) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const dark = patch(x, y, HIDE);
    // a lighter rim inside each patch's top edge, as if the hair catches the light
    const rim = dark && !patch(x, y - 1, HIDE);
    const base = dark ? (rim ? shade(INK, 1.6) : INK) : CREAM;
    px(x, y, shade(base, 0.94 + rnd() * 0.08));
  }
};

const CAST: Rgb = [74, 74, 80];

/** The pot's sides: cast iron, a lit band under the lip, a darker belly toward the fire and soot at the bottom. */
const potSide: Painter = (px, rnd) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let c = shade(CAST, 1.0 - y * 0.018);
    if (y <= 1) c = shade(CAST, 1.35);
    else if (y === 2) c = shade(CAST, 0.75);
    if (x <= 3) c = shade(c, 1.12);
    if (y >= 13) c = shade(c, 0.7);
    if ((x * 7 + y * 3) % 11 === 0) c = shade(c, 0.88);
    px(x, y, shade(c, 0.94 + rnd() * 0.1));
  }
};

/** The pot's lip and base: plain cast iron, lighter at the top left. */
const potIron: Painter = (px, rnd) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const c = shade(CAST, 1.15 - (x + y) * 0.012);
    px(x, y, shade(c, 0.93 + rnd() * 0.1));
  }
};

/** The lid: rings round the middle, the outer one lit. */
const potLid: Painter = (px, rnd) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const r = Math.hypot(x - 7.5, y - 7.5);
    let c = shade(CAST, 1.1 - r * 0.02);
    if (Math.abs(r - 6) < 0.5) c = shade(CAST, 1.4);
    else if (Math.abs(r - 3.2) < 0.5) c = shade(CAST, 0.78);
    if (x + y < 9) c = shade(c, 1.08);
    px(x, y, shade(c, 0.94 + rnd() * 0.08));
  }
};

// ---------------------------------------------------------------------------------------------------- feasts

/** A plain surface with a little speckle, lit from the top left. */
const surface = (base: Rgb, speck: Rgb, chance: number): Painter => (px, rnd) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let c = shade(base, 1.08 - (x + y) * 0.008);
    if (rnd() < chance) c = speck;
    px(x, y, shade(c, 0.94 + rnd() * 0.1));
  }
};

/** A white plate, its rim a ring a little darker. */
const feastPlate: Painter = (px, rnd) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const edge = Math.min(x, y, 15 - x, 15 - y);
    let c: Rgb = edge === 0 ? [196, 196, 190] : edge === 1 ? [232, 232, 226] : [248, 248, 244];
    if (edge === 2 && (x + y) % 2 === 0) c = [118, 150, 196];
    px(x, y, shade(c, 0.97 + rnd() * 0.04));
  }
};

/** Roasted skin: golden brown, crisp darker patches. */
const roastSkin: Painter = (px, rnd) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let c: Rgb = [196, 120, 52];
    const n = Math.sin(x * 1.3 + y * 0.7) + Math.cos(y * 1.1 - x * 0.5);
    if (n > 1.0) c = [150, 82, 32];
    else if (n < -1.1) c = [226, 160, 84];
    px(x, y, shade(c, 0.92 + rnd() * 0.14));
  }
};

/** A ham's honey glaze: diamond scores, cloves at the crossings, a gloss toward the light. */
const hamGlaze: Painter = (px, rnd) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let c: Rgb = [196, 96, 60];
    if ((x + y) % 5 === 0 || (x - y + 20) % 5 === 0) c = [150, 62, 36];
    if ((x + y) % 5 === 0 && (x - y + 20) % 5 === 0) c = [60, 30, 20];
    if (x + y < 8 && (x + y) % 5 !== 0) c = shade(c, 1.18);
    px(x, y, shade(c, 0.93 + rnd() * 0.12));
  }
};

/** A pumpkin's skin: ribs down it. */
const pumpkinSkin: Painter = (px, rnd) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let c: Rgb = [228, 132, 34];
    if (x % 4 === 0) c = [180, 92, 20];
    else if (x % 4 === 1) c = [246, 168, 60];
    px(x, y, shade(c, 0.94 + rnd() * 0.1 - y * 0.008));
  }
};

/** Mashed potato piped in peaks, browned on top. */
const pieTop: Painter = (px, rnd) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let c: Rgb = [244, 224, 170];
    const peak = (x % 4 === 1 && y % 4 === 1) || (x % 4 === 3 && y % 4 === 3);
    if (peak) c = [204, 150, 70];
    else if ((x + y) % 4 === 0) c = [230, 196, 130];
    px(x, y, shade(c, 0.95 + rnd() * 0.08));
  }
};

/** Pizza: melted cheese, pepperoni and a few basil leaves. */
const pizzaTop: Painter = (px, rnd) => {
  const pep = [[3, 3], [10, 2], [6, 7], [12, 9], [3, 11], [9, 13]];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let c: Rgb = rnd() < 0.15 ? [214, 90, 44] : [250, 210, 110];
    for (const [cx, cy] of pep) {
      const d = Math.hypot(x - cx!, y - cy!);
      if (d < 1.6) c = d < 0.8 ? [196, 50, 40] : [170, 36, 30];
    }
    if ((x === 13 && y === 4) || (x === 6 && y === 12) || (x === 1 && y === 7)) c = [70, 130, 50];
    px(x, y, shade(c, 0.95 + rnd() * 0.08));
  }
};

/** Cut cheese: yellow with holes. */
const cheeseCut: Painter = (px, rnd) => {
  const holes = [[4, 4, 1.4], [11, 6, 1.1], [6, 11, 1.6], [12, 12, 0.9]];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let c: Rgb = [250, 210, 90];
    for (const [cx, cy, r] of holes) if (Math.hypot(x - cx!, y - cy!) < r!) c = [214, 164, 50];
    px(x, y, shade(c, 0.96 + rnd() * 0.06));
  }
};

// ---------------------------------------------------------------------------------------------------- soil, straw, crates

const SOIL: Rgb = [70, 48, 30];
const STRAW_GOLD: Rgb = [220, 186, 96];

/** Organic Compost: dark soil full of straw, rot and bits of bone. */
const compost = (top: boolean): Painter => (px, rnd) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let c = shade(SOIL, 0.85 + rnd() * 0.3);
    const r = rnd();
    if (r < (top ? 0.2 : 0.12)) c = shade(STRAW_GOLD, 0.75 + rnd() * 0.35);
    else if (r < (top ? 0.26 : 0.17)) c = [96, 112, 52];
    else if (r < 0.2) c = [210, 204, 186];
    px(x, y, c);
  }
  // a few straws lying across
  for (let n = 0; n < (top ? 5 : 3); n++) {
    const x0 = Math.floor(rnd() * 13), y0 = Math.floor(rnd() * 16), len = 3 + Math.floor(rnd() * 3);
    for (let i = 0; i < len; i++) px(Math.min(15, x0 + i), y0, shade(STRAW_GOLD, 0.9 + rnd() * 0.2));
  }
};

/** Rich Soil: almost black, crumbly, with pale roots and a sprinkle of green. */
const richSoil: Painter = (px, rnd) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let c = shade([52, 36, 26], 0.8 + rnd() * 0.4);
    if (rnd() < 0.08) c = [92, 66, 44];
    px(x, y, c);
  }
  for (let n = 0; n < 4; n++) {
    let x = Math.floor(rnd() * 16), y = Math.floor(rnd() * 16);
    for (let i = 0; i < 4; i++) { px(x & 15, y & 15, [196, 170, 130]); x += rnd() < 0.5 ? 1 : 0; y += 1; }
  }
};
const richSoilTop: Painter = (px, rnd) => {
  richSoil(px, rnd);
  for (let n = 0; n < 6; n++) px(Math.floor(rnd() * 16), Math.floor(rnd() * 16), [104, 150, 60]);
};

/** A straw bale: strands down the sides, two twine bands; cut ends on top. */
const strawSide: Painter = (px, rnd) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let c = shade(STRAW_GOLD, 0.82 + ((x * 7 + Math.floor(y / 3)) % 5) * 0.05 + rnd() * 0.08);
    if (x % 3 === 0 && rnd() < 0.6) c = shade(STRAW_GOLD, 0.7);
    if (y === 4 || y === 11) c = [150, 100, 52];
    px(x, y, c);
  }
};
const strawTop: Painter = (px, rnd) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let c = shade(STRAW_GOLD, 0.85 + rnd() * 0.15);
    if ((x + y * 3) % 4 === 0) c = shade(STRAW_GOLD, 0.62);
    if (x === 4 || x === 11) c = [150, 100, 52];
    px(x, y, c);
  }
};

const CRATE_WOOD: Rgb = [176, 128, 76];
/** A crate's side: three slats between two posts, the produce peeping over the top. */
const crateSide = (a: Rgb, b: Rgb): Painter => (px, rnd) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let c = shade(CRATE_WOOD, 0.94 + rnd() * 0.1);
    const post = x <= 1 || x >= 14;
    if (!post && (y === 5 || y === 10)) c = shade(CRATE_WOOD, 0.55);
    if (post) c = shade(CRATE_WOOD, x === 0 || x === 15 ? 0.6 : 0.82);
    if (y === 15) c = shade(CRATE_WOOD, 0.62);
    if (y <= 1 && !post) c = rnd() < 0.5 ? a : b;
    if (!post && y > 1 && (x === 4 || x === 11) && y % 5 === 3) c = [90, 80, 72];
    px(x, y, c);
  }
};
/** A crate's top: the rim, and inside it a heap of the produce. */
const crateTop = (a: Rgb, b: Rgb, shape: 'round' | 'long' | 'leafy' | 'grain', leaf?: Rgb): Painter => (px, rnd) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const rim = x <= 1 || x >= 14 || y <= 1 || y >= 14;
    const wood = shape === 'grain' ? shade([196, 170, 120], x <= 1 || y <= 1 ? 1.05 : 0.8) : shade(CRATE_WOOD, x <= 1 || y <= 1 ? 1.05 : 0.7);
    // under the heap: more of the same produce, in shadow
    px(x, y, rim ? wood : shade(b, 0.6 + rnd() * 0.15));
  }
  if (shape === 'grain') {
    for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) px(x, y, rnd() < 0.5 ? a : b);
    return;
  }
  if (shape === 'long') {
    for (let n = 0; n < 16; n++) {
      const x0 = 2 + Math.floor(rnd() * 9), y0 = 2 + Math.floor(rnd() * 9), dir = rnd() < 0.5 ? 1 : -1;
      for (let i = 0; i < 4; i++) {
        const x = x0 + i, y = dir > 0 ? y0 + i : y0 + 3 - i;
        if (x >= 2 && x < 14 && y >= 2 && y < 14) px(x, y, i === 0 ? leaf! : i === 1 ? a : b);
      }
    }
    return;
  }
  // round things in a heap: 3x3 blobs, lit at the top left
  const spots: [number, number][] = [];
  for (let y = 1; y < 14; y += 3) for (let x = 1; x < 14; x += 3) spots.push([x + Math.floor(rnd() * 2), y + Math.floor(rnd() * 2)]);
  for (const [sx, sy] of spots) for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
    const x = sx + dx, y = sy + dy;
    if (x < 2 || x > 13 || y < 2 || y > 13 || (dx !== 1 && dy !== 1 && shape !== 'leafy')) continue;
    let c = dx + dy === 0 || (dx === 0 && dy === 1) || (dx === 1 && dy === 0) ? shade(a, 1.15) : dx + dy >= 3 ? b : a;
    if (shape === 'leafy' && (dx + dy) % 2 === 0) c = shade(a, 1.25);
    if (leaf && dx === 1 && dy === 0 && shape === 'round') c = leaf;
    px(x, y, c);
  }
};

export const TEXTURES: Record<string, { painter: Painter; seed: number }> = {
  kow_print: { painter: kowPrint, seed: 1 },
  pot_side: { painter: potSide, seed: 10 },
  pot_iron: { painter: potIron, seed: 11 },
  pot_lid: { painter: potLid, seed: 12 },
  feast_plate: { painter: feastPlate, seed: 13 },
  roast_skin: { painter: roastSkin, seed: 14 },
  ham_glaze: { painter: hamGlaze, seed: 15 },
  pumpkin_skin: { painter: pumpkinSkin, seed: 16 },
  feast_stem: { painter: surface([86, 110, 44], [60, 80, 30], 0.2), seed: 17 },
  pie_dish: { painter: surface([176, 92, 52], [140, 70, 40], 0.15), seed: 18 },
  pie_top: { painter: pieTop, seed: 19 },
  pizza_crust: { painter: surface([226, 168, 84], [190, 120, 50], 0.2), seed: 20 },
  pizza_top: { painter: pizzaTop, seed: 21 },
  cheese_cut: { painter: cheeseCut, seed: 22 },
  compost_side: { painter: compost(false), seed: 23 },
  compost_top: { painter: compost(true), seed: 24 },
  rich_soil: { painter: richSoil, seed: 25 },
  rich_soil_top: { painter: richSoilTop, seed: 26 },
  straw_side: { painter: strawSide, seed: 27 },
  straw_top: { painter: strawTop, seed: 28 },
  crate_bottom: { painter: planks(CRATE_WOOD), seed: 29 },
  carrot_crate_side: { painter: crateSide([240, 140, 40], [90, 160, 50]), seed: 30 },
  carrot_crate_top: { painter: crateTop([240, 140, 40], [200, 104, 24], 'long', [90, 160, 50]), seed: 31 },
  potato_crate_side: { painter: crateSide([214, 172, 100], [176, 132, 70]), seed: 32 },
  potato_crate_top: { painter: crateTop([214, 172, 100], [160, 118, 60], 'round'), seed: 33 },
  beetroot_crate_side: { painter: crateSide([150, 30, 50], [90, 140, 50]), seed: 34 },
  beetroot_crate_top: { painter: crateTop([164, 36, 56], [110, 20, 36], 'round', [90, 140, 50]), seed: 35 },
  cabbage_crate_side: { painter: crateSide([150, 200, 90], [110, 170, 70]), seed: 36 },
  cabbage_crate_top: { painter: crateTop([130, 190, 80], [80, 140, 50], 'leafy'), seed: 37 },
  tomato_crate_side: { painter: crateSide([222, 52, 40], [80, 140, 50]), seed: 38 },
  tomato_crate_top: { painter: crateTop([226, 56, 42], [160, 30, 24], 'round', [80, 140, 50]), seed: 39 },
  onion_crate_side: { painter: crateSide([210, 150, 90], [176, 110, 60]), seed: 40 },
  onion_crate_top: { painter: crateTop([214, 156, 96], [160, 100, 52], 'round', [236, 220, 180]), seed: 41 },
  rice_sack_side: { painter: surface([196, 170, 120], [160, 136, 92], 0.25), seed: 42 },
  rice_sack_top: { painter: crateTop([246, 242, 230], [222, 216, 200], 'grain'), seed: 43 },
};

/** A stand-in for the game's planks in one colour: four boards with seams and staggered joints. */
export function planks(colour: Rgb): Painter {
  return (px, rnd) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const board = Math.floor(y / 4);
      let c = shade(colour, [1, 0.93, 1.02, 0.96][board]!);
      if (y % 4 === 3) c = shade(colour, 0.7);
      else if ((x + board * 6) % 16 === 0) c = shade(colour, 0.78);
      px(x, y, shade(c, 0.95 + rnd() * 0.08));
    }
  };
}

/** A texture's pixels (16x16 RGBA). */
export function pixels(painter: Painter, seed: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(16 * 16 * 4);
  painter((x, y, c) => {
    const i = (y * 16 + x) * 4;
    data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
  }, seeded(seed));
  return data;
}

/** Our painted textures, then Farmer's Delight's (fd.ts) that have been used. */
export const textureKeys = (): string[] => [...Object.keys(TEXTURES), ...FD_TEXTURES.keys()];

export function texturePixels(key: string): Uint8ClampedArray {
  if (FD_TEXTURES.has(key)) return fdPixels(key);
  const t = TEXTURES[key];
  if (!t) throw new Error(`No texture called ${key}`);
  return pixels(t.painter, t.seed);
}

/** RGBA pixels as PNG bytes. */
export function png(data: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(width, height);
  image.data.set(data);
  ctx.putImageData(image, 0, 0);
  return new Uint8Array(canvas.toBuffer('image/png'));
}

export const paint = (key: string): Uint8Array => (FD_TEXTURES.has(key) ? fdPng(key) : png(texturePixels(key), 16, 16));
