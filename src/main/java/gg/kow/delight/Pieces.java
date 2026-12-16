package gg.kow.delight;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import net.kyori.adventure.text.Component;
import org.bukkit.Bukkit;
import org.bukkit.Chunk;
import org.bukkit.GameMode;
import org.bukkit.Instrument;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.Note;
import org.bukkit.Sound;
import org.bukkit.SoundCategory;
import org.bukkit.Tag;
import org.bukkit.World;
import org.bukkit.block.Block;
import org.bukkit.block.BlockFace;
import org.bukkit.block.BlockState;
import org.bukkit.block.data.BlockData;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.ArmorStand;
import org.bukkit.entity.Entity;
import org.bukkit.entity.ItemDisplay;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.block.BlockBreakEvent;
import org.bukkit.event.block.BlockExplodeEvent;
import org.bukkit.event.block.BlockPhysicsEvent;
import org.bukkit.event.block.BlockPlaceEvent;
import org.bukkit.event.block.NotePlayEvent;
import org.bukkit.event.entity.EntityExplodeEvent;
import org.bukkit.event.inventory.InventoryClickEvent;
import com.destroystokyo.paper.event.inventory.PrepareResultEvent;
import org.bukkit.event.inventory.PrepareItemCraftEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.world.EntitiesLoadEvent;
import org.bukkit.event.world.EntitiesUnloadEvent;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.MerchantInventory;
import org.bukkit.inventory.PlayerInventory;
import org.bukkit.inventory.ShapelessRecipe;
import org.bukkit.inventory.meta.ItemMeta;
import org.bukkit.persistence.PersistentDataContainer;
import org.bukkit.persistence.PersistentDataType;
import org.bukkit.util.Transformation;
import org.joml.AxisAngle4f;
import org.joml.Quaternionf;
import org.joml.Vector3f;

/**
 * The custom blocks and furniture, from the pieces.json the pack builder writes: their items, placing and breaking them,
 * sitting on seats, making them at a workbench, and keeping
 * real note blocks working.
 *
 * - Block pieces are note block states with their own textures. The game must never change a note block's state on
 *   its own (Paper's block-updates.disable-noteblock-updates), so every real note block stays at harp, note 0,
 *   unpowered, and this part remembers each one's note (in its chunk) and plays and tunes it itself.
 * - Furniture is an item display (the piece's model) standing on a barrier (to bump into and click). Geyser doesn't
 *   translate item displays, so each piece also has a carrier armor stand shown only to Bedrock players (see Bedrock's
 *   carriers below); each carrier's piece and wood are put in a map in the JVM's system properties for the Bedrock
 *   add-on (a Geyser extension), which shows Bedrock players our own model in its place: a map of plain JDK
 *   types, since the add-on is loaded by Geyser and can't see this plugin's classes.
 */
public final class Pieces implements Listener {
  /** The map the Bedrock add-on reads: a carrier's UUID to {piece index, wood index}. */
  static final String SHARED = "kowsdelight.furniture";

  record Wood(String key, String name, Material planks) {}
  /**
   * A piece. `look` pieces are another piece's other looks (a lit stove, an open cabinet, a tipped basket): never an item
   * of their own. `square` ones face one of 4 ways rather than 8; `tilt` tips a look forward about its east-west axis.
   * The building blocks (Building): `passable` ones stand on a string state you walk through, not a barrier (signs);
   * `wall` is the look a piece takes set against a block's side and `hangs` ones hang from a ceiling; `sign` says it's
   * a sign or hanging sign; `fixed` ones always face the same way (fences); `fence`, `gate`.
   */
  record Piece(String key, String name, boolean block, String state, int index, Double seat, Map<String, Integer> items, int planks, int makes, boolean woods,
               boolean look, boolean square, int tilt, boolean passable, String wall, boolean hangs, String sign, boolean fixed, boolean fence, boolean gate) {
    boolean craftable() { return planks > 0 || !items.isEmpty(); }
  }

  private final KowsDelight plugin;
  private final NamespacedKey itemKey, notesKey, carrierKey, lookKey;
  private final List<Wood> woods = new ArrayList<>();
  private final Map<String, Piece> pieces = new LinkedHashMap<>();
  /** Old piece keys and the Farmer's Delight keys they became. */
  private final Map<String, String> aliases = new HashMap<>();
  private final Map<String, Piece> byState = new LinkedHashMap<>();
  private final Map<UUID, int[]> shared;
  private final Set<Long> powered = new HashSet<>();

  @SuppressWarnings("unchecked")
  Pieces(KowsDelight plugin) {
    this.plugin = plugin;
    this.itemKey = KowsDelight.key("piece");
    this.notesKey = KowsDelight.key("notes");
    this.carrierKey = KowsDelight.key("carrier");
    this.lookKey = KowsDelight.key("look");
    Object existing = System.getProperties().get(SHARED);
    if (existing instanceof Map<?, ?> map) shared = (Map<UUID, int[]>) map;
    else {
      shared = new ConcurrentHashMap<>();
      System.getProperties().put(SHARED, shared);
    }
    load();
    writeInstruments();
  }

  // ---------------------------------------------------------------------------------------------------- loading

