package gg.kow.delight;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.google.gson.JsonObject;
import io.papermc.paper.event.packet.UncheckedSignChangeEvent;
import io.papermc.paper.event.player.PrePlayerAttackEntityEvent;
import io.papermc.paper.math.Position;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.TextColor;
import org.bukkit.Bukkit;
import org.bukkit.Color;
import org.bukkit.DyeColor;
import org.bukkit.GameMode;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.Sound;
import org.bukkit.block.Block;
import org.bukkit.block.BlockFace;
import org.bukkit.block.BlockState;
import org.bukkit.block.data.BlockData;
import org.bukkit.block.sign.Side;
import org.bukkit.entity.Display;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Interaction;
import org.bukkit.entity.ItemDisplay;
import org.bukkit.entity.Player;
import org.bukkit.entity.TextDisplay;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.block.BlockBreakEvent;
import org.bukkit.event.block.BlockPlaceEvent;
import org.bukkit.event.entity.EntityDamageEvent;
import org.bukkit.event.player.PlayerInteractEntityEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.player.PlayerMoveEvent;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.inventory.ItemStack;
import org.bukkit.persistence.PersistentDataType;
import org.bukkit.util.Vector;

/**
 * Farmer's Delight's building blocks, beside Pieces, which places and takes them down:
 *
 * - Canvas rugs, half and full tatami mats and safety nets are string states (you walk over or through them). A full
 *   mat is two blocks, head and foot, which go together. A safety net breaks a fall: falling through it you bounce
 *   back up unhurt, a little less each time, unless you're sneaking, when you drop through.
 * - Rope fences join whatever's beside them (other rope fences, gates, the game's fences and walls, solid sides),
 *   shown by one of 16 looks. A rope fence gate opens into a string state you walk through, and shuts back into one.
 * - Canvas signs: right-click one to write on it (the game's own sign editor, on a sign shown only to you), a dye
 *   colours the words, a glow ink sac makes them glow (an ink sac takes it back) and honeycomb waxes them so nobody can
 *   change them. The words are a text display in front of the sign. Signs stand on a string state you walk through,
 *   so on Java they get an interaction box to be clicked and hit (Bedrock points at the block itself).
 */
final class Building implements Listener {
  private final KowsDelight plugin;
  private final Map<String, BlockData> states = new HashMap<>();
  private final Map<String, String> keyOf = new HashMap<>();
  private final NamespacedKey textKey, colourKey, glowKey, waxKey, partOf;
  /** Whose sign each player is writing on. */
  private final Map<UUID, Block> writing = new HashMap<>();
  /** The tick each player last opened a sign. */
  private final Map<UUID, Integer> opened = new HashMap<>();

  Building(KowsDelight plugin, JsonObject states) {
    this.plugin = plugin;
    for (var e : states.entrySet()) {
      BlockData data = Bukkit.createBlockData("minecraft:tripwire[" + e.getValue().getAsString() + "]");
      this.states.put(e.getKey(), data);
      keyOf.put(data.getAsString(), e.getKey());
    }
    textKey = KowsDelight.key("sign_text");
    colourKey = KowsDelight.key("sign_colour");
    glowKey = KowsDelight.key("sign_glow");
    waxKey = KowsDelight.key("sign_wax");
    partOf = KowsDelight.key("part_of");
  }

  private Pieces pieces() { return plugin.pieces(); }
  private Kitchen kitchen() { return plugin.kitchen(); }

  /** Which of its string states this block is (canvas_rug, full_tatami_mat_head_z...), or null. */
  private String stateAt(Block block) {
    return block.getType() == Material.TRIPWIRE ? keyOf.get(block.getBlockData().getAsString()) : null;
  }

  private void set(Block block, String key) { block.setBlockData(states.get(key).clone(), false); }

  private boolean refused(Player player, Block block) {
    String why = plugin.hooks().refusal(player, block.getLocation());
    if (why == null) return false;
    Text.err(player, why);
    return true;
  }

  // ---------------------------------------------------------------------------------------------------- rugs, mats, nets

