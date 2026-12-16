// The garden crops, batch three: the tall ones. Corn grows two blocks high; tomato,
// peas, cucumber and grapes climb a stake (grapes a trellis) two blocks high and are picked; pineapple is one block of
// spiky leaves with the fruit on top. A tall crop's top half stands above it from stage 2 (`top`: stages 2 and 3).
import type { Rgb } from './textures';
import type { Sprite } from './kitchen';

type Pal = Record<string, Rgb>;
type Stages = [Sprite, Sprite, Sprite, Sprite];

const LEAF: Pal = { D: [42, 84, 36], d: [61, 112, 44], g: [88, 146, 56], l: [124, 180, 74], L: [160, 206, 98] };
// the stake the climbers grow up, and the cord tying them to it
const WOOD: Pal = { P: [168, 128, 82], p: [118, 86, 52], k: [86, 62, 38], t: [222, 206, 160] };
const FLOWER: Pal = { w: [246, 244, 236], y: [240, 206, 72] };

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

const SPROUT = [
  '......l..l......',
  '.....lgllgl.....',
  '.......dd.......',
];

// ---------------------------------------------------------------------------------------------------- the climbers

const YOUNG_VINE = [
  '........kk......',
  '........Pp......',
  '.......lPpl.....',
  '......lgPpgl....',
  '.....lgtttgl....',
  '......dgPpgd....',
  '....l.dgPpgd.l..',
  '...lgllgPpglgl..',
  '....ddddPpdddd..',
];
// the vine's lower block: from the ground to the top of the block, tied to the stake
const VINE_LOW = [
  '......lgPp.l....',
  '.....lggPpglL...',
  '....lgggPpggl...',
  '.....dgttttd....',
  '...l..dgPpd..l..',
  '..lgl.lgPpgllgl.',
  '..dgglggPpggggd.',
  '...ddgggPpgddd..',
  '.....dgdPpdg....',
  '....lggtttggl...',
  '...lgggdPpddggl.',
  '...dggd.Ppdggd..',
  '....dd..Pp.dd...',
  '........Pp......',
  '.......dPpd.....',
  '........Pp......',
];
// and the top block: on up to the stake's top
const VINE_TOP = [
  '........kk......',
  '.......lPpl.....',
  '......lgPpgl....',
  '.....lggPpggl...',
  '..l..dgtttgd..l.',
  '.lgl.lgdPpgl.lgl',
  '.dggggdgPpgdgggd',
  '..ddgggdPpdggdd.',
  '....dgg.Ppggd...',
  '...lggd.Ppdggl..',
  '..lgggdttttgggl.',
  '..dggd..Ppddggd.',
];

/** A climber's four stages and its top half, flowers then fruit stamped on. */
function climber(pal: Pal, flowers: [number, number, string[]][], fruitLow: [number, number, string[]][], fruitTop: [number, number, string[]][], flowersTop: [number, number, string[]][], top = VINE_TOP) {
  const stages: Stages = [
    { palette: pal, rows: SPROUT },
    { palette: pal, rows: YOUNG_VINE },
    { palette: pal, rows: stamps(VINE_LOW, flowers) },
    { palette: pal, rows: stamps(VINE_LOW, fruitLow) },
  ];
  const tops: [Sprite, Sprite] = [
    { palette: pal, rows: stamps(top, flowersTop) },
    { palette: pal, rows: stamps(top, fruitTop) },
  ];
  return { stages, top: tops };
}

const bloom = (c: string) => [c];

