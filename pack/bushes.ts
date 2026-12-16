// The garden crops, batch two: the bushes that are picked and stay planted
// (strawberry, blueberry, chili pepper, bell pepper, coffee and tea). A picked bush goes back to flowering (stage 2)
// and fruits again. Each crop's stages share a bush, with its own flowers and fruit stamped on, so they read as one
// plant growing.
import type { Rgb } from './textures';
import type { Sprite } from './kitchen';

type Pal = Record<string, Rgb>;
type Stages = [Sprite, Sprite, Sprite, Sprite];

const LEAF: Pal = { D: [42, 84, 36], d: [61, 112, 44], g: [88, 146, 56], l: [124, 180, 74], L: [160, 206, 98], s: [92, 70, 46] };
const DARK_LEAF: Pal = { D: [30, 64, 34], d: [44, 88, 44], g: [64, 118, 58], l: [94, 150, 76], L: [132, 182, 98], s: [92, 70, 46] };
const FLOWER: Pal = { w: [246, 244, 236], y: [240, 206, 72] };

/** Puts a small picture on rows, '.' in the stamp leaving what's there. */
function stamp(rows: string[], x: number, y: number, art: string[]): string[] {
  const out = rows.slice();
  art.forEach((line, dy) => {
    const r = out[y + dy];
    if (r === undefined) return;
    let row = r.split('');
    [...line].forEach((ch, dx) => { if (ch !== '.' && row[x + dx] !== undefined) row[x + dx] = ch; });
    out[y + dy] = row.join('');
  });
  return out;
}
const stamps = (rows: string[], list: [number, number, string[]][]) => list.reduce((r, [x, y, a]) => stamp(r, x, y, a), rows);

// a sprout, a young bush and the grown bush every bush crop shares
const SPROUT = [
  '......l..l......',
  '.....lgllgl.....',
  '.......ss.......',
];
const YOUNG = [
  '......l..l......',
  '....lLlglLl.....',
  '...lgggglgggl...',
  '...dggggggggd...',
  '....dddgsddd....',
  '.......ss.......',
];
const BUSH = [
  '.....l.ll.l.....',
  '...lLlglLglLl...',
  '..lgglgggglggl..',
  '.lggglgggglgggl.',
  '.dggggggggggggd.',
  '.dgdgggdgggdgdd.',
  '..ddgggggggggd..',
  '...dddgddgdddd..',
  '.....ddsddd.....',
  '......s.s.......',
];
// a tall, upright bush (peppers, coffee, tea)
const TALL = [
  '......l.l.......',
  '....lLlglLl.....',
  '...lgglgglgl....',
  '..lgggglggggl...',
  '..dggglggglgd...',
  '.lgggggdgggggl..',
  '.dgdgggggggdgd..',
  '..ddggddggggd...',
  '...ddggsggdd....',
  '.....dd.sd......',
  '.......s.s......',
  '.......s.s......',
];
const flower = ['.w.', 'wyw', '.w.'];

// ---------------------------------------------------------------------------------------------------- strawberry

const STRAW: Pal = { ...LEAF, ...FLOWER, R: [246, 92, 92], r: [214, 48, 52], k: [150, 26, 36], c: [70, 128, 50], Y: [250, 226, 120] };
// strawberries grow low and spread, the fruit hanging over the edge
const LOW = [
  '...l..l..l..l...',
  '..lgllglLglLgl..',
  '.lgggLggglgggLl.',
  '.dgglggggggglgd.',
  '..ddgddggddgdd..',
  '....dd.ss.dd....',
];
const berry = ['.c.', 'RrR', 'rYr', '.k.'];

export const strawberry: Stages = [
  { palette: STRAW, rows: SPROUT },
  { palette: STRAW, rows: ['......l..l......', '...lglLlglLgl...', '..lggglggglggl..', '...ddgddsgddd...'] },
  { palette: STRAW, rows: stamps(LOW, [[2, 0, ['w.', 'y.']], [7, 1, ['w']], [12, 0, ['.w', '.y']], [5, 2, ['y']]]) },
  { palette: STRAW, rows: stamps([...LOW, '................'], [[0, 3, berry], [6, 3, berry], [12, 3, berry], [9, 1, ['w']]]) },
];

