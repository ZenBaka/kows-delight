package gg.kow.delight;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import org.bukkit.Bukkit;
import org.bukkit.GameMode;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.Particle;
import org.bukkit.Sound;
import org.bukkit.SoundCategory;
import org.bukkit.World;
import org.bukkit.attribute.Attribute;
import org.bukkit.attribute.AttributeModifier;
import org.bukkit.block.Block;
import org.bukkit.block.data.Levelled;
import org.bukkit.block.data.Lightable;
import org.bukkit.damage.DamageSource;
import org.bukkit.damage.DamageType;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Item;
import org.bukkit.entity.ItemDisplay;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.entity.EntityDamageByEntityEvent;
import org.bukkit.event.inventory.InventoryCloseEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.event.world.EntitiesLoadEvent;
import org.bukkit.event.world.EntitiesUnloadEvent;
import org.bukkit.inventory.CampfireRecipe;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.inventory.EquipmentSlotGroup;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.InventoryHolder;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.Recipe;
import org.bukkit.inventory.meta.Damageable;
import org.bukkit.inventory.meta.ItemMeta;
import org.bukkit.persistence.PersistentDataContainer;
import org.bukkit.persistence.PersistentDataType;
import org.bukkit.util.BoundingBox;
import org.bukkit.util.Transformation;
import org.bukkit.util.Vector;
import org.joml.AxisAngle4f;
import org.joml.Quaternionf;
import org.joml.Vector3f;

/**
 * Farmer's Delight's kitchen appliances and storage, as Kow's Delight furniture:
 *
 * - The Stove: placed lit. Lit, it cooks up to six things on its top (anything a campfire cooks, at a campfire's pace),
 *   pops them out done, heats a pot or skillet on it, and burns whoever stands on it without sneaking. Flint and steel
 *   or a fire charge light it; a shovel or a water bucket puts it out (half-cooked food cools back down).
 * - The Skillet: set down (sneaking) over heat, it takes a stack of something a campfire cooks and cooks it one at a
 *   time, five times as fast as a campfire. Held, with food in the other hand near heat, it cooks one in your hand. It's
 *   a heavy weapon too.
 * - Cabinets and baskets: a chest's worth of room each. A cabinet's doors open while someone's looking inside; a
 *   basket's opening faces the way you place it (up, down or sideways) and it picks up items that land in it.
 *
 * What's inside is kept on the piece's display (like the pot's ingredients), so nothing needs a block entity.
 */
final class Appliances implements Listener {
  private static final int STOVE_SLOTS = 6;
  private static final long TICK = 10L;
  /** Farmer's Delight's six spots on the stove top, across and front to back, in blocks from the middle. */
  private static final float[][] STOVE_SPOTS = {{0.3f, 0.2f}, {0f, 0.2f}, {-0.3f, 0.2f}, {0.3f, -0.2f}, {0f, -0.2f}, {-0.3f, -0.2f}};

  private final KowsDelight plugin;
  private final NamespacedKey itemsKey, timesKey, storeKey, onTopKey;
  /** Loaded pieces that do something by themselves, by display. */
  private final Set<UUID> stoves = new HashSet<>(), skillets = new HashSet<>(), baskets = new HashSet<>();
  /** Cabinets and baskets someone has open, by display. */
  private final Map<UUID, Storage> open = new HashMap<>();
  /** Players cooking in a hand-held skillet. */
  private final Map<UUID, HandCook> handCooks = new HashMap<>();
  private List<CampfireRecipe> campfire;

  private record HandCook(ItemStack food, ItemStack result, int slot, long started, long ticks) {}

  /** An open cabinet or basket: everyone looking in shares it, and it's saved when the last one closes it. */
  private static final class Storage implements InventoryHolder {
    final UUID display;
    final Inventory inventory;
    Storage(UUID display, String title) { this.display = display; this.inventory = Bukkit.createInventory(this, 27, Component.text(title)); }
    @Override public Inventory getInventory() { return inventory; }
  }

  Appliances(KowsDelight plugin) {
    this.plugin = plugin;
    this.itemsKey = KowsDelight.key("appliance_items");
    this.timesKey = KowsDelight.key("appliance_times");
    this.storeKey = KowsDelight.key("storage");
    this.onTopKey = KowsDelight.key("on_top");
    Bukkit.getScheduler().runTaskTimer(plugin, this::tick, TICK, TICK);
    for (World world : Bukkit.getWorlds()) for (ItemDisplay d : world.getEntitiesByClass(ItemDisplay.class)) track(d);
  }

