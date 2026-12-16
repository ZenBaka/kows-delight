// The rest of Farmer's Delight's foods, with FD's own numbers (its
// FoodValues): nutrition, saturation modifier, Nourishment (seconds), effects and what's left in hand. Their pictures
// are FD's; the pies and the two new feasts are placed pieces (pieces.ts, FEASTS in feasts.ts), served a slice at a time.
import type { Food, KitchenItem } from './kitchen';
import { STAND_IN } from './plants';

const food = (id: string, name: string, f: Food, stack?: number): KitchenItem => ({ id, name, food: f, sprite: STAND_IN, ...(stack ? { stack } : {}) });
const bowl = { remainder: 'BOWL' } as const;
const bottle = { remainder: 'GLASS_BOTTLE' } as const;
const quick = { eat: 0.8 } as const;
/** Pie slices: a quick bite with half a minute of Speed. */
const slice = { nutrition: 3, saturation: 0.3, ...quick, effects: [['speed', 30, 0]] as [string, number, number][] };

export const MORE_FOODS: KitchenItem[] = [
  // drinks: milk takes away one effect, melon juice heals a heart (Kow's Delight does those on drinking)
  food('milk_bottle', 'Milk Bottle', { nutrition: 0, saturation: 0, ...bottle, drink: true, always: true }, 16),
  food('melon_juice', 'Melon Juice', { nutrition: 0, saturation: 0, ...bottle, drink: true, always: true }, 16),
  // baking: a crust for the pies, and a slice of each pie (the game's pumpkin pie is cut into four on the board)
  food('pie_crust', 'Pie Crust', { nutrition: 2, saturation: 0.2 }),
  food('apple_pie_slice', 'Slice of Apple Pie', slice),
  food('sweet_berry_cheesecake_slice', 'Slice of Sweet Berry Cheesecake', slice),
  food('chocolate_pie_slice', 'Slice of Chocolate Pie', slice),
  food('pumpkin_pie_slice', 'Slice of Pumpkin Pie', slice),
  // sweets: a popsicle puts you out if you're burning
  food('melon_popsicle', 'Melon Popsicle', { nutrition: 3, saturation: 0.2, ...quick, always: true }),
  food('glow_berry_custard', 'Glow Berry Custard', { nutrition: 7, saturation: 0.6, ...bottle, always: true, effects: [['glowing', 5, 0]] }, 16),
  // handheld
  food('nether_salad', 'Nether Salad', { nutrition: 5, saturation: 0.4, ...bowl, effects: [['nausea', 12, 0, 0.3]] }, 16),
  food('barbecue_stick', 'Barbecue on a Stick', { nutrition: 8, saturation: 0.9 }),
  food('bacon_sandwich', 'Bacon Sandwich', { nutrition: 10, saturation: 0.8 }),
  food('stuffed_potato', 'Stuffed Potato', { nutrition: 10, saturation: 0.7 }),
  food('salmon_roll', 'Salmon Roll', { nutrition: 7, saturation: 0.6 }),
  food('cod_roll', 'Cod Roll', { nutrition: 7, saturation: 0.6 }),
  food('kelp_roll', 'Kelp Roll', { nutrition: 12, saturation: 0.5, eat: 2.4 }),
  food('kelp_roll_slice', 'Kelp Roll Slice', { nutrition: 6, saturation: 0.5, ...quick }),
  // bowls: soups and plated meals, all Nourishing
  food('cooked_rice', 'Bowl of Cooked Rice', { nutrition: 6, saturation: 0.4, ...bowl, nourish: 30 }, 16),
  food('bone_broth', 'Bone Broth', { nutrition: 8, saturation: 0.7, ...bowl, nourish: 60, drink: true }, 16),
  food('onion_soup', 'Onion Soup', { nutrition: 12, saturation: 0.8, ...bowl, nourish: 180 }, 16),
  food('baked_cod_stew', 'Baked Cod Stew', { nutrition: 14, saturation: 0.75, ...bowl, nourish: 300 }, 16),
  food('noodle_soup', 'Noodle Soup', { nutrition: 14, saturation: 0.75, ...bowl, nourish: 300 }, 16),
  food('roasted_mutton_chops', 'Roasted Mutton Chops', { nutrition: 14, saturation: 0.75, ...bowl, nourish: 300 }, 16),
  food('gleaming_salad', 'Gleaming Salad', { nutrition: 14, saturation: 0.75, ...bowl, nourish: 300 }, 16),
  // for tamed animals (Kow's Delight feeds them): dog food heals a tamed wolf and makes it strong, quick and tough,
  // horse feed heals a tamed horse, donkey or mule and makes it fast and springy
  food('dog_food', 'Dog Food', { nutrition: 4, saturation: 0.2, ...bowl }, 16),
  { id: 'horse_feed', name: 'Horse Feed', stack: 16, sprite: STAND_IN },
  // thrown: splats on whatever it hits
  { id: 'rotten_tomato', name: 'Rotten Tomato', stack: 16, sprite: STAND_IN },
];