  private void load() {
    File file = new File(plugin.getDataFolder(), "pieces.json");
    if (!file.exists()) { plugin.getLogger().warning("No pieces.json yet: custom blocks and furniture are off until the packs are built."); return; }
    try {
      JsonObject root = JsonParser.parseString(Files.readString(file.toPath(), StandardCharsets.UTF_8)).getAsJsonObject();
      for (JsonElement e : root.getAsJsonArray("woods")) {
        JsonObject w = e.getAsJsonObject();
        Material planks = Material.matchMaterial(w.get("planks").getAsString());
        if (planks != null) woods.add(new Wood(w.get("key").getAsString(), w.get("name").getAsString(), planks));
      }
      if (root.has("building") && root.getAsJsonObject("building").has("passable"))
        passableState = Bukkit.createBlockData("minecraft:tripwire[" + root.getAsJsonObject("building").get("passable").getAsString() + "]");
      if (root.has("building")) building = root.getAsJsonObject("building");
      if (root.has("aliases")) for (var a : root.getAsJsonObject("aliases").entrySet()) aliases.put(a.getKey(), a.getValue().getAsString());
      for (JsonElement e : root.getAsJsonArray("pieces")) {
        JsonObject p = e.getAsJsonObject();
        boolean block = p.get("kind").getAsString().equals("block");
        Map<String, Integer> items = new LinkedHashMap<>();
        int planks = 0, makes = 1;
        if (p.has("recipe") && p.get("recipe").isJsonObject()) {
          JsonObject r = p.getAsJsonObject("recipe");
          if (r.has("planks")) planks = r.get("planks").getAsInt();
          if (r.has("makes")) makes = r.get("makes").getAsInt();
          if (r.has("items")) for (var i : r.getAsJsonObject("items").entrySet()) items.put(i.getKey(), i.getValue().getAsInt());
        }
        Piece piece = new Piece(p.get("key").getAsString(), p.get("name").getAsString(), block,
          block ? p.get("state").getAsString() : null, block ? -1 : p.get("index").getAsInt(),
          !block && p.has("seat") && !p.get("seat").isJsonNull() ? p.get("seat").getAsDouble() : null, items, planks, makes,
          // furniture comes in every wood unless it has none
          !block && (!p.has("woods") || p.get("woods").getAsBoolean()),
          flag(p, "look"), flag(p, "square"), p.has("tilt") && !p.get("tilt").isJsonNull() ? p.get("tilt").getAsInt() : 0,
          flag(p, "passable"), p.has("wall") && !p.get("wall").isJsonNull() ? p.get("wall").getAsString() : null, flag(p, "hangs"),
          p.has("sign") && !p.get("sign").isJsonNull() ? p.get("sign").getAsString() : null, flag(p, "fixed"), flag(p, "fence"), flag(p, "gate"));
        pieces.put(piece.key(), piece);
        if (block) byState.put(noteBlock(piece.state()).getAsString(), piece);
      }
      plugin.getLogger().info("Pieces: " + pieces.size() + " kinds in " + woods.size() + " woods");
    } catch (Exception err) {
      plugin.getLogger().severe("Couldn't read pieces.json: " + err.getMessage());
    }
  }

  /** What walk-through furniture stands on (a string state drawn as nothing), and the building blocks' string states, by name. */
  private BlockData passableState;
  private JsonObject building;
  JsonObject buildingStates() { return building; }

  /** The block a piece of furniture stands on. */
  private BlockData baseOf(Piece piece) {
    return piece.passable() && passableState != null ? passableState.clone() : Material.BARRIER.createBlockData();
  }

  /** Whether this block is what furniture stands on: a barrier, or the walk-through string state. */
  private boolean isBase(Block block) {
    return block.getType() == Material.BARRIER || passableState != null && block.getType() == Material.TRIPWIRE && block.getBlockData().matches(passableState);
  }

  private static boolean flag(JsonObject o, String name) { return o.has(name) && !o.get(name).isJsonNull() && o.get(name).getAsBoolean(); }

  /**
   * Writes the server's own note block instruments for the pack builder (`--instruments`), so Java's note block file
   * covers every state this version has.
   */
  private void writeInstruments() {
    Set<String> names = new LinkedHashSet<>();
    for (Instrument instrument : Instrument.values()) {
      try {
        org.bukkit.block.data.type.NoteBlock data = (org.bukkit.block.data.type.NoteBlock) Material.NOTE_BLOCK.createBlockData();
        data.setInstrument(instrument);
        String s = data.getAsString();
        int at = s.indexOf("instrument=");
        if (at >= 0) names.add(s.substring(at + 11, s.indexOf(',', at)));
      } catch (Exception ignored) {
        // an instrument this block can't take
      }
    }
    try {
      plugin.getDataFolder().mkdirs();
      Files.writeString(new File(plugin.getDataFolder(), "instruments.txt").toPath(), String.join("\n", names) + "\n");
    } catch (IOException err) {
      plugin.getLogger().warning("Couldn't write instruments.txt: " + err.getMessage());
    }
  }

  private static BlockData noteBlock(String state) {
    return Bukkit.createBlockData("minecraft:note_block[" + state + "]");
  }

  boolean any() { return !pieces.isEmpty(); }
  Piece piece(String key) { return pieces.get(key); }
  List<Wood> woods() { return woods; }

  private Wood wood(String key) {
    for (Wood w : woods) if (w.key().equals(key)) return w;
    return null;
  }

  private int woodIndex(String key) {
    for (int i = 0; i < woods.size(); i++) if (woods.get(i).key().equals(key)) return i;
    return 0;
  }

  // ---------------------------------------------------------------------------------------------------- items

  /** The item for a piece (and its wood, for furniture). */
  ItemStack item(Piece piece, Wood wood, int amount) {
    if (!piece.woods()) wood = null;
    String id = piece.block() || wood == null ? piece.key() : piece.key() + "_" + wood.key();
    ItemStack item = new ItemStack(Material.PAPER, Math.max(1, amount));
    ItemMeta meta = item.getItemMeta();
    meta.setItemModel(new NamespacedKey("kowsdelight", id));
    meta.itemName(Component.text(piece.block() || wood == null ? piece.name() : wood.name() + " " + piece.name()));
    meta.setMaxStackSize(piece.block() ? 64 : 16);
    if (piece.key().equals("skillet")) Appliances.dressSkillet(meta);
    meta.getPersistentDataContainer().set(itemKey, PersistentDataType.STRING, piece.block() || wood == null ? piece.key() : piece.key() + ":" + wood.key());
    item.setItemMeta(meta);
    return item;
  }

  /** "<piece>:<wood>" or "<piece>" on our items, null on anything else. */
  private String tag(ItemStack item) {
    if (item == null || item.getType() != Material.PAPER || !item.hasItemMeta()) return null;
    return current(item.getItemMeta().getPersistentDataContainer().get(itemKey, PersistentDataType.STRING));
  }

