package gg.kow.delight;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import org.bukkit.Bukkit;
import org.bukkit.Chunk;
import org.bukkit.GameMode;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.Particle;
import org.bukkit.Sound;
import org.bukkit.World;
import org.bukkit.block.Block;
import org.bukkit.block.BlockFace;
import org.bukkit.block.BlockState;
import org.bukkit.entity.EntityType;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.block.BlockBreakEvent;
import org.bukkit.event.block.BlockPlaceEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.entity.EntityDeathEvent;
import org.bukkit.event.world.ChunkLoadEvent;
import org.bukkit.event.world.ChunkUnloadEvent;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.inventory.ItemStack;
import org.bukkit.persistence.PersistentDataType;
import org.bukkit.util.Vector;

/**
 * Farmer's Delight's plants that aren't crops, all string states like the crops:
 *
 * - Rope: hung from a block (or stood on one), and clicking rope with rope lets more down below it. Climbable like a
 *   ladder (jump or walk into it to go up, sneak to hold on). Sneaking with an empty hand reels the bottom piece back
 *   in. Tomatoes climb it (Kitchen).
 * - Wild crops (wild cabbages, onions, tomatoes, carrots, potatoes, beetroots, sandy shrubs): found growing wild, they
 *   drop their crop when broken, or themselves with shears; set down on grass, dirt or sand; bone meal spreads them.
 * - Mushroom colonies: grow on Rich Soil a stage at a time (a mushroom set on Rich Soil turns into one); shears take a
 *   mushroom off a grown one; broken, they drop their mushrooms (and themselves when fully grown).
 * - Tree bark: an axe stripping a log in the world keeps its bark.
 * - Knife drops: animals killed with a knife give something extra (ham from pigs, leather from cows...), and a knife
 *   cuts a pumpkin into four slices.
 */
final class Plants implements Listener {
  private static final long GROW_EVERY = 400L; // ticks, as the crops
  /** A colony grows its four stages in about this many minutes on Rich Soil. */
  private static final double COLONY_MINUTES = 30;
  /** A mushroom on Rich Soil turns into a colony in about this many minutes. */
  private static final double MUSHROOM_MINUTES = 15;

  private record Wild(String key, String state, List<Drop> drops) {}
  private record Drop(String item, int min, int max, double chance) {}
  private record Colony(String key, Material mushroom, List<String> stages) {}
  private record KnifeDrop(Set<EntityType> mobs, String item, double chance, Boolean fire) {}

  private final KowsDelight plugin;
  private final NamespacedKey coloniesKey;
  private String rope;
  private final Map<String, Wild> wildByKey = new HashMap<>(), wildByState = new HashMap<>();
  private final Map<String, Colony> colonyByKey = new HashMap<>();
  /** A colony stage's state to its colony and stage. */
  private final Map<String, Object[]> colonyByState = new HashMap<>();
  private final List<KnifeDrop> knifeDrops = new ArrayList<>();
  /** Colonies and mushrooms on Rich Soil, by chunk (kept in the chunk's own data). */
  private final Map<String, Set<Long>> growing = new HashMap<>();

  Plants(KowsDelight plugin, JsonObject plants) {
    this.plugin = plugin;
    this.coloniesKey = KowsDelight.key("colonies");
    rope = data(plants.get("rope").getAsString());
    for (JsonElement e : plants.getAsJsonArray("wild")) {
      JsonObject w = e.getAsJsonObject();
      List<Drop> drops = new ArrayList<>();
      for (JsonElement d : w.getAsJsonArray("drops")) {
        JsonArray a = d.getAsJsonArray();
        drops.add(new Drop(a.get(0).getAsString(), a.get(1).getAsInt(), a.get(2).getAsInt(), a.get(3).getAsDouble()));
      }
      Wild wild = new Wild(w.get("key").getAsString(), data(w.get("state").getAsString()), drops);
      wildByKey.put(wild.key(), wild);
      wildByState.put(wild.state(), wild);
    }
    for (JsonElement e : plants.getAsJsonArray("colonies")) {
      JsonObject c = e.getAsJsonObject();
      List<String> stages = new ArrayList<>();
      for (JsonElement s : c.getAsJsonArray("stages")) stages.add(data(s.getAsString()));
      Colony colony = new Colony(c.get("key").getAsString(), Material.matchMaterial(c.get("mushroom").getAsString()), stages);
      colonyByKey.put(colony.key(), colony);
      for (int n = 0; n < stages.size(); n++) colonyByState.put(stages.get(n), new Object[] {colony, n});
    }
    for (JsonElement e : plants.getAsJsonArray("knifeDrops")) {
      JsonObject k = e.getAsJsonObject();
      Set<EntityType> mobs = new HashSet<>();
      for (JsonElement m : k.getAsJsonArray("mobs")) {
        EntityType type = org.bukkit.Registry.ENTITY_TYPE.get(NamespacedKey.minecraft(m.getAsString()));
        if (type != null) mobs.add(type);
      }
      knifeDrops.add(new KnifeDrop(mobs, k.get("item").getAsString(), k.get("chance").getAsDouble(), k.has("fire") ? k.get("fire").getAsBoolean() : null));
    }
    Bukkit.getScheduler().runTaskTimer(plugin, this::grow, GROW_EVERY, GROW_EVERY);
    Bukkit.getScheduler().runTaskTimer(plugin, this::climb, 1L, 1L);
    for (World world : Bukkit.getWorlds()) for (Chunk chunk : world.getLoadedChunks()) remember(chunk);
  }

