// Kow's Delight's plants that aren't crops, all Farmer's Delight's own: rope (hung from
// a block, climbable, tomatoes climb it), the wild crops that grow by themselves, and mushroom colonies on Rich Soil.
// Like the crops they're string (tripwire) states (crops.ts), drawn with Farmer's Delight's models and textures; keys
// are stored in worlds and items, so keep them stable.

import type { KitchenItem, Sprite } from './kitchen';

/** How a string state is drawn: the game's crop shape, a cross like a flower, a hanging rope, or a crop climbing one. */
export type Look = 'crop' | 'cross' | 'rope' | 'rope_crop' | 'model';

/** A plant's string states: one per look, each with Farmer's Delight's block texture (`farmersdelight:block/<name>`). */
export interface PlantBlock { key: string; look: Look; textures: string[] }

export const ROPE: PlantBlock = { key: 'rope', look: 'rope', textures: ['rope'] };

/**
 * Farmer's Delight's wild crops: cross-shaped plants on grass, sand or dirt, which drop their crop when broken (shears
 * keep the plant itself). Drops are [item, least, most, chance]; items are ours or `minecraft:<item>`.
 */
export interface WildPlant { key: string; name: string; drops: [string, number, number, number][] }
export const WILD_PLANTS: WildPlant[] = [
  { key: 'wild_cabbages', name: 'Wild Cabbages', drops: [['cabbage', 1, 1, 0.2], ['cabbage_seeds', 1, 1, 1]] },
  { key: 'wild_onions', name: 'Wild Onions', drops: [['onion', 1, 1, 1], ['minecraft:allium', 1, 3, 1]] },
  { key: 'wild_tomatoes', name: 'Wild Tomatoes', drops: [['tomato', 1, 1, 0.2], ['tomato_seeds', 1, 1, 1]] },
  { key: 'wild_carrots', name: 'Wild Carrots', drops: [['minecraft:carrot', 1, 1, 1]] },
  { key: 'wild_potatoes', name: 'Wild Potatoes', drops: [['minecraft:potato', 1, 1, 1]] },
  { key: 'wild_beetroots', name: 'Wild Beetroots', drops: [['minecraft:beetroot', 1, 1, 0.2], ['minecraft:beetroot_seeds', 1, 1, 1]] },
  { key: 'sandy_shrub', name: 'Sandy Shrub', drops: [['minecraft:beetroot_seeds', 1, 1, 0.125]] },
];

/** Mushroom colonies: four stages, growing only on Rich Soil; shears take a mushroom off a grown one. */
export interface Colony { key: string; name: string; mushroom: string }
export const COLONIES: Colony[] = [
  { key: 'brown_mushroom_colony', name: 'Brown Mushroom Colony', mushroom: 'minecraft:brown_mushroom' },
  { key: 'red_mushroom_colony', name: 'Red Mushroom Colony', mushroom: 'minecraft:red_mushroom' },
];

export const PLANT_BLOCKS: PlantBlock[] = [
  ROPE,
  ...WILD_PLANTS.map(w => ({ key: w.key, look: 'cross' as Look, textures: [w.key] })),
  ...COLONIES.map(c => ({ key: c.key, look: 'cross' as Look, textures: [0, 1, 2, 3].map(n => `${c.key}_stage${n}`) })),
];

/** Any sprite: plants are drawn with Farmer's Delight's pictures, this only fills the slot the items' type has. */
export const STAND_IN: Sprite = { palette: { a: [120, 100, 60] }, rows: Array(16).fill('a'.repeat(16)) };

/** The plants' items, and the other things they bring: panicles, ham, tree bark. Pictures are Farmer's Delight's. */
export const PLANT_ITEMS: KitchenItem[] = [
  { id: 'rope', name: 'Rope', sprite: STAND_IN },
  ...WILD_PLANTS.map(w => ({ id: w.key, name: w.name, sprite: STAND_IN })),
  ...COLONIES.map(c => ({ id: c.key, name: c.name, sprite: STAND_IN })),
  // rice grows panicles, cut on a board into rice and straw
  { id: 'rice_panicle', name: 'Rice Panicle', sprite: STAND_IN },
  // a knife takes ham from pigs and hoglins (smoked if they were burning)
  { id: 'ham', name: 'Ham', food: { nutrition: 5, saturation: 0.3 }, sprite: STAND_IN },
  { id: 'smoked_ham', name: 'Smoked Ham', food: { nutrition: 10, saturation: 0.8 }, sprite: STAND_IN },
  // an axe on the cutting board strips a log and keeps its bark: compost, paper
  { id: 'tree_bark', name: 'Tree Bark', sprite: STAND_IN },
];

/**
 * Farmer's Delight's knife drops ("scavenging"): killed with a knife, these drop something extra. Chance 1 unless said;
 * `fire` is whether the mob was burning (ham, or smoked ham).
 */
export const KNIFE_DROPS: { mobs: string[]; item: string; chance: number; fire?: boolean }[] = [
  { mobs: ['pig'], item: 'ham', chance: 0.5, fire: false },
  { mobs: ['pig'], item: 'smoked_ham', chance: 0.5, fire: true },
  { mobs: ['hoglin'], item: 'ham', chance: 1, fire: false },
  { mobs: ['hoglin'], item: 'smoked_ham', chance: 1, fire: true },
  { mobs: ['cow', 'mooshroom', 'horse', 'donkey', 'mule', 'llama', 'trader_llama'], item: 'minecraft:leather', chance: 1 },
  { mobs: ['chicken'], item: 'minecraft:feather', chance: 1 },
  { mobs: ['rabbit'], item: 'minecraft:rabbit_hide', chance: 1 },
  { mobs: ['spider', 'cave_spider'], item: 'minecraft:string', chance: 1 },
  { mobs: ['shulker'], item: 'minecraft:shulker_shell', chance: 1 },
];