  /** A saved "key:wood" tag under the current names (pieces renamed to Farmer's Delight's keep working). */
  private String current(String tag) {
    if (tag == null) return null;
    String[] parts = tag.split(":", 2);
    String key = aliases.get(parts[0]);
    return key == null ? tag : key + ":" + (parts.length > 1 ? parts[1] : "");
  }

  /**
   * A piece item made under an old name, or with a wood its piece no longer comes in (the Cutting Board before it was
   * Farmer's Delight's), made again as it is now; else null.
   */
  ItemStack renewed(ItemStack item) {
    if (item == null || item.getType() != Material.PAPER || !item.hasItemMeta()) return null;
    String raw = item.getItemMeta().getPersistentDataContainer().get(itemKey, PersistentDataType.STRING);
    if (raw == null) return null;
    String[] parts = raw.split(":", 2);
    Piece piece = pieces.get(aliases.getOrDefault(parts[0], parts[0]));
    if (piece == null) return null;
    boolean stray = !piece.woods() && parts.length > 1 && !parts[1].isEmpty();
    if (!aliases.containsKey(parts[0]) && !stray) return null;
    return item(piece, piece.woods() && parts.length > 1 ? wood(parts[1]) : null, item.getAmount());
  }

  /** The same for a piece standing in the world: its tag and the item it shows. */
  private void renew(ItemDisplay display) {
    String raw = display.getPersistentDataContainer().get(itemKey, PersistentDataType.STRING);
    if (raw == null) return;
    ItemStack fresh = renewed(display.getItemStack());
    String[] parts = raw.split(":", 2);
    Piece piece = pieces.get(aliases.getOrDefault(parts[0], parts[0]));
    if (piece == null || (!aliases.containsKey(parts[0]) && (piece.woods() || parts.length < 2 || parts[1].isEmpty()))) return;
    display.getPersistentDataContainer().set(itemKey, PersistentDataType.STRING, piece.key() + ":" + (piece.woods() && parts.length > 1 ? parts[1] : ""));
    display.setItemStack(fresh != null ? fresh : item(piece, null, 1));
  }

  /** A key like "piece:stove" as an item, or null. */
  public ItemStack shopItem(String key, int amount) {
    if (!key.startsWith("piece:")) return null;
    String[] parts = key.substring(6).split(":", 2);
    Piece piece = pieces.get(parts[0]);
    if (piece == null) return null;
    return item(piece, parts.length > 1 ? wood(parts[1]) : !piece.woods() || woods.isEmpty() ? null : woods.get(0), amount);
  }

  public String shopName(String key) {
    String[] parts = key.substring(6).split(":", 2);
    Piece piece = pieces.get(parts[0]);
    if (piece == null) return key;
    Wood w = parts.length > 1 ? wood(parts[1]) : null;
    return w == null ? piece.name() : w.name() + " " + piece.name();
  }

  /** The Bedrock icon of a piece's item, from our pack. */
  public String bedrockIcon(String key) {
    String[] parts = key.substring(6).split(":", 2);
    return "textures/items/kowsdelight/" + (parts.length > 1 ? parts[0] + "_" + parts[1] : parts[0]);
  }

  // ---------------------------------------------------------------------------------------------------- placing