  private static String data(String tripwireState) { return Bukkit.createBlockData("minecraft:tripwire[" + tripwireState + "]").getAsString(); }

  private static boolean isString(Block block) { return block.getType() == Material.TRIPWIRE; }
  boolean isRope(Block block) { return isString(block) && block.getBlockData().getAsString().equals(rope); }
  private Wild wildAt(Block block) { return isString(block) ? wildByState.get(block.getBlockData().getAsString()) : null; }
  private Object[] colonyAt(Block block) { return isString(block) ? colonyByState.get(block.getBlockData().getAsString()) : null; }

  /** Whether `kind` is one of ours to grow wild (Kitchen's chunk patches hand them over). */
  boolean grows(String kind) { return wildByKey.containsKey(kind) || colonyByKey.containsKey(kind); }

  private Kitchen kitchen() { return plugin.kitchen(); }
  private ItemStack item(String id, int n) {
    if (id.startsWith("minecraft:")) { Material m = Material.matchMaterial(id); return m == null ? null : new ItemStack(m, n); }
    return kitchen() == null ? null : kitchen().item(id, n);
  }

  // ---------------------------------------------------------------------------------------------------- placing

  @EventHandler(priority = EventPriority.HIGH)
  public void onUse(PlayerInteractEvent event) {
    if (event.getAction() != Action.RIGHT_CLICK_BLOCK || event.getClickedBlock() == null || event.getHand() != EquipmentSlot.HAND) return;
    Player player = event.getPlayer();
    Block clicked = event.getClickedBlock();
    ItemStack held = event.getItem();
    String id = kitchen() == null ? null : kitchen().tag(held);

    // reeling rope in: sneaking, empty-handed, on rope
    if (held == null && player.isSneaking() && isRope(clicked)) {
      event.setCancelled(true);
      Block bottom = clicked;
      while (isRope(bottom.getRelative(BlockFace.DOWN))) bottom = bottom.getRelative(BlockFace.DOWN);
      if (refused(player, bottom)) return;
      bottom.setType(Material.AIR, false);
      if (player.getGameMode() != GameMode.CREATIVE) give(player, item("rope", 1));
      player.playSound(bottom.getLocation(), Sound.BLOCK_WOOL_BREAK, 0.8f, 1.2f);
      return;
    }

    // shears on a grown colony: a mushroom off it
    Object[] colony = colonyAt(clicked);
    if (colony != null && held != null && held.getType() == Material.SHEARS && (int) colony[1] > 0) {
      event.setCancelled(true);
      if (refused(player, clicked)) return;
      Colony c = (Colony) colony[0];
      clicked.setBlockData(Bukkit.createBlockData(c.stages().get((int) colony[1] - 1)), false);
      clicked.getWorld().dropItemNaturally(clicked.getLocation().add(0.5, 0.3, 0.5), new ItemStack(c.mushroom()));
      clicked.getWorld().playSound(clicked.getLocation(), Sound.ENTITY_MOOSHROOM_SHEAR, 0.8f, 1f);
      if (player.getGameMode() != GameMode.CREATIVE) player.getInventory().setItemInMainHand(player.damageItemStack(held, 1));
      player.swingHand(EquipmentSlot.HAND);
      return;
    }

    // bone meal: a colony grows, a wild crop spreads
    if (held != null && held.getType() == Material.BONE_MEAL && (colony != null || wildAt(clicked) != null)) {
      event.setCancelled(true);
      if (refused(player, clicked)) return;
      boolean used = colony != null ? growColony(clicked, (Colony) colony[0], (int) colony[1] + 1 + ThreadLocalRandom.current().nextInt(2)) : spread(clicked, wildAt(clicked));
      if (!used) return;
      if (player.getGameMode() != GameMode.CREATIVE) held.setAmount(held.getAmount() - 1);
      clicked.getWorld().spawnParticle(Particle.HAPPY_VILLAGER, clicked.getLocation().add(0.5, 0.4, 0.5), 10, 0.3, 0.3, 0.3);
      clicked.getWorld().playSound(clicked.getLocation(), Sound.ITEM_BONE_MEAL_USE, 1f, 1f);
      player.swingHand(EquipmentSlot.HAND);
      return;
    }

    // an axe stripping a log or wood in the world keeps its bark
    if (held != null && org.bukkit.Tag.ITEMS_AXES.isTagged(held.getType()) && org.bukkit.Tag.LOGS.isTagged(clicked.getType())
        && !clicked.getType().name().startsWith("STRIPPED_") && player.getGameMode() != GameMode.CREATIVE) {
      Material before = clicked.getType();
      Bukkit.getScheduler().runTask(plugin, () -> {
        if (clicked.getType() == before || !clicked.getType().name().startsWith("STRIPPED_")) return;
        ItemStack bark = item("tree_bark", 1);
        if (bark != null) clicked.getWorld().dropItemNaturally(clicked.getLocation().add(0.5, 1.0, 0.5), bark);
      });
      return;
    }

    if (id == null) return;
    if (id.equals("rope")) { event.setCancelled(true); placeRope(event, player, clicked, held); return; }
    Wild wild = wildByKey.get(id);
    Colony c = colonyByKey.get(id);
    if (wild == null && c == null) return;
    event.setCancelled(true);
    Block target = clicked.isReplaceable() && !isString(clicked) ? clicked : clicked.getRelative(event.getBlockFace());
    if (target.getType() != Material.AIR && target.getType() != Material.SHORT_GRASS) return;
    Block ground = target.getRelative(BlockFace.DOWN);
    if (wild != null && !wildGround(ground)) { Text.err(player, "That grows on grass, dirt or sand."); return; }
    if (c != null && !colonyGround(ground)) { Text.err(player, "Mushroom colonies need Rich Soil, mycelium or podzol, or somewhere dark."); return; }
    if (!place(player, target, clicked, held, wild != null ? wild.state() : c.stages().get(0))) return;
    if (c != null) track(target);
    target.getWorld().playSound(target.getLocation(), Sound.BLOCK_GRASS_PLACE, 1f, 1f);
  }