  @EventHandler(priority = EventPriority.HIGH)
  public void onUse(PlayerInteractEvent event) {
    if (event.getAction() != Action.RIGHT_CLICK_BLOCK || event.getClickedBlock() == null || event.getHand() != EquipmentSlot.HAND) return;
    Player player = event.getPlayer();
    Block clicked = event.getClickedBlock();
    // an open gate shuts
    String at = stateAt(clicked);
    if (at != null && at.startsWith("rope_fence_gate_open")) {
      event.setCancelled(true);
      if (refused(player, clicked)) return;
      pieces().placeAt(clicked, "rope_fence_gate", at.endsWith("_x") ? 90f : 0f);
      clicked.getWorld().playSound(clicked.getLocation().toCenterLocation(), Sound.BLOCK_FENCE_GATE_CLOSE, 1f, 1f);
      player.swingHand(EquipmentSlot.HAND);
      return;
    }
    String id = kitchen() == null ? null : kitchen().tag(event.getItem());
    if (id == null || !(id.equals("canvas_rug") || id.equals("safety_net") || id.endsWith("tatami_mat"))) return;
    event.setCancelled(true);
    Block target = clicked.isReplaceable() && stateAt(clicked) == null ? clicked : clicked.getRelative(event.getBlockFace());
    if (!free(target)) return;
    // rugs and mats lie on something; a net can be strung anywhere
    if (!id.equals("safety_net") && !target.getRelative(BlockFace.DOWN).getType().isSolid()) { Text.err(player, "That lies on the ground."); return; }
    BlockFace facing = player.getFacing();
    boolean alongX = facing == BlockFace.EAST || facing == BlockFace.WEST;
    ItemStack held = event.getItem();
    if (id.equals("full_tatami_mat")) {
      // two blocks, the way you're looking; the head is the south or the west one (as Farmer's Delight draws it)
      Block other = target.getRelative(facing);
      if (!free(other) || !other.getRelative(BlockFace.DOWN).getType().isSolid()) { Text.err(player, "A full mat needs two blocks of floor."); return; }
      boolean targetIsHead = alongX ? target.getX() < other.getX() : target.getZ() > other.getZ();
      String axis = alongX ? "x" : "z";
      if (!place(player, target, clicked, held, "full_tatami_mat_" + (targetIsHead ? "head_" : "foot_") + axis)) return;
      if (refused(player, other)) { target.setType(Material.AIR, false); give(player, kitchen().item(id, 1)); return; }
      set(other, "full_tatami_mat_" + (targetIsHead ? "foot_" : "head_") + axis);
    } else {
      String key = id.equals("half_tatami_mat") ? "half_tatami_mat_" + (alongX ? "x" : "z") : id;
      if (!place(player, target, clicked, held, key)) return;
    }
    target.getWorld().playSound(target.getLocation().toCenterLocation(), Sound.BLOCK_WOOL_PLACE, 1f, 1f);
  }

  private static boolean free(Block block) { return block.getType().isAir() || block.getType() == Material.SHORT_GRASS; }

  /** Sets a string state down as a player would (claims get their say), using one of what's held. */
  private boolean place(Player player, Block target, Block against, ItemStack held, String key) {
    BlockState before = target.getState();
    set(target, key);
    BlockPlaceEvent check = new BlockPlaceEvent(target, before, against, held, player, true, EquipmentSlot.HAND);
    Bukkit.getPluginManager().callEvent(check);
    if (check.isCancelled() || !check.canBuild()) { before.update(true, false); return false; }
    if (player.getGameMode() != GameMode.CREATIVE) held.setAmount(held.getAmount() - 1);
    player.swingHand(EquipmentSlot.HAND);
    return true;
  }

  @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
  public void onBreak(BlockBreakEvent event) {
    Block block = event.getBlock();
    String key = stateAt(block);
    if (key == null || key.equals("passable")) return;
    event.setDropItems(false);
    boolean drop = event.getPlayer().getGameMode() != GameMode.CREATIVE;
    ItemStack it;
    if (key.startsWith("rope_fence_gate_open")) {
      it = pieces().shopItem("piece:rope_fence_gate", 1);
      Bukkit.getScheduler().runTask(plugin, () -> fencesAround(block));
    } else if (key.startsWith("full_tatami_mat")) {
      // the other half goes with it
      boolean head = key.contains("_head_");
      String axis = key.substring(key.length() - 1);
      Block other = axis.equals("x") ? block.getRelative(head ? BlockFace.EAST : BlockFace.WEST) : block.getRelative(head ? BlockFace.NORTH : BlockFace.SOUTH);
      String otherKey = stateAt(other);
      if (otherKey != null && otherKey.startsWith("full_tatami_mat")) other.setType(Material.AIR, false);
      it = kitchen().item("full_tatami_mat", 1);
    } else {
      it = kitchen().item(key.startsWith("half_tatami_mat") ? "half_tatami_mat" : key, 1);
    }
    if (drop && it != null) block.getWorld().dropItemNaturally(block.getLocation().add(0.5, 0.2, 0.5), it);
  }