// tomato: yellow flowers, then red fruit in twos and threes
const TOMATO: Pal = { ...LEAF, ...WOOD, ...FLOWER, R: [240, 88, 64], r: [206, 44, 34], K: [138, 24, 22], c: [70, 128, 50] };
const tomato3 = ['.c.', 'RRr', 'Rrr', 'rrK'];
const tomatoSmall = ['c.', 'Rr', 'rK'];
export const tomato = climber(TOMATO,
  [[3, 6, bloom('y')], [12, 5, bloom('y')], [5, 10, bloom('y')], [12, 10, bloom('y')]],
  [[2, 5, tomato3], [11, 6, tomato3], [4, 10, tomatoSmall], [12, 10, tomatoSmall]],
  [[2, 5, tomato3], [12, 5, tomatoSmall], [4, 8, tomatoSmall], [11, 8, tomato3]],
  [[2, 6, bloom('y')], [13, 6, bloom('y')], [5, 9, bloom('y')]],
);
export const tomatoItem: Sprite = { palette: { ...TOMATO, o: [96, 16, 14], q: [36, 76, 28], h: [252, 170, 150] }, rows: [
  '................',
  '.......qq.......',
  '.....qqccqq.....',
  '....oqcqqcqo....',
  '...oRRqccqrro...',
  '..oRhRRqqRrrKo..',
  '..oRhRRRRrrrKo..',
  '..oRRRRrrrrrKo..',
  '..oRRrrrrrrrKo..',
  '..oRrrrrrrrKKo..',
  '..orrrrrrrKKKo..',
  '...orrrrrKKKo...',
  '....oKKKKKKo....',
  '.....oooooo.....',
  '................',
  '................',
] };

// peas: white flowers, then hanging pods
const PEA: Pal = { ...LEAF, ...WOOD, ...FLOWER, G: [222, 244, 162], h: [190, 228, 120], H: [128, 176, 70], v: [200, 160, 220], e: [36, 70, 26] };
// pale pods with a dark edge, so they show against the leaves
const pod = ['eG', 'eh', 'eh', 'eH', '.e'];
export const peas = climber(PEA,
  [[3, 5, bloom('w')], [12, 6, bloom('v')], [4, 10, bloom('w')], [13, 10, bloom('w')]],
  [[2, 5, pod], [12, 6, pod], [4, 10, pod]],
  [[1, 5, pod], [12, 5, pod], [3, 8, pod]],
  [[2, 6, bloom('w')], [13, 6, bloom('v')], [4, 9, bloom('w')]],
);
export const peasItem: Sprite = { palette: { ...PEA, o: [40, 74, 26], c: [70, 128, 50], B: [240, 252, 196], G: [190, 228, 120], h: [150, 200, 90], H: [100, 150, 56] }, rows: [
  '................',
  '............oo..',
  '...........oco..',
  '..........oGho..',
  '.........oGBho..',
  '........oGhHHo..',
  '.......oGBhho...',
  '......oGhHHo....',
  '.....oGBhho.....',
  '....oGhHHo......',
  '...oGBhho.......',
  '..oGhhHo........',
  '..ohHHo.........',
  '...ooo..........',
  '................',
  '................',
] };

// cucumber: yellow flowers, then long striped cucumbers
const CUKE: Pal = { ...LEAF, ...WOOD, ...FLOWER, C: [62, 108, 46], c: [40, 80, 32], K: [22, 46, 18], s: [168, 204, 112] };
// dark green and striped, two wide, so they show against the leaves
const cucumber = ['Cc', 'sc', 'cs', 'sc', 'cK', 'KK'];
export const cucumberCrop = climber(CUKE,
  [[3, 5, bloom('y')], [12, 6, bloom('y')], [4, 10, bloom('y')], [12, 10, bloom('y')]],
  [[2, 5, cucumber], [12, 5, cucumber], [5, 9, ['Cc', 'sK', 'KK']]],
  [[1, 5, cucumber], [13, 5, cucumber], [4, 8, ['Cc', 'sK', 'KK']]],
  [[2, 6, bloom('y')], [13, 6, bloom('y')], [4, 9, bloom('y')]],
);
export const cucumberItem: Sprite = { palette: { ...CUKE, C: [96, 158, 62], c: [58, 116, 40], K: [34, 74, 26], s: [176, 210, 120], o: [22, 50, 18], y: [240, 206, 72] }, rows: [
  '................',
  '............ooy.',
  '...........oCCo.',
  '..........oCscKo',
  '.........oCsccKo',
  '........oCsccKo.',
  '.......oCscsKo..',
  '......oCsccKo...',
  '.....oCsccKo....',
  '....oCscsKo.....',
  '...oCsccKo......',
  '..oCsccKo.......',
  '..occcKo........',
  '...oKKo.........',
  '....oo..........',
  '................',
] };