  /** Sets a string state down as a player would (claims and protection get their say), using one of what's held. */
  private boolean place(Player player, Block target, Block against, ItemStack held, String state) {
    BlockState before = target.getState();
    target.setBlockData(Bukkit.createBlockData(state), false);
    BlockPlaceEvent check = new BlockPlaceEvent(target, before, against, held, player, true, EquipmentSlot.HAND);
    Bukkit.getPluginManager().callEvent(check);
    if (check.isCancelled() || !check.canBuild()) { before.update(true, false); return false; }
    if (player.getGameMode() != GameMode.CREATIVE) held.setAmount(held.getAmount() - 1);
    player.swingHand(EquipmentSlot.HAND);
    return true;
  }

  /** Rope on rope goes to the bottom of it, else where clicked: hanging from a block above, or standing on one. */
  private void placeRope(PlayerInteractEvent event, Player player, Block clicked, ItemStack held) {
    Block target;
    if (isRope(clicked) || kitchen() != null && kitchen().lowerOf(clicked) != null && isRopeLike(clicked)) {
      target = clicked.getRelative(BlockFace.DOWN);
      while (isRopeLike(target)) target = target.getRelative(BlockFace.DOWN);
    } else {
      target = clicked.isReplaceable() && !isString(clicked) ? clicked : clicked.getRelative(event.getBlockFace());
    }
    if (target.getType() != Material.AIR || target.getY() <= target.getWorld().getMinHeight()) return;
    Block above = target.getRelative(BlockFace.UP), below = target.getRelative(BlockFace.DOWN);
    if (above.getType() == Material.AIR && below.getType() == Material.AIR) { Text.err(player, "Rope hangs from a block, or stands on one."); return; }
    if (place(player, target, clicked, held, rope)) target.getWorld().playSound(target.getLocation(), Sound.BLOCK_WOOL_PLACE, 0.8f, 1f);
  }