  // ---------------------------------------------------------------------------------------------------- what each piece is

  private static boolean isStove(String key) { return "stove".equals(key); }
  private static boolean isCabinet(String key) { return key != null && key.endsWith("_cabinet"); }
  private static boolean isBasket(String key) { return key != null && key.endsWith("_basket"); }

  /** The pieces someone's things can be in. */
  static boolean holds(String key) { return isStove(key) || "skillet".equals(key) || isCabinet(key) || isBasket(key); }

  private String keyOf(ItemDisplay display) { return plugin.pieces() == null ? null : plugin.pieces().pieceOf(display); }
  private boolean lit(ItemDisplay stove) { return "stove_on".equals(plugin.pieces().lookOf(stove)); }

  private void track(ItemDisplay display) {
    String key = keyOf(display);
    if (key == null) return;
    if (isStove(key)) stoves.add(display.getUniqueId());
    else if (key.equals("skillet")) skillets.add(display.getUniqueId());
    else if (isBasket(key)) baskets.add(display.getUniqueId());
  }

  @EventHandler
  public void onEntitiesLoad(EntitiesLoadEvent event) {
    for (Entity e : event.getEntities()) if (e instanceof ItemDisplay d) track(d);
  }

  @EventHandler
  public void onEntitiesUnload(EntitiesUnloadEvent event) {
    for (Entity e : event.getEntities()) {
      UUID id = e.getUniqueId();
      stoves.remove(id); skillets.remove(id); baskets.remove(id);
      Storage storage = open.remove(id);
      if (storage != null && e instanceof ItemDisplay d) { save(d, storage.inventory.getContents()); for (var v : List.copyOf(storage.inventory.getViewers())) v.closeInventory(); }
    }
  }

  // ---------------------------------------------------------------------------------------------------- placing, using, breaking

  /** A piece was just set down: stoves start lit, baskets face the way the player looked. */
  void placed(Player player, String key, ItemDisplay display, ItemStack item) {
    if (isStove(key)) { plugin.pieces().setLook(display, "stove_on"); stoves.add(display.getUniqueId()); }
    else if (key.equals("skillet")) skillets.add(display.getUniqueId());
    else if (isBasket(key)) {
      // looking down at the floor: opening up; up at the ceiling: opening down; else facing you
      float pitch = player.getLocation().getPitch();
      if (pitch < -45f) plugin.pieces().setLook(display, key + "_down");
      else if (pitch <= 45f) plugin.pieces().setLook(display, key + "_side");
      baskets.add(display.getUniqueId());
    }
  }

  /** Right-clicking one of ours; false if it isn't. */
  boolean use(Player player, String key, ItemDisplay display, ItemStack held, EquipmentSlot hand) {
    if (isStove(key)) { useStove(player, display, held); return true; }
    if ("skillet".equals(key)) { useSkillet(player, display, held); return true; }
    if (isCabinet(key) || isBasket(key)) { openStorage(player, key, display); return true; }
    return false;
  }

  /** A piece is being taken away: what's in it falls out. */
  void removed(ItemDisplay display, Block block) {
    String key = keyOf(display);
    UUID id = display.getUniqueId();
    stoves.remove(id); skillets.remove(id); baskets.remove(id);
    clearOnTop(display);
    Storage storage = open.remove(id);
    ItemStack[] contents = storage != null ? storage.inventory.getContents() : load(display);
    if (storage != null) { storage.inventory.clear(); for (var v : List.copyOf(storage.inventory.getViewers())) v.closeInventory(); }
    if (key == null) return;
    Location at = block.getLocation().toCenterLocation();
    for (ItemStack it : contents) if (it != null && !it.isEmpty()) block.getWorld().dropItemNaturally(at, it);
    display.getPersistentDataContainer().remove(itemsKey);
  }

  // ---------------------------------------------------------------------------------------------------- heat

  /** The game's own heat sources (Farmer's Delight's tag): lit campfires, fire, lava, magma, a lava cauldron. */
  static boolean vanillaHeat(Block block) {
    Material m = block.getType();
    if (m == Material.CAMPFIRE || m == Material.SOUL_CAMPFIRE) return block.getBlockData() instanceof Lightable l && l.isLit();
    return m == Material.FIRE || m == Material.SOUL_FIRE || m == Material.LAVA || m == Material.MAGMA_BLOCK || m == Material.LAVA_CAULDRON;
  }