  @EventHandler(priority = EventPriority.HIGH)
  public void onUse(PlayerInteractEvent event) {
    if (event.getAction() != Action.RIGHT_CLICK_BLOCK || event.getClickedBlock() == null) return;
    Player player = event.getPlayer();
    Block clicked = event.getClickedBlock();

    // using a piece that's already placed (the hand that matters is the main one)
    if (event.getHand() == EquipmentSlot.HAND && !player.isSneaking()) {
      Piece placed = blockPiece(clicked);
      if (placed != null) {
        event.setCancelled(true);
        return;
      }
      ItemDisplay display = furnitureAt(clicked);
      if (display != null) {
        boolean denied = event.useInteractedBlock() == org.bukkit.event.Event.Result.DENY;
        event.setCancelled(true);
        Piece piece = pieces.get(pieceOf(display));
        if (piece != null && plugin.hooks().use(player, piece.key(), clicked, display)) return;
        // a protection plugin said no to this click
        if (denied) return;
        // what holds things is its land's owner's (and the spawn town's): a barrier isn't something the game calls
        // usable, so a claims plugin doesn't stop this click by itself
        if (piece != null && (piece.key().equals("cooking_pot") || Appliances.holds(piece.key()))) {
          String why = plugin.hooks().refusal(player, clicked.getLocation());
          if (why != null) { player.sendActionBar(Component.text(why, net.kyori.adventure.text.format.NamedTextColor.RED)); return; }
        }
        if (piece != null && piece.key().equals("cooking_pot") && plugin.kitchen() != null) { plugin.kitchen().openPot(player, display); return; }
        if (piece != null && piece.key().equals("cutting_board") && plugin.kitchen() != null) { plugin.kitchen().openBoard(player); return; }
        if (piece != null && plugin.appliances() != null && plugin.appliances().use(player, piece.key(), display, event.getItem(), event.getHand())) return;
        if (piece != null && plugin.building() != null && plugin.building().use(player, piece, display, clicked, event.getItem())) return;
        if (piece != null && plugin.kitchen() != null && plugin.kitchen().isFeast(piece.key())) { plugin.kitchen().serveFeast(player, display, clicked); return; }
        if (piece != null && piece.seat() != null) {
          plugin.hooks().sit(player, clicked, piece.seat() / 16.0, display.getLocation().getYaw() + 180f);
        }
        return;
      }
      if (clicked.getType() == Material.NOTE_BLOCK && tag(event.getItem()) == null) {
        // a real note block: tune it ourselves (the game can't change its state)
        event.setCancelled(true);
        tune(clicked);
        return;
      }
    }

    // placing one
    ItemStack held = event.getItem();
    String tag = tag(held);
    if (tag == null) return;
    String[] parts = tag.split(":", 2);
    Piece piece = pieces.get(parts[0]);
    // a skillet is set down only while sneaking, as in Farmer's Delight; otherwise it cooks in your hand (Appliances)
    if (piece != null && piece.key().equals("skillet") && !player.isSneaking()) return;
    event.setCancelled(true);
    if (piece == null || piece.look()) return;
    Block target = clicked.isReplaceable() ? clicked : clicked.getRelative(event.getBlockFace());
    if (!target.isReplaceable() || target.getY() >= target.getWorld().getMaxHeight()) return;
    // a sign stands on a floor or is set against a wall; a hanging sign hangs from a ceiling or off a wall
    BlockFace face = clicked.isReplaceable() ? BlockFace.UP : event.getBlockFace();
    String look = null;
    float yaw = player.getLocation().getYaw();
    if (piece.wall() != null) {
      boolean side = face != BlockFace.UP && face != BlockFace.DOWN;
      if (piece.hangs() ? face == BlockFace.UP : face == BlockFace.DOWN) {
        Text.err(player, piece.hangs() ? "Hang it from a ceiling or off the side of a block." : "Set it on the ground or against a wall.");
        return;
      }
      if (side) {
        look = piece.wall();
        // spawnFurniture turns this round to face it: a wall sign's front faces out from the wall, a hanging sign's
        // bar sticks out from it
        yaw = yawOf(face) - (piece.hangs() ? 90f : 180f);
      }
    }
    if (!target.getWorld().getNearbyEntities(target.getBoundingBox(), e -> e instanceof org.bukkit.entity.LivingEntity).isEmpty()) {
      Text.err(player, "Something's in the way.");
      return;
    }
    if (!plugin.hooks().mayPlace(player, piece.key(), target)) return;
    BlockState before = target.getState();
    BlockData data = piece.block() ? noteBlock(piece.state()) : baseOf(piece);
    target.setBlockData(data, false);
    BlockPlaceEvent check = new BlockPlaceEvent(target, before, clicked, held, player, true, event.getHand());
    Bukkit.getPluginManager().callEvent(check);
    if (check.isCancelled() || !check.canBuild()) { before.update(true, false); return; }
    if (!piece.block()) {
      ItemDisplay display = spawnFurniture(target, piece, wood(parts.length > 1 ? parts[1] : ""), yaw);
      if (look != null) setLook(display, look);
      if (plugin.appliances() != null) plugin.appliances().placed(player, piece.key(), display, held);
      if (plugin.building() != null) plugin.building().placed(player, piece, display, target);
    }
    plugin.hooks().placed(player, piece.key(), target);
    if (piece.block() && plugin.kitchen() != null) plugin.kitchen().placedBlock(target, piece.key());
    if (player.getGameMode() != GameMode.CREATIVE) held.setAmount(held.getAmount() - 1);
    target.getWorld().playSound(target.getLocation().toCenterLocation(), piece.block() ? Sound.BLOCK_WOOL_PLACE : Sound.BLOCK_WOOD_PLACE, 1f, 1f);
    player.swingHand(event.getHand() == null ? EquipmentSlot.HAND : event.getHand());
  }

  /** Sets a piece down without a player (the spawn town's builder): its block or barrier, and its display. False if unknown. */
  public boolean placeAt(Block block, String key, float facingYaw) {
    Piece piece = pieces.get(key);
    if (piece == null) return false;
    ItemDisplay old = furnitureAt(block);
    if (old != null) { dropCarrier(old); shared.remove(old.getUniqueId()); old.remove(); }
    block.setBlockData(piece.block() ? noteBlock(piece.state()) : baseOf(piece), false);
    // spawnFurniture turns a player's yaw round to face them; this is the way the piece itself should face
    if (!piece.block()) {
      ItemDisplay display = spawnFurniture(block, piece, null, facingYaw - 180f);
      if (plugin.building() != null) plugin.building().placed(null, piece, display, block);
    }
    return true;
  }

  /** Takes away a piece's display (the builder's undo), leaving the block to whatever is put back. */
  public void clearAt(Block block) {
    ItemDisplay display = furnitureAt(block);
    if (display == null) return;
    String tag = display.getPersistentDataContainer().get(itemKey, PersistentDataType.STRING);
    if (tag != null) plugin.hooks().removed(tag.split(":", 2)[0], block);
    dropCarrier(display);
    shared.remove(display.getUniqueId());
    display.remove();
  }

  /** The yaw a player has looking the way of this face (south 0, west 90, north 180, east 270). */
  static float yawOf(BlockFace face) {
    return switch (face) { case WEST -> 90f; case NORTH -> 180f; case EAST -> 270f; default -> 0f; };
  }

  /** Furniture faces the player who placed it, in one of 8 directions (4 for square pieces); fences always one way. */
  private ItemDisplay spawnFurniture(Block block, Piece piece, Wood wood, float playerYaw) {
    if (wood == null && piece.woods()) wood = woods.isEmpty() ? null : woods.get(0);
    float step = piece.square() ? 90f : 45f;
    float yaw = piece.fixed() ? 0f : Math.round((playerYaw + 180f) / step) * step;
    Location at = block.getLocation().add(0.5, 0, 0.5);
    at.setYaw(yaw);
    at.setPitch(0);
    ItemStack shown = item(piece, wood, 1);
    String woodKey = wood == null ? "" : wood.key();
    float javaTurn = (float) Math.toRadians(plugin.getConfig().getDouble("furniture-java-turn", 0.0));
    ItemDisplay display = block.getWorld().spawn(at, ItemDisplay.class, d -> {
      d.setItemStack(shown);
      d.setItemDisplayTransform(ItemDisplay.ItemDisplayTransform.NONE);
      d.setTransformation(new Transformation(new Vector3f(0, 0.5f, 0), new Quaternionf(new AxisAngle4f(javaTurn, 0, 1, 0)), new Vector3f(1, 1, 1), new Quaternionf()));
      d.setShadowRadius(0);
      d.setPersistent(true);
      d.getPersistentDataContainer().set(itemKey, PersistentDataType.STRING, piece.key() + ":" + woodKey);
    });
    ensureCarrier(display);
    return display;
  }

  // ---------------------------------------------------------------------------------------------------- looks