  /** Rope, or a vine climbing it. */
  private boolean isRopeLike(Block block) { return isRope(block) || kitchen() != null && kitchen().lowerOf(block) != null && kitchen().isVine(block); }

  private static boolean wildGround(Block ground) {
    Material g = ground.getType();
    return org.bukkit.Tag.DIRT.isTagged(g) || g == Material.SAND || g == Material.RED_SAND || g == Material.FARMLAND;
  }

  private boolean colonyGround(Block ground) {
    Material g = ground.getType();
    return g == Material.MYCELIUM || g == Material.PODZOL || richSoil(ground) || ground.getRelative(BlockFace.UP).getLightLevel() < 13 && g.isSolid();
  }

  private boolean richSoil(Block block) { return plugin.pieces() != null && "rich_soil".equals(plugin.pieces().blockKeyAt(block)); }

  // ---------------------------------------------------------------------------------------------------- climbing rope

  /** Every tick: anyone in rope climbs it like a ladder (Paper tells us which keys they're holding). */
  private void climb() {
    for (Player player : Bukkit.getOnlinePlayers()) {
      if (player.isFlying() || player.getGameMode() == GameMode.SPECTATOR) continue;
      Block feet = player.getLocation().getBlock();
      if (!isRopeLike(feet) && !isRopeLike(feet.getRelative(BlockFace.UP))) continue;
      var input = player.getCurrentInput();
      Vector v = player.getVelocity();
      // up while jumping or walking into it, held still while sneaking, else sliding down slowly
      double y = input.isJump() || input.isForward() ? 0.2 : input.isSneak() ? 0 : Math.max(v.getY(), -0.15);
      player.setVelocity(new Vector(v.getX(), y, v.getZ()));
      player.setFallDistance(0);
    }
  }

  // ---------------------------------------------------------------------------------------------------- breaking

  @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
  public void onBreak(BlockBreakEvent event) {
    Block block = event.getBlock();
    Player player = event.getPlayer();
    boolean drop = player.getGameMode() != GameMode.CREATIVE;
    ItemStack hand = player.getInventory().getItemInMainHand();
    Location at = block.getLocation().add(0.5, 0.3, 0.5);
    if (isRope(block)) {
      event.setDropItems(false);
      if (drop) block.getWorld().dropItemNaturally(at, item("rope", 1));
      return;
    }
    Wild wild = wildAt(block);
    if (wild != null) {
      event.setDropItems(false);
      if (drop) for (ItemStack it : wildDrops(wild, hand)) block.getWorld().dropItemNaturally(at, it);
      return;
    }
    Object[] colony = colonyAt(block);
    if (colony != null) {
      event.setDropItems(false);
      untrack(block);
      if (drop) for (ItemStack it : colonyDrops((Colony) colony[0], (int) colony[1])) block.getWorld().dropItemNaturally(at, it);
      return;
    }
    // the ground under a wild crop or colony: it goes with it
    Block above = block.getRelative(BlockFace.UP);
    Wild onTop = wildAt(above);
    Object[] colonyOnTop = colonyAt(above);
    if (onTop != null || colonyOnTop != null) {
      List<ItemStack> drops = onTop != null ? wildDrops(onTop, null) : colonyDrops((Colony) colonyOnTop[0], (int) colonyOnTop[1]);
      above.setType(Material.AIR, false);
      untrack(above);
      if (drop) for (ItemStack it : drops) block.getWorld().dropItemNaturally(above.getLocation().add(0.5, 0.3, 0.5), it);
    }
    // a knife cuts a pumpkin into four slices (unless it's a silk touch knife)
    if (block.getType() == Material.PUMPKIN && drop && kitchen() != null && kitchen().isKnife(hand) && !hand.containsEnchantment(org.bukkit.enchantments.Enchantment.SILK_TOUCH)) {
      ItemStack slices = item("pumpkin_slice", 4);
      if (slices == null) return;
      event.setDropItems(false);
      block.getWorld().dropItemNaturally(at, slices);
    }
  }