  /** A heat source: the game's own, or a lit stove. */
  boolean heatAt(Block block) {
    if (vanillaHeat(block)) return true;
    if (block.getType() != Material.BARRIER || plugin.pieces() == null) return false;
    ItemDisplay d = plugin.pieces().furnitureAt(block);
    return d != null && isStove(keyOf(d)) && lit(d);
  }

  // ---------------------------------------------------------------------------------------------------- campfire recipes

  /** What a campfire would make of this (the game's recipes and the kitchen's), or null. */
  private CampfireRecipe campfireRecipe(ItemStack item) {
    if (item == null || item.isEmpty()) return null;
    if (campfire == null) {
      campfire = new ArrayList<>();
      for (Iterator<Recipe> it = Bukkit.recipeIterator(); it.hasNext();) if (it.next() instanceof CampfireRecipe r) campfire.add(r);
    }
    ItemStack one = item.asOne();
    for (CampfireRecipe r : campfire) if (r.getInputChoice().test(one)) return r;
    return null;
  }

  // ---------------------------------------------------------------------------------------------------- the stove

  private void useStove(Player player, ItemDisplay stove, ItemStack held) {
    Location at = stove.getLocation();
    Material m = held == null ? Material.AIR : held.getType();
    boolean creative = player.getGameMode() == GameMode.CREATIVE;
    if (!lit(stove)) {
      if (m == Material.FLINT_AND_STEEL || m == Material.FIRE_CHARGE) {
        plugin.pieces().setLook(stove, "stove_on");
        at.getWorld().playSound(at, m == Material.FIRE_CHARGE ? Sound.ITEM_FIRECHARGE_USE : Sound.ITEM_FLINTANDSTEEL_USE, SoundCategory.BLOCKS, 1f, 0.9f);
        if (!creative) {
          if (m == Material.FIRE_CHARGE) held.setAmount(held.getAmount() - 1);
          else player.getInventory().setItemInMainHand(player.damageItemStack(held, 1));
        }
        return;
      }
    } else if (org.bukkit.Tag.ITEMS_SHOVELS.isTagged(m) || m == Material.WATER_BUCKET) {
      plugin.pieces().setLook(stove, null);
      at.getWorld().playSound(at, Sound.BLOCK_FIRE_EXTINGUISH, SoundCategory.BLOCKS, 0.8f, 1f);
      if (!creative) {
        if (m == Material.WATER_BUCKET) player.getInventory().setItemInMainHand(new ItemStack(Material.BUCKET));
        else player.getInventory().setItemInMainHand(player.damageItemStack(held, 1));
      }
      return;
    }
    CampfireRecipe recipe = campfireRecipe(held);
    if (recipe == null) return;
    if (covered(stove)) { Text.err(player, "Something's sitting on the stove top."); return; }
    ItemStack[] items = load(stove, STOVE_SLOTS);
    int[] times = times(stove, STOVE_SLOTS);
    for (int i = 0; i < STOVE_SLOTS; i++) {
      if (items[i] != null && !items[i].isEmpty()) continue;
      items[i] = held.asOne();
      times[i] = 0;
      times[STOVE_SLOTS + i] = Math.max(20, recipe.getCookingTime());
      if (!creative) held.setAmount(held.getAmount() - 1);
      save(stove, items);
      saveTimes(stove, times);
      showOnTop(stove, items);
      stove.getWorld().playSound(stove.getLocation(), Sound.BLOCK_LANTERN_PLACE, SoundCategory.BLOCKS, 0.5f, 1f);
      return;
    }
    Text.err(player, "The stove top is full.");
  }

  /** Something solid over the stove keeps food off it (and knocks off what's there). */
  private static boolean covered(ItemDisplay stove) {
    Block above = stove.getLocation().getBlock().getRelative(0, 1, 0);
    return above.getType().isOccluding() || above.getType() == Material.BARRIER;
  }