  /** The look a display shows now (its piece's key when it shows its own). */
  public String lookOf(ItemDisplay display) {
    String look = display.getPersistentDataContainer().get(lookKey, PersistentDataType.STRING);
    return look != null && pieces.containsKey(look) ? look : pieceOf(display);
  }

  /**
   * Shows another of a piece's looks (null for its own): a lit stove, an open cabinet, a basket on its side. Java gets the
   * look's model, turned by its tilt; Bedrock's carrier is made again so the add-on picks up the new piece number.
   */
  public void setLook(ItemDisplay display, String look) {
    String base = pieceOf(display);
    Piece piece = pieces.get(look == null ? base : look);
    if (piece == null || base == null) return;
    String wood = woodOf(display);
    if (look == null || look.equals(base)) display.getPersistentDataContainer().remove(lookKey);
    else display.getPersistentDataContainer().set(lookKey, PersistentDataType.STRING, look);
    display.setItemStack(item(piece.tilt() == 0 ? piece : pieces.get(base), wood(wood), 1));
    float javaTurn = (float) Math.toRadians(plugin.getConfig().getDouble("furniture-java-turn", 0.0));
    Quaternionf turn = new Quaternionf(new AxisAngle4f(javaTurn, 0, 1, 0)).rotateX((float) Math.toRadians(-piece.tilt()));
    display.setTransformation(new Transformation(new Vector3f(0, 0.5f, 0), turn, new Vector3f(1, 1, 1), new Quaternionf()));
    dropCarrier(display);
    ensureCarrier(display);
  }

  private String woodOf(ItemDisplay display) {
    String tag = display.getPersistentDataContainer().get(itemKey, PersistentDataType.STRING);
    if (tag == null) return "";
    String[] parts = tag.split(":", 2);
    return parts.length > 1 ? parts[1] : "";
  }

  /** What Bedrock's carrier shows: the look, in the piece's wood. */
  private String carrierTag(ItemDisplay display) {
    String tag = display.getPersistentDataContainer().get(itemKey, PersistentDataType.STRING);
    String look = display.getPersistentDataContainer().get(lookKey, PersistentDataType.STRING);
    return tag == null || look == null || !pieces.containsKey(look) ? tag : look + ":" + woodOf(display);
  }

  /** The key of the piece a display shows (under its current name). */
  public String pieceOf(ItemDisplay display) {
    String tag = current(display.getPersistentDataContainer().get(itemKey, PersistentDataType.STRING));
    return tag == null ? null : tag.split(":", 2)[0];
  }

  /** The furniture standing on this barrier, if any. */
  public ItemDisplay furnitureAt(Block block) {
    if (!isBase(block)) return null;
    for (Entity e : block.getWorld().getNearbyEntities(block.getLocation().add(0.5, 0.0, 0.5), 0.2, 0.2, 0.2)) {
      if (e instanceof ItemDisplay d && d.getPersistentDataContainer().has(itemKey)) return d;
    }
    return null;
  }

  /** What piece this is, with its wood (the look bar), or null. */
  public String nameAt(Block block) {
    Piece piece = blockPiece(block);
    if (piece != null) return piece.name();
    ItemDisplay display = furnitureAt(block);
    if (display == null) return null;
    String tag = display.getPersistentDataContainer().get(itemKey, PersistentDataType.STRING);
    return tag == null ? null : shopName("piece:" + (tag.endsWith(":") ? tag.substring(0, tag.length() - 1) : tag));
  }

  /** The key of the block piece here, or null. */
  public String blockKeyAt(Block block) { Piece p = blockPiece(block); return p == null ? null : p.key(); }

  private Piece blockPiece(Block block) {
    return block.getType() == Material.NOTE_BLOCK ? byState.get(block.getBlockData().getAsString()) : null;
  }

  // ---------------------------------------------------------------------------------------------------- breaking

  /**
   * The break onHit asks about (so claims and spawn protection get their say): it's only a question, so onBreak must not
   * take the piece down too, or it would come down twice and drop twice (with a pot's contents).
   */
  private BlockBreakEvent asking;

  @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
  public void onBreak(BlockBreakEvent event) {
    if (event == asking) return;
    Block block = event.getBlock();
    Piece piece = blockPiece(block);
    if (piece != null) {
      event.setDropItems(false);
      if (event.getPlayer().getGameMode() != GameMode.CREATIVE) drop(block, item(piece, null, 1));
      if (plugin.kitchen() != null) plugin.kitchen().brokeBlock(block);
      return;
    }
    ItemDisplay display = furnitureAt(block);
    if (display != null) removeFurniture(block, display, event.getPlayer().getGameMode() != GameMode.CREATIVE);
    else if (block.getType() == Material.NOTE_BLOCK) forgetNote(block);
  }

  /** Barriers can't be mined, so furniture is taken down with a hit (if you could break a block there). */
  @EventHandler(priority = EventPriority.HIGH)
  public void onHit(PlayerInteractEvent event) {
    if (event.getAction() != Action.LEFT_CLICK_BLOCK || event.getClickedBlock() == null) return;
    Player player = event.getPlayer();
    if (player.getGameMode() == GameMode.CREATIVE) return; // creative breaks barriers outright: onBreak handles it
    Block block = event.getClickedBlock();
    ItemDisplay display = furnitureAt(block);
    if (display == null) return;
    event.setCancelled(true);
    takeDown(player, block, display);
  }

  /** A player taking a piece of furniture down with a hit (claims and spawn protection asked first). */
  void takeDown(Player player, Block block, ItemDisplay display) {
    BlockBreakEvent check = new BlockBreakEvent(block, player);
    check.setDropItems(false);
    asking = check;
    try { Bukkit.getPluginManager().callEvent(check); } finally { asking = null; }
    if (check.isCancelled() || !display.isValid()) return;
    removeFurniture(block, display, true);
  }

  /** Takes a piece of furniture away (a feast eaten up), dropping it if asked. */
  void remove(Block block, ItemDisplay display, boolean dropIt) { removeFurniture(block, display, dropIt); }