  private List<ItemStack> wildDrops(Wild wild, ItemStack tool) {
    List<ItemStack> out = new ArrayList<>();
    // shears keep the plant itself
    if (tool != null && tool.getType() == Material.SHEARS) { add(out, item(wild.key(), 1)); return out; }
    ThreadLocalRandom random = ThreadLocalRandom.current();
    for (Drop d : wild.drops()) if (random.nextDouble() < d.chance()) add(out, item(d.item(), random.nextInt(d.min(), d.max() + 1)));
    // and a knife cuts straw from a sandy shrub now and then
    if (wild.key().equals("sandy_shrub") && tool != null && kitchen() != null && kitchen().isKnife(tool) && random.nextDouble() < 0.3) add(out, item("straw", 1));
    return out;
  }

  /** A colony's mushrooms (one more for each stage), and the colony itself once fully grown. */
  private List<ItemStack> colonyDrops(Colony colony, int stage) {
    List<ItemStack> out = new ArrayList<>();
    out.add(new ItemStack(colony.mushroom(), stage + 1));
    if (stage == colony.stages().size() - 1) add(out, item(colony.key(), 1));
    return out;
  }

  private static void add(List<ItemStack> list, ItemStack it) { if (it != null) list.add(it); }

  // ---------------------------------------------------------------------------------------------------- knife drops

  @EventHandler(ignoreCancelled = true)
  public void onDeath(EntityDeathEvent event) {
    LivingEntity dead = event.getEntity();
    Player killer = dead.getKiller();
    if (killer == null || kitchen() == null || !kitchen().isKnife(killer.getInventory().getItemInMainHand())) return;
    boolean burning = dead.getFireTicks() > 0;
    ThreadLocalRandom random = ThreadLocalRandom.current();
    for (KnifeDrop d : knifeDrops) {
      if (!d.mobs().contains(dead.getType()) || d.fire() != null && d.fire() != burning || random.nextDouble() >= d.chance()) continue;
      ItemStack it = item(d.item(), 1);
      if (it != null) event.getDrops().add(it);
    }
  }

  // ---------------------------------------------------------------------------------------------------- growing

  /** Bone meal on a wild crop: another springs up nearby, if there's room. */
  private boolean spread(Block block, Wild wild) {
    ThreadLocalRandom random = ThreadLocalRandom.current();
    for (int i = 0; i < 12; i++) {
      Block spot = block.getRelative(random.nextInt(-2, 3), random.nextInt(-1, 2), random.nextInt(-2, 3));
      if (spot.getType() != Material.AIR || !wildGround(spot.getRelative(BlockFace.DOWN))) continue;
      spot.setBlockData(Bukkit.createBlockData(wild.state()), false);
      return true;
    }
    return false;
  }

  private boolean growColony(Block block, Colony colony, int stage) {
    int now = Math.min(stage, colony.stages().size() - 1);
    Object[] at = colonyAt(block);
    if (at != null && (int) at[1] >= now) return false;
    block.setBlockData(Bukkit.createBlockData(colony.stages().get(now)), false);
    return true;
  }

  /** A patch of wild crops (or colonies) round x, z in a chunk new to us (Kitchen's wild crops pick the chunk). */
  void wildPatch(Chunk chunk, int x, int z, String kind) {
    World world = chunk.getWorld();
    ThreadLocalRandom random = ThreadLocalRandom.current();
    Wild wild = wildByKey.get(kind);
    Colony colony = colonyByKey.get(kind);
    int count = 2 + random.nextInt(4);
    for (int i = 0; i < count * 3 && count > 0; i++) {
      int px = x + random.nextInt(5) - 2, pz = z + random.nextInt(5) - 2;
      if ((px >> 4) != chunk.getX() || (pz >> 4) != chunk.getZ()) continue;
      Block ground = world.getHighestBlockAt(px, pz, org.bukkit.HeightMap.MOTION_BLOCKING_NO_LEAVES);
      Block spot = ground.getRelative(BlockFace.UP);
      if (spot.getType() != Material.AIR && spot.getType() != Material.SHORT_GRASS) continue;
      if (wild != null && !wildGround(ground)) continue;
      if (colony != null && ground.getType() != Material.MYCELIUM) continue;
      spot.setBlockData(Bukkit.createBlockData(wild != null ? wild.state() : colony.stages().get(1 + random.nextInt(3))), false);
      count--;
    }
  }