  private void tickStove(ItemDisplay stove) {
    ItemStack[] items = load(stove, STOVE_SLOTS);
    boolean on = lit(stove);
    if (on) burnStanding(stove);
    boolean any = false;
    for (ItemStack it : items) any |= it != null && !it.isEmpty();
    if (!any) return;
    if (covered(stove)) { dropAll(stove, items); return; }
    int[] times = times(stove, STOVE_SLOTS);
    boolean changed = false, moved = false;
    Location top = stove.getLocation().getBlock().getLocation().add(0.5, 1.0, 0.5);
    for (int i = 0; i < STOVE_SLOTS; i++) {
      if (items[i] == null || items[i].isEmpty()) continue;
      if (!on) { if (times[i] > 0) { times[i] = Math.max(0, times[i] - 2 * (int) TICK); moved = true; } continue; }
      times[i] += (int) TICK;
      moved = true;
      if (ThreadLocalRandom.current().nextFloat() < 0.4f) top.getWorld().spawnParticle(Particle.SMOKE, spot(stove, i), 1, 0.02, 0.01, 0.02, 0.005);
      if (times[i] < times[STOVE_SLOTS + i]) continue;
      CampfireRecipe recipe = campfireRecipe(items[i]);
      ItemStack result = recipe == null ? items[i] : recipe.getResult().clone();
      Item dropped = top.getWorld().dropItem(top, result);
      dropped.setVelocity(new Vector(ThreadLocalRandom.current().nextGaussian() * 0.01, 0.1, ThreadLocalRandom.current().nextGaussian() * 0.01));
      items[i] = null;
      times[i] = 0;
      changed = true;
    }
    if (moved) saveTimes(stove, times);
    if (changed) { save(stove, items); showOnTop(stove, items); }
  }

  /** Farmer's Delight's grill burns what stands on a lit stove, unless it's sneaking. */
  private void burnStanding(ItemDisplay stove) {
    Block block = stove.getLocation().getBlock();
    BoundingBox grill = new BoundingBox(block.getX() + 0.1875, block.getY() + 1, block.getZ() + 0.1875, block.getX() + 0.8125, block.getY() + 1.1, block.getZ() + 0.8125);
    for (Entity e : block.getWorld().getNearbyEntities(grill)) {
      if (!(e instanceof LivingEntity living) || e.isSneaking() || living.getFireTicks() < 0) continue;
      if (e instanceof Player p && (p.getGameMode() == GameMode.CREATIVE || p.getGameMode() == GameMode.SPECTATOR)) continue;
      living.damage(1.0, DamageSource.builder(DamageType.HOT_FLOOR).withDamageLocation(block.getLocation()).build());
    }
  }

  /** Where the stove's slot i sits, turned with the stove. */
  private static Location spot(ItemDisplay stove, int i) {
    double yaw = Math.toRadians(stove.getLocation().getYaw());
    float ox = STOVE_SPOTS[i][0], oz = STOVE_SPOTS[i][1];
    double x = ox * Math.cos(yaw) - oz * Math.sin(yaw), z = ox * Math.sin(yaw) + oz * Math.cos(yaw);
    return stove.getLocation().getBlock().getLocation().add(0.5 + x, 1.02, 0.5 + z);
  }

  // ---------------------------------------------------------------------------------------------------- the skillet

  /** Farmer's Delight: a skillet cooks five times as fast as a campfire, whole seconds, at least 3. */
  private static long skilletTicks(int campfireTicks) {
    int seconds = Math.max(3, Math.round((campfireTicks > 0 ? campfireTicks : 600) / 20f * 0.2f));
    return seconds * 20L;
  }

  private void useSkillet(Player player, ItemDisplay skillet, ItemStack held) {
    ItemStack[] items = load(skillet, 1);
    ItemStack inside = items[0];
    boolean creative = player.getGameMode() == GameMode.CREATIVE;
    if (held == null || held.isEmpty()) {
      if (inside == null || inside.isEmpty()) return;
      if (!creative) player.getInventory().setItemInMainHand(inside);
      save(skillet, new ItemStack[] {null});
      showOnTop(skillet, new ItemStack[] {null});
      return;
    }
    CampfireRecipe recipe = campfireRecipe(held);
    if (recipe == null) { Text.err(player, "A skillet cooks what a campfire would: raw meat, fish, potatoes."); return; }
    if (inside != null && !inside.isEmpty() && !inside.isSimilar(held)) { Text.err(player, "Take out what's cooking first (empty hand)."); return; }
    int room = held.getMaxStackSize() - (inside == null ? 0 : inside.getAmount());
    int moving = Math.min(room, held.getAmount());
    if (moving <= 0) return;
    ItemStack now = held.clone();
    now.setAmount((inside == null ? 0 : inside.getAmount()) + moving);
    if (!creative) held.setAmount(held.getAmount() - moving);
    if (inside == null || inside.isEmpty()) {
      int[] times = times(skillet, 1);
      times[0] = 0;
      times[1] = (int) skilletTicks(recipe.getCookingTime());
      saveTimes(skillet, times);
    }
    save(skillet, new ItemStack[] {now});
    showOnTop(skillet, new ItemStack[] {now});
    skillet.getWorld().playSound(skillet.getLocation(), Sound.BLOCK_LANTERN_PLACE, SoundCategory.BLOCKS, 0.7f, 1f);
  }

