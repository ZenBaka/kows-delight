// Turning a piece's boxes into Java model elements, Bedrock geometry, and pictures (the preview sheet and Bedrock's
// inventory icons), all from the same face UVs so the editions and the previews agree.
import type { Box, BoxFace, Face } from './pieces';
import type { Rgb } from './textures';

export const FACES: readonly Face[] = ['north', 'south', 'east', 'west', 'up', 'down'];

/** Keeps a span inside one 16-pixel texture, so faces of boxes taller than a block don't sample past the texture. */
function wrap(a: number, b: number): [number, number] {
  const size = b - a;
  const off = Math.floor(a / 16) * 16;
  let lo = a - off, hi = b - off;
  if (hi > 16) { lo = Math.max(0, 16 - size); hi = lo + Math.min(size, 16); }
  return [lo, hi];
}

/** A face's texture area [u0, v0, u1, v1], as the box would be lit by Java's own automatic UVs. */
export function faceUv(b: Box, face: Face): [number, number, number, number] {
  const [x0, y0, z0] = b.from, [x1, y1, z1] = b.to;
  let u: [number, number], v: [number, number];
  switch (face) {
    case 'north': u = [16 - x1, 16 - x0]; v = [16 - y1, 16 - y0]; break;
    case 'south': u = [x0, x1]; v = [16 - y1, 16 - y0]; break;
    case 'west': u = [z0, z1]; v = [16 - y1, 16 - y0]; break;
    case 'east': u = [16 - z1, 16 - z0]; v = [16 - y1, 16 - y0]; break;
    case 'up': u = [x0, x1]; v = [z0, z1]; break;
    case 'down': u = [x0, x1]; v = [16 - z1, 16 - z0]; break;
  }
  const [u0, u1] = wrap(u[0], u[1]), [v0, v1] = wrap(v[0], v[1]);
  return [u0, v0, u1, v1];
}

/** A box's faces: its own (FD models), or all six with its one texture and automatic UVs. */
export function facesOf(b: Box): Partial<Record<Face, BoxFace>> {
  return b.faces ?? Object.fromEntries(FACES.map(f => [f, { tex: b.tex, uv: faceUv(b, f) }]));
}

/** Java model elements, with explicit UVs and textures named "#<tex>". */
export function javaElements(boxes: Box[]): unknown[] {
  return boxes.map(b => ({
    from: b.from, to: b.to,
    ...(b.rotation ? { rotation: b.rotation } : {}),
    faces: Object.fromEntries(Object.entries(facesOf(b)).map(([f, face]) => [f, { uv: face.uv, texture: `#${face.tex}`, ...(face.rotation ? { rotation: face.rotation } : {}) }])),
  }));
}

/** Bedrock's face for a Java one: the model is mirrored left to right, so east and west swap. */
const BEDROCK_FACE: Record<Face, Face> = { north: 'north', south: 'south', east: 'west', west: 'east', up: 'up', down: 'down' };

/**
 * Bedrock geometry cubes for the faces drawn with one texture (`tex`; every face when left out). Bedrock's model space
 * is Java's mirrored left to right (x = 8 - javaX) and centred on the entity, so east and west swap and rotations about
 * the y and z axes turn the other way. A face Bedrock isn't given isn't drawn. A face turned by 180 is drawn with its
 * UVs flipped; 90 and 270 can't be said in this geometry format and are drawn unturned.
 */
/** Where a texture sits on a sheet: its left edge and its own size in pixels (16x16, or a sign's 64x32). */
export interface Slot { x: number; w: number; h: number }

