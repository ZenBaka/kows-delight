// The garden crops, batch one: lettuce, radish, onion, garlic, broccoli and
// eggplant, each in four stages and with its produce and seeds, drawn a pixel at a time like the cabbage in kitchen.ts.
import type { Rgb } from './textures';
import type { Sprite } from './kitchen';

type Pal = Record<string, Rgb>;
type Stages = [Sprite, Sprite, Sprite, Sprite];

// leaves shared by most of the garden: darkest to lightest, light from the top left
const LEAF: Pal = { D: [42, 84, 36], d: [61, 112, 44], g: [88, 146, 56], l: [124, 180, 74], L: [160, 206, 98], s: [104, 132, 58] };
// the blue-green of alliums (onion and garlic)
const ALLIUM: Pal = { D: [40, 82, 70], d: [58, 108, 88], g: [84, 138, 108], l: [120, 172, 132], L: [160, 202, 160] };
// an item's rim, a dark green
const EDGE: Pal = { o: [36, 62, 30] };
// seeds: small, rounded, a highlight top left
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

// ---------------------------------------------------------------------------------------------------- lettuce

const LETTUCE: Pal = { ...LEAF, p: [196, 228, 134], w: [226, 244, 180], v: [168, 210, 112] };

export const lettuce: Stages = [
  { palette: LETTUCE, rows: [
    '.....l....l.....',
    '....lgl..lgl....',
    '.....g....g.....',
  ] },
  { palette: LETTUCE, rows: [
    '......L..L......',
    '...LL.lLLl.LL...',
    '..LlglLggLlglL..',
    '...dgggggggggd..',
    '....ddd..ddd....',
  ] },
  { palette: LETTUCE, rows: [
    '...L.L.LL.L.L...',
    '..LlLlLwwLlLlL..',
    '.LlgglpwwplgglL.',
    '.lgggllppllgggl.',
    '.dggglvpvplgggd.',
    '..ddggvppvggdd..',
    '...DDdddddddDD..',
  ] },
  { palette: LETTUCE, rows: [
    '..L.LL.LL.LL.L..',
    '.LwLlLwppwLlLwL.',
    'LlggLpwwwwpLggLL',
    'lggglpwwwwplgggl',
    'dgggpvwpwwvpgggd',
    'dggdpvpppvppdggd',
    '.dgdgpvppvpgdgd.',
    '.dddgggvvgggddd.',
    '..DDdddddddddDD.',
  ] },
];

export const lettuceItem: Sprite = { palette: { ...LETTUCE, ...EDGE }, rows: [
  '................',
  '....o.oo.oo.o...',
  '...oLoLLoLLoLo..',
  '..oLwLwppwLwLLo.',
  '.oLlpwwwwwwplLo.',
  '.oggpwwpwwwpggo.',
  'olggpvwwwwvpggo.',
  'ogglpvpwwpvplggo',
  'oggdpppvvpppdggo',
  'odgdgpvppvpgdgdo',
  '.odddgpvvpgdddo.',
  '..oDddggggddDo..',
  '...ooDDddDDoo...',
  '.....oooooo.....',
  '................',
  '................',
] };

// ---------------------------------------------------------------------------------------------------- radish

const RADISH: Pal = { ...LEAF, r: [224, 74, 104], R: [244, 128, 150], k: [168, 44, 74], W: [240, 236, 228], c: [196, 190, 180] };

export const radish: Stages = [
  { palette: RADISH, rows: [
    '......l..l......',
    '.....lg..gl.....',
    '.......ss.......',
  ] },
  { palette: RADISH, rows: [
    '....l......l....',
    '...lgl.ll.lgl...',
    '....lgllglgl....',
    '.....dgggd......',
    '.......ss.......',
  ] },
  { palette: RADISH, rows: [
    '..l...l..l...l..',
    '.lgl.lgllgl.lgl.',
    '.lggllgggglllgl.',
    '..dgglggggldgd..',
    '...ddgggggdd....',
    '......dsd.......',
    '......RrR.......',
  ] },
  { palette: RADISH, rows: [
    '.l...l....l...l.',
    'lgl.lgl..lgl.lgl',
    'lggllggllgglLggl',
    '.dggdgggggggdgd.',
    '..ddgggddgggdd..',
    '....dddsgddd....',
    '.....RRrrRr.....',
    '.....Rrrrrk.....',
  ] },
];