  private void removeFurniture(Block block, ItemDisplay display, boolean dropIt) {
    String tag = display.getPersistentDataContainer().get(itemKey, PersistentDataType.STRING);
    // a feast with some eaten gives nothing back
    if (dropIt && plugin.kitchen() != null && plugin.kitchen().eaten(display)) {
      dropIt = false;
      ItemStack bowl = plugin.kitchen().leftoverDrop(display);
      if (bowl != null) drop(block, bowl);
    }
    if (tag != null) plugin.hooks().removed(tag.split(":", 2)[0], block);
    if (Kitchen.isPot(tag) && plugin.kitchen() != null) plugin.kitchen().potRemoved(display, block);
    if (plugin.appliances() != null) plugin.appliances().removed(display, block);
    if (plugin.building() != null) plugin.building().removed(display, block);
    dropCarrier(display);
    shared.remove(display.getUniqueId());
    display.remove();
    block.setType(Material.AIR, false);
    block.getWorld().playSound(block.getLocation().toCenterLocation(), Sound.BLOCK_WOOD_BREAK, 1f, 1f);
    if (!dropIt || tag == null) return;
    String[] parts = tag.split(":", 2);
    Piece piece = pieces.get(parts[0]);
    if (piece != null) drop(block, item(piece, wood(parts.length > 1 ? parts[1] : ""), 1));
  }

  private static void drop(Block block, ItemStack item) {
    block.getWorld().dropItemNaturally(block.getLocation().toCenterLocation(), item);
  }

  @EventHandler(ignoreCancelled = true)
  public void onEntityExplode(EntityExplodeEvent event) { explode(event.blockList()); }

  @EventHandler(ignoreCancelled = true)
  public void onBlockExplode(BlockExplodeEvent event) { explode(event.blockList()); }

  /** Block pieces caught in an explosion drop as themselves, not as note blocks. */
  private void explode(List<Block> blocks) {
    blocks.removeIf(block -> {
      Piece piece = blockPiece(block);
      if (piece == null) return false;
      block.setType(Material.AIR, false);
      drop(block, item(piece, null, 1));
      return true;
    });
  }

  // ---------------------------------------------------------------------------------------------------- Bedrock's carriers

  /*
   * Geyser doesn't translate item displays at all, so Bedrock players never get them. Each piece of furniture also has a
   * carrier: a marker armor stand (no hitbox, no gravity) at the same spot, hidden from everyone by default and shown
   * only to Bedrock players, which the Bedrock add-on swaps for our furniture model. Java
   * players see the item display as before. The add-on finds a carrier's piece and wood in the shared map by its UUID.
   */

  /** The carrier standing with this display, if any. */
  private ArmorStand carrierAt(Location at) {
    for (Entity e : at.getWorld().getNearbyEntities(at, 0.2, 0.2, 0.2)) {
      if (e instanceof ArmorStand a && a.getPersistentDataContainer().has(carrierKey)) return a;
    }
    return null;
  }

  private int[] what(String tag) {
    if (tag == null) return null;
    String[] parts = tag.split(":", 2);
    Piece piece = pieces.get(parts[0]);
    return piece == null || piece.block() ? null : new int[] {piece.index(), woodIndex(parts.length > 1 ? parts[1] : "")};
  }

  /** Makes sure a piece of furniture has its carrier (furniture placed before carriers existed gets one now). */
  private void ensureCarrier(ItemDisplay display) {
    String tag = carrierTag(display);
    int[] what = what(tag);
    if (what == null) return;
    ArmorStand carrier = carrierAt(display.getLocation());
    if (carrier != null) { shared.put(carrier.getUniqueId(), what); return; }
    Location at = display.getLocation();
    carrier = display.getWorld().spawn(at, ArmorStand.class, a -> {
      a.setMarker(true);
      a.setGravity(false);
      a.setInvulnerable(true);
      a.setSilent(true);
      a.setBasePlate(false);
      a.setCanPickupItems(false);
      a.setPersistent(true);
      a.setVisibleByDefault(false);
      a.getPersistentDataContainer().set(carrierKey, PersistentDataType.STRING, tag);
      // before it's shown to anyone, so the add-on knows what it is
      shared.put(a.getUniqueId(), what);
    });
    showToBedrock(carrier);
  }

  private void dropCarrier(ItemDisplay display) {
    ArmorStand carrier = carrierAt(display.getLocation());
    if (carrier == null) return;
    shared.remove(carrier.getUniqueId());
    carrier.remove();
  }

  private void showToBedrock(ArmorStand carrier) {
    for (Player p : Bukkit.getOnlinePlayers()) if (plugin.menus().isBedrock(p)) p.showEntity(plugin, carrier);
  }

  private void carrierLoaded(ArmorStand carrier) {
    int[] what = what(carrier.getPersistentDataContainer().get(carrierKey, PersistentDataType.STRING));
    if (what == null) return;
    shared.put(carrier.getUniqueId(), what);
    showToBedrock(carrier);
  }

  @EventHandler
  public void onEntitiesLoad(EntitiesLoadEvent event) {
    for (Entity e : event.getEntities()) if (e instanceof ArmorStand a && a.getPersistentDataContainer().has(carrierKey)) carrierLoaded(a);
    for (Entity e : event.getEntities()) if (e instanceof ItemDisplay d && d.getPersistentDataContainer().has(itemKey)) { renew(d); ensureCarrier(d); }
  }

  @EventHandler
  public void onEntitiesUnload(EntitiesUnloadEvent event) {
    for (Entity e : event.getEntities()) shared.remove(e.getUniqueId());
  }

  /** A Bedrock player joining sees every carrier already loaded (each one loaded later is shown as it loads). */
  @EventHandler
  public void onJoin(org.bukkit.event.player.PlayerJoinEvent event) {
    Player player = event.getPlayer();
    Bukkit.getScheduler().runTaskLater(plugin, () -> {
      if (!player.isOnline() || !plugin.menus().isBedrock(player)) return;
      for (World world : Bukkit.getWorlds()) for (ArmorStand a : world.getEntitiesByClass(ArmorStand.class)) {
        if (a.getPersistentDataContainer().has(carrierKey)) player.showEntity(plugin, a);
      }
    }, 5L);
  }