  private void tickSkillet(ItemDisplay skillet) {
    ItemStack[] items = load(skillet, 1);
    ItemStack inside = items[0];
    if (inside == null || inside.isEmpty()) return;
    int[] times = times(skillet, 1);
    Block block = skillet.getLocation().getBlock();
    if (!heatAt(block.getRelative(0, -1, 0))) {
      if (times[0] > 0) { times[0] = Math.max(0, times[0] - 2 * (int) TICK); saveTimes(skillet, times); }
      return;
    }
    Location pan = block.getLocation().add(0.5, 0.3, 0.5);
    if (ThreadLocalRandom.current().nextFloat() < 0.3f) pan.getWorld().spawnParticle(Particle.CLOUD, pan, 1, 0.15, 0.02, 0.15, 0.005);
    if (ThreadLocalRandom.current().nextFloat() < 0.1f) pan.getWorld().playSound(pan, Sound.BLOCK_FIRE_AMBIENT, SoundCategory.BLOCKS, 0.4f, 1.4f);
    times[0] += (int) TICK;
    if (times[0] >= times[1]) {
      CampfireRecipe recipe = campfireRecipe(inside);
      if (recipe != null) {
        // out over the side, to the skillet's right
        double yaw = Math.toRadians(skillet.getLocation().getYaw());
        Item dropped = pan.getWorld().dropItem(pan, recipe.getResult().clone());
        dropped.setVelocity(new Vector(-Math.cos(yaw) * 0.08, 0.25, -Math.sin(yaw) * 0.08));
        times[1] = (int) skilletTicks(recipe.getCookingTime());
      }
      times[0] = 0;
      inside.setAmount(inside.getAmount() - 1);
      ItemStack[] now = {inside.getAmount() > 0 ? inside : null};
      save(skillet, now);
      showOnTop(skillet, now);
    }
    saveTimes(skillet, times);
  }

  /** A skillet item: a heavy iron weapon (Farmer's Delight's damage, speed and knockback) that wears down. */
  static void dressSkillet(ItemMeta meta) {
    meta.setMaxStackSize(1);
    if (meta instanceof Damageable d) d.setMaxDamage(250);
    meta.addAttributeModifier(Attribute.ATTACK_DAMAGE, new AttributeModifier(KowsDelight.key("skillet_damage"), 6.0, AttributeModifier.Operation.ADD_NUMBER, EquipmentSlotGroup.MAINHAND));
    meta.addAttributeModifier(Attribute.ATTACK_SPEED, new AttributeModifier(KowsDelight.key("skillet_speed"), -3.1, AttributeModifier.Operation.ADD_NUMBER, EquipmentSlotGroup.MAINHAND));
    meta.addAttributeModifier(Attribute.ATTACK_KNOCKBACK, new AttributeModifier(KowsDelight.key("skillet_knockback"), 1.0, AttributeModifier.Operation.ADD_NUMBER, EquipmentSlotGroup.MAINHAND));
  }

  private boolean isSkillet(ItemStack item) {
    if (item == null || item.getType() != Material.PAPER || !item.hasItemMeta()) return false;
    String tag = item.getItemMeta().getPersistentDataContainer().get(KowsDelight.key("piece"), PersistentDataType.STRING);
    return tag != null && tag.split(":", 2)[0].equals("skillet");
  }

  /** A skillet hit wears it down, with a clang. */
  @EventHandler(ignoreCancelled = true, priority = EventPriority.MONITOR)
  public void onHit(EntityDamageByEntityEvent event) {
    if (!(event.getDamager() instanceof Player player) || !isSkillet(player.getInventory().getItemInMainHand())) return;
    player.getWorld().playSound(player.getLocation(), Sound.BLOCK_ANVIL_LAND, SoundCategory.PLAYERS, 0.3f, 1.6f + ThreadLocalRandom.current().nextFloat() * 0.2f);
    if (player.getGameMode() != GameMode.CREATIVE) player.getInventory().setItemInMainHand(player.damageItemStack(player.getInventory().getItemInMainHand(), 1));
  }

