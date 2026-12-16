package gg.kow.delight;

import org.bukkit.Location;
import org.bukkit.block.Block;
import org.bukkit.entity.ItemDisplay;
import org.bukkit.entity.Player;

/**
 * What a server's own plugin can add to Kow's Delight: whose land is whose, and what happens when its own
 * pieces are used (claims, spawn protection, sitting on chairs). Every method has a default, so Kow's Delight
 * runs on its own with nothing set.
 */
public interface Hooks {
  /** Why this player may not change things here (someone else's land, spawn), or null if they may. */
  default String refusal(Player player, Location at) { return null; }

  /** Land wild crops never grow on (spawn, claimed land). */
  default boolean protectedLand(Location at) { return false; }

  /** A placed piece of the host's own was used: true if the host handled it. */
  default boolean use(Player player, String piece, Block block, ItemDisplay display) { return false; }

  /** Whether this player may set this piece down here (false: the host has said why). */
  default boolean mayPlace(Player player, String piece, Block block) { return true; }

  default void placed(Player player, String piece, Block block) {}

  /** A piece was taken away (broken, or cleared by a builder). */
  default void removed(String piece, Block block) {}

  /** Sitting on a piece with a seat: height in blocks above the floor, facing yaw. False if nobody can sit here. */
  default boolean sit(Player player, Block block, double height, float yaw) { return false; }
}