  /** A safety net: falling through one, you bounce back up a little less high, unhurt, unless you're sneaking. */
  @EventHandler(ignoreCancelled = true)
  public void onFall(PlayerMoveEvent event) {
    Player player = event.getPlayer();
    double from = event.getFrom().getY(), to = event.getTo().getY();
    if (to >= from || player.isSneaking() || player.isFlying() || player.isGliding()) return;
    int x = event.getTo().getBlockX(), z = event.getTo().getBlockZ();
    for (int y = (int) Math.floor(to); y <= (int) Math.floor(from); y++) {
      Block block = player.getWorld().getBlockAt(x, y, z);
      if (!"safety_net".equals(stateAt(block))) continue;
      double plane = y + 0.5;
      if (from < plane || to > plane) continue;
      bounce(player, from - to);
      return;
    }
  }

  /** Landing right on a net (it hangs a block up, the ground just under it): no harm, and a bounce. */
  @EventHandler(ignoreCancelled = true)
  public void onLand(EntityDamageEvent event) {
    if (event.getCause() != EntityDamageEvent.DamageCause.FALL || !(event.getEntity() instanceof Player player) || player.isSneaking()) return;
    Block feet = player.getLocation().getBlock();
    if (!"safety_net".equals(stateAt(feet)) && !"safety_net".equals(stateAt(feet.getRelative(BlockFace.UP)))) return;
    event.setCancelled(true);
    bounce(player, Math.min(3.9, Math.sqrt(2 * 0.08 * player.getFallDistance())));
  }

  private void bounce(Player player, double speed) {
    player.setFallDistance(0);
    Vector v = player.getVelocity();
    player.setVelocity(new Vector(v.getX(), speed * 0.6, v.getZ()));
    player.getWorld().playSound(player.getLocation(), Sound.BLOCK_WOOL_STEP, 1f, 1.2f);
  }

  // ---------------------------------------------------------------------------------------------------- pieces placed and used

  /** A piece just set down (player null for the spawn town's builder). */
  void placed(Player player, Pieces.Piece piece, ItemDisplay display, Block block) {
    if (piece.passable()) box(display, block);
    if (piece.fence() || piece.gate()) fencesAround(block);
    // a sign just hung is written on straight away, like the game's own
    if (player != null && piece.sign() != null) write(player, display, block);
  }

  /** A piece taken away: its words and box go too, and fences beside it let go. */
  void removed(ItemDisplay display, Block block) {
    for (Entity e : block.getWorld().getNearbyEntities(block.getLocation().add(0.5, 0.5, 0.5), 0.9, 0.9, 0.9)) {
      String of = e.getPersistentDataContainer().get(partOf, PersistentDataType.STRING);
      if (of != null && of.equals(display.getUniqueId().toString())) e.remove();
    }
    Bukkit.getScheduler().runTask(plugin, () -> fencesAround(block));
  }

  /** Right-clicking a placed piece; true if it was ours to answer. */
  boolean use(Player player, Pieces.Piece piece, ItemDisplay display, Block block, ItemStack held) {
    if (piece.gate()) {
      if (refused(player, block)) return true;
      // the gate opens: a string state you walk through, across the way it stood
      int yaw = Math.floorMod(Math.round(display.getLocation().getYaw()), 180);
      pieces().remove(block, display, false);
      set(block, yaw == 90 ? "rope_fence_gate_open_x" : "rope_fence_gate_open_z");
      block.getWorld().playSound(block.getLocation().toCenterLocation(), Sound.BLOCK_FENCE_GATE_OPEN, 1f, 1f);
      player.swingHand(EquipmentSlot.HAND);
      fencesAround(block);
      return true;
    }
    if (piece.sign() != null) { useSign(player, display, block, held); return true; }
    return piece.fence();
  }

  // ---------------------------------------------------------------------------------------------------- rope fences