export function bedrockCubes(boxes: Box[], tex?: string, atlas?: Map<string, Slot>, materials = false): unknown[] {
  const out: unknown[] = [];
  for (const b of boxes) {
    const uv: Record<string, unknown> = {};
    for (const [f, face] of Object.entries(facesOf(b)) as [Face, BoxFace][]) {
      if (tex !== undefined && face.tex !== tex) continue;
      // on a sheet of the piece's textures side by side, only those on it; a face's UVs (16ths of its texture, as Java
      // has them) become that texture's pixels
      const slot = atlas?.get(face.tex);
      if (atlas && slot === undefined) continue;
      let [u0, v0, u1, v1] = face.uv;
      if (slot) { const sx = slot.w / 16, sy = slot.h / 16; u0 = slot.x + u0 * sx; u1 = slot.x + u1 * sx; v0 *= sy; v1 *= sy; }
      if (face.rotation === 180) { [u0, u1] = [u1, u0]; [v0, v1] = [v1, v0]; }
      // a block's geometry names each face's texture (its material instance)
      uv[BEDROCK_FACE[f]] = { uv: [u0, v0], uv_size: [u1 - u0, v1 - v0], ...(materials ? { material_instance: face.tex } : {}) };
    }
    if (!Object.keys(uv).length) continue;
    const r = b.rotation;
    out.push({
      origin: [8 - b.to[0], b.from[1], b.from[2] - 8],
      size: [b.to[0] - b.from[0], b.to[1] - b.from[1], b.to[2] - b.from[2]],
      ...(r ? {
        pivot: [8 - r.origin[0], r.origin[1], r.origin[2] - 8],
        rotation: [r.axis === 'x' ? r.angle : 0, r.axis === 'y' ? -r.angle : 0, r.axis === 'z' ? -r.angle : 0],
      } : {}),
      uv,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------- pictures

type V = [number, number, number];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V): V => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };

/** How bright each face is drawn, like the game's own block shading. */
const LIGHT: Record<Face, number> = { up: 1, north: 0.86, south: 0.86, east: 0.72, west: 0.72, down: 0.55 };

/**
 * Draws boxes from the front, a little to the right and above (the way the inventory shows blocks), by casting a ray
 * per pixel. `texture` gives the 16x16 RGBA texture of a box's face.
 */
export function renderBoxes(boxes: Box[], texture: (tex: string, face: Face) => Uint8ClampedArray, size: number, outline: Rgb | null = [20, 16, 14]): Uint8ClampedArray {
  const top = Math.max(16, ...boxes.map(b => b.to[1]));
  const centre: V = [8, top / 2, 8];
  // looking from the north-east, above: the front (north) and the right-hand side (east) show
  const forward = norm([-0.62, -0.55, 0.62]);
  const right = norm(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const span = Math.max(30, top * 1.25);
  const scale = span / size;
  const out = new Uint8ClampedArray(size * size * 4);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const ox = (px + 0.5 - size / 2) * scale, oy = (size / 2 - py - 0.5) * scale;
    const origin: V = [
      centre[0] + right[0] * ox + up[0] * oy - forward[0] * 100,
      centre[1] + right[1] * ox + up[1] * oy - forward[1] * 100,
      centre[2] + right[2] * ox + up[2] * oy - forward[2] * 100,
    ];
    const hits: { t: number; box: number; face: Face; hit: V }[] = [];
    boxes.forEach((b, i) => {
      let tmin = -Infinity, tmax = Infinity, face = 'up' as Face;
      for (let a = 0; a < 3; a++) {
        const d = forward[a]!, o = origin[a]!;
        if (Math.abs(d) < 1e-9) { if (o < b.from[a]! || o > b.to[a]!) return; continue; }
        let t0 = (b.from[a]! - o) / d, t1 = (b.to[a]! - o) / d;
        let enter: Face = (['west', 'down', 'north'] as const)[a]!;
        if (t0 > t1) { [t0, t1] = [t1, t0]; enter = (['east', 'up', 'south'] as const)[a]!; }
        if (t0 > tmin) { tmin = t0; face = enter; }
        tmax = Math.min(tmax, t1);
      }
      if (tmin <= tmax) hits.push({ t: tmin, box: i, face, hit: [origin[0] + forward[0] * tmin, origin[1] + forward[1] * tmin, origin[2] + forward[2] * tmin] });
    });
    hits.sort((p, q) => p.t - q.t);
    // the nearest face that's drawn here and not see-through (rotations aren't drawn in previews)
    for (const { box, face: bestFace, hit: bestHit } of hits) {
    const b = boxes[box]!;
    const face = facesOf(b)[bestFace];
    if (!face) continue;
    const [u0, v0, u1, v1] = face.uv;
    // where on the face, 0-1 across its texture area
    const [x, y, z] = bestHit;
    const fx = (x - b.from[0]) / (b.to[0] - b.from[0]), fy = (y - b.from[1]) / (b.to[1] - b.from[1]), fz = (z - b.from[2]) / (b.to[2] - b.from[2]);
    let s: number, t: number;
    switch (bestFace) {
      case 'north': s = 1 - fx; t = 1 - fy; break;
      case 'south': s = fx; t = 1 - fy; break;
      case 'west': s = fz; t = 1 - fy; break;
      case 'east': s = 1 - fz; t = 1 - fy; break;
      case 'up': s = fx; t = fz; break;
      default: s = fx; t = 1 - fz;
    }
    const tu = Math.min(15, Math.max(0, Math.floor(u0 + s * (u1 - u0)))), tv = Math.min(15, Math.max(0, Math.floor(v0 + t * (v1 - v0))));
    const tex = texture(face.tex, bestFace), ti = (tv * 16 + tu) * 4, oi = (py * size + px) * 4, k = LIGHT[bestFace];
    if (tex[ti + 3]! < 128) continue;
    out[oi] = tex[ti]! * k; out[oi + 1] = tex[ti + 1]! * k; out[oi + 2] = tex[ti + 2]! * k; out[oi + 3] = 255;
    break;
    }
  }
  // a dark outline round the shape, pixel-art style
  if (outline) {
    const copy = out.slice();
    for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
      if (copy[(py * size + px) * 4 + 3]) continue;
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const nx = px + dx!, ny = py + dy!;
        return nx >= 0 && ny >= 0 && nx < size && ny < size && copy[(ny * size + nx) * 4 + 3]! > 0;
      });
      if (near) { const oi = (py * size + px) * 4; out[oi] = outline[0]; out[oi + 1] = outline[1]; out[oi + 2] = outline[2]; out[oi + 3] = 255; }
    }
  }
  return out;
}