export const strawberryItem: Sprite = { palette: { ...STRAW, o: [96, 18, 28], q: [40, 80, 30] }, rows: [
  '................',
  '.......qq.......',
  '....qqqccqqq....',
  '...qcccccccq....',
  '...ooqcqcqoo....',
  '..oRRRrqRrrro...',
  '..oRYRrrrYrro...',
  '..oRRrrYrrrko...',
  '...oRrrrrYrko...',
  '...orYrrrrko....',
  '....orrrYkko....',
  '.....orrkko.....',
  '......okko......',
  '.......oo.......',
  '................',
  '................',
] };

// ---------------------------------------------------------------------------------------------------- blueberry

const BLUE: Pal = { ...DARK_LEAF, ...FLOWER, B: [118, 150, 222], b: [66, 92, 178], n: [38, 50, 116], P: [176, 196, 236] };
const cluster = ['Bb.', 'bnB', '.bn'];

export const blueberry: Stages = [
  { palette: BLUE, rows: SPROUT },
  { palette: BLUE, rows: YOUNG },
  { palette: BLUE, rows: stamps(BUSH, [[2, 2, ['w']], [6, 1, ['w']], [11, 3, ['w']], [4, 5, ['w']], [9, 4, ['w']], [13, 1, ['w']]]) },
  { palette: BLUE, rows: stamps(BUSH, [[2, 2, cluster], [7, 1, cluster], [11, 3, cluster], [4, 5, cluster], [9, 5, ['Bb', 'nb']]]) },
];

export const blueberriesItem: Sprite = { palette: { ...BLUE, o: [24, 30, 70], c: [70, 92, 60] }, rows: [
  '................',
  '................',
  '......oooo......',
  '.....oBPbbo.....',
  '...ooBBbbbnoo...',
  '..oBPbbnonBPbo..',
  '..oBBbbnooBbbo..',
  '..obbbnoBPbbno..',
  '...onnoBBbbbno..',
  '...oBPbobbbnno..',
  '...oBBbbonnno...',
  '...obbbnno.oo...',
  '....onnno.......',
  '.....ooo........',
  '................',
  '................',
] };

// ---------------------------------------------------------------------------------------------------- chili pepper

const CHILI: Pal = { ...LEAF, ...FLOWER, R: [240, 84, 60], r: [204, 36, 30], k: [134, 20, 22], c: [70, 128, 50] };
const chili = ['c', 'R', 'r', 'r', 'k'];

export const chiliPepper: Stages = [
  { palette: CHILI, rows: SPROUT },
  { palette: CHILI, rows: YOUNG },
  { palette: CHILI, rows: stamps(TALL, [[3, 3, ['w']], [8, 2, ['w']], [11, 4, ['w']], [5, 6, ['w']], [10, 6, ['w']]]) },
  { palette: CHILI, rows: stamps(TALL, [[3, 4, chili], [6, 6, chili], [9, 3, chili], [11, 5, chili], [4, 1, ['c', 'R', 'r', 'k']]]) },
];

export const chiliItem: Sprite = { palette: { ...CHILI, o: [92, 14, 16], q: [40, 80, 30] }, rows: [
  '................',
  '..........qq....',
  '.........qcq....',
  '........qcq.....',
  '.......ocqo.....',
  '......oRRro.....',
  '......oRrro.....',
  '.....oRRrro.....',
  '.....oRrrko.....',
  '....oRrrko......',
  '....oRrrko......',
  '...oRrrko.......',
  '...orrko........',
  '..orkko.........',
  '..okoo..........',
  '..oo............',
] };

// ---------------------------------------------------------------------------------------------------- bell pepper

const BELL: Pal = { ...LEAF, ...FLOWER, R: [234, 70, 56], r: [196, 36, 30], k: [140, 22, 20], Y: [250, 212, 76], j: [220, 168, 40], J: [168, 120, 24], G: [120, 186, 72], h: [80, 144, 48], H: [52, 104, 34], c: [70, 128, 50] };
const red = ['.c.', 'RRr', 'Rrr', 'rrk', '.k.'];
const yellow = ['.c.', 'YYj', 'Yjj', 'jjJ', '.J.'];
const green = ['.c.', 'GGh', 'Ghh', 'hhH', '.H.'];

export const bellPepper: Stages = [
  { palette: BELL, rows: SPROUT },
  { palette: BELL, rows: YOUNG },
  { palette: BELL, rows: stamps(TALL, [[3, 3, ['w']], [9, 2, ['w']], [11, 5, ['w']], [5, 6, ['w']]]) },
  { palette: BELL, rows: stamps(TALL, [[2, 3, red], [9, 2, yellow], [6, 6, green], [11, 6, red]]) },
];