// grapes: the vine grows up a post to a trellis bar it spreads along, with bunches hanging under it
const GRAPE: Pal = { ...LEAF, ...WOOD, V: [150, 92, 186], v: [104, 56, 140], n: [62, 30, 88], q: [186, 196, 92] };
const GRAPE_TOP = [
  'PPPPPPPPPPPPPPPP',
  'pppppppPppppppppp'.slice(0, 16),
  '.lggl..lPpl.lggl',
  'lgggglgggPgllggg',
  'dgdgggdggPgdggdg',
  '.ddggd.dgPdgdd..',
  '....d...gPg.....',
  '.......lgPpgl...',
  '......lggPpggl..',
  '.......dgPpgd...',
  '........gPp.....',
  '.......dgPpd....',
];
const bunch = ['VvV', 'vVv', 'VvV', '.v.'];
export const grapes = climber(GRAPE,
  [[4, 6, ['q']], [11, 7, ['q']], [3, 11, ['q']]],
  [[3, 6, ['Vv', 'vn', '.n']], [11, 10, ['Vv', 'vn']]],
  [[1, 4, bunch], [11, 4, bunch], [5, 5, ['Vv', 'vn', 'n.']]],
  [[2, 4, ['q', 'q']], [12, 4, ['q', 'q']], [6, 5, ['q']]],
  GRAPE_TOP,
);
export const grapesItem: Sprite = { palette: { ...GRAPE, o: [36, 16, 52], c: [70, 128, 50], b: [92, 70, 46], h: [196, 160, 220] }, rows: [
  '................',
  '.......bb.cc....',
  '........bccc....',
  '......ooboo.....',
  '.....oVhVVVo....',
  '....oVhVVvVvo...',
  '....oVVvVVvVo...',
  '....ovVVvVvno...',
  '.....oVvVVno....',
  '.....ovVvVno....',
  '......oVvno.....',
  '......ovVno.....',
  '.......ono......',
  '........o.......',
  '................',
  '................',
] };

// ---------------------------------------------------------------------------------------------------- corn

const CORN: Pal = { ...LEAF, Y: [250, 214, 88], j: [222, 174, 52], J: [170, 124, 30], c: [150, 184, 92], C: [110, 150, 66], T: [214, 182, 110], u: [170, 136, 70] };
const STALK_LOW = [
  '.......gg.......',
  '..l....gg....l..',
  '..lg...gg...gl..',
  '...lg..gg..gl...',
  '....lg.gg.gl....',
  '.....lggggl.....',
  '......dggd......',
  '.l.....gg.....l.',
  '.lg....gg....gl.',
  '..lgg..gg..ggl..',
  '....lggggggl....',
  '......dggd......',
  '.......gg.......',
  '......dggd......',
  '.......gg.......',
  '.......gg.......',
];
const STALK_TOP = [
  '.......l........',
  '.......gl.......',
  '.......gg.......',
  '.l.....gg.......',
  '.lg....gg....l..',
  '..lg...gg...gl..',
  '...lgg.gg.ggl...',
  '.....lggggl.....',
  '.......gg.......',
  '..l....gg....l..',
  '..lgg..gg..ggl..',
  '....lggggggl....',
  '......dggd......',
  '.......gg.......',
];
const tassel = ['T.T.T', '.uTu.', '..u..'];
const ear = ['.C', 'cY', 'cY', 'cj', 'cJ', '.c'];
export const corn: Stages = [
  { palette: CORN, rows: SPROUT },
  { palette: CORN, rows: ['.......l........', '..l....gl...l...', '..lg...gg..gl...', '...lg..gg.gl....', '....lggggl......', '.l.....gg....l..', '.lgg...gg..ggl..', '...lgggggggl....', '......dggd......'] },
  { palette: CORN, rows: STALK_LOW },
  { palette: CORN, rows: stamps(STALK_LOW, [[9, 1, ['C.', 'cC', 'cc', 'cC', '.c']], [5, 7, ['.C', 'Cc', 'cc', 'Cc', 'c.']]]) },
];
export const cornTop: [Sprite, Sprite] = [
  { palette: CORN, rows: STALK_TOP },
  { palette: CORN, rows: stamps(['................', '................', ...STALK_TOP.slice(1)], [[5, 0, tassel], [9, 7, ear]]) },
];
// ripe ears in the lower block too
corn[3] = { palette: CORN, rows: stamps(STALK_LOW, [[9, 1, ear], [5, 7, ['C.', 'Yc', 'Yc', 'jc', 'Jc', 'c.']]]) };