  /** Every 20 seconds: colonies on Rich Soil grow a stage now and then, and mushrooms on it turn into colonies. */
  private void grow() {
    ThreadLocalRandom random = ThreadLocalRandom.current();
    for (var entry : new ArrayList<>(growing.entrySet())) {
      String[] parts = entry.getKey().split(":");
      World world = Bukkit.getWorld(UUID.fromString(parts[0]));
      int cx = Integer.parseInt(parts[1]), cz = Integer.parseInt(parts[2]);
      if (world == null || !world.isChunkLoaded(cx, cz)) continue;
      Chunk chunk = world.getChunkAt(cx, cz);
      for (Long pos : new ArrayList<>(entry.getValue())) {
        Block block = chunk.getBlock((int) (pos >> 40) & 15, (int) (long) pos, (int) (pos >> 32) & 15);
        Block ground = block.getRelative(BlockFace.DOWN);
        Object[] colony = colonyAt(block);
        Material type = block.getType();
        if (colony == null && type != Material.BROWN_MUSHROOM && type != Material.RED_MUSHROOM) { untrack(block); continue; }
        if (!richSoil(ground)) continue;
        if (colony == null) {
          if (random.nextDouble() >= (GROW_EVERY / 20.0) / (MUSHROOM_MINUTES * 60.0)) continue;
          Colony c = colonyByKey.get(type == Material.BROWN_MUSHROOM ? "brown_mushroom_colony" : "red_mushroom_colony");
          if (c != null) block.setBlockData(Bukkit.createBlockData(c.stages().get(0)), false);
          continue;
        }
        Colony c = (Colony) colony[0];
        int stage = (int) colony[1];
        if (stage >= c.stages().size() - 1) continue;
        if (random.nextDouble() < (c.stages().size() - 1) * (GROW_EVERY / 20.0) / (COLONY_MINUTES * 60.0)) growColony(block, c, stage + 1);
      }
    }
  }

  /** A mushroom set on Rich Soil will turn into a colony: keep an eye on it. */
  @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
  public void onPlace(BlockPlaceEvent event) {
    Block block = event.getBlockPlaced();
    if ((block.getType() == Material.BROWN_MUSHROOM || block.getType() == Material.RED_MUSHROOM) && richSoil(block.getRelative(BlockFace.DOWN))) track(block);
  }

  // ---------------------------------------------------------------------------------------------------- remembering what's growing

  private static String id(Chunk chunk) { return chunk.getWorld().getUID() + ":" + chunk.getX() + ":" + chunk.getZ(); }
  /** A block in its chunk: x and z in their bits, y below (as the crops keep theirs). */
  private static long local(Block b) { return ((long) (b.getX() & 15) << 40) | ((long) (b.getZ() & 15) << 32) | (b.getY() & 0xffffffffL); }

  private void track(Block block) {
    Set<Long> set = growing.computeIfAbsent(id(block.getChunk()), k -> new HashSet<>());
    if (set.add(local(block))) save(block.getChunk(), set);
  }

  private void untrack(Block block) {
    Set<Long> set = growing.get(id(block.getChunk()));
    if (set != null && set.remove(local(block))) save(block.getChunk(), set);
  }

  private void save(Chunk chunk, Set<Long> set) {
    if (set.isEmpty()) { chunk.getPersistentDataContainer().remove(coloniesKey); growing.remove(id(chunk)); return; }
    chunk.getPersistentDataContainer().set(coloniesKey, PersistentDataType.LONG_ARRAY, set.stream().mapToLong(Long::longValue).toArray());
  }

  private void remember(Chunk chunk) {
    long[] saved = chunk.getPersistentDataContainer().get(coloniesKey, PersistentDataType.LONG_ARRAY);
    if (saved == null || saved.length == 0) return;
    Set<Long> set = new HashSet<>();
    for (long pos : saved) set.add(pos);
    growing.put(id(chunk), set);
  }

  @EventHandler
  public void onChunkLoad(ChunkLoadEvent event) { remember(event.getChunk()); }

  @EventHandler
  public void onChunkUnload(ChunkUnloadEvent event) { growing.remove(id(event.getChunk())); }

  // ---------------------------------------------------------------------------------------------------- helpers

  private boolean refused(Player player, Block block) {
    String why = plugin.hooks().refusal(player, block.getLocation());
    if (why == null) return false;
    Text.err(player, why);
    return true;
  }

  private static void give(Player player, ItemStack item) {
    if (item == null) return;
    player.getInventory().addItem(item).values().forEach(left -> player.getWorld().dropItemNaturally(player.getLocation(), left));
  }

}