  /** Each side's bit in the fence's looks, as its model has them: the model is turned half round where it stands. */
  private static final BlockFace[] SIDES = {BlockFace.NORTH, BlockFace.EAST, BlockFace.SOUTH, BlockFace.WEST};
  private static final int[] MODEL_BIT = {4, 8, 1, 2};

  private void fencesAround(Block block) {
    fence(block);
    for (BlockFace f : SIDES) fence(block.getRelative(f));
  }

  private void fence(Block block) {
    ItemDisplay display = pieces().furnitureAt(block);
    if (display == null) return;
    Pieces.Piece piece = pieces().piece(pieces().pieceOf(display));
    if (piece == null || !piece.fence()) return;
    int mask = 0;
    for (int i = 0; i < 4; i++) if (joins(block.getRelative(SIDES[i]), SIDES[i])) mask |= MODEL_BIT[i];
    String look = mask == 0 ? null : "rope_fence_" + mask;
    String now = pieces().lookOf(display);
    if (look == null ? now.equals("rope_fence") : look.equals(now)) return;
    pieces().setLook(display, look);
  }

  /** Whether a fence joins the block on this side of it. */
  private boolean joins(Block next, BlockFace side) {
    String state = stateAt(next);
    if (state != null) return state.startsWith("rope_fence_gate_open");
    ItemDisplay display = pieces().furnitureAt(next);
    if (display != null) {
      Pieces.Piece piece = pieces().piece(pieces().pieceOf(display));
      return piece != null && (piece.fence() || piece.gate());
    }
    String name = next.getType().name();
    if (name.endsWith("_FENCE") || name.endsWith("_FENCE_GATE") || name.endsWith("_WALL")) return true;
    return next.getType() != Material.BARRIER && next.getBlockData().isFaceSturdy(side.getOppositeFace(), org.bukkit.block.BlockSupport.FULL);
  }

  /** Blocks set down or broken beside a fence change what it joins. */
  @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
  public void onAnyPlace(BlockPlaceEvent event) { Block b = event.getBlockPlaced(); Bukkit.getScheduler().runTask(plugin, () -> { for (BlockFace f : SIDES) fence(b.getRelative(f)); }); }

  @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
  public void onAnyBreak(BlockBreakEvent event) { Block b = event.getBlock(); Bukkit.getScheduler().runTask(plugin, () -> { for (BlockFace f : SIDES) fence(b.getRelative(f)); }); }

  // ---------------------------------------------------------------------------------------------------- clicking walk-through pieces (Java)

  /** An interaction box over a walk-through piece, so Java players can click and hit it. */
  private void box(ItemDisplay display, Block block) {
    block.getWorld().spawn(block.getLocation().add(0.5, 0, 0.5), Interaction.class, i -> {
      i.setInteractionWidth(1f);
      i.setInteractionHeight(1f);
      i.setResponsive(true);
      i.setPersistent(true);
      i.getPersistentDataContainer().set(partOf, PersistentDataType.STRING, display.getUniqueId().toString());
    });
  }

  private ItemDisplay ownerOf(Entity box) {
    String of = box.getPersistentDataContainer().get(partOf, PersistentDataType.STRING);
    if (of == null) return null;
    return Bukkit.getEntity(UUID.fromString(of)) instanceof ItemDisplay d ? d : null;
  }

  @EventHandler(ignoreCancelled = true)
  public void onBoxUse(PlayerInteractEntityEvent event) {
    if (!(event.getRightClicked() instanceof Interaction box) || event.getHand() != EquipmentSlot.HAND) return;
    ItemDisplay display = ownerOf(box);
    if (display == null) return;
    event.setCancelled(true);
    Pieces.Piece piece = pieces().piece(pieces().pieceOf(display));
    Player player = event.getPlayer();
    if (piece != null) use(player, piece, display, display.getLocation().getBlock(), player.getInventory().getItemInMainHand());
  }

  @EventHandler(ignoreCancelled = true)
  public void onBoxHit(PrePlayerAttackEntityEvent event) {
    if (!(event.getAttacked() instanceof Interaction box)) return;
    ItemDisplay display = ownerOf(box);
    if (display == null) return;
    event.setCancelled(true);
    pieces().takeDown(event.getPlayer(), display.getLocation().getBlock(), display);
  }

  // ---------------------------------------------------------------------------------------------------- canvas signs