  /** Furniture already loaded when the plugin starts. */
  void shareLoaded() {
    for (World world : Bukkit.getWorlds()) {
      for (ArmorStand a : world.getEntitiesByClass(ArmorStand.class)) if (a.getPersistentDataContainer().has(carrierKey)) carrierLoaded(a);
      for (ItemDisplay d : world.getEntitiesByClass(ItemDisplay.class)) if (d.getPersistentDataContainer().has(itemKey)) { renew(d); ensureCarrier(d); }
    }
  }

  // ---------------------------------------------------------------------------------------------------- keeping our items ours

  @EventHandler
  public void onCraft(PrepareItemCraftEvent event) {
    if (event.getRecipe() instanceof ShapelessRecipe r && r.getKey().getNamespace().equals(KowsDelight.NS)) return;
    for (ItemStack item : event.getInventory().getMatrix()) if (tag(item) != null) { event.getInventory().setResult(null); return; }
  }

  /** Cartography tables, looms, anvils and the rest would treat our items as paper. */
  @EventHandler
  public void onPrepare(PrepareResultEvent event) {
    for (ItemStack item : event.getInventory().getContents()) if (tag(item) != null) { event.setResult(null); return; }
  }

  /** Villagers buy paper. */
  @EventHandler(ignoreCancelled = true)
  public void onTrade(InventoryClickEvent event) {
    if (!(event.getInventory() instanceof MerchantInventory)) return;
    if (tag(event.getCurrentItem()) != null || tag(event.getCursor()) != null) event.setCancelled(true);
  }

  // ---------------------------------------------------------------------------------------------------- the item menu (ops)

  /**
   * `/kowsdelight items`: every item for ops to take, on both editions. Bedrock's creative menu can't make our
   * items (they're known by a tag it can't add), so they're left out of it and handed out here instead.
   */
  public void catalog(Player player) {
    List<Menus.Button> buttons = new ArrayList<>();
    buttons.add(new Menus.Button("Blocks and furniture", Material.CHEST, bedrockIcon("piece:carrot_crate"), p -> catalogPieces(p, 0)));
    Kitchen kitchen = plugin.kitchen();
    if (kitchen != null) buttons.add(new Menus.Button("Kitchen: seeds, crops and food", Material.WHEAT, "textures/items/kowsdelight/" + kitchen.ids().get(0), p -> catalogKitchen(p, 0)));
    plugin.menus().open(player, "Kow's Delight items", "Take any of its items.", buttons);
  }

  /** Chest menus hold 54: a long list goes over pages, the last button of each the way on. */
  private static final int PAGE = 45;

  private void paged(Player player, String title, List<Menus.Button> all, int page, java.util.function.BiConsumer<Player, Integer> again) {
    int pages = Math.max(1, (all.size() + PAGE - 1) / PAGE);
    page = Math.max(0, Math.min(page, pages - 1));
    List<Menus.Button> shown = new ArrayList<>(all.subList(page * PAGE, Math.min(all.size(), (page + 1) * PAGE)));
    int next = page + 1, prev = page - 1;
    if (prev >= 0) shown.add(new Menus.Button("Previous page", Material.ARROW, null, p -> again.accept(p, prev)));
    if (next < pages) shown.add(new Menus.Button("Next page", Material.ARROW, null, p -> again.accept(p, next)));
    shown.add(new Menus.Button("Back", Material.BARRIER, null, this::catalog));
    plugin.menus().open(player, title + (pages > 1 ? " (" + (page + 1) + "/" + pages + ")" : ""), "Pick one to take it.", shown);
  }

  private void catalogPieces(Player player, int page) {
    List<Menus.Button> buttons = new ArrayList<>();
    for (Piece piece : pieces.values()) {
      if (piece.look()) continue;
      if (piece.woods()) {
        for (Wood wood : woods) buttons.add(new Menus.Button(wood.name() + " " + piece.name(), wood.planks(), bedrockIcon("piece:" + piece.key() + ":" + wood.key()),
          p -> hand(p, item(piece, wood, 1))));
      } else {
        buttons.add(new Menus.Button(piece.name(), Material.PAPER, bedrockIcon("piece:" + piece.key()), p -> hand(p, item(piece, null, piece.block() ? 64 : 1))));
      }
    }
    paged(player, "Blocks and furniture", buttons, page, this::catalogPieces);
  }

  private void catalogKitchen(Player player, int page) {
    Kitchen kitchen = plugin.kitchen();
    if (kitchen == null) return;
    List<Menus.Button> buttons = new ArrayList<>();
    for (String id : kitchen.ids()) buttons.add(new Menus.Button(kitchen.name(id), Material.PAPER, "textures/items/kowsdelight/" + id, p -> hand(p, kitchen.item(id, kitchen.stack(id)))));
    paged(player, "Kitchen", buttons, page, this::catalogKitchen);
  }

  private static void hand(Player player, ItemStack item) {
    if (item == null) return;
    player.getInventory().addItem(item).values().forEach(left -> player.getWorld().dropItemNaturally(player.getLocation(), left));
    player.playSound(player.getLocation(), Sound.ENTITY_ITEM_PICKUP, 0.6f, 1.2f);
  }

  // ---------------------------------------------------------------------------------------------------- real note blocks

  /** A note block a player places starts as the game's plain one (harp, note 0, unpowered), never as a piece. */
  @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
  public void onPlaceNoteBlock(BlockPlaceEvent event) {
    Block block = event.getBlockPlaced();
    if (block.getType() != Material.NOTE_BLOCK || tag(event.getItemInHand()) != null) return;
    block.setBlockData(Material.NOTE_BLOCK.createBlockData(), false);
    forgetNote(block);
  }

  @EventHandler(ignoreCancelled = true)
  public void onNote(NotePlayEvent event) {
    Block block = event.getBlock();
    if (blockPiece(block) != null) { event.setCancelled(true); return; }
    event.setNote(new Note(noteOf(block)));
    event.setInstrument(instrumentFor(block));
  }