export const cornItem: Sprite = { palette: { ...CORN, o: [90, 62, 14], q: [46, 90, 34], h: [255, 240, 160] }, rows: [
  '................',
  '..........qq....',
  '.........qCq....',
  '.......ooqCq....',
  '......ohYoCq....',
  '.....ohYjYoq....',
  '....oYYjYjoq....',
  '...oYjYjYJqq....',
  '..oYjYjYJoCq....',
  '..ojYjYJoCq.....',
  '..oYjYJoCq......',
  '...oJJoCq.......',
  '...qqCCq........',
  '..qCCqq.........',
  '..qqq...........',
  '................',
] };

// ---------------------------------------------------------------------------------------------------- pineapple

const PINE: Pal = { D: [44, 90, 70], d: [62, 118, 86], g: [88, 150, 104], l: [124, 182, 128], L: [166, 212, 160],
  Y: [246, 200, 70], y: [214, 154, 40], J: [150, 96, 26], f: [232, 108, 150], F: [250, 160, 190] };
const ROSETTE = [
  '.l............l.',
  '..lg........gl..',
  '...dg.l..l.gd...',
  '.l..dglggldg..l.',
  '.dgg.dggggd.ggd.',
  '...ddddggdddd...',
];
export const pineapple: Stages = [
  { palette: PINE, rows: ['.....l...l......', '......gl.g......', '.......dd.......'] },
  { palette: PINE, rows: ['...l.......l....', '....lg..l.gl....', '..l..dglgld..l..', '..dgg.dggd.ggd..', '....ddddddddd...'] },
  { palette: PINE, rows: ['.......l........', '......lgl.......', '......FfF.......', '......fFf.......', '.......f........', ...ROSETTE] },
  { palette: PINE, rows: [
    '......lLl.......',
    '.....lg.gl......',
    '......lgl.......',
    '.....JYyYJ......',
    '.....YyYyY......',
    '.....yYyYy......',
    '.....YyYyY......',
    '.....JYyYJ......',
    '......JJJ.......',
    ...ROSETTE,
  ] },
];
export const pineappleItem: Sprite = { palette: { ...PINE, o: [92, 56, 14], q: [30, 70, 50], h: [255, 232, 150] }, rows: [
  '.......q........',
  '....q..lq..q....',
  '....lq.Lq.ql....',
  '.....lqlqlq.....',
  '......qgLq......',
  '.....ooqqoo.....',
  '....oYhYyYJo....',
  '...oYhyYyYyJo...',
  '...oyYyYyYyJo...',
  '...oYyYyYyYJo...',
  '...oyYyYyYyJo...',
  '...oYyYyYyJJo...',
  '...oJyYyYyJJo...',
  '....oJJyJJJo....',
  '.....ooooooo....',
  '................',
] };

// ---------------------------------------------------------------------------------------------------- seeds