  /** Cooking in hand: a skillet in the main hand, food in the other, near heat. */
  @EventHandler(priority = EventPriority.HIGH)
  public void onHandCook(PlayerInteractEvent event) {
    if (event.getHand() != EquipmentSlot.HAND || event.getAction() != Action.RIGHT_CLICK_AIR && event.getAction() != Action.RIGHT_CLICK_BLOCK) return;
    Player player = event.getPlayer();
    if (player.isSneaking() || !isSkillet(player.getInventory().getItemInMainHand())) return;
    // right-clicking one of our pieces is that piece's business
    if (event.getAction() == Action.RIGHT_CLICK_BLOCK && event.getClickedBlock() != null && event.getClickedBlock().getType() == Material.BARRIER) return;
    event.setCancelled(true);
    if (handCooks.containsKey(player.getUniqueId())) return;
    ItemStack food = player.getInventory().getItemInOffHand();
    if (!nearHeat(player)) { Text.err(player, "Stand by some heat to cook in a skillet: a lit stove or campfire, fire, lava or magma."); return; }
    CampfireRecipe recipe = campfireRecipe(food);
    if (recipe == null) { Text.err(player, "Hold what you want to cook in your other hand."); return; }
    if (player.getLocation().getBlock().isLiquid()) { Text.err(player, "Not under water."); return; }
    ItemStack one = food.asOne();
    food.setAmount(food.getAmount() - 1);
    player.getInventory().setItemInOffHand(food.getAmount() > 0 ? food : null);
    handCooks.put(player.getUniqueId(), new HandCook(one, recipe.getResult().clone(), player.getInventory().getHeldItemSlot(), Bukkit.getCurrentTick(), skilletTicks(recipe.getCookingTime())));
    player.playSound(player.getLocation(), Sound.BLOCK_LANTERN_PLACE, SoundCategory.PLAYERS, 0.5f, 1.1f);
  }