  private void useSign(Player player, ItemDisplay display, Block block, ItemStack held) {
    if (refused(player, block)) return;
    var pdc = display.getPersistentDataContainer();
    boolean waxed = pdc.has(waxKey);
    Material m = held == null ? Material.AIR : held.getType();
    DyeColor dye = m.name().endsWith("_DYE") ? DyeColor.valueOf(m.name().substring(0, m.name().length() - 4)) : null;
    if (waxed) { player.playSound(block.getLocation(), Sound.BLOCK_SIGN_WAXED_INTERACT_FAIL, 1f, 1f); return; }
    if (dye != null || m == Material.GLOW_INK_SAC || m == Material.INK_SAC || m == Material.HONEYCOMB) {
      if (dye != null) { pdc.set(colourKey, PersistentDataType.STRING, dye.name()); player.playSound(block.getLocation(), Sound.ITEM_DYE_USE, 1f, 1f); }
      else if (m == Material.GLOW_INK_SAC) { pdc.set(glowKey, PersistentDataType.BYTE, (byte) 1); player.playSound(block.getLocation(), Sound.ITEM_GLOW_INK_SAC_USE, 1f, 1f); }
      else if (m == Material.INK_SAC) { pdc.remove(glowKey); player.playSound(block.getLocation(), Sound.ITEM_INK_SAC_USE, 1f, 1f); }
      else { pdc.set(waxKey, PersistentDataType.BYTE, (byte) 1); player.playSound(block.getLocation(), Sound.ITEM_HONEYCOMB_WAX_ON, 1f, 1f); }
      if (player.getGameMode() != GameMode.CREATIVE) held.setAmount(held.getAmount() - 1);
      player.swingHand(EquipmentSlot.HAND);
      words(display);
      return;
    }
    write(player, display, block);
  }

  /**
   * Opens a sign for writing, with what it says already. Bedrock players get a form: Geyser would open the editor on a
   * block their game hasn't made a sign yet, and nothing would show. Java players get the game's sign editor, on a sign
   * only they see. It waits a moment: after every click on a block the server sends that block as it really is, which
   * would take the pretend sign away again before the editor opened.
   */
  private void write(Player player, ItemDisplay display, Block block) {
    // (a tap can arrive as one on the block and one on its box)
    int now = Bukkit.getCurrentTick();
    Integer last = opened.put(player.getUniqueId(), now);
    if (last != null && now - last < 5) return;
    if (plugin.menus().isBedrock(player)) { plugin.menus().lines(player, "Canvas Sign", linesOf(display), lines -> written(player, block, lines)); return; }
    Bukkit.getScheduler().runTaskLater(plugin, () -> {
      if (player.isOnline() && display.isValid()) showSign(player, display, block);
    }, 2L);
  }

  private void showSign(Player player, ItemDisplay display, Block block) {
    BlockData fake = Material.OAK_SIGN.createBlockData();
    org.bukkit.block.Sign sign = (org.bukkit.block.Sign) fake.createBlockState();
    String[] lines = linesOf(display);
    for (int i = 0; i < 4; i++) sign.getSide(Side.FRONT).line(i, Component.text(lines[i]));
    Location at = block.getLocation();
    player.sendBlockChange(at, fake);
    player.sendBlockUpdate(at, sign);
    writing.put(player.getUniqueId(), block);
    Bukkit.getScheduler().runTaskLater(plugin, () -> { if (player.isOnline()) player.openVirtualSign(Position.block(at), Side.FRONT); }, 2L);
  }

  @EventHandler
  public void onWritten(UncheckedSignChangeEvent event) {
    Player player = event.getPlayer();
    Block block = writing.remove(player.getUniqueId());
    if (block == null) return;
    var pos = event.getEditedBlockPosition();
    if (pos.blockX() != block.getX() || pos.blockY() != block.getY() || pos.blockZ() != block.getZ()) return;
    event.setCancelled(true);
    Bukkit.getScheduler().runTask(plugin, () -> {
      player.sendBlockChange(block.getLocation(), block.getBlockData());
      written(player, block, event.lines().stream().map(Building::plain).toList());
    });
  }