const seedsOf = (pal: Pal): Sprite => ({ palette: pal, rows: [
  '................',
  '................',
  '................',
  '.........oo.....',
  '........obao....',
  '...oo...oaco....',
  '..obao...oo.....',
  '..oaco.....oo...',
  '...oo.....obao..',
  '.....oo...oaco..',
  '....obao...oo...',
  '....oaco........',
  '.....oo.........',
  '................',
  '................',
  '................',
] });
export const tomatoSeeds = seedsOf({ o: [120, 96, 50], a: [228, 214, 156], b: [248, 240, 200], c: [196, 176, 112] });
export const cucumberSeeds = seedsOf({ o: [128, 116, 74], a: [238, 230, 196], b: [252, 250, 232], c: [208, 196, 150] });
export const grapeSeeds = seedsOf({ o: [64, 36, 20], a: [150, 98, 56], b: [192, 140, 92], c: [112, 70, 40] });
export const cornSeeds = seedsOf({ o: [140, 96, 20], a: [248, 206, 80], b: [255, 232, 150], c: [220, 168, 50] });
export const pineappleSeeds = seedsOf({ o: [36, 24, 16], a: [96, 70, 50], b: [132, 104, 80], c: [70, 50, 34] });

// ---------------------------------------------------------------------------------------------------- rice

// rice is planted in water one block deep and stands on the water: its stems are drawn to the bottom of the picture,
// which sits a few pixels lower than other crops' so they dip into the water (`water` on the crop)
const RICE: Pal = { ...LEAF, Y: [236, 204, 110], y: [204, 166, 70], J: [156, 120, 46], h: [196, 214, 120] };
export const rice: Stages = [
  { palette: RICE, rows: [
    '.......l........',
    '....l..g...l....',
    '....g..g..lg....',
    '.....g.g.g......',
    '.....g.g.g......',
  ] },
  { palette: RICE, rows: [
    '..l.......l.....',
    '..g...l...g..l..',
    '...g..g..g...g..',
    '...g..g..g..g...',
    '....g.g..g.g....',
    '....g.gl.g.g....',
    '.....ggg.gg.....',
    '.....g.g.g......',
    '.....g.g.g......',
  ] },
  { palette: RICE, rows: [
    '...h.....h......',
    '..hl.....lh..h..',
    '..lg..l...g..l..',
    '..g...g..hg..g..',
    '...g..gh.g..g...',
    '...g..g..g..g...',
    '....g.g..g.g....',
    '....g.gl.g.g....',
    '.l...ggg.gg...l.',
    '..g..g.g.g...g..',
    '...g.g.g.g..g...',
    '....gg.g.g.g....',
    '.....g.g.gg.....',
    '.....g.g.g......',
  ] },
  { palette: RICE, rows: [
    '....YY....YY....',
    '..YYyJ...YyJY...',
    '.Yy..l..Yl..yY..',
    '.y...g.Y.g...J..',
    '.J..Yg.y.gY..y..',
    '...Yy.gJ.g.yY...',
    '...J..g..g..J...',
    '....g.g..g.g....',
    '....g.gl.g.g....',
    '.l...ggg.gg...l.',
    '..g..g.g.g...g..',
    '...g.g.g.g..g...',
    '....gg.g.g.g....',
    '.....g.g.gg.....',
    '.....g.g.g......',
  ] },
];

export const riceItem: Sprite = { palette: { o: [120, 104, 72], W: [252, 250, 240], w: [230, 224, 206], c: [196, 186, 160] }, rows: [
  '................',
  '................',
  '................',
  '......oo.oo.....',
  '....ooWwoWwoo...',
  '...oWwcoWwcWwo..',
  '..oWwcWwocWwcwo.',
  '..owcWwcWwoWwco.',
  '.oWwoWwcWwcWwcwo',
  '.owcWwcWwcoWwcco',
  '.oWwcWwocWwcWwco',
  '..ocWwcWwcWwcco.',
  '...ooccocccoo...',
  '.....oooooo.....',
  '................',
  '................',
] };