  /** Farmer's Delight: a heat source in the 3x3x3 round the player's feet, or the player on fire. */
  private boolean nearHeat(Player player) {
    if (player.getFireTicks() > 0) return true;
    Block feet = player.getLocation().getBlock();
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) if (heatAt(feet.getRelative(x, y, z))) return true;
    return false;
  }

  private void tickHandCooks() {
    for (var it = handCooks.entrySet().iterator(); it.hasNext();) {
      var entry = it.next();
      Player player = Bukkit.getPlayer(entry.getKey());
      HandCook cook = entry.getValue();
      if (player == null) { it.remove(); continue; }
      // put away, or walked off from the heat: the food comes back
      if (player.getInventory().getHeldItemSlot() != cook.slot() || !isSkillet(player.getInventory().getItemInMainHand()) || !nearHeat(player)) {
        give(player, cook.food());
        player.sendActionBar(Component.text("Stopped cooking.", NamedTextColor.GRAY));
        it.remove();
        continue;
      }
      long done = Bukkit.getCurrentTick() - cook.started();
      if (done >= cook.ticks()) {
        give(player, cook.result());
        player.playSound(player.getLocation(), Sound.ENTITY_GENERIC_EAT, SoundCategory.PLAYERS, 0.4f, 1.4f);
        player.sendActionBar(Component.text("Cooked!", NamedTextColor.GOLD));
        it.remove();
        continue;
      }
      int pct = (int) (done * 100 / cook.ticks());
      player.sendActionBar(Component.text("Cooking in the skillet: " + pct + "%", NamedTextColor.YELLOW));
      if (ThreadLocalRandom.current().nextFloat() < 0.25f) player.playSound(player.getLocation(), Sound.BLOCK_FIRE_AMBIENT, SoundCategory.PLAYERS, 0.4f, 1.4f);
    }
  }

  /** Food still cooking in hand goes with the rest of what they carried. */
  @EventHandler
  public void onDeath(org.bukkit.event.entity.PlayerDeathEvent event) {
    HandCook cook = handCooks.remove(event.getPlayer().getUniqueId());
    if (cook == null) return;
    if (event.getKeepInventory()) event.getItemsToKeep().add(cook.food());
    else event.getDrops().add(cook.food());
  }

  @EventHandler
  public void onQuit(PlayerQuitEvent event) {
    HandCook cook = handCooks.remove(event.getPlayer().getUniqueId());
    if (cook != null) give(event.getPlayer(), cook.food());
  }

  private static void give(Player player, ItemStack item) {
    player.getInventory().addItem(item).values().forEach(left -> player.getWorld().dropItemNaturally(player.getLocation(), left));
  }

  // ---------------------------------------------------------------------------------------------------- what sits on top (Java)

  /**
   * Food on a stove or in a skillet, shown lying flat as little item displays (Java only: Geyser doesn't show item
   * displays). Each points back at its piece, so they're found and redrawn whenever what's there changes.
   */
  private void showOnTop(ItemDisplay piece, ItemStack[] items) {
    clearOnTop(piece);
    boolean stove = items.length == STOVE_SLOTS;
    for (int i = 0; i < items.length; i++) {
      ItemStack it = items[i];
      if (it == null || it.isEmpty()) continue;
      Location at = stove ? spot(piece, i) : piece.getLocation().getBlock().getLocation().add(0.5, 0.12, 0.5);
      at.setYaw(piece.getLocation().getYaw());
      at.setPitch(0);
      float scale = stove ? 0.375f : 0.45f;
      piece.getWorld().spawn(at, ItemDisplay.class, d -> {
        d.setItemStack(it.asOne());
        d.setItemDisplayTransform(ItemDisplay.ItemDisplayTransform.FIXED);
        d.setTransformation(new Transformation(new Vector3f(0, 0.01f, 0), new Quaternionf(new AxisAngle4f((float) Math.toRadians(90), 1, 0, 0)), new Vector3f(scale, scale, scale), new Quaternionf()));
        d.setShadowRadius(0);
        d.setPersistent(true);
        d.getPersistentDataContainer().set(onTopKey, PersistentDataType.STRING, piece.getUniqueId().toString());
      });
    }
  }

  private void clearOnTop(ItemDisplay piece) {
    String id = piece.getUniqueId().toString();
    Location centre = piece.getLocation().getBlock().getLocation().add(0.5, 0.75, 0.5);
    for (Entity e : piece.getWorld().getNearbyEntities(centre, 0.8, 0.8, 0.8)) {
      if (e instanceof ItemDisplay d && id.equals(d.getPersistentDataContainer().get(onTopKey, PersistentDataType.STRING))) d.remove();
    }
  }

  private void dropAll(ItemDisplay piece, ItemStack[] items) {
    Location at = piece.getLocation().getBlock().getLocation().add(0.5, 1.0, 0.5);
    for (ItemStack it : items) if (it != null && !it.isEmpty()) piece.getWorld().dropItemNaturally(at, it);
    save(piece, new ItemStack[items.length]);
    clearOnTop(piece);
  }

  // ---------------------------------------------------------------------------------------------------- cabinets and baskets

  private void openStorage(Player player, String key, ItemDisplay display) {
    Storage storage = open.get(display.getUniqueId());
    if (storage == null) {
      storage = new Storage(display.getUniqueId(), plugin.pieces().shopName("piece:" + key));
      ItemStack[] saved = load(display, 27);
      storage.inventory.setContents(saved);
      open.put(display.getUniqueId(), storage);
    }
    if (isCabinet(key) && storage.inventory.getViewers().isEmpty()) {
      plugin.pieces().setLook(display, key + "_open");
      display.getWorld().playSound(display.getLocation(), Sound.BLOCK_BARREL_OPEN, SoundCategory.BLOCKS, 0.5f, 0.95f);
    } else if (isBasket(key)) {
      display.getWorld().playSound(display.getLocation(), Sound.BLOCK_BAMBOO_WOOD_HIT, SoundCategory.BLOCKS, 0.6f, 1f);
    }
    player.openInventory(storage.inventory);
  }

  @EventHandler
  public void onClose(InventoryCloseEvent event) {
    if (!(event.getInventory().getHolder(false) instanceof Storage storage)) return;
    // the one closing is still counted
    if (storage.inventory.getViewers().size() > 1) return;
    Entity e = Bukkit.getEntity(storage.display);
    open.remove(storage.display);
    if (!(e instanceof ItemDisplay display) || !display.isValid()) return;
    save(display, storage.inventory.getContents());
    String key = keyOf(display);
    if (isCabinet(key)) {
      plugin.pieces().setLook(display, null);
      display.getWorld().playSound(display.getLocation(), Sound.BLOCK_BARREL_CLOSE, SoundCategory.BLOCKS, 0.5f, 0.95f);
    }
  }

  /** Farmer's Delight's basket takes in items that land in its opening: its block and the one its opening faces. */
  private void tickBasket(ItemDisplay basket) {
    Block block = basket.getLocation().getBlock();
    String look = plugin.pieces().lookOf(basket);
    Vector facing;
    if (look.endsWith("_down")) facing = new Vector(0, -1, 0);
    else if (look.endsWith("_side")) { double yaw = Math.toRadians(basket.getLocation().getYaw()); facing = new Vector(Math.sin(yaw), 0, -Math.cos(yaw)); }
    else facing = new Vector(0, 1, 0);
    BoundingBox area = BoundingBox.of(block).union(BoundingBox.of(block).shift(Math.round(facing.getX()), Math.round(facing.getY()), Math.round(facing.getZ())));
    List<Item> lying = new ArrayList<>();
    for (Entity e : block.getWorld().getNearbyEntities(area, x -> x instanceof Item)) if (((Item) e).getPickupDelay() < 32767) lying.add((Item) e);
    if (lying.isEmpty()) return;
    Storage storage = open.get(basket.getUniqueId());
    Inventory inv = storage != null ? storage.inventory : Bukkit.createInventory(null, 27);
    if (storage == null) inv.setContents(load(basket, 27));
    boolean changed = false;
    for (Item item : lying) {
      ItemStack stack = item.getItemStack();
      var left = inv.addItem(stack.clone());
      int kept = left.isEmpty() ? 0 : left.values().iterator().next().getAmount();
      if (kept == stack.getAmount()) continue;
      changed = true;
      if (kept == 0) item.remove();
      else { stack.setAmount(kept); item.setItemStack(stack); }
    }
    if (changed && storage == null) save(basket, inv.getContents());
  }

  // ---------------------------------------------------------------------------------------------------- the clock

  private void tick() {
    for (UUID id : List.copyOf(stoves)) if (Bukkit.getEntity(id) instanceof ItemDisplay d && d.isValid()) tickStove(d); else stoves.remove(id);
    for (UUID id : List.copyOf(skillets)) if (Bukkit.getEntity(id) instanceof ItemDisplay d && d.isValid()) tickSkillet(d); else skillets.remove(id);
    for (UUID id : List.copyOf(baskets)) if (Bukkit.getEntity(id) instanceof ItemDisplay d && d.isValid()) tickBasket(d); else baskets.remove(id);
    tickHandCooks();
  }

  /** Everything open is saved (the server stopping). */
  void saveAll() {
    for (Storage storage : open.values()) if (Bukkit.getEntity(storage.display) instanceof ItemDisplay d) save(d, storage.inventory.getContents());
    for (var e : handCooks.entrySet()) { Player p = Bukkit.getPlayer(e.getKey()); if (p != null) give(p, e.getValue().food()); }
    handCooks.clear();
  }

  // ---------------------------------------------------------------------------------------------------- what's kept on a display

  private ItemStack[] load(ItemDisplay display) {
    byte[] saved = display.getPersistentDataContainer().get(itemsKey, PersistentDataType.BYTE_ARRAY);
    return saved == null ? new ItemStack[0] : ItemStack.deserializeItemsFromBytes(saved);
  }

  private ItemStack[] load(ItemDisplay display, int size) {
    ItemStack[] saved = load(display), out = new ItemStack[size];
    for (int i = 0; i < Math.min(size, saved.length); i++) out[i] = saved[i] == null || saved[i].isEmpty() ? null : saved[i];
    return out;
  }

  private void save(ItemDisplay display, ItemStack[] items) {
    PersistentDataContainer pdc = display.getPersistentDataContainer();
    boolean any = false;
    ItemStack[] clean = new ItemStack[items.length];
    for (int i = 0; i < items.length; i++) { clean[i] = items[i] == null || items[i].isEmpty() ? ItemStack.empty() : items[i]; any |= !clean[i].isEmpty(); }
    if (any) pdc.set(itemsKey, PersistentDataType.BYTE_ARRAY, ItemStack.serializeItemsAsBytes(clean));
    else pdc.remove(itemsKey);
  }

  /** Cooking progress and each slot's total, in ticks: [progress..., totals...]. */
  private int[] times(ItemDisplay display, int slots) {
    int[] saved = display.getPersistentDataContainer().get(timesKey, PersistentDataType.INTEGER_ARRAY);
    int[] out = new int[slots * 2];
    if (saved != null) System.arraycopy(saved, 0, out, 0, Math.min(saved.length, out.length));
    return out;
  }

  private void saveTimes(ItemDisplay display, int[] times) {
    display.getPersistentDataContainer().set(timesKey, PersistentDataType.INTEGER_ARRAY, times);
  }
}