export const radishItem: Sprite = { palette: { ...RADISH, ...EDGE, q: [110, 30, 50] }, rows: [
  '................',
  '.....oo...oo....',
  '....olgo.olgo...',
  '....oglgoglgo...',
  '.....oglgglo....',
  '......osgso.....',
  '.....qRRRrrq....',
  '....qRRRrrrrq...',
  '....qRRrrrrkq...',
  '....qRrrrrrkq...',
  '.....qrrrrkq....',
  '......qkkkq.....',
  '.......qcq......',
  '.......qWq......',
  '........q.......',
  '................',
] };

export const radishSeeds = seedsOf({ o: [92, 52, 40], a: [196, 150, 112], b: [230, 196, 156], c: [150, 108, 78] });

// ---------------------------------------------------------------------------------------------------- onion

const ONION: Pal = { ...ALLIUM, b: [214, 160, 92], B: [236, 196, 132], k: [168, 116, 62], P: [226, 214, 176] };

export const onion: Stages = [
  { palette: ONION, rows: [
    '......l...l.....',
    '......g...g.....',
    '......g...g.....',
  ] },
  { palette: ONION, rows: [
    '....l...l...l...',
    '....g..lg...g...',
    '....gl.g...lg...',
    '.....g.g..lg....',
    '.....dgd.dg.....',
    '......ddgd......',
  ] },
  { palette: ONION, rows: [
    '...l....l....l..',
    '...g...lg...lg..',
    '...gl..g...lg...',
    '....g..g..lg....',
    '....gl.g.lg.....',
    '.....g.gdg......',
    '.....dgdgd......',
    '......dgd.......',
    '.....BbbbB......',
  ] },
  { palette: ONION, rows: [
    '..l.....l.....l.',
    '..g....lg....lg.',
    '..gl...g....lg..',
    '...g...g...lg...',
    '...gl..g..lg....',
    '....g..g.lg.....',
    '....dg.gdg......',
    '.....dgdgd......',
    '......dkd.......',
    '....BBbbbbk.....',
    '...BBbbbbbbk....',
  ] },
];

export const onionItem: Sprite = { palette: { ...ONION, o: [92, 60, 30], q: [138, 92, 46] }, rows: [
  '................',
  '.......ol.......',
  '.......og.......',
  '......okko......',
  '.....oBbbko.....',
  '....oBBbbbko....',
  '...oBBPbbbbko...',
  '...oBPbbbbbko...',
  '...oBbbbbbbko...',
  '...obbbbbbqko...',
  '....obbbbqko....',
  '....okbbqkko....',
  '.....okkkko.....',
  '......oPPo......',
  '.......oo.......',
  '................',
] };

// ---------------------------------------------------------------------------------------------------- garlic

const GARLIC: Pal = { ...ALLIUM, W: [242, 238, 228], c: [214, 208, 196], k: [176, 168, 156], p: [190, 150, 176] };

export const garlic: Stages = [
  { palette: GARLIC, rows: [
    '.......l........',
    '.......g........',
    '.......g........',
  ] },
  { palette: GARLIC, rows: [
    '.....l...l......',
    '.....gl.lg......',
    '......g.g.......',
    '......dgd.......',
    '.......d........',
  ] },
  { palette: GARLIC, rows: [
    '...l.........l..',
    '...gl..l....lg..',
    '....gl.g...lg...',
    '.....g.g..lg....',
    '.....gl.glg.....',
    '......dgdd......',
    '......dgd.......',
    '......cWc.......',
  ] },
  { palette: GARLIC, rows: [
    '..l....l.....l..',
    '..gl...gl...lg..',
    '...gl...g..lg...',
    '....g...g.lg....',
    '....gl..glg.....',
    '.....gl.gg......',
    '......dggd......',
    '......dgd.......',
    '.....cWWWc......',
    '....cWWcWWk.....',
  ] },
];

export const garlicItem: Sprite = { palette: { ...GARLIC, o: [112, 104, 96] }, rows: [
  '................',
  '.......oo.......',
  '.......oko......',
  '......okko......',
  '.....oWWcko.....',
  '....oWWcWWko....',
  '...oWWWcWWWko...',
  '...oWWcWWcWko...',
  '...oWpcWWcpko...',
  '...okWcWWckko...',
  '....okWccWko....',
  '.....okkkko.....',
  '......okcko.....',
  '.......oko......',
  '................',
  '................',
] };

// ---------------------------------------------------------------------------------------------------- broccoli

const BROC: Pal = { D: [34, 70, 52], d: [48, 96, 70], g: [70, 128, 92], l: [104, 160, 118], L: [140, 190, 146], s: [128, 168, 104], f: [62, 120, 52], F: [92, 156, 66], h: [132, 188, 88] };