  /** Redstone: a real note block plays when its power comes on. */
  @EventHandler(ignoreCancelled = true)
  public void onPhysics(BlockPhysicsEvent event) {
    Block block = event.getBlock();
    if (block.getType() != Material.NOTE_BLOCK || blockPiece(block) != null) return;
    long key = keyOf(block);
    boolean on = block.isBlockIndirectlyPowered();
    if (on && powered.add(key)) play(block);
    else if (!on) powered.remove(key);
  }

  private void tune(Block block) {
    setNote(block, (noteOf(block) + 1) % 25);
    play(block);
  }

  private void play(Block block) {
    if (!block.getRelative(BlockFace.UP).getType().isAir()) return;
    int note = noteOf(block);
    Location at = block.getLocation().toCenterLocation();
    block.getWorld().playNote(at, instrumentFor(block), new Note(note));
    block.getWorld().spawnParticle(org.bukkit.Particle.NOTE, at.clone().add(0, 0.7, 0), 0, note / 24.0, 0, 0, 1);
  }

  private static long keyOf(Block block) {
    return ((long) block.getX() & 0x3FFFFFF) << 38 | ((long) block.getZ() & 0x3FFFFFF) << 12 | (block.getY() & 0xFFF);
  }

  private NamespacedKey noteKey(Block block) {
    return KowsDelight.key("n_" + (block.getX() & 15) + "_" + block.getY() + "_" + (block.getZ() & 15));
  }

  private int noteOf(Block block) {
    Integer n = block.getChunk().getPersistentDataContainer().get(noteKey(block), PersistentDataType.INTEGER);
    return n == null ? 0 : n;
  }

  private void setNote(Block block, int note) {
    Chunk chunk = block.getChunk();
    PersistentDataContainer pdc = chunk.getPersistentDataContainer();
    if (note == 0) pdc.remove(noteKey(block));
    else pdc.set(noteKey(block), PersistentDataType.INTEGER, note);
  }

  private void forgetNote(Block block) {
    block.getChunk().getPersistentDataContainer().remove(noteKey(block));
    powered.remove(keyOf(block));
  }

  /** The instrument the block underneath gives, as the game would choose it. */
  static Instrument instrumentFor(Block noteBlock) {
    Material below = noteBlock.getRelative(BlockFace.DOWN).getType();
    String name = below.name();
    if (below == Material.GOLD_BLOCK) return Instrument.BELL;
    if (below == Material.CLAY) return Instrument.FLUTE;
    if (below == Material.PACKED_ICE) return Instrument.CHIME;
    if (Tag.WOOL.isTagged(below)) return Instrument.GUITAR;
    if (below == Material.BONE_BLOCK) return Instrument.XYLOPHONE;
    if (below == Material.IRON_BLOCK) return Instrument.IRON_XYLOPHONE;
    if (below == Material.SOUL_SAND) return Instrument.COW_BELL;
    if (below == Material.PUMPKIN) return Instrument.DIDGERIDOO;
    if (below == Material.EMERALD_BLOCK) return Instrument.BIT;
    if (below == Material.HAY_BLOCK) return Instrument.BANJO;
    if (below == Material.GLOWSTONE) return Instrument.PLING;
    if (Tag.PLANKS.isTagged(below) || Tag.LOGS.isTagged(below) || name.endsWith("_STEM") || name.endsWith("_HYPHAE") || name.contains("WOOD")) return Instrument.BASS_GUITAR;
    if (Tag.SAND.isTagged(below) || below == Material.GRAVEL || name.endsWith("CONCRETE_POWDER")) return Instrument.SNARE_DRUM;
    if (name.contains("GLASS") || below == Material.SEA_LANTERN || below == Material.BEACON) return Instrument.STICKS;
    for (String stone : new String[] {"STONE", "NETHERRACK", "OBSIDIAN", "QUARTZ", "BRICK", "_ORE", "DEEPSLATE", "BASALT", "BLACKSTONE", "TERRACOTTA", "CONCRETE", "PRISMARINE", "CORAL_BLOCK", "NYLIUM", "BEDROCK", "TUFF", "CALCITE"}) {
      if (name.contains(stone)) return Instrument.BASS_DRUM;
    }
    return Instrument.PIANO;
  }

  // ---------------------------------------------------------------------------------------------------- giving (console and admins)

  /** /kowsdelight give <player> <piece> [wood] [count] */
  public boolean give(CommandSender sender, String[] args) {
    if (args.length < 3) { Text.err(sender, "Use /kowsdelight give <player> <piece> [wood] [count]. Pieces: " + String.join(", ", pieces.keySet())); return true; }
    Player player = Bukkit.getPlayerExact(args[1]);
    Piece piece = pieces.get(args[2].toLowerCase(Locale.ROOT));
    if (player == null || piece == null || piece.look()) { Text.err(sender, "No such player or piece."); return true; }
    Wood w = null;
    int amount = 1, next = 3;
    if (!piece.block() && args.length > 3 && wood(args[3].toLowerCase(Locale.ROOT)) != null) { w = wood(args[3].toLowerCase(Locale.ROOT)); next = 4; }
    if (args.length > next) try { amount = Math.max(1, Math.min(64, Integer.parseInt(args[next]))); } catch (NumberFormatException ignored) { }
    if (!piece.block() && w == null && !woods.isEmpty()) w = woods.get(0);
    player.getInventory().addItem(item(piece, w, amount)).values().forEach(left -> player.getWorld().dropItemNaturally(player.getLocation(), left));
    Text.ok(sender, "Gave " + amount + " " + (w == null ? piece.name() : w.name() + " " + piece.name()) + " to " + player.getName() + ".");
    return true;
  }

  List<String> pieceKeys() { List<String> keys = new ArrayList<>(); for (Piece p : pieces.values()) if (!p.look()) keys.add(p.key()); return keys; }
  List<String> woodKeys() { List<String> keys = new ArrayList<>(); for (Wood w : woods) keys.add(w.key()); return keys; }
}