export const bellPepperItem: Sprite = { palette: { ...BELL, o: [90, 16, 14], q: [40, 80, 30] }, rows: [
  '................',
  '.......qq.......',
  '.......qcq......',
  '.....ooqcqoo....',
  '....oRRqqrrro...',
  '...oRRRrrrrrko..',
  '...oRwRrrRrrko..',
  '...oRRrrrRrrko..',
  '...oRRrrrRrrko..',
  '...oRrrrrRrrko..',
  '...oRrrrrrrkko..',
  '...orrrkrrrkko..',
  '....orko.rkko...',
  '.....oo..ooo....',
  '................',
  '................',
] };

// ---------------------------------------------------------------------------------------------------- coffee

const COFFEE: Pal = { ...DARK_LEAF, ...FLOWER, R: [222, 64, 56], r: [176, 30, 36], k: [110, 18, 28] };
const cherries = ['Rr', 'rk'];

export const coffee: Stages = [
  { palette: COFFEE, rows: SPROUT },
  { palette: COFFEE, rows: YOUNG },
  { palette: COFFEE, rows: stamps(TALL, [[4, 2, ['w']], [9, 3, ['ww']], [3, 5, ['w']], [11, 5, ['w']], [7, 6, ['ww']]]) },
  { palette: COFFEE, rows: stamps(TALL, [[3, 2, cherries], [9, 3, cherries], [2, 5, cherries], [11, 5, cherries], [6, 6, ['RrR', 'rkr']], [7, 1, ['R']]]) },
];

const BEAN: Pal = { o: [40, 22, 14], b: [118, 72, 40], B: [156, 102, 58], n: [82, 48, 26], l: [190, 140, 88] };
export const coffeeBeansItem: Sprite = { palette: BEAN, rows: [
  '................',
  '................',
  '.....ooo........',
  '....oBlbo.......',
  '...oBbnbbo..ooo.',
  '...obnbbno.oBlbo',
  '....onbno.oBbnbo',
  '..ooo.oo..obbnbo',
  '.oBlbo.....onno.',
  '.oBbnbo.ooo.oo..',
  '.obbnbooBlbo....',
  '..onnbooBbnbo...',
  '...ooo.obbnbo...',
  '........onno....',
  '.........oo.....',
  '................',
] };

// ---------------------------------------------------------------------------------------------------- tea

// tea is picked for its young shoots: the ripe bush is tipped with fresh, pale leaves
const TEA: Pal = { ...DARK_LEAF, ...FLOWER, F: [214, 240, 128], f: [168, 214, 92] };
const shoot = ['F', 'f'];

export const tea: Stages = [
  { palette: TEA, rows: SPROUT },
  { palette: TEA, rows: YOUNG },
  { palette: TEA, rows: stamps(BUSH, [[3, 3, ['w']], [8, 2, ['w']], [12, 4, ['w']], [6, 5, ['w']]]) },
  { palette: TEA, rows: stamps(['................', ...BUSH], [[3, 0, ['.F', 'Ff']], [7, 0, ['F', 'f']], [9, 1, shoot], [12, 1, ['F.', 'fF']], [1, 3, shoot], [14, 3, shoot], [5, 2, ['F']]]) },
];

const LEAVES: Pal = { o: [28, 56, 26], D: [44, 88, 44], g: [70, 128, 58], l: [110, 168, 80], L: [160, 206, 108], s: [110, 140, 70] };
export const teaLeavesItem: Sprite = { palette: LEAVES, rows: [
  '................',
  '..........oo....',
  '.........oLlo...',
  '........oLllgo..',
  '...oo..oLllggo..',
  '..oLlo.oLlgsgo..',
  '..oLllooLlsgDo..',
  '..olllgoolsgDo..',
  '..olllggo.ssDo..',
  '...olsgDo..so...',
  '...ogsgDo.s.....',
  '....osDo.s......',
  '.....so.s.......',
  '......ss........',
  '................',
  '................',
] };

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
export const strawberrySeeds = seedsOf({ o: [120, 80, 20], a: [236, 196, 88], b: [252, 232, 160], c: [196, 150, 52] });
export const chiliSeeds = seedsOf({ o: [120, 92, 40], a: [236, 214, 150], b: [252, 240, 200], c: [204, 176, 108] });
export const bellPepperSeeds = seedsOf({ o: [110, 90, 50], a: [226, 210, 160], b: [246, 238, 208], c: [190, 172, 120] });
export const teaSeeds = seedsOf({ o: [50, 34, 20], a: [126, 90, 56], b: [170, 132, 90], c: [92, 64, 40] });