export const broccoli: Stages = [
  { palette: BROC, rows: [
    '.....l....l.....',
    '....lgl..lgl....',
    '.....s....s.....',
  ] },
  { palette: BROC, rows: [
    '...l........l...',
    '..lgl..ll..lgl..',
    '...dgllggllgd...',
    '....ddgssgdd....',
    '......dssd......',
  ] },
  { palette: BROC, rows: [
    '.l............l.',
    'lgl...l..l...lgl',
    '.dgl.lgllgl.lgd.',
    '..dglggFFgglgd..',
    '...dgggffgggd...',
    '....ddgssgdd....',
    '......dssd......',
    '......dssd......',
  ] },
  { palette: BROC, rows: [
    '......hhFh......',
    '.l..hFhFFhFh..l.',
    'lgl.FhFFhFFf.lgl',
    '.dglfFfFffFflgd.',
    '..dgdffsfsffgd..',
    '..dgggdsssdggd..',
    '...dggdsssdgd...',
    '....dddsssddd...',
    '......dssd......',
    '......dssd......',
  ] },
];

export const broccoliItem: Sprite = { palette: { ...BROC, o: [26, 52, 30], S: [168, 204, 132] }, rows: [
  '................',
  '.....ooooo......',
  '...oohhFhFoo....',
  '..ohFhFFhFFho...',
  '.ohFFhFFFhFFfo..',
  '.oFhFfFhFfFFfo..',
  '.ofFfFffFfFffo..',
  '..offfsffsffo...',
  '...oofsSsfoo....',
  '.....osSso......',
  '.....osSso......',
  '.....osSso......',
  '.....ossso......',
  '......ooo.......',
  '................',
  '................',
] };

export const broccoliSeeds = seedsOf({ o: [52, 40, 36], a: [120, 96, 84], b: [160, 134, 118], c: [88, 70, 62] });

// ---------------------------------------------------------------------------------------------------- eggplant

const EGGPLANT: Pal = { ...LEAF, e: [104, 52, 120], E: [146, 88, 164], x: [64, 30, 80], y: [190, 150, 200], c: [84, 118, 50], C: [110, 150, 66] };

export const eggplant: Stages = [
  { palette: EGGPLANT, rows: [
    '.....l....l.....',
    '....lgl..lgl....',
    '.....s....s.....',
  ] },
  { palette: EGGPLANT, rows: [
    '....l......l....',
    '...lgl.ll.lgl...',
    '..lggdlggldggl..',
    '...ddgdssdgdd...',
    '......dssd......',
    '.......ss.......',
  ] },
  { palette: EGGPLANT, rows: [
    '...l...ll...l...',
    '..lgl.lggl.lgl..',
    '.lgggllggllgggl.',
    '.dgggdgggdgggd..',
    '..ddgdsggdgdd...',
    '....ddsssyd.....',
    '......sss.......',
    '.......s........',
    '.......s........',
  ] },
  { palette: EGGPLANT, rows: [
    '..l....ll....l..',
    '.lgl..lggl..lgl.',
    'lggglllggllgggl.',
    'dgggdlgggldgggd.',
    '.dgCcdgsggdcCgd.',
    '..dEcdssssdcEd..',
    '..EEedsssdeEEe..',
    '..Eyeed.s.eyEe..',
    '..Eeeex.s.eEee..',
    '..eeexx.s.eeex..',
    '...exx..s..exx..',
  ] },
];

export const eggplantItem: Sprite = { palette: { ...EGGPLANT, o: [44, 20, 56], q: [52, 78, 34] }, rows: [
  '................',
  '..........qq....',
  '.........qCcq...',
  '........qCccq...',
  '.......oCccqo...',
  '......oEEcceo...',
  '.....oEyEeeeo...',
  '....oEyEeeeexo..',
  '...oEyEeeeeexo..',
  '...oEEeeeeexo...',
  '..oEEeeeeexxo...',
  '..oEeeeeexxo....',
  '..oeeeeexxo.....',
  '...oexxxxo......',
  '....oooo........',
  '................',
] };

export const eggplantSeeds = seedsOf({ o: [96, 84, 52], a: [214, 196, 142], b: [238, 226, 186], c: [176, 158, 108] });
export const lettuceSeeds = seedsOf({ o: [62, 56, 44], a: [150, 140, 118], b: [196, 188, 164], c: [112, 104, 86] });