  /** Puts what a player wrote on the sign, if it's still there and still theirs to write on. */
  private void written(Player player, Block block, List<String> lines) {
    ItemDisplay display = pieces().furnitureAt(block);
    if (display == null || refused(player, block) || display.getPersistentDataContainer().has(waxKey)) return;
    Pieces.Piece piece = pieces().piece(pieces().pieceOf(display));
    if (piece == null || piece.sign() == null) return;
    StringBuilder text = new StringBuilder();
    for (int i = 0; i < 4; i++) {
      String line = i < lines.size() && lines.get(i) != null ? lines.get(i).replace("\n", " ") : "";
      if (line.length() > 40) line = line.substring(0, 40);
      text.append(i > 0 ? "\n" : "").append(line);
    }
    display.getPersistentDataContainer().set(textKey, PersistentDataType.STRING, text.toString());
    words(display);
  }

  private String[] linesOf(ItemDisplay display) {
    String text = display.getPersistentDataContainer().get(textKey, PersistentDataType.STRING);
    String[] out = {"", "", "", ""};
    if (text == null) return out;
    String[] parts = text.split("\n", -1);
    for (int i = 0; i < 4 && i < parts.length; i++) out[i] = parts[i];
    return out;
  }

  /**
   * The words in front of a sign: a text display on its face, turned with it. Where the face is, in 16ths of the block
   * as the sign's model has it (front to the north): a standing sign's board is high, a wall sign's low against the
   * wall, a hanging sign's under its chains.
   */
  private void words(ItemDisplay display) {
    Block block = display.getLocation().getBlock();
    for (Entity e : block.getWorld().getNearbyEntities(block.getLocation().add(0.5, 0.5, 0.5), 0.9, 0.9, 0.9)) {
      String of = e.getPersistentDataContainer().get(partOf, PersistentDataType.STRING);
      if (e instanceof TextDisplay && of != null && of.equals(display.getUniqueId().toString())) e.remove();
    }
    String[] lines = linesOf(display);
    if (String.join("", lines).isBlank()) return;
    Pieces.Piece piece = pieces().piece(pieces().pieceOf(display));
    if (piece == null) return;
    boolean onWall = pieces().lookOf(display).endsWith("_wall"), hanging = "hanging".equals(piece.sign());
    double y = hanging ? 5 : onWall ? 8.33 : 13.33, z = hanging ? 7 : onWall ? 14.33 : 7.33;
    float scale = hanging ? 0.22f : 0.27f;
    float yaw = display.getLocation().getYaw();
    double rad = Math.toRadians(yaw);
    // the way the sign's front faces, and how far in front of the middle of the block its face is
    double nx = -Math.sin(rad), nz = Math.cos(rad), out = -((z - 0.15) - 8) / 16.0;
    double height = 4 * 0.25 * scale;
    Location at = block.getLocation().add(0.5 + nx * out, y / 16.0 - height / 2, 0.5 + nz * out);
    at.setYaw(yaw);
    at.setPitch(0);
    var pdc = display.getPersistentDataContainer();
    String colourName = pdc.get(colourKey, PersistentDataType.STRING);
    Color colour = colourName == null ? Color.BLACK : DyeColor.valueOf(colourName).getColor();
    boolean glow = pdc.has(glowKey);
    block.getWorld().spawn(at, TextDisplay.class, t -> {
      t.text(Component.text(String.join("\n", lines)).color(TextColor.color(colour.asRGB())));
      t.setBillboard(Display.Billboard.FIXED);
      t.setBackgroundColor(Color.fromARGB(0, 0, 0, 0));
      t.setLineWidth(hanging ? 60 : 90);
      t.setShadowed(glow);
      if (glow) t.setBrightness(new Display.Brightness(15, 15));
      t.setTransformation(new org.bukkit.util.Transformation(new org.joml.Vector3f(), new org.joml.Quaternionf(), new org.joml.Vector3f(scale, scale, scale), new org.joml.Quaternionf()));
      t.setPersistent(true);
      t.getPersistentDataContainer().set(partOf, PersistentDataType.STRING, display.getUniqueId().toString());
    });
  }

  /** A line's words without their formatting. */
  private static String plain(Component c) {
    StringBuilder out = new StringBuilder();
    if (c instanceof net.kyori.adventure.text.TextComponent t) out.append(t.content());
    for (Component child : c.children()) out.append(plain(child));
    return out.toString();
  }

  private static void give(Player player, ItemStack item) {
    if (item != null) player.getInventory().addItem(item).values().forEach(left -> player.getWorld().dropItemNaturally(player.getLocation(), left));
  }
}
