// The game's woods, for furniture in every one. Each piece's wooden parts use the game's own
// plank texture for its wood, by Java's and Bedrock's names for it, so furniture matches what players build with.
export interface Wood {
  key: string;
  name: string;
  /** The planks' texture in Java's pack and Bedrock's. */
  java: string;
  bedrock: string;
  /** The planks item, what furniture of this wood is made from at a workbench. */
  planks: string;
  /** A plank colour, for the preview pictures and Bedrock's inventory icons (the game draws its own planks in the world). */
  colour: readonly [number, number, number];
}

export const WOODS: readonly Wood[] = [
  { key: 'oak', name: 'Oak', java: 'minecraft:block/oak_planks', bedrock: 'textures/blocks/planks_oak', planks: 'OAK_PLANKS', colour: [184, 148, 95] },
  { key: 'spruce', name: 'Spruce', java: 'minecraft:block/spruce_planks', bedrock: 'textures/blocks/planks_spruce', planks: 'SPRUCE_PLANKS', colour: [114, 84, 48] },
  { key: 'birch', name: 'Birch', java: 'minecraft:block/birch_planks', bedrock: 'textures/blocks/planks_birch', planks: 'BIRCH_PLANKS', colour: [196, 178, 123] },
  { key: 'jungle', name: 'Jungle', java: 'minecraft:block/jungle_planks', bedrock: 'textures/blocks/planks_jungle', planks: 'JUNGLE_PLANKS', colour: [160, 115, 80] },
  { key: 'acacia', name: 'Acacia', java: 'minecraft:block/acacia_planks', bedrock: 'textures/blocks/planks_acacia', planks: 'ACACIA_PLANKS', colour: [168, 90, 50] },
  { key: 'dark_oak', name: 'Dark Oak', java: 'minecraft:block/dark_oak_planks', bedrock: 'textures/blocks/planks_big_oak', planks: 'DARK_OAK_PLANKS', colour: [70, 45, 22] },
  { key: 'mangrove', name: 'Mangrove', java: 'minecraft:block/mangrove_planks', bedrock: 'textures/blocks/mangrove_planks', planks: 'MANGROVE_PLANKS', colour: [117, 54, 48] },
  { key: 'cherry', name: 'Cherry', java: 'minecraft:block/cherry_planks', bedrock: 'textures/blocks/cherry_planks', planks: 'CHERRY_PLANKS', colour: [226, 178, 172] },
  { key: 'pale_oak', name: 'Pale Oak', java: 'minecraft:block/pale_oak_planks', bedrock: 'textures/blocks/pale_oak_planks', planks: 'PALE_OAK_PLANKS', colour: [226, 216, 206] },
  { key: 'bamboo', name: 'Bamboo', java: 'minecraft:block/bamboo_planks', bedrock: 'textures/blocks/bamboo_planks', planks: 'BAMBOO_PLANKS', colour: [194, 173, 80] },
  { key: 'crimson', name: 'Crimson', java: 'minecraft:block/crimson_planks', bedrock: 'textures/blocks/huge_fungus/crimson_planks', planks: 'CRIMSON_PLANKS', colour: [101, 48, 70] },
  { key: 'warped', name: 'Warped', java: 'minecraft:block/warped_planks', bedrock: 'textures/blocks/huge_fungus/warped_planks', planks: 'WARPED_PLANKS', colour: [43, 104, 99] },
];
