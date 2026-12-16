package gg.kow.delight;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import io.papermc.paper.datacomponent.DataComponentTypes;
import io.papermc.paper.datacomponent.item.Consumable;
import io.papermc.paper.datacomponent.item.FoodProperties;
import io.papermc.paper.datacomponent.item.UseRemainder;
import io.papermc.paper.datacomponent.item.consumable.ItemUseAnimation;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextDecoration;
import org.bukkit.Bukkit;
import org.bukkit.Chunk;
import org.bukkit.GameMode;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.Particle;
import org.bukkit.Sound;
import org.bukkit.World;
import org.bukkit.block.Block;
import org.bukkit.block.BlockFace;
import org.bukkit.block.BlockState;
import org.bukkit.block.data.BlockData;
import org.bukkit.block.data.Lightable;
import org.bukkit.block.data.type.Farmland;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Entity;
import org.bukkit.entity.HumanEntity;
import org.bukkit.entity.ItemDisplay;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.block.BlockBreakEvent;
import org.bukkit.event.block.BlockExplodeEvent;
import org.bukkit.event.block.BlockFadeEvent;
import org.bukkit.event.block.BlockFromToEvent;
import org.bukkit.event.block.BlockGrowEvent;
import org.bukkit.event.block.BlockPistonExtendEvent;
import org.bukkit.event.block.BlockPistonRetractEvent;
import org.bukkit.event.block.BlockPlaceEvent;
import org.bukkit.event.entity.EntityChangeBlockEvent;
import org.bukkit.event.entity.EntityExplodeEvent;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.event.inventory.InventoryCloseEvent;
import org.bukkit.event.inventory.InventoryDragEvent;
import org.bukkit.event.inventory.PrepareItemCraftEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.player.PlayerItemConsumeEvent;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.world.ChunkLoadEvent;
import org.bukkit.event.world.ChunkUnloadEvent;
import org.bukkit.event.world.EntitiesLoadEvent;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.InventoryHolder;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.MerchantInventory;
import org.bukkit.inventory.meta.ItemMeta;
import org.bukkit.persistence.PersistentDataContainer;
import org.bukkit.persistence.PersistentDataType;

/**
 * The kitchen, after Farmer's Delight, the same on Java and Bedrock:
 *
 * - Crops are string (tripwire) states, one per crop and stage, drawn as crops by our pack and, for Bedrock, by Geyser's
 *   block mappings. Paper's block-updates.disable-tripwire-updates keeps the game from changing them. Seeds go on
 *   farmland; each chunk remembers where its crops are, and every 20 seconds each one may grow a stage, like the game's
 *   own crops (light 9 or more, faster on wet farmland). Bone meal grows them a stage. Broken ripe, a crop gives its
 *   produce and seeds back; broken early, its seed.
 * - Foods are items with the game's own food components (Bedrock gets the same through Geyser's item mappings). The big
 *   meals give Nourishment: hunger doesn't drain while it lasts, unless you're healing from saturation (the mod's rule).
 * - The Cooking Pot is furniture: put it over heat (a lit campfire, fire, lava or magma) and right-click it for its
 *   menu: six ingredients, a bowl slot and the meal. It keeps cooking with the menu shut, and keeps what's in it.
 */
public final class Kitchen implements Listener {
  /**
   * A crop. `rope` ones (tomatoes) climb rope: their top half only grows into rope above them, up to {@link #VINE_HEIGHT}
   * blocks in all, and turns back into rope when the plant goes. `topHarvest` ones (rice) are harvested by breaking
   * their ripe top half, which grows again.
   */
  record Crop(String key, String name, double grow, String seed, String produce, int seedsMin, int seedsMax, List<String> stages, int pickMin, int pickMax, List<String> tops, boolean water,
              boolean rope, boolean topHarvest) {
    /** Tall crops (corn, the climbers) have a top half above them from stage 2: tops are its looks at stages 2 and 3. */
    boolean tall() { return !tops.isEmpty(); }
    /** Bushes are picked and stay planted. */
    boolean bush() { return pickMax > 0; }
  }
  record Stage(Crop crop, int stage) { boolean ripe() { return stage == crop.stages().size() - 1; } }
  /**
   * A food. `chances` goes with `effects`, one each (Farmer's Delight's nether salad makes you dizzy 3 times in 10);
   * `always` can be eaten when full; `eat` is how many seconds eating it takes.
   */
  record Food(int nutrition, float saturation, int nourish, Material remainder, boolean drink, List<org.bukkit.potion.PotionEffect> effects,
              List<Float> chances, boolean always, float eat) {}
  record Item(String id, String name, int stack, Food food, int durability, double damage) {
    boolean knife() { return durability > 0; }
  }
  /**
   * The cutting board (Farmer's Delight's cutting recipes): one of input, cut with a tool (knife, axe, pickaxe, shovel,
   * hoe or shears), into its results, some only by chance. Items are ours, `minecraft:<item>` or `piece:<key>`.
   */
  record Cut(String input, String tool, List<Out> results) {}
  record Out(String id, int count, double chance) {}
  record Recipe(String result, List<String> ingredients, Material container, int seconds, int makes) {
    boolean bowl() { return container != null; }
  }
  private record ChunkId(UUID world, long key) {}

  // the pot's menu: six ingredients, the bowl, the status, the meal; everything else is a pane
  private static final int[] INGREDIENTS = {10, 11, 12, 19, 20, 21};
  private static final int BOWL = 24, STATUS = 14, MEAL = 16, BOOK = 26;
  private static final long GROW_EVERY = 400L; // ticks (20 seconds)

  private final KowsDelight plugin;
  private final NamespacedKey wildKey;
  private final NamespacedKey itemKey, cropsKey, potKey, progressKey, nourishedKey;
  private final Map<String, Crop> crops = new LinkedHashMap<>();
  private final Map<String, Stage> byState = new HashMap<>();
  /** Rope's string state (Farmer's Delight's rope, which tomatoes climb), as block data; null without it in the pack. */
  private String ropeState;
  /** How tall a vine on rope grows, the plant included (Farmer's Delight's). */
  static final int VINE_HEIGHT = 3;

  /** A vine climbing rope (a rope crop's top half). */
  boolean isVine(Block block) {
    if (block.getType() != Material.TRIPWIRE) return false;
    Crop crop = byTop.get(block.getBlockData().getAsString());
    return crop != null && crop.rope();
  }

  /** The plants from pieces.json (rope, wild crops, colonies, knife drops), for Plants; null before that pack. */
  JsonObject plantsData() { return plantsData; }
  private JsonObject plantsData;

  boolean isRope(Block block) { return ropeState != null && block.getType() == Material.TRIPWIRE && block.getBlockData().getAsString().equals(ropeState); }

  /** A tall crop's top half's states, to its crop. */
  private final Map<String, Crop> byTop = new HashMap<>();
  private final Map<String, Item> items = new LinkedHashMap<>();
  private final List<Recipe> recipes = new ArrayList<>();
  private final List<Cut> cuts = new ArrayList<>();
  /** Old item names and the Farmer's Delight names they became. */
  private final Map<String, String> aliases = new HashMap<>();
  /**
   * A feast (or pie): servings, what each is (`inTurn` when they differ, from the last one left), whether it takes a
   * bowl, its looks as it's eaten (`looks`, by servings gone), the `leftovers` look once it's empty (the bare tray,
   * cleared by right-clicking it), and whether it's a pie (eaten a bite at a time, or sliced with a knife).
   */
  record Feast(String piece, int servings, String serving, List<String> inTurn, boolean bowl, List<String> looks, String leftovers, boolean pie) {}
  private final Map<String, Feast> feasts = new HashMap<>();
  private NamespacedKey servingsKey;
  /** The crafting-table and cooking recipes, for the recipe book: what they make and what goes in. */
  private record Made(String how, String result, int makes, String takes) {}
  private final List<Made> made = new ArrayList<>();
  /** Our crafting recipes' keys, unlocked in every Java player's recipe book. */
  private final List<NamespacedKey> recipeKeys = new ArrayList<>();
  /** What an ingredient with several choices (`a|b|c`, from one of Farmer's Delight's tags) is called. */
  private final Map<String, String> labels = new HashMap<>();
  private final Map<ChunkId, Set<Long>> planted = new HashMap<>();
  /** Organic Compost blocks on their way to Rich Soil, and farmland tilled from Rich Soil. */
  private final Spots composting, richLand;
  private final Map<UUID, Pot> pots = new HashMap<>();
  private final Map<UUID, Long> nourished = new HashMap<>();

  Kitchen(KowsDelight plugin) {
    this.plugin = plugin;
    this.itemKey = KowsDelight.key("kitchen");
    this.cropsKey = KowsDelight.key("crops");
    this.wildKey = KowsDelight.key("wild");
    this.potKey = KowsDelight.key("pot");
    this.progressKey = KowsDelight.key("pot_progress");
    this.nourishedKey = KowsDelight.key("nourished");
    this.composting = new Spots(KowsDelight.key("compost"));
    this.richLand = new Spots(KowsDelight.key("rich_farmland"));
    load();
    for (World world : Bukkit.getWorlds()) for (Chunk chunk : world.getLoadedChunks()) { remember(chunk); composting.remember(chunk); richLand.remember(chunk); }
    Bukkit.getScheduler().runTaskTimer(plugin, this::rot, COMPOST_EVERY, COMPOST_EVERY);
    Bukkit.getScheduler().runTaskTimer(plugin, this::grow, GROW_EVERY, GROW_EVERY);
    Bukkit.getScheduler().runTaskTimer(plugin, this::cook, 20L, 20L);
    Bukkit.getScheduler().runTaskTimer(plugin, this::nourish, 2L, 2L);
    for (Player p : Bukkit.getOnlinePlayers()) loadNourished(p);
  }

  boolean any() { return !items.isEmpty(); }

  // ---------------------------------------------------------------------------------------------------- loading

  private void load() {
    File file = new File(plugin.getDataFolder(), "pieces.json");
    if (!file.exists()) return;
    try {
      JsonObject root = JsonParser.parseString(Files.readString(file.toPath(), StandardCharsets.UTF_8)).getAsJsonObject();
      if (!root.has("kitchen")) return;
      JsonObject k = root.getAsJsonObject("kitchen");
      if (k.has("aliases")) for (var a : k.getAsJsonObject("aliases").entrySet()) aliases.put(a.getKey(), a.getValue().getAsString());
      if (k.has("plants")) plantsData = k.getAsJsonObject("plants");
      if (k.has("plants") && k.getAsJsonObject("plants").has("rope")) ropeState = string(k.getAsJsonObject("plants").get("rope").getAsString()).getAsString();
      if (k.has("labels")) for (var a : k.getAsJsonObject("labels").entrySet()) labels.put(a.getKey(), a.getValue().getAsString());
      for (JsonElement e : k.getAsJsonArray("items")) {
        JsonObject i = e.getAsJsonObject();
        Food food = null;
        if (i.has("food") && i.get("food").isJsonObject()) {
          JsonObject f = i.getAsJsonObject("food");
          Material rest = f.has("remainder") && !f.get("remainder").isJsonNull() ? Material.matchMaterial(f.get("remainder").getAsString()) : null;
          List<org.bukkit.potion.PotionEffect> effects = new ArrayList<>();
          List<Float> chances = new ArrayList<>();
          if (f.has("effects")) for (JsonElement fx : f.getAsJsonArray("effects")) {
            var a = fx.getAsJsonArray();
            var type = org.bukkit.Registry.EFFECT.get(NamespacedKey.minecraft(a.get(0).getAsString()));
            if (type == null) continue;
            effects.add(new org.bukkit.potion.PotionEffect(type, a.get(1).getAsInt() * 20, a.get(2).getAsInt()));
            chances.add(a.size() > 3 && !a.get(3).isJsonNull() ? a.get(3).getAsFloat() : 1f);
          }
          food = new Food(f.get("nutrition").getAsInt(), f.get("saturation").getAsFloat(), f.get("nourish").getAsInt(), rest, f.get("drink").getAsBoolean(), effects,
            chances, f.has("always") && f.get("always").getAsBoolean(), f.has("eat") ? f.get("eat").getAsFloat() : 1.6f);
        }
        JsonObject tool = i.has("tool") && i.get("tool").isJsonObject() ? i.getAsJsonObject("tool") : null;
        items.put(i.get("id").getAsString(), new Item(i.get("id").getAsString(), i.get("name").getAsString(), i.get("stack").getAsInt(), food,
          tool == null ? 0 : tool.get("durability").getAsInt(), tool == null ? 0 : tool.get("damage").getAsDouble()));
      }
      for (JsonElement e : k.getAsJsonArray("crops")) {
        JsonObject c = e.getAsJsonObject();
        List<String> stages = new ArrayList<>();
        for (JsonElement s : c.getAsJsonArray("stages")) stages.add(s.getAsString());
        var back = c.getAsJsonArray("seedsBack");
        Crop crop = new Crop(c.get("key").getAsString(), c.get("name").getAsString(), c.get("grow").getAsDouble(),
          c.get("seed").getAsString(), c.get("produce").getAsString(), back.get(0).getAsInt(), back.get(1).getAsInt(), stages,
          pickOf(c, 0), pickOf(c, 1), tops(c), c.has("water") && c.get("water").getAsBoolean(),
          c.has("rope") && c.get("rope").getAsBoolean(), c.has("topHarvest") && c.get("topHarvest").getAsBoolean());
        crops.put(crop.key(), crop);
        for (int n = 0; n < stages.size(); n++) byState.put(string(stages.get(n)).getAsString(), new Stage(crop, n));
        for (String t : crop.tops()) byTop.put(string(t).getAsString(), crop);
      }
      for (JsonElement e : k.getAsJsonArray("recipes")) {
        JsonObject r = e.getAsJsonObject();
        List<String> ingredients = new ArrayList<>();
        for (JsonElement s : r.getAsJsonArray("ingredients")) ingredients.add(s.getAsString());
        Material container = r.has("container") && !r.get("container").isJsonNull() ? Material.matchMaterial(r.get("container").getAsString()) : null;
        recipes.add(new Recipe(r.get("result").getAsString(), ingredients, container, r.get("seconds").getAsInt(),
          r.has("makes") ? r.get("makes").getAsInt() : 1));
      }
      int crafts = 0;
      if (k.has("crafts")) for (JsonElement e : k.getAsJsonArray("crafts")) if (addCraft(e.getAsJsonObject())) crafts++;
      if (k.has("smithing")) for (JsonElement e : k.getAsJsonArray("smithing")) {
        JsonObject c = e.getAsJsonObject();
        String result = c.get("result").getAsString(), base = c.get("base").getAsString();
        ItemStack out = stack(result, 1);
        if (out == null) continue;
        NamespacedKey key = KowsDelight.key("kitchen_" + result.replace(':', '_'));
        Bukkit.removeRecipe(key);
        var template = c.has("template") && !c.get("template").isJsonNull() ? choice(c.get("template").getAsString())
          : new org.bukkit.inventory.RecipeChoice.MaterialChoice(Material.NETHERITE_UPGRADE_SMITHING_TEMPLATE);
        var recipe = new org.bukkit.inventory.SmithingTransformRecipe(key, out, template, choice(base), choice(c.get("addition").getAsString()), false);
        Bukkit.addRecipe(recipe);
        crafts++;
      }
      int cooked = 0;
      if (k.has("cooking")) for (JsonElement e : k.getAsJsonArray("cooking")) {
        JsonObject c = e.getAsJsonObject();
        String input = c.get("input").getAsString(), result = c.get("result").getAsString();
        ItemStack out = stack(result, 1);
        if (out == null) continue;
        List<String> hows = new ArrayList<>();
        for (JsonElement h : c.getAsJsonArray("how")) hows.add(h.getAsString());
        made.add(new Made("Cooking", result, 1, ingredientName(input) + " " + cookedIn(hows)));
        for (String how : hows) {
          NamespacedKey key = KowsDelight.key("kitchen_cook_" + cooked + "_" + how);
          Bukkit.removeRecipe(key);
          org.bukkit.inventory.RecipeChoice in = choice(input);
          Bukkit.addRecipe(switch (how) {
            case "smoker" -> new org.bukkit.inventory.SmokingRecipe(key, out, in, 0.35f, 100);
            case "campfire" -> new org.bukkit.inventory.CampfireRecipe(key, out, in, 0.35f, 600);
            case "blast" -> new org.bukkit.inventory.BlastingRecipe(key, out, in, 0.1f, 100);
            default -> new org.bukkit.inventory.FurnaceRecipe(key, out, in, 0.35f, 200);
          });
          recipeKeys.add(key);
        }
        cooked++;
        crafts++;
      }
      servingsKey = KowsDelight.key("servings");
      if (k.has("feasts")) for (JsonElement e : k.getAsJsonArray("feasts")) {
        JsonObject f = e.getAsJsonObject();
        feasts.put(f.get("piece").getAsString(), new Feast(f.get("piece").getAsString(), f.get("servings").getAsInt(), f.get("serving").getAsString(),
          strings(f, "servingsInTurn"), f.get("bowl").getAsBoolean(), strings(f, "looks"),
          f.has("leftovers") ? f.get("leftovers").getAsString() : null, f.has("pie") && f.get("pie").getAsBoolean()));
      }
      if (k.has("cuts")) for (JsonElement e : k.getAsJsonArray("cuts")) {
        JsonObject c = e.getAsJsonObject();
        List<Out> outs = new ArrayList<>();
        for (JsonElement r : c.getAsJsonArray("results")) {
          JsonObject o = r.getAsJsonObject();
          outs.add(new Out(o.get("id").getAsString(), o.get("count").getAsInt(), o.get("chance").getAsDouble()));
        }
        cuts.add(new Cut(c.get("input").getAsString(), c.has("tool") ? c.get("tool").getAsString() : "knife", outs));
      }
      plugin.getLogger().info("Kitchen: " + crops.size() + " crops, " + items.size() + " items, " + recipes.size() + " pot recipes, " + crafts + " crafting recipes");
    } catch (Exception err) {
      plugin.getLogger().severe("Couldn't read the kitchen from pieces.json: " + err.getMessage());
    }
  }

  /** What a recipe takes: one of our items exactly, or the game's own. */
  private org.bukkit.inventory.RecipeChoice choice(String id) {
    if (id.contains("|")) {
      // any of several (one of Farmer's Delight's tags): the game's own by material, ours exactly
      String[] all = id.split("\\|");
      if (Arrays.stream(all).allMatch(i -> i.startsWith("minecraft:")))
        return new org.bukkit.inventory.RecipeChoice.MaterialChoice(Arrays.stream(all).map(Material::matchMaterial).filter(Objects::nonNull).toList());
      ItemStack[] stacks = Arrays.stream(all).map(i -> stack(i, 1)).filter(Objects::nonNull).toArray(ItemStack[]::new);
      return new org.bukkit.inventory.RecipeChoice.ExactChoice(stacks);
    }
    if (id.startsWith("minecraft:")) return new org.bukkit.inventory.RecipeChoice.MaterialChoice(Material.matchMaterial(id));
    if (id.startsWith("piece:") && plugin.pieces() != null) return new org.bukkit.inventory.RecipeChoice.ExactChoice(plugin.pieces().shopItem(id, 1));
    return new org.bukkit.inventory.RecipeChoice.ExactChoice(item(id, 1));
  }

  /** A crafting-table recipe, shapeless or shaped; false if it names something unknown. */
  private boolean addCraft(JsonObject c) {
    String result = c.get("result").getAsString();
    int makes = c.has("makes") ? c.get("makes").getAsInt() : 1;
    // a feast is a piece of furniture
    boolean piece = result.startsWith("piece:");
    Material vanilla = result.startsWith("minecraft:") ? Material.matchMaterial(result) : null;
    ItemStack out = vanilla != null ? new ItemStack(vanilla, makes)
      : piece ? (plugin.pieces() == null ? null : plugin.pieces().shopItem(result, makes)) : items.containsKey(result) ? item(result, makes) : null;
    if (out == null) return false;
    // Farmer's Delight's recipes have names of their own (some things have two recipes); ours are named by what they make
    NamespacedKey key = KowsDelight.key(c.has("key") ? "fd_" + c.get("key").getAsString().replace('/', '_') : "kitchen_" + result.replace(':', '_'));
    Bukkit.removeRecipe(key);
    recipeKeys.add(key);
    List<String> takes = new ArrayList<>();
    if (c.has("shape")) {
      for (var entry : c.getAsJsonObject("keys").entrySet()) {
        long n = 0;
        for (JsonElement r : c.getAsJsonArray("shape")) n += r.getAsString().chars().filter(ch -> ch == entry.getKey().charAt(0)).count();
        takes.add((n > 1 ? n + " " : "") + ingredientName(entry.getValue().getAsString()));
      }
    } else {
      Map<String, Integer> counts = new LinkedHashMap<>();
      for (JsonElement i : c.getAsJsonArray("ingredients")) counts.merge(i.getAsString(), 1, Integer::sum);
      counts.forEach((id, n) -> takes.add((n > 1 ? n + " " : "") + ingredientName(id)));
    }
    made.add(new Made("Crafting", result, out.getAmount(), String.join(", ", takes)));
    if (c.has("shape")) {
      var recipe = new org.bukkit.inventory.ShapedRecipe(key, out);
      List<String> rows = new ArrayList<>();
      for (JsonElement r : c.getAsJsonArray("shape")) rows.add(r.getAsString());
      recipe.shape(rows.toArray(String[]::new));
      for (var entry : c.getAsJsonObject("keys").entrySet()) recipe.setIngredient(entry.getKey().charAt(0), choice(entry.getValue().getAsString()));
      Bukkit.addRecipe(recipe);
    } else {
      var recipe = new org.bukkit.inventory.ShapelessRecipe(key, out);
      for (JsonElement i : c.getAsJsonArray("ingredients")) recipe.addIngredient(choice(i.getAsString()));
      Bukkit.addRecipe(recipe);
    }
    return true;
  }

  private static BlockData string(String state) {
    return Bukkit.createBlockData("minecraft:tripwire[" + state + "]");
  }

  // ---------------------------------------------------------------------------------------------------- items

  /** A kitchen item the shop sells, or null if there's no such item. */
  public ItemStack shopItem(String id, int amount) { return items.containsKey(id) ? item(id, amount) : null; }

  /** Anything a recipe names: ours, the game's own (`minecraft:<item>`) or a piece (`piece:<key>`); null if unknown. */
  ItemStack stack(String id, int amount) {
    if (id.startsWith("minecraft:")) { Material m = Material.matchMaterial(id); return m == null ? null : new ItemStack(m, Math.max(1, amount)); }
    if (id.startsWith("piece:")) return plugin.pieces() == null ? null : plugin.pieces().shopItem(id, amount);
    return item(id, amount);
  }

  ItemStack item(String id, int amount) {
    Item def = items.get(id);
    if (def == null) return null;
    ItemStack item = new ItemStack(Material.PAPER, Math.max(1, amount));
    ItemMeta meta = item.getItemMeta();
    meta.setItemModel(new NamespacedKey("kowsdelight", id));
    meta.itemName(Component.text(def.name()));
    meta.setMaxStackSize(def.stack());
    meta.getPersistentDataContainer().set(itemKey, PersistentDataType.STRING, id);
    if (def.food() != null) {
      List<Component> lore = new ArrayList<>();
      if (def.food().nourish() > 0) lore.add(Component.text("Nourishing: " + Text.clock(def.food().nourish()), NamedTextColor.GOLD).decoration(TextDecoration.ITALIC, false));
      for (var fx : def.food().effects()) {
        lore.add(Component.translatable(fx.getType().translationKey()).append(Component.text((fx.getAmplifier() > 0 ? " " + (fx.getAmplifier() + 1) : "") + ": " + Text.clock(fx.getDuration() / 20)))
          .color(NamedTextColor.BLUE).decoration(TextDecoration.ITALIC, false));
      }
      if (!lore.isEmpty()) meta.lore(lore);
    }
    item.setItemMeta(meta);
    if (def.knife()) {
      item.setData(DataComponentTypes.MAX_STACK_SIZE, 1);
      item.setData(DataComponentTypes.MAX_DAMAGE, def.durability());
      item.setData(DataComponentTypes.DAMAGE, 0);
      item.setData(DataComponentTypes.ATTRIBUTE_MODIFIERS, io.papermc.paper.datacomponent.item.ItemAttributeModifiers.itemAttributes()
        .addModifier(org.bukkit.attribute.Attribute.ATTACK_DAMAGE, new org.bukkit.attribute.AttributeModifier(KowsDelight.key("knife_damage"), def.damage(), org.bukkit.attribute.AttributeModifier.Operation.ADD_NUMBER, org.bukkit.inventory.EquipmentSlotGroup.MAINHAND))
        .addModifier(org.bukkit.attribute.Attribute.ATTACK_SPEED, new org.bukkit.attribute.AttributeModifier(KowsDelight.key("knife_speed"), -2.0, org.bukkit.attribute.AttributeModifier.Operation.ADD_NUMBER, org.bukkit.inventory.EquipmentSlotGroup.MAINHAND))
        .build());
    }
    if (def.food() != null) {
      Food f = def.food();
      item.setData(DataComponentTypes.FOOD, FoodProperties.food().nutrition(f.nutrition()).saturation(f.saturation()).canAlwaysEat(f.nourish() > 0 || f.always()).build());
      var consumable = Consumable.consumable().consumeSeconds(f.eat()).animation(f.drink() ? ItemUseAnimation.DRINK : ItemUseAnimation.EAT);
      // effects that always come in one go, each one that only might on its own chance
      List<org.bukkit.potion.PotionEffect> sure = new ArrayList<>();
      for (int n = 0; n < f.effects().size(); n++) {
        if (f.chances().get(n) >= 1f) sure.add(f.effects().get(n));
        else consumable.addEffect(io.papermc.paper.datacomponent.item.consumable.ConsumeEffect.applyStatusEffects(List.of(f.effects().get(n)), f.chances().get(n)));
      }
      if (!sure.isEmpty()) consumable.addEffect(io.papermc.paper.datacomponent.item.consumable.ConsumeEffect.applyStatusEffects(sure, 1f));
      item.setData(DataComponentTypes.CONSUMABLE, consumable.build());
      if (f.remainder() != null) item.setData(DataComponentTypes.USE_REMAINDER, UseRemainder.useRemainder(new ItemStack(f.remainder())));
    }
    return item;
  }

  /** The kitchen item id on an item, or null. */
  String tag(ItemStack item) {
    String raw = rawTag(item);
    return raw == null ? null : aliases.getOrDefault(raw, raw);
  }

  private String rawTag(ItemStack item) {
    if (item == null || item.getType() != Material.PAPER || !item.hasItemMeta()) return null;
    return item.getItemMeta().getPersistentDataContainer().get(itemKey, PersistentDataType.STRING);
  }

  /** An item under an old name (renamed to Farmer's Delight's) made again as the new one, else null. */
  ItemStack renewed(ItemStack item) {
    String raw = rawTag(item);
    String now = raw == null ? null : aliases.get(raw);
    return now == null || !items.containsKey(now) ? null : item(now, item.getAmount());
  }

  public boolean has(String id) { return items.containsKey(id); }
  List<String> ids() { return new ArrayList<>(items.keySet()); }
  public String name(String id) {
    if (id.startsWith("piece:") && plugin.pieces() != null) return plugin.pieces().shopName(id);
    Item i = items.get(id);
    return i == null ? id : i.name();
  }
  int stack(String id) { Item i = items.get(id); return i == null ? 1 : i.stack(); }

  /** /kowsdelight give <player> <item> [count] for kitchen items. */
  public boolean give(CommandSender sender, String[] args) {
    Player player = Bukkit.getPlayerExact(args[1]);
    String id = args[2].toLowerCase(Locale.ROOT);
    if (player == null || !has(id)) { Text.err(sender, "No such player or item."); return true; }
    int amount = 1;
    if (args.length > 3) try { amount = Math.max(1, Math.min(64, Integer.parseInt(args[3]))); } catch (NumberFormatException ignored) { }
    player.getInventory().addItem(item(id, amount)).values().forEach(left -> player.getWorld().dropItemNaturally(player.getLocation(), left));
    Text.ok(sender, "Gave " + amount + " " + items.get(id).name() + " to " + player.getName() + ".");
    return true;
  }

  // ---------------------------------------------------------------------------------------------------- crops: where they are

  Stage stageAt(Block block) {
    return block.getType() == Material.TRIPWIRE ? byState.get(block.getBlockData().getAsString()) : null;
  }

  /** A crop seen (the look bar): its name, how grown it is (0-1), and whether it's picked. Null if it isn't one. */
  public record Seen(String name, double grown, boolean pick) {}

  public Seen seen(Block block) {
    Block lower = lowerOf(block);
    Stage stage = stageAt(lower != null ? lower : block);
    if (stage == null) return null;
    Crop crop = stage.crop();
    return new Seen(crop.name(), stage.stage() / (double) (crop.stages().size() - 1), stage.ripe() && crop.bush());
  }

  /** The crop under a tall crop's top half, or null if this isn't one. */
  Block lowerOf(Block block) {
    if (block.getType() != Material.TRIPWIRE) return null;
    Crop crop = byTop.get(block.getBlockData().getAsString());
    if (crop == null) return null;
    Block below = block.getRelative(BlockFace.DOWN);
    // a vine on rope: down past its other top halves to the plant
    for (int h = 1; crop.rope() && h < VINE_HEIGHT && isTopOf(below, crop); h++) below = below.getRelative(BlockFace.DOWN);
    Stage stage = stageAt(below);
    return stage != null && stage.crop() == crop ? below : null;
  }

  private boolean isTopOf(Block block, Crop crop) {
    return block.getType() == Material.TRIPWIRE && byTop.get(block.getBlockData().getAsString()) == crop;
  }

  /** Whether a crop has room for its next stage (a tall crop's top half needs the space above it). */
  private boolean roomFor(Block block, Crop crop, int stage) {
    if (!crop.tall() || stage < 2 || crop.rope()) return true;
    Block above = block.getRelative(BlockFace.UP);
    return above.getType() == Material.AIR || isTopOf(above, crop);
  }

  private static long local(Block b) {
    return ((long) (b.getX() & 15) << 40) | ((long) (b.getZ() & 15) << 32) | (b.getY() & 0xffffffffL);
  }

  private static Block at(Chunk chunk, long pos) {
    return chunk.getBlock((int) ((pos >> 40) & 15), (int) pos, (int) ((pos >> 32) & 15));
  }

  private static ChunkId id(Chunk chunk) { return new ChunkId(chunk.getWorld().getUID(), chunk.getChunkKey()); }

  private void remember(Chunk chunk) {
    long[] saved = chunk.getPersistentDataContainer().get(cropsKey, PersistentDataType.LONG_ARRAY);
    if (saved == null || saved.length == 0) return;
    Set<Long> set = new HashSet<>();
    for (long pos : saved) set.add(pos);
    planted.put(id(chunk), set);
  }

  private void save(Chunk chunk, Set<Long> set) {
    PersistentDataContainer pdc = chunk.getPersistentDataContainer();
    if (set == null || set.isEmpty()) { pdc.remove(cropsKey); planted.remove(id(chunk)); return; }
    pdc.set(cropsKey, PersistentDataType.LONG_ARRAY, set.stream().mapToLong(Long::longValue).toArray());
  }

  private void track(Block block) {
    Set<Long> set = planted.computeIfAbsent(id(block.getChunk()), k -> new HashSet<>());
    if (set.add(local(block))) save(block.getChunk(), set);
  }

  private void untrack(Block block) {
    Set<Long> set = planted.get(id(block.getChunk()));
    if (set != null && set.remove(local(block))) save(block.getChunk(), set);
  }

  @EventHandler
  public void onChunkLoad(ChunkLoadEvent event) {
    remember(event.getChunk());
    composting.remember(event.getChunk());
    richLand.remember(event.getChunk());
    Chunk chunk = event.getChunk();
    if (!chunk.getPersistentDataContainer().has(wildKey)) Bukkit.getScheduler().runTask(plugin, () -> { if (chunk.isLoaded()) wild(chunk); });
  }

  // ---------------------------------------------------------------------------------------------------- crops: growing wild

  /**
   * Where each crop grows wild, by the biome's name: the first time the plugin sees a chunk in the overworld (new, or made
   * earlier, as by Chunky before the plugin was there; a flag in the chunk keeps it to once),
   * it may get a small patch of ripe wild crops, which drop their produce and seeds when broken. Never at spawn or on
   * claimed land. Wild crops don't grow (they're ripe already); planted ones are on farmland.
   */
  // Farmer's Delight's wild crops (wild_*, sandy_shrub, mushroom colonies) are Plants'; the rest are ripe crops of ours
  private static final Map<String, List<String>> WILD = Map.ofEntries(
    Map.entry("plains", List.of("wild_onions", "wild_carrots", "lettuce", "garlic", "corn", "radish", "peas", "grapes")),
    Map.entry("meadow", List.of("lettuce", "peas", "strawberry", "tea", "wild_carrots")),
    Map.entry("flower_forest", List.of("strawberry", "broccoli", "peas", "wild_onions")),
    Map.entry("forest", List.of("broccoli", "strawberry", "blueberry", "garlic", "grapes", "wild_carrots", "wild_onions")),
    Map.entry("taiga", List.of("blueberry", "radish", "garlic", "wild_potatoes")),
    Map.entry("snowy", List.of("wild_potatoes")),
    Map.entry("grove", List.of("wild_potatoes")),
    Map.entry("cherry", List.of("tea", "strawberry")),
    Map.entry("savanna", List.of("chili_pepper", "bell_pepper", "wild_tomatoes", "eggplant")),
    Map.entry("badlands", List.of("wild_tomatoes", "sandy_shrub")),
    Map.entry("jungle", List.of("pineapple", "coffee", "cucumber", "bell_pepper")),
    Map.entry("beach", List.of("wild_cabbages", "wild_beetroots", "sandy_shrub")),
    Map.entry("desert", List.of("chili_pepper", "sandy_shrub")),
    Map.entry("mushroom", List.of("brown_mushroom_colony", "red_mushroom_colony")),
    Map.entry("swamp", List.of("rice")),
    Map.entry("mangrove", List.of("rice")),
    Map.entry("river", List.of("rice")));

  private void wild(Chunk chunk) {
    chunk.getPersistentDataContainer().set(wildKey, PersistentDataType.BYTE, (byte) 1);
    World world = chunk.getWorld();
    if (world.getEnvironment() != World.Environment.NORMAL) return;
    ThreadLocalRandom random = ThreadLocalRandom.current();
    if (random.nextDouble() >= plugin.getConfig().getDouble("kitchen.wild-chance", 0.06)) return;
    int x = (chunk.getX() << 4) + 2 + random.nextInt(12), z = (chunk.getZ() << 4) + 2 + random.nextInt(12);
    Block ground = world.getHighestBlockAt(x, z, org.bukkit.HeightMap.MOTION_BLOCKING_NO_LEAVES);
    if (plugin.hooks().protectedLand(ground.getLocation())) return;
    String biome = ground.getBiome().getKey().getKey();
    // the most specific name that fits (a flower forest is a flower forest, not just a forest)
    List<String> kinds = null;
    int best = 0;
    for (var entry : WILD.entrySet()) if (biome.contains(entry.getKey()) && entry.getKey().length() > best) { kinds = entry.getValue(); best = entry.getKey().length(); }
    if (kinds == null) return;
    String kind = kinds.get(random.nextInt(kinds.size()));
    if (plugin.plants() != null && plugin.plants().grows(kind)) { plugin.plants().wildPatch(chunk, x, z, kind); return; }
    Crop crop = crops.get(kind);
    if (crop == null) return;
    int count = 2 + random.nextInt(4);
    for (int i = 0; i < count * 3 && count > 0; i++) {
      int px = x + random.nextInt(5) - 2, pz = z + random.nextInt(5) - 2;
      if ((px >> 4) != chunk.getX() || (pz >> 4) != chunk.getZ()) continue;
      Block top = world.getHighestBlockAt(px, pz, org.bukkit.HeightMap.MOTION_BLOCKING_NO_LEAVES);
      Block spot = crop.water() ? waterSpot(top) : landSpot(top);
      if (spot == null || !roomFor(spot, crop, crop.stages().size() - 1)) continue;
      setStage(spot, crop, crop.stages().size() - 1);
      count--;
    }
  }

  /** On grass (or sand, podzol...), in the air or short grass above it. */
  static Block landSpot(Block ground) {
    Material g = ground.getType();
    if (g != Material.GRASS_BLOCK && g != Material.PODZOL && g != Material.COARSE_DIRT && g != Material.SAND && g != Material.DIRT && g != Material.MUD) return null;
    Block spot = ground.getRelative(BlockFace.UP);
    Material s = spot.getType();
    return s == Material.AIR || s == Material.SHORT_GRASS || s == Material.FERN ? spot : null;
  }

  /** Above still water one block deep. */
  private static Block waterSpot(Block water) {
    if (!stillWater(water) || !water.getRelative(BlockFace.DOWN).getType().isSolid()) return null;
    Block spot = water.getRelative(BlockFace.UP);
    return spot.getType() == Material.AIR ? spot : null;
  }

  @EventHandler
  public void onChunkUnload(ChunkUnloadEvent event) {
    planted.remove(id(event.getChunk()));
    composting.forget(event.getChunk());
    richLand.forget(event.getChunk());
  }

  // ---------------------------------------------------------------------------------------------------- crops: growing

  /**
   * Every 20 seconds each crop may grow a stage: on average its whole growth takes `grow` minutes on wet farmland in
   * light 9 or more, twice that on dry farmland, and it waits in the dark (the game's crops do the same).
   */
  private void grow() {
    ThreadLocalRandom random = ThreadLocalRandom.current();
    for (var entry : new ArrayList<>(planted.entrySet())) {
      World world = Bukkit.getWorld(entry.getKey().world());
      long key = entry.getKey().key();
      int cx = (int) key, cz = (int) (key >> 32);
      if (world == null || !world.isChunkLoaded(cx, cz)) continue;
      Chunk chunk = world.getChunkAt(cx, cz);
      Set<Long> set = entry.getValue();
      boolean changed = false;
      for (Long pos : new ArrayList<>(set)) {
        Block block = at(chunk, pos);
        Stage stage = stageAt(block);
        if (stage == null) { set.remove(pos); changed = true; continue; }
        Block soil = block.getRelative(BlockFace.DOWN);
        // rice whose water has gone dries up, dropping what it drops
        if (stage.crop().water() && !stillWater(soil)) { pop(block, stage, true); set.remove(pos); changed = true; continue; }
        if (stage.ripe() || block.getLightLevel() < 9) continue;
        double rate = stage.crop().water() || soil.getBlockData() instanceof Farmland f && f.getMoisture() >= f.getMaximumMoisture() ? 1.0 : 0.5;
        double steps = stage.crop().stages().size() - 1;
        double chance = rate * steps * (GROW_EVERY / 20.0) / (stage.crop().grow() * 60.0);
        // rich farmland grows them half again as fast
        if (soil.getType() == Material.FARMLAND && richLand.has(soil)) chance *= RICH_BOOST;
        if (random.nextDouble() < chance && roomFor(block, stage.crop(), stage.stage() + 1)) setStage(block, stage.crop(), stage.stage() + 1);
      }
      if (changed) save(chunk, set);
    }
  }

  private static List<String> tops(JsonObject crop) {
    List<String> out = new ArrayList<>();
    if (crop.has("top") && crop.get("top").isJsonArray()) for (JsonElement t : crop.getAsJsonArray("top")) out.add(t.getAsString());
    return out;
  }

  private static int pickOf(JsonObject crop, int n) {
    return crop.has("pick") && crop.get("pick").isJsonArray() ? crop.getAsJsonArray("pick").get(n).getAsInt() : 0;
  }

  private void setStage(Block block, Crop crop, int stage) {
    block.setBlockData(string(crop.stages().get(stage)), false);
    if (!crop.tall()) return;
    if (crop.rope()) {
      // up the rope above it: grown, each piece of rope is vine; small again, vine goes back to rope
      Block up = block;
      for (int h = 1; h < VINE_HEIGHT; h++) {
        up = up.getRelative(BlockFace.UP);
        boolean vine = isTopOf(up, crop);
        if (!vine && !isRope(up)) break;
        if (stage >= 2) up.setBlockData(string(crop.tops().get(Math.min(stage - 2, crop.tops().size() - 1))), false);
        else if (vine) up.setBlockData(string(ropeState), false);
      }
      return;
    }
    Block above = block.getRelative(BlockFace.UP);
    if (stage >= 2) { if (roomFor(block, crop, stage)) above.setBlockData(string(crop.tops().get(Math.min(stage - 2, crop.tops().size() - 1))), false); }
    else if (isTopOf(above, crop)) above.setType(Material.AIR, false);
  }

  /** A tall crop's top half goes with it. */
  private void clearTop(Block block, Crop crop) {
    if (!crop.tall()) return;
    if (crop.rope()) {
      Block up = block;
      for (int h = 1; h < VINE_HEIGHT; h++) {
        up = up.getRelative(BlockFace.UP);
        if (!isTopOf(up, crop)) break;
        up.setBlockData(string(ropeState), false);
      }
      return;
    }
    Block above = block.getRelative(BlockFace.UP);
    if (isTopOf(above, crop)) above.setType(Material.AIR, false);
  }

  // ---------------------------------------------------------------------------------------------------- crops: planting, bone meal

  @EventHandler(priority = EventPriority.HIGH)
  public void onUse(PlayerInteractEvent event) {
    if (event.getAction() != Action.RIGHT_CLICK_BLOCK || event.getClickedBlock() == null || event.getHand() != EquipmentSlot.HAND) return;
    Player player = event.getPlayer();
    Block clicked = event.getClickedBlock();
    ItemStack held = event.getItem();

    // bone meal on one of our crops (a tall crop's top half counts as the crop)
    Block lower = lowerOf(clicked);
    if (lower != null) clicked = lower;
    Stage stage = stageAt(clicked);
    if (stage != null) {
      if (held != null && held.getType() == Material.BONE_MEAL) {
        event.setCancelled(true);
        if (stage.ripe() || !roomFor(clicked, stage.crop(), stage.stage() + 1)) return;
        setStage(clicked, stage.crop(), stage.stage() + 1);
        if (player.getGameMode() != GameMode.CREATIVE) held.setAmount(held.getAmount() - 1);
        clicked.getWorld().spawnParticle(Particle.HAPPY_VILLAGER, clicked.getLocation().add(0.5, 0.4, 0.5), 10, 0.3, 0.3, 0.3);
        clicked.getWorld().playSound(clicked.getLocation(), Sound.ITEM_BONE_MEAL_USE, 1f, 1f);
        player.swingHand(EquipmentSlot.HAND);
      } else if (stage.ripe() && stage.crop().bush()) {
        event.setCancelled(true);
        pick(player, clicked, stage.crop());
      }
      return;
    }

    // seeds on farmland
    String id = tag(held);
    if (id == null) return;
    Crop crop = cropFromSeed(id);
    if (crop == null) return;
    if (crop.water()) { plantInWater(event, player, clicked, held, crop); return; }
    // onions and garlic are planted as themselves and eaten too: anywhere but farmland they're just food
    boolean food = crop.seed().equals(crop.produce());
    if (clicked.getType() != Material.FARMLAND) {
      if (!food) { event.setCancelled(true); Text.err(player, crop.name() + " seeds go on tilled farmland."); }
      return;
    }
    event.setCancelled(true);
    Block target = clicked.getRelative(BlockFace.UP);
    if (target.getType() != Material.AIR) return;
    BlockState before = target.getState();
    target.setBlockData(string(crop.stages().get(0)), false);
    BlockPlaceEvent check = new BlockPlaceEvent(target, before, clicked, held, player, true, EquipmentSlot.HAND);
    Bukkit.getPluginManager().callEvent(check);
    if (check.isCancelled() || !check.canBuild()) { before.update(true, false); return; }
    track(target);
    if (player.getGameMode() != GameMode.CREATIVE) held.setAmount(held.getAmount() - 1);
    target.getWorld().playSound(target.getLocation(), Sound.ITEM_CROP_PLANT, 1f, 1f);
    player.swingHand(EquipmentSlot.HAND);
  }

  /** A ripe bush picked: its fruit, and back to flowering to fruit again (on land the player may use). */
  private void pick(Player player, Block block, Crop crop) {
    if (refused(player, block)) return;
    int n = ThreadLocalRandom.current().nextInt(crop.pickMin(), crop.pickMax() + 1);
    // a vine up a rope fruits all the way up
    if (crop.rope()) { Block up = block.getRelative(BlockFace.UP); for (int h = 1; h < VINE_HEIGHT && isTopOf(up, crop); h++, up = up.getRelative(BlockFace.UP)) n += ThreadLocalRandom.current().nextInt(crop.pickMin(), crop.pickMax() + 1); }
    setStage(block, crop, Math.min(2, crop.stages().size() - 2));
    block.getWorld().dropItemNaturally(block.getLocation().add(0.5, 0.3, 0.5), item(crop.produce(), n));
    List<ItemStack> extra = new ArrayList<>();
    rotten(crop, extra);
    for (ItemStack it : extra) block.getWorld().dropItemNaturally(block.getLocation().add(0.5, 0.3, 0.5), it);
    block.getWorld().playSound(block.getLocation(), Sound.BLOCK_SWEET_BERRY_BUSH_PICK_BERRIES, 1f, 0.9f + ThreadLocalRandom.current().nextFloat() * 0.2f);
    player.swingHand(EquipmentSlot.HAND);
  }

  /** Still water, a source block (rice grows standing on it). */
  private static boolean stillWater(Block block) {
    return block.getType() == Material.WATER && block.getBlockData() instanceof org.bukkit.block.data.Levelled l && l.getLevel() == 0;
  }

  /**
   * Rice is planted in water one block deep: the player clicks the ground under the water (clicks pass through it),
   * and the rice stands on the water's surface.
   */
  private void plantInWater(PlayerInteractEvent event, Player player, Block clicked, ItemStack held, Crop crop) {
    event.setCancelled(true);
    Block water = clicked.getRelative(BlockFace.UP);
    Block target = water.getRelative(BlockFace.UP);
    if (!stillWater(water) || target.getType() != Material.AIR || !clicked.getType().isSolid()) {
      Text.err(player, crop.name() + " is planted in still water one block deep: click the ground under the water.");
      return;
    }
    BlockState before = target.getState();
    target.setBlockData(string(crop.stages().get(0)), false);
    BlockPlaceEvent check = new BlockPlaceEvent(target, before, water, held, player, true, EquipmentSlot.HAND);
    Bukkit.getPluginManager().callEvent(check);
    if (check.isCancelled() || !check.canBuild()) { before.update(true, false); return; }
    track(target);
    if (player.getGameMode() != GameMode.CREATIVE) held.setAmount(held.getAmount() - 1);
    target.getWorld().playSound(target.getLocation(), Sound.ITEM_CROP_PLANT, 1f, 1f);
    player.swingHand(EquipmentSlot.HAND);
  }

  private Crop cropFromSeed(String id) {
    for (Crop c : crops.values()) if (c.seed().equals(id)) return c;
    return null;
  }

  // ---------------------------------------------------------------------------------------------------- crops: breaking

  private List<ItemStack> drops(Stage stage) {
    List<ItemStack> out = new ArrayList<>();
    Crop crop = stage.crop();
    if (!stage.ripe()) { out.add(item(crop.seed(), 1)); return out; }
    out.add(item(crop.produce(), 1));
    int seeds = ThreadLocalRandom.current().nextInt(crop.seedsMin(), crop.seedsMax() + 1);
    if (seeds > 0) out.add(item(crop.seed(), seeds));
    rotten(crop, out);
    return out;
  }

  /** Farmer's Delight's: one ripe tomato in twenty comes with a rotten one, for throwing. */
  private void rotten(Crop crop, List<ItemStack> out) {
    if (crop.key().equals("tomato") && items.containsKey("rotten_tomato") && ThreadLocalRandom.current().nextDouble() < 0.05) out.add(item("rotten_tomato", 1));
  }

  /** A crop gone: its drops (if wanted), forgotten, and air in its place. */
  private void pop(Block block, Stage stage, boolean drop) {
    untrack(block);
    clearTop(block, stage.crop());
    block.setType(Material.AIR, false);
    if (drop) for (ItemStack it : drops(stage)) if (it != null) block.getWorld().dropItemNaturally(block.getLocation().add(0.5, 0.2, 0.5), it);
  }

  @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
  public void onBreak(BlockBreakEvent event) {
    Block block = event.getBlock();
    // a tall crop's top half: the whole plant comes down, dropping what it drops
    Block lower = lowerOf(block);
    if (lower != null) {
      event.setDropItems(false);
      Stage below = stageAt(lower);
      boolean drop = event.getPlayer().getGameMode() != GameMode.CREATIVE;
      Crop crop = below.crop();
      // rice: its ripe panicles break off (straw too, with a knife) and grow again; the plant stays
      if (crop.topHarvest() && below.ripe()) {
        event.setCancelled(true);
        if (refused(event.getPlayer(), block)) return;
        setStage(lower, crop, 2);
        if (drop) {
          org.bukkit.Location at = block.getLocation().add(0.5, 0.3, 0.5);
          block.getWorld().dropItemNaturally(at, item(crop.produce(), 1));
          ItemStack hand = event.getPlayer().getInventory().getItemInMainHand();
          if (isKnife(hand) && items.containsKey("straw")) { block.getWorld().dropItemNaturally(at, item("straw", 1)); event.getPlayer().damageItemStack(hand, 1); }
        }
        block.getWorld().playSound(block.getLocation(), Sound.BLOCK_CROP_BREAK, 1f, 1f);
        return;
      }
      // a vine: its other top halves go back to rope, and the rope this one was on drops
      if (crop.rope()) {
        clearTop(lower, crop);
        if (drop && items.containsKey("rope")) block.getWorld().dropItemNaturally(block.getLocation().add(0.5, 0.3, 0.5), item("rope", 1));
      }
      untrack(lower);
      lower.setType(Material.AIR, false);
      if (drop) for (ItemStack it : drops(below)) if (it != null) lower.getWorld().dropItemNaturally(lower.getLocation().add(0.5, 0.2, 0.5), it);
      return;
    }
    Stage stage = stageAt(block);
    if (stage != null) {
      event.setDropItems(false);
      clearTop(block, stage.crop());
      boolean drop = event.getPlayer().getGameMode() != GameMode.CREATIVE;
      // a tick later, after the game has taken the string away
      Bukkit.getScheduler().runTask(plugin, () -> untrack(block));
      if (drop) for (ItemStack it : drops(stage)) if (it != null) block.getWorld().dropItemNaturally(block.getLocation().add(0.5, 0.2, 0.5), it);
      return;
    }
    // the ground under a crop
    Block above = block.getRelative(BlockFace.UP);
    Stage on = stageAt(above);
    if (on != null) pop(above, on, true);
  }

  /** Wet farmland under a crop stays farmland, as it does under the game's own crops, and it isn't trampled. */
  @EventHandler(ignoreCancelled = true)
  public void onFade(BlockFadeEvent event) {
    if (event.getBlock().getType() == Material.FARMLAND && stageAt(event.getBlock().getRelative(BlockFace.UP)) != null) event.setCancelled(true);
  }

  @EventHandler(ignoreCancelled = true)
  public void onTrample(PlayerInteractEvent event) {
    if (event.getAction() == Action.PHYSICAL && event.getClickedBlock() != null && event.getClickedBlock().getType() == Material.FARMLAND
      && stageAt(event.getClickedBlock().getRelative(BlockFace.UP)) != null) event.setCancelled(true);
  }

  @EventHandler(ignoreCancelled = true)
  public void onEntityTrample(EntityChangeBlockEvent event) {
    if (event.getBlock().getType() == Material.FARMLAND && stageAt(event.getBlock().getRelative(BlockFace.UP)) != null) event.setCancelled(true);
  }

  /** Water and lava wash a crop away, dropping what it drops (not string). */
  @EventHandler(ignoreCancelled = true)
  public void onFlow(BlockFromToEvent event) {
    Block to = event.getToBlock();
    Block lower = lowerOf(to);
    if (lower != null) { pop(lower, stageAt(lower), true); return; }
    Stage stage = stageAt(to);
    if (stage != null) pop(to, stage, true);
  }

  @EventHandler(ignoreCancelled = true)
  public void onPistonOut(BlockPistonExtendEvent event) {
    for (Block b : event.getBlocks()) if (ours(b)) { event.setCancelled(true); return; }
  }

  /** A crop, a tall crop's top half, or the ground under a crop. */
  private boolean ours(Block b) {
    return stageAt(b) != null || lowerOf(b) != null || stageAt(b.getRelative(BlockFace.UP)) != null;
  }

  @EventHandler(ignoreCancelled = true)
  public void onPistonIn(BlockPistonRetractEvent event) {
    for (Block b : event.getBlocks()) if (ours(b)) { event.setCancelled(true); return; }
  }

  @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
  public void onEntityExplode(EntityExplodeEvent event) { explode(event.blockList()); }

  @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
  public void onBlockExplode(BlockExplodeEvent event) { explode(event.blockList()); }

  private void explode(List<Block> blocks) {
    List<Block> extra = new ArrayList<>();
    blocks.removeIf(b -> {
      Block lower = lowerOf(b);
      if (lower != null) { extra.add(lower); return true; }
      Stage stage = stageAt(b);
      if (stage != null) { pop(b, stage, true); return true; }
      Block above = b.getRelative(BlockFace.UP);
      if (stageAt(above) != null) extra.add(above);
      return false;
    });
    for (Block b : extra) { Stage s = stageAt(b); if (s != null) pop(b, s, true); }
  }

  // ---------------------------------------------------------------------------------------------------- food and Nourishment

  @EventHandler(ignoreCancelled = true)
  public void onEat(PlayerItemConsumeEvent event) {
    String id = tag(event.getItem());
    Item def = id == null ? null : items.get(id);
    if (def == null || def.food() == null || def.food().nourish() <= 0) return;
    Player player = event.getPlayer();
    long until = Math.max(nourished.getOrDefault(player.getUniqueId(), 0L), System.currentTimeMillis()) ;
    until = Math.max(until, System.currentTimeMillis() + def.food().nourish() * 1000L);
    nourished.put(player.getUniqueId(), until);
    player.getPersistentDataContainer().set(nourishedKey, PersistentDataType.LONG, until);
    player.sendActionBar(Component.text("Nourished for " + Text.clock((int) ((until - System.currentTimeMillis()) / 1000)) + ": your hunger won't drain", NamedTextColor.GOLD));
  }

  @EventHandler
  public void onJoin(PlayerJoinEvent event) {
    loadNourished(event.getPlayer());
    // the kitchen's crafting recipes show in the Java recipe book from the start
    event.getPlayer().discoverRecipes(recipeKeys);
  }

  private void loadNourished(Player player) {
    Long until = player.getPersistentDataContainer().get(nourishedKey, PersistentDataType.LONG);
    if (until != null && until > System.currentTimeMillis()) nourished.put(player.getUniqueId(), until);
  }

  /** Nourishment: hunger doesn't drain, unless the player is healing from saturation (Farmer's Delight's rule). */
  private void nourish() {
    if (nourished.isEmpty()) return;
    long now = System.currentTimeMillis();
    var it = nourished.entrySet().iterator();
    while (it.hasNext()) {
      var e = it.next();
      Player player = Bukkit.getPlayer(e.getKey());
      if (e.getValue() <= now) {
        it.remove();
        if (player != null) {
          player.getPersistentDataContainer().remove(nourishedKey);
          player.sendActionBar(Component.text("You're no longer nourished", NamedTextColor.GRAY));
        }
        continue;
      }
      if (player == null) continue;
      boolean healing = Boolean.TRUE.equals(player.getWorld().getGameRuleValue(org.bukkit.GameRules.NATURAL_HEALTH_REGENERATION))
        && player.getHealth() < player.getAttribute(org.bukkit.attribute.Attribute.MAX_HEALTH).getValue()
        && player.getSaturation() > 0;
      if (!healing) player.setExhaustion(0f);
    }
  }

  // ---------------------------------------------------------------------------------------------------- the cooking pot

  private static final class Pot implements InventoryHolder {
    final UUID display;
    final Inventory inventory;
    int progress;
    Pot(UUID display) {
      this.display = display;
      this.inventory = Bukkit.createInventory(this, 27, Component.text("Cooking Pot"));
    }
    @Override public Inventory getInventory() { return inventory; }
  }

  static boolean isPot(String pieceTag) { return pieceTag != null && pieceTag.startsWith("cooking_pot:"); }

  /** Right-clicking a pot (Pieces hands it over). */
  void openPot(Player player, ItemDisplay display) {
    Pot pot = pots.computeIfAbsent(display.getUniqueId(), id -> loadPot(display));
    showStatus(pot, match(pot.inventory), heated(display.getLocation().getBlock()));
    player.openInventory(pot.inventory);
  }

  private Pot loadPot(ItemDisplay display) {
    Pot pot = new Pot(display.getUniqueId());
    ItemStack pane = pane();
    for (int i = 0; i < 27; i++) pot.inventory.setItem(i, pane);
    for (int s : INGREDIENTS) pot.inventory.setItem(s, null);
    pot.inventory.setItem(BOWL, null);
    pot.inventory.setItem(MEAL, null);
    pot.inventory.setItem(BOOK, bookIcon());
    byte[] saved = display.getPersistentDataContainer().get(potKey, PersistentDataType.BYTE_ARRAY);
    if (saved != null) {
      try {
        ItemStack[] stacks = ItemStack.deserializeItemsFromBytes(saved);
        int[] slots = slots();
        for (int i = 0; i < slots.length && i < stacks.length; i++) pot.inventory.setItem(slots[i], stacks[i] == null || stacks[i].isEmpty() ? null : stacks[i]);
      } catch (Exception err) {
        plugin.getLogger().warning("A cooking pot's contents couldn't be read: " + err.getMessage());
      }
    }
    Integer progress = display.getPersistentDataContainer().get(progressKey, PersistentDataType.INTEGER);
    pot.progress = progress == null ? 0 : progress;
    return pot;
  }

  private ItemStack bookIcon() {
    ItemStack book = new ItemStack(Material.KNOWLEDGE_BOOK);
    ItemMeta meta = book.getItemMeta();
    meta.itemName(Component.text("Recipes"));
    meta.lore(List.of(Component.text("Everything the pot makes", NamedTextColor.GRAY).decoration(TextDecoration.ITALIC, false)));
    meta.getPersistentDataContainer().set(itemKey, PersistentDataType.STRING, "~book");
    book.setItemMeta(meta);
    return book;
  }

  /** The recipe book (the pot's book, and /recipes): its sections, each a menu of recipes. */
  public void recipeBook(Player player) {
    plugin.menus().open(player, "Recipes", "What the kitchen makes, by where it's made.", List.of(
      new Menus.Button("Cooking Pot\nSoups, stews, drinks, jars", Material.CAULDRON, "textures/items/kowsdelight/vegetable_soup", this::potRecipes),
      new Menus.Button("Crafting table\nSandwiches, plates, baking, knives", Material.CRAFTING_TABLE, "textures/items/kowsdelight/hamburger", p -> madeRecipes(p, "Crafting")),
      new Menus.Button("Cooking\nFurnace, smoker or campfire", Material.FURNACE, "textures/items/kowsdelight/cooked_bacon", p -> madeRecipes(p, "Cooking")),
      new Menus.Button("Cutting Board\nWith a knife or other tools", Material.SHEARS, "textures/items/kowsdelight/iron_knife", this::cutRecipes)));
  }

  private void potRecipes(Player player) {
    List<Menus.Button> buttons = new ArrayList<>();
    for (Recipe r : recipes) {
      String what = ingredientsText(r);
      String out = (r.makes() > 1 ? r.makes() + " " : "") + name(r.result());
      buttons.add(new Menus.Button(out + "\n" + what, Material.PAPER, iconOf(r.result()), p -> Text.info(p, out + ": " + what + ".")));
    }
    plugin.menus().open(player, "Cooking Pot", "Put these in a Cooking Pot over heat. Tap one to see it in chat.", buttons);
  }

  private void madeRecipes(Player player, String how) {
    List<Menus.Button> buttons = new ArrayList<>();
    for (Made m : made) {
      if (!m.how().equals(how)) continue;
      String out = (m.makes() > 1 ? m.makes() + " " : "") + name(m.result());
      String icon = iconOf(m.result());
      buttons.add(new Menus.Button(out + "\n" + m.takes(), Material.PAPER, icon, p -> Text.info(p, out + " from " + m.takes() + ".")));
    }
    plugin.menus().open(player, how.equals("Cooking") ? "Cooking" : "Crafting table", how.equals("Cooking") ? "Cooked like the game's own food." : "Made at a crafting table. Tap one to see it in chat.", buttons);
  }

  private void cutRecipes(Player player) {
    List<Menus.Button> buttons = new ArrayList<>();
    for (Cut c : cuts) {
      String in = ingredientName(c.input());
      List<String> parts = new ArrayList<>();
      for (Out o : c.results()) parts.add(o.count() + " " + ingredientName(o.id()) + (o.chance() < 1 ? " (" + Math.round(o.chance() * 100) + "% chance)" : ""));
      String out = String.join(", ", parts), with = toolWord(c.tool());
      buttons.add(new Menus.Button(in + "\n" + out, toolIcon(c.tool()), iconOf(c.results().get(0).id()),
        p -> Text.info(p, "On a Cutting Board with " + with + ": " + in + " makes " + out + ".")));
    }
    plugin.menus().open(player, "Cutting Board", "Cut on a Cutting Board, mostly with a knife. Tap one to see it in chat.", buttons);
  }

  /** The Bedrock picture of anything a recipe names: ours, a piece's, or none for the game's own. */
  private String iconOf(String id) {
    if (id.startsWith("piece:")) return plugin.pieces() == null ? null : plugin.pieces().bedrockIcon(id);
    if (id.startsWith("minecraft:") || id.contains("|")) return null;
    return "textures/items/kowsdelight/" + id;
  }

  private static String cookedIn(List<String> hows) {
    List<String> words = new ArrayList<>();
    for (String h : hows) words.add(switch (h) { case "smoker" -> "a smoker"; case "campfire" -> "on a campfire"; case "blast" -> "a blast furnace"; default -> "a furnace"; });
    String last = words.remove(words.size() - 1);
    return "in " + (words.isEmpty() ? last : String.join(", ", words) + " or " + last);
  }

  private static String toolWord(String tool) {
    return switch (tool) { case "axe" -> "an axe"; case "pickaxe" -> "a pickaxe"; case "shovel" -> "a shovel"; case "hoe" -> "a hoe"; case "shears" -> "shears"; default -> "a knife"; };
  }

  private static Material toolIcon(String tool) {
    return switch (tool) { case "axe" -> Material.IRON_AXE; case "pickaxe" -> Material.IRON_PICKAXE; case "shovel" -> Material.IRON_SHOVEL; case "hoe" -> Material.IRON_HOE; case "shears" -> Material.SHEARS; default -> Material.IRON_SWORD; };
  }

  private String ingredientsText(Recipe r) {
    Map<String, Integer> counts = new LinkedHashMap<>();
    for (String i : r.ingredients()) counts.merge(i, 1, Integer::sum);
    List<String> parts = new ArrayList<>();
    counts.forEach((id, n) -> parts.add((n > 1 ? n + " " : "") + ingredientName(id)));
    if (r.container() == Material.BOWL) parts.add("a bowl");
    else if (r.container() == Material.GLASS_BOTTLE) parts.add("a glass bottle");
    else if (r.container() != null) parts.add("a " + ingredientName(r.container().getKey().toString()).toLowerCase(Locale.ROOT));
    return String.join(", ", parts);
  }

  private String ingredientName(String id) {
    if (id.contains("|")) {
      String label = labels.get(id);
      if (label != null) return label;
      String[] all = id.split("\\|");
      return ingredientName(all[0]) + (all.length == 2 ? " or " + ingredientName(all[1]) : " or similar");
    }
    if (!id.startsWith("minecraft:")) return name(id);
    String[] words = id.substring(10).split("_");
    StringBuilder out = new StringBuilder();
    for (String w : words) out.append(out.isEmpty() ? "" : " ").append(Character.toUpperCase(w.charAt(0))).append(w.substring(1));
    return out.toString();
  }

  /** The slots that hold things: the ingredients, then the bowl, then the meal. */
  private static int[] slots() {
    int[] all = Arrays.copyOf(INGREDIENTS, INGREDIENTS.length + 2);
    all[INGREDIENTS.length] = BOWL;
    all[INGREDIENTS.length + 1] = MEAL;
    return all;
  }

  private void savePot(Pot pot) {
    Entity e = Bukkit.getEntity(pot.display);
    if (!(e instanceof ItemDisplay display)) return;
    List<ItemStack> stacks = new ArrayList<>();
    boolean any = false;
    for (int s : slots()) {
      ItemStack it = pot.inventory.getItem(s);
      stacks.add(it == null ? ItemStack.empty() : it);
      any |= it != null && !it.isEmpty();
    }
    PersistentDataContainer pdc = display.getPersistentDataContainer();
    if (any) pdc.set(potKey, PersistentDataType.BYTE_ARRAY, ItemStack.serializeItemsAsBytes(stacks));
    else pdc.remove(potKey);
    pdc.set(progressKey, PersistentDataType.INTEGER, pot.progress);
  }

  /** Pots with something in them keep cooking after a restart. */
  @EventHandler
  public void onEntitiesLoad(EntitiesLoadEvent event) {
    for (Entity e : event.getEntities()) {
      if (e instanceof ItemDisplay d && d.getPersistentDataContainer().has(potKey) && !pots.containsKey(d.getUniqueId())) pots.put(d.getUniqueId(), loadPot(d));
    }
  }

  void loadPots() {
    for (World w : Bukkit.getWorlds()) for (ItemDisplay d : w.getEntitiesByClass(ItemDisplay.class)) {
      if (d.getPersistentDataContainer().has(potKey) && !pots.containsKey(d.getUniqueId())) pots.put(d.getUniqueId(), loadPot(d));
    }
  }

  /** A pot taken down: what's in it drops. */
  void potRemoved(ItemDisplay display, Block block) {
    Pot pot = pots.remove(display.getUniqueId());
    if (pot == null) pot = loadPot(display);
    for (HumanEntity viewer : new ArrayList<>(pot.inventory.getViewers())) viewer.closeInventory();
    for (int s : slots()) {
      ItemStack it = pot.inventory.getItem(s);
      if (it != null && !it.isEmpty()) block.getWorld().dropItemNaturally(block.getLocation().toCenterLocation(), it);
    }
  }

  /** Something over heat: a lit campfire, fire, lava, magma or a lit stove under it (Farmer's Delight's heat sources). */
  private boolean heated(Block barrier) {
    Block below = barrier.getRelative(BlockFace.DOWN);
    if (plugin.appliances() != null) return plugin.appliances().heatAt(below);
    return Appliances.vanillaHeat(below);
  }

  /** Once a second: every pot with something in it. */
  private void cook() {
    for (var it = pots.values().iterator(); it.hasNext();) {
      Pot pot = it.next();
      Entity e = Bukkit.getEntity(pot.display);
      if (!(e instanceof ItemDisplay display) || !e.isValid()) {
        if (pot.inventory.getViewers().isEmpty()) it.remove();
        continue;
      }
      Recipe recipe = match(pot.inventory);
      Block barrier = display.getLocation().getBlock();
      boolean hot = heated(barrier);
      if (recipe == null || !hot || !roomFor(pot.inventory, recipe)) {
        if (pot.progress > 0 && recipe == null) pot.progress = 0;
        if (watched(pot)) showStatus(pot, recipe, hot);
        if (recipe == null && pot.inventory.getViewers().isEmpty() && isEmpty(pot.inventory)) { savePot(pot); it.remove(); }
        continue;
      }
      pot.progress++;
      if (ThreadLocalRandom.current().nextInt(3) == 0) {
        barrier.getWorld().spawnParticle(Particle.CAMPFIRE_COSY_SMOKE, barrier.getLocation().add(0.5, 0.75, 0.5), 1, 0.1, 0.05, 0.1, 0.005);
      }
      if (pot.progress >= recipe.seconds()) {
        pot.progress = 0;
        for (ItemStack over : serve(pot.inventory, recipe)) barrier.getWorld().dropItemNaturally(barrier.getLocation().toCenterLocation().add(0, 0.5, 0), over);
        barrier.getWorld().playSound(barrier.getLocation(), Sound.BLOCK_BUBBLE_COLUMN_BUBBLE_POP, 1f, 0.8f);
        savePot(pot);
        // what's left may make something else, or nothing
        recipe = match(pot.inventory);
      }
      if (watched(pot)) showStatus(pot, recipe, hot);
    }
  }

  /** Someone has this pot open (its status is only worth drawing for them). */
  private static boolean watched(Pot pot) { return !pot.inventory.getViewers().isEmpty(); }

  private static boolean isEmpty(Inventory inv) {
    for (int s : slots()) { ItemStack it = inv.getItem(s); if (it != null && !it.isEmpty()) return false; }
    return true;
  }

  /** The recipe the ingredients make exactly (each ingredient one slot, nothing left over), or null. */
  Recipe match(Inventory inv) {
    // each ingredient's name worked out once: every pot is matched against every recipe each second
    List<Named> filled = new ArrayList<>();
    for (int s : INGREDIENTS) { ItemStack it = inv.getItem(s); if (it != null && !it.isEmpty()) filled.add(new Named(nameOf(it), it)); }
    if (filled.isEmpty()) return null;
    for (Recipe r : recipes) if (r.ingredients().size() == filled.size() && assign(r.ingredients(), filled, 0, new boolean[filled.size()])) return r;
    return null;
  }

  private boolean assign(List<String> wanted, List<Named> have, int i, boolean[] used) {
    if (i == wanted.size()) return true;
    for (int j = 0; j < have.size(); j++) {
      if (used[j] || !fits(wanted.get(i), have.get(j))) continue;
      used[j] = true;
      if (assign(wanted, have, i + 1, used)) return true;
      used[j] = false;
    }
    return false;
  }

  /** An ingredient: one of our items by id, or the game's own by `minecraft:<item>` (and nothing of ours), or any of `a|b`. */
  private boolean fits(String wanted, Named have) {
    if (wanted.indexOf('|') >= 0) {
      for (String one : wanted.split("\\|")) if (fits(one, have)) return true;
      return false;
    }
    if (wanted.startsWith("piece:")) return plugin.pieces() != null && have.item().isSimilar(plugin.pieces().shopItem(wanted, 1));
    return wanted.equals(have.id());
  }

  /** An item and what recipes call it. */
  private record Named(String id, ItemStack item) {}

  /** What a recipe would call this: our id, `minecraft:<item>` for the game's own, or nothing (a piece, another plugin's). */
  private String nameOf(ItemStack item) {
    String ours = tag(item);
    if (ours != null) return ours;
    return item.hasItemMeta() && item.getItemMeta().hasItemModel() ? "" : item.getType().getKey().toString();
  }

  private boolean roomFor(Inventory inv, Recipe recipe) {
    if (recipe.bowl()) { ItemStack bowl = inv.getItem(BOWL); if (bowl == null || bowl.getType() != recipe.container() || tag(bowl) != null) return false; }
    ItemStack meal = inv.getItem(MEAL);
    if (meal == null || meal.isEmpty()) return true;
    ItemStack made = stack(recipe.result(), recipe.makes());
    return made != null && meal.isSimilar(made) && meal.getAmount() + recipe.makes() <= meal.getMaxStackSize();
  }

  /** Makes it: one of each ingredient gone and the meal added. Gives back the empty bottles and buckets there's no room for. */
  private List<ItemStack> serve(Inventory inv, Recipe recipe) {
    List<ItemStack> over = new ArrayList<>();
    for (int s : INGREDIENTS) {
      ItemStack it = inv.getItem(s);
      if (it == null || it.isEmpty()) continue;
      // a bucket or bottle gives its container back, as in the game's own recipes
      Item ours = items.get(tag(it));
      Material back = ours == null ? it.getType().getCraftingRemainingItem() : ours.food() == null ? null : ours.food().remainder();
      it.setAmount(it.getAmount() - 1);
      if (back != null && it.getAmount() > 0) over.add(new ItemStack(back));
      inv.setItem(s, it.getAmount() > 0 ? it : back == null ? null : new ItemStack(back));
    }
    if (recipe.bowl()) { ItemStack bowl = inv.getItem(BOWL); bowl.setAmount(bowl.getAmount() - 1); inv.setItem(BOWL, bowl.getAmount() > 0 ? bowl : null); }
    ItemStack meal = inv.getItem(MEAL);
    if (meal == null || meal.isEmpty()) inv.setItem(MEAL, stack(recipe.result(), recipe.makes()));
    else { meal.setAmount(meal.getAmount() + recipe.makes()); inv.setItem(MEAL, meal); }
    return over;
  }

  private void showStatus(Pot pot, Recipe recipe, boolean hot) {
    Material icon;
    String line;
    String hint = null;
    if (recipe == null) {
      icon = Material.BOWL;
      line = "Nothing to cook yet";
      hint = "Put ingredients on the left";
    } else if (!hot) {
      icon = Material.CAMPFIRE;
      line = "Needs heat";
      hint = "Set the pot on a lit campfire, fire, lava or magma";
    } else if (recipe.bowl() && !roomFor(pot.inventory, recipe) && !holds(pot.inventory.getItem(BOWL), recipe.container())) {
      boolean bottles = recipe.container() == Material.GLASS_BOTTLE;
      icon = recipe.container();
      line = bottles ? "Needs glass bottles" : "Needs bowls";
      hint = (bottles ? "Put glass bottles" : "Put bowls") + " in the slot under the arrow";
    } else if (!roomFor(pot.inventory, recipe)) {
      icon = Material.BARRIER;
      line = "The pot is full";
      hint = "Take the meals out";
    } else {
      icon = Material.CLOCK;
      int pct = (int) Math.round(100.0 * pot.progress / Math.max(1, recipe.seconds()));
      line = "Cooking " + name(recipe.result()) + ": " + pct + "%";
    }
    ItemStack status = new ItemStack(icon);
    ItemMeta meta = status.getItemMeta();
    meta.itemName(Component.text(line, NamedTextColor.GOLD));
    if (hint != null) meta.lore(List.of(Component.text(hint, NamedTextColor.GRAY).decoration(TextDecoration.ITALIC, false)));
    meta.getPersistentDataContainer().set(itemKey, PersistentDataType.STRING, "~status");
    status.setItemMeta(meta);
    pot.inventory.setItem(STATUS, status);
  }

  private ItemStack pane() {
    ItemStack pane = new ItemStack(Material.GRAY_STAINED_GLASS_PANE);
    ItemMeta meta = pane.getItemMeta();
    meta.itemName(Component.text(" "));
    meta.setHideTooltip(true);
    meta.getPersistentDataContainer().set(itemKey, PersistentDataType.STRING, "~pane");
    pane.setItemMeta(meta);
    return pane;
  }

  private boolean holds(ItemStack item, Material container) {
    return item != null && item.getType() == container && tag(item) == null;
  }

  /** What the container slot takes: plain bowls and glass bottles. */
  private boolean isContainer(ItemStack item) {
    return item != null && (item.getType() == Material.BOWL || item.getType() == Material.GLASS_BOTTLE) && tag(item) == null;
  }

  private static boolean isInput(int slot) {
    for (int s : INGREDIENTS) if (s == slot) return true;
    return slot == BOWL;
  }

  @EventHandler(ignoreCancelled = true)
  public void onPotClick(InventoryClickEvent event) {
    if (!(event.getInventory().getHolder(false) instanceof Pot pot)) return;
    int raw = event.getRawSlot();
    boolean top = raw >= 0 && raw < 27;
    if (!top) {
      // shift-clicking into the pot: bowls to the bowl slot, the rest to the ingredients
      if (event.isShiftClick()) {
        event.setCancelled(true);
        ItemStack moving = event.getCurrentItem();
        if (moving == null || moving.isEmpty()) return;
        int[] targets = isContainer(moving) ? new int[] {BOWL} : INGREDIENTS;
        for (int s : targets) {
          ItemStack there = pot.inventory.getItem(s);
          if (there == null || there.isEmpty()) { pot.inventory.setItem(s, moving.clone()); moving.setAmount(0); break; }
          if (there.isSimilar(moving) && there.getAmount() < there.getMaxStackSize()) {
            int n = Math.min(moving.getAmount(), there.getMaxStackSize() - there.getAmount());
            there.setAmount(there.getAmount() + n);
            moving.setAmount(moving.getAmount() - n);
            if (moving.getAmount() == 0) break;
          }
        }
        event.setCurrentItem(moving.getAmount() > 0 ? moving : null);
        savePot(pot);
      }
      return;
    }
    if (raw == MEAL) {
      // the meal can be taken, never put in
      ItemStack cursor = event.getCursor();
      if (cursor != null && !cursor.isEmpty() && !event.isShiftClick()) event.setCancelled(true);
      else Bukkit.getScheduler().runTask(plugin, () -> savePot(pot));
      return;
    }
    if (raw == BOOK) {
      event.setCancelled(true);
      Player player = (Player) event.getWhoClicked();
      Bukkit.getScheduler().runTask(plugin, () -> { player.closeInventory(); recipeBook(player); });
      return;
    }
    if (!isInput(raw)) { event.setCancelled(true); return; }
    if (raw == BOWL && event.getCursor() != null && !event.getCursor().isEmpty() && !isContainer(event.getCursor())) { event.setCancelled(true); return; }
    Bukkit.getScheduler().runTask(plugin, () -> savePot(pot));
  }

  @EventHandler(ignoreCancelled = true)
  public void onPotDrag(InventoryDragEvent event) {
    if (!(event.getInventory().getHolder(false) instanceof Pot)) return;
    for (int raw : event.getRawSlots()) if (raw < 27 && (!isInput(raw) || raw == BOWL && !isContainer(event.getOldCursor()))) { event.setCancelled(true); return; }
  }

  @EventHandler
  public void onPotClose(InventoryCloseEvent event) {
    if (event.getInventory().getHolder(false) instanceof Pot pot) savePot(pot);
  }

  void saveAll() { for (Pot pot : pots.values()) savePot(pot); }

  // ---------------------------------------------------------------------------------------------------- soil

  /** How often compost is checked, and how much faster rich farmland grows things. */
  private static final long COMPOST_EVERY = 20L * 30;
  private static final double RICH_BOOST = 1.5;
  /** Compost takes about this many minutes to turn, quicker with light and water beside it. */
  private static final double COMPOST_MINUTES = 30;

  /** Block positions kept in each chunk's own data, so they're remembered across restarts. */
  private final class Spots {
    final NamespacedKey key;
    final Map<ChunkId, Set<Long>> map = new HashMap<>();
    Spots(NamespacedKey key) { this.key = key; }
    void remember(Chunk chunk) {
      long[] saved = chunk.getPersistentDataContainer().get(key, PersistentDataType.LONG_ARRAY);
      if (saved == null || saved.length == 0) return;
      Set<Long> set = new HashSet<>();
      for (long pos : saved) set.add(pos);
      map.put(id(chunk), set);
    }
    void forget(Chunk chunk) { map.remove(id(chunk)); }
  public   boolean has(Block block) { Set<Long> set = map.get(id(block.getChunk())); return set != null && set.contains(local(block)); }
    void add(Block block) { Set<Long> set = map.computeIfAbsent(id(block.getChunk()), k -> new HashSet<>()); if (set.add(local(block))) save(block.getChunk(), set); }
    void remove(Block block) { Set<Long> set = map.get(id(block.getChunk())); if (set != null && set.remove(local(block))) save(block.getChunk(), set); }
    void save(Chunk chunk, Set<Long> set) {
      PersistentDataContainer pdc = chunk.getPersistentDataContainer();
      if (set.isEmpty()) { pdc.remove(key); map.remove(id(chunk)); return; }
      pdc.set(key, PersistentDataType.LONG_ARRAY, set.stream().mapToLong(Long::longValue).toArray());
    }
  }

  /** Pieces tells us when one of our blocks is set down or broken. */
  void placedBlock(Block block, String key) { if (key.equals("organic_compost")) composting.add(block); }
  void brokeBlock(Block block) { composting.remove(block); }

  /** Each compost block may turn into Rich Soil: faster in light and next to water. */
  private void rot() {
    ThreadLocalRandom random = ThreadLocalRandom.current();
    for (var entry : new ArrayList<>(composting.map.entrySet())) {
      World world = Bukkit.getWorld(entry.getKey().world());
      long key = entry.getKey().key();
      int cx = (int) key, cz = (int) (key >> 32);
      if (world == null || !world.isChunkLoaded(cx, cz)) continue;
      Chunk chunk = world.getChunkAt(cx, cz);
      for (Long pos : new ArrayList<>(entry.getValue())) {
        Block block = at(chunk, pos);
        if (plugin.pieces() == null || !"organic_compost".equals(plugin.pieces().blockKeyAt(block))) { composting.remove(block); continue; }
        double rate = 1;
        if (block.getRelative(BlockFace.UP).getLightLevel() >= 12) rate++;
        for (BlockFace f : new BlockFace[] {BlockFace.NORTH, BlockFace.SOUTH, BlockFace.EAST, BlockFace.WEST, BlockFace.DOWN})
          if (block.getRelative(f).getType() == Material.WATER) { rate++; break; }
        if (random.nextDouble() >= rate * (COMPOST_EVERY / 20.0) / (COMPOST_MINUTES * 60.0)) continue;
        composting.remove(block);
        plugin.pieces().placeAt(block, "rich_soil", 0);
        block.getWorld().spawnParticle(Particle.HAPPY_VILLAGER, block.getLocation().add(0.5, 1.1, 0.5), 8, 0.3, 0.1, 0.3);
      }
    }
  }

  /** "Organic Compost (turning)" and the like, for the look bar. */
  public String soilAt(Block block) {
    if (block.getType() == Material.FARMLAND && richLand.has(block)) return "Rich Farmland";
    return null;
  }

  /** A hoe on Rich Soil tills it into rich farmland (it looks like any farmland; the look bar tells them apart). */
  @EventHandler(priority = EventPriority.LOW)
  public void onTill(PlayerInteractEvent event) {
    if (event.getAction() != Action.RIGHT_CLICK_BLOCK || event.getClickedBlock() == null || event.getHand() != EquipmentSlot.HAND) return;
    ItemStack held = event.getItem();
    if (held == null || !held.getType().name().endsWith("_HOE")) return;
    Block block = event.getClickedBlock();
    if (plugin.pieces() == null || !"rich_soil".equals(plugin.pieces().blockKeyAt(block))) return;
    if (block.getRelative(BlockFace.UP).getType() != Material.AIR) return;
    event.setCancelled(true);
    Player player = event.getPlayer();
    if (refused(player, block)) return;
    block.setType(Material.FARMLAND, false);
    richLand.add(block);
    if (player.getGameMode() != GameMode.CREATIVE) player.damageItemStack(held, 1);
    block.getWorld().playSound(block.getLocation(), Sound.ITEM_HOE_TILL, 1f, 1f);
    player.swingHand(EquipmentSlot.HAND);
  }

  /** The game's own crops on rich farmland grow half again as fast too. */
  @EventHandler(ignoreCancelled = true)
  public void onVanillaGrow(BlockGrowEvent event) {
    Block soil = event.getBlock().getRelative(BlockFace.DOWN);
    if (soil.getType() != Material.FARMLAND || !richLand.has(soil)) return;
    if (!(event.getNewState().getBlockData() instanceof org.bukkit.block.data.Ageable age) || age.getAge() >= age.getMaximumAge()) return;
    if (ThreadLocalRandom.current().nextDouble() >= RICH_BOOST - 1) return;
    age.setAge(age.getAge() + 1);
    event.getNewState().setBlockData(age);
  }

  /** Rich farmland that dries out or is trampled goes back to Rich Soil, never plain dirt. */
  private boolean backToRichSoil(Block block) {
    if (block.getType() != Material.FARMLAND || !richLand.has(block) || plugin.pieces() == null) return false;
    richLand.remove(block);
    Bukkit.getScheduler().runTask(plugin, () -> { if (block.getType() == Material.FARMLAND || block.getType() == Material.DIRT) plugin.pieces().placeAt(block, "rich_soil", 0); });
    return true;
  }

  @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
  public void onRichFade(BlockFadeEvent event) { if (backToRichSoil(event.getBlock())) event.setCancelled(true); }

  @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
  public void onRichTrample(EntityChangeBlockEvent event) { if (event.getTo() == Material.DIRT && backToRichSoil(event.getBlock())) event.setCancelled(true); }

  @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
  public void onRichStep(PlayerInteractEvent event) {
    if (event.getAction() == Action.PHYSICAL && event.getClickedBlock() != null && backToRichSoil(event.getClickedBlock())) event.setCancelled(true);
  }

  /** Breaking rich farmland gives the Rich Soil back; a knife cuts straw from grass and ripe wheat. */
  @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
  public void onSoilBreak(BlockBreakEvent event) {
    Block block = event.getBlock();
    boolean creative = event.getPlayer().getGameMode() == GameMode.CREATIVE;
    if (block.getType() == Material.FARMLAND && richLand.has(block)) {
      richLand.remove(block);
      event.setDropItems(false);
      if (!creative && plugin.pieces() != null) block.getWorld().dropItemNaturally(block.getLocation().add(0.5, 0.5, 0.5), plugin.pieces().shopItem("piece:rich_soil", 1));
      return;
    }
    // Farmer's Delight's: a knife cuts straw from grass and tall grass now and then, and always from ripe wheat
    Material type = block.getType();
    double chance = type == Material.SHORT_GRASS || type == Material.TALL_GRASS ? 0.2
      : type == Material.WHEAT && block.getBlockData() instanceof org.bukkit.block.data.Ageable a && a.getAge() == a.getMaximumAge() ? 1.0 : 0;
    if (creative || chance == 0) return;
    ItemStack hand = event.getPlayer().getInventory().getItemInMainHand();
    if (!isKnife(hand) || !items.containsKey("straw")) return;
    if (ThreadLocalRandom.current().nextDouble() < chance) block.getWorld().dropItemNaturally(block.getLocation().add(0.5, 0.3, 0.5), item("straw", 1));
    event.getPlayer().damageItemStack(hand, 1);
  }

  // ---------------------------------------------------------------------------------------------------- feasts

  /** Whether the server's own plugin says this player can't change things here (it has told them why). */
  private boolean refused(Player player, Block block) {
    String why = plugin.hooks().refusal(player, block.getLocation());
    if (why == null) return false;
    player.sendActionBar(Component.text(why, NamedTextColor.RED));
    return true;
  }

  private static List<String> strings(JsonObject o, String field) {
    List<String> out = new ArrayList<>();
    if (o.has(field) && o.get(field).isJsonArray()) for (JsonElement e : o.getAsJsonArray(field)) out.add(e.getAsString());
    return out;
  }

  boolean isFeast(String piece) { return piece != null && feasts.containsKey(piece); }

  private int servingsLeft(ItemDisplay display, Feast feast) {
    Integer left = display.getPersistentDataContainer().get(servingsKey, PersistentDataType.INTEGER);
    return left == null ? feast.servings() : left;
  }

  private Feast feastOf(ItemDisplay display) {
    String piece = plugin.pieces() == null ? null : plugin.pieces().pieceOf(display);
    return piece == null ? null : feasts.get(piece);
  }

  /** Whether some of this feast has been eaten (then picking it up gives nothing back but its tray's bowl). */
  boolean eaten(ItemDisplay display) {
    Feast feast = feastOf(display);
    return feast != null && servingsLeft(display, feast) < feast.servings();
  }

  /** What an eaten feast leaves when it's picked up: the bowl its tray was made with, or nothing. */
  ItemStack leftoverDrop(ItemDisplay display) {
    Feast feast = feastOf(display);
    return feast != null && feast.leftovers() != null ? new ItemStack(Material.BOWL) : null;
  }

  /** Shows how much of a feast is left (Farmer's Delight's models for each stage). */
  private void showServings(ItemDisplay display, Feast feast, int left) {
    int gone = feast.servings() - left;
    String look = left <= 0 ? feast.leftovers() : gone > 0 && gone <= feast.looks().size() ? feast.looks().get(gone - 1) : null;
    plugin.pieces().setLook(display, look);
  }

  /** "3 of 4 servings left", for the look bar, or null. */
  public String servingsAt(Block block) {
    ItemDisplay display = plugin.pieces() == null ? null : plugin.pieces().furnitureAt(block);
    Feast feast = display == null ? null : feastOf(display);
    if (feast == null) return null;
    int left = servingsLeft(display, feast);
    if (left <= 0) return "All eaten: right-click to clear it away";
    if (feast.pie()) return left + " of " + feast.servings() + " slices left (right-click for a bite, a knife cuts a slice)";
    return left + " of " + feast.servings() + (feast.bowl() ? " servings left (use a bowl)" : " servings left");
  }

  /** Right-clicking a feast (Pieces hands it over): a serving, with a bowl for the plated ones. */
  void serveFeast(Player player, ItemDisplay display, Block block) {
    Feast feast = feastOf(display);
    if (feast == null) return;
    if (refused(player, block)) return;
    ItemStack hand = player.getInventory().getItemInMainHand();
    int had = servingsLeft(display, feast);
    // an empty tray: cleared away, giving its bowl back
    if (had <= 0) {
      plugin.pieces().remove(block, display, false);
      if (player.getGameMode() != GameMode.CREATIVE) player.getInventory().addItem(new ItemStack(Material.BOWL)).values().forEach(left -> player.getWorld().dropItemNaturally(player.getLocation(), left));
      player.playSound(block.getLocation(), Sound.BLOCK_WOOD_BREAK, 0.8f, 1.2f);
      return;
    }
    String servingId = feast.inTurn().size() >= had ? feast.inTurn().get(had - 1) : feast.serving();
    if (feast.pie() && !isKnife(hand)) {
      // a bite of pie, eaten there and then (when you're hungry)
      if (player.getFoodLevel() >= 20 && player.getGameMode() != GameMode.CREATIVE) { Text.err(player, "You're too full for pie. A knife cuts a slice to keep."); return; }
      Item def = items.get(servingId);
      if (def != null && def.food() != null) {
        Food f = def.food();
        player.setFoodLevel(Math.min(20, player.getFoodLevel() + f.nutrition()));
        player.setSaturation(Math.min(player.getFoodLevel(), player.getSaturation() + f.saturation()));
        for (int n = 0; n < f.effects().size(); n++) if (ThreadLocalRandom.current().nextFloat() < f.chances().get(n)) player.addPotionEffect(f.effects().get(n));
      }
      player.playSound(block.getLocation(), Sound.ENTITY_GENERIC_EAT, 0.8f, 0.8f);
    } else {
      if (feast.pie()) {
        if (player.getGameMode() != GameMode.CREATIVE) player.damageItemStack(hand, 1);
      } else if (feast.bowl()) {
      if (hand.getType() != Material.BOWL || tag(hand) != null) { Text.err(player, "Hold a bowl to take a serving."); return; }
      if (player.getGameMode() != GameMode.CREATIVE) hand.setAmount(hand.getAmount() - 1);
    }
      ItemStack serving = item(servingId, 1);
      if (serving == null) return;
      player.getInventory().addItem(serving).values().forEach(left -> player.getWorld().dropItemNaturally(player.getLocation(), left));
      player.playSound(block.getLocation(), Sound.ITEM_ARMOR_EQUIP_LEATHER, 0.8f, 1.2f);
    }
    player.swingHand(EquipmentSlot.HAND);
    int left = had - 1;
    if (left <= 0 && feast.leftovers() == null) {
      plugin.pieces().remove(block, display, false);
      Text.info(player, "That was the last of the " + plugin.pieces().shopName("piece:" + feast.piece()) + ".");
    } else {
      display.getPersistentDataContainer().set(servingsKey, PersistentDataType.INTEGER, left);
      showServings(display, feast, left);
    }
  }

  // ---------------------------------------------------------------------------------------------------- the cutting board

  private static final int BOARD_IN = 11, BOARD_CUT = 13;
  /** Where cut things land: up to four kinds at once (a log gives its stripped log and bark, say). */
  private static final int[] BOARD_OUTS = {15, 16, 24, 25};

  private static boolean isOut(int slot) { return Arrays.stream(BOARD_OUTS).anyMatch(s -> s == slot); }

  private static final class Board implements InventoryHolder {
    final Inventory inventory;
    Board() { this.inventory = Bukkit.createInventory(this, 27, Component.text("Cutting Board")); }
    @Override public Inventory getInventory() { return inventory; }
  }

  /** Right-clicking a cutting board (Pieces hands it over): a menu of its own, nothing kept on the board itself. */
  void openBoard(Player player) {
    Board board = new Board();
    ItemStack pane = pane();
    for (int i = 0; i < 27; i++) board.inventory.setItem(i, pane);
    board.inventory.setItem(BOARD_IN, null);
    for (int s : BOARD_OUTS) board.inventory.setItem(s, null);
    board.inventory.setItem(BOARD_CUT, cutButton());
    player.openInventory(board.inventory);
  }

  private ItemStack cutButton() {
    ItemStack button = new ItemStack(Material.SHEARS);
    ItemMeta meta = button.getItemMeta();
    meta.itemName(Component.text("Cut"));
    meta.lore(List.of(
      Component.text("Put something on the left, then cut it with", NamedTextColor.GRAY).decoration(TextDecoration.ITALIC, false),
      Component.text("a knife (or the tool it needs) from your inventory.", NamedTextColor.GRAY).decoration(TextDecoration.ITALIC, false),
      Component.text("Shift-click to cut the whole stack.", NamedTextColor.GRAY).decoration(TextDecoration.ITALIC, false)));
    meta.getPersistentDataContainer().set(itemKey, PersistentDataType.STRING, "~cut");
    button.setItemMeta(meta);
    return button;
  }

  private Cut cutFor(ItemStack item) {
    if (item == null || item.isEmpty()) return null;
    Named named = new Named(nameOf(item), item);
    for (Cut c : cuts) if (fits(c.input(), named)) return c;
    return null;
  }

  /** The tool to cut with: the one in hand, else the first in the inventory. Its slot, or -1. */
  private int toolSlot(Player player, String tool) {
    var inv = player.getInventory();
    if (isTool(tool, inv.getItemInMainHand())) return inv.getHeldItemSlot();
    ItemStack[] contents = inv.getStorageContents();
    for (int i = 0; i < contents.length; i++) if (isTool(tool, contents[i])) return i;
    return -1;
  }

  private boolean isTool(String tool, ItemStack item) {
    if (item == null || item.isEmpty()) return false;
    if (tool.equals("knife")) return isKnife(item);
    if (tag(item) != null) return false;
    Material m = item.getType();
    return switch (tool) {
      case "axe" -> org.bukkit.Tag.ITEMS_AXES.isTagged(m);
      case "pickaxe" -> org.bukkit.Tag.ITEMS_PICKAXES.isTagged(m);
      case "shovel" -> org.bukkit.Tag.ITEMS_SHOVELS.isTagged(m);
      case "hoe" -> org.bukkit.Tag.ITEMS_HOES.isTagged(m);
      case "shears" -> m == Material.SHEARS;
      default -> false;
    };
  }

  boolean isKnife(ItemStack item) {
    String id = tag(item);
    Item def = id == null ? null : items.get(id);
    return def != null && def.knife();
  }

  /** One cut: false (with a word why) when it can't. */
  private boolean cutOnce(Player player, Inventory board, boolean quiet) {
    ItemStack input = board.getItem(BOARD_IN);
    Cut cut = cutFor(input);
    if (cut == null) { if (!quiet) Text.err(player, input == null || input.isEmpty() ? "Put something to cut on the left." : "That can't be cut. /recipes shows what can."); return false; }
    int slot = toolSlot(player, cut.tool());
    if (slot < 0) {
      if (!quiet) Text.err(player, cut.tool().equals("knife") ? "You need a knife in your inventory (a stick under flint, iron, gold or diamond)."
        : "That needs " + toolWord(cut.tool()) + " in your inventory.");
      return false;
    }
    // what comes off: each result, the ones with a chance rolled now
    List<ItemStack> made = new ArrayList<>();
    for (Out o : cut.results()) {
      if (o.chance() < 1 && ThreadLocalRandom.current().nextDouble() >= o.chance()) continue;
      ItemStack it = stack(o.id(), o.count());
      if (it != null) made.add(it);
    }
    // all of it has to fit in the out slots
    ItemStack[] outs = new ItemStack[BOARD_OUTS.length];
    for (int i = 0; i < outs.length; i++) { ItemStack it = board.getItem(BOARD_OUTS[i]); outs[i] = it == null || it.isEmpty() ? null : it.clone(); }
    for (ItemStack it : made) {
      boolean placed = false;
      for (int i = 0; i < outs.length && !placed; i++)
        if (outs[i] != null && outs[i].isSimilar(it) && outs[i].getAmount() + it.getAmount() <= outs[i].getMaxStackSize()) { outs[i].setAmount(outs[i].getAmount() + it.getAmount()); placed = true; }
      for (int i = 0; i < outs.length && !placed; i++) if (outs[i] == null) { outs[i] = it.clone(); placed = true; }
      if (!placed) { if (!quiet) Text.err(player, "Take what's cut out first."); return false; }
    }
    input.setAmount(input.getAmount() - 1);
    board.setItem(BOARD_IN, input.getAmount() > 0 ? input : null);
    for (int i = 0; i < outs.length; i++) board.setItem(BOARD_OUTS[i], outs[i]);
    if (player.getGameMode() != GameMode.CREATIVE) {
      var inv = player.getInventory();
      inv.setItem(slot, player.damageItemStack(inv.getItem(slot), 1));
    }
    return true;
  }

  @EventHandler(ignoreCancelled = true)
  public void onBoardClick(InventoryClickEvent event) {
    if (!(event.getInventory().getHolder(false) instanceof Board board)) return;
    Player player = (Player) event.getWhoClicked();
    int raw = event.getRawSlot();
    if (raw >= 27) {
      // shift-clicking something onto the board
      if (event.isShiftClick()) {
        event.setCancelled(true);
        ItemStack moving = event.getCurrentItem();
        ItemStack there = board.inventory.getItem(BOARD_IN);
        if (moving == null || moving.isEmpty()) return;
        if (there == null || there.isEmpty()) { board.inventory.setItem(BOARD_IN, moving.clone()); event.setCurrentItem(null); }
        else if (there.isSimilar(moving)) {
          int n = Math.min(moving.getAmount(), there.getMaxStackSize() - there.getAmount());
          there.setAmount(there.getAmount() + n);
          moving.setAmount(moving.getAmount() - n);
          event.setCurrentItem(moving.getAmount() > 0 ? moving : null);
        }
      }
      return;
    }
    if (raw == BOARD_IN) return;
    if (isOut(raw)) {
      ItemStack cursor = event.getCursor();
      if (cursor != null && !cursor.isEmpty() && !event.isShiftClick()) event.setCancelled(true);
      return;
    }
    event.setCancelled(true);
    if (raw != BOARD_CUT) return;
    int done = 0;
    if (cutOnce(player, board.inventory, false)) done++;
    if (event.isShiftClick()) while (done < 64 && cutOnce(player, board.inventory, true)) done++;
    if (done > 0) player.playSound(player.getLocation(), Sound.ITEM_AXE_STRIP, 0.8f, 1.4f);
  }

  @EventHandler(ignoreCancelled = true)
  public void onBoardDrag(InventoryDragEvent event) {
    if (!(event.getInventory().getHolder(false) instanceof Board)) return;
    for (int raw : event.getRawSlots()) if (raw < 27 && raw != BOARD_IN) { event.setCancelled(true); return; }
  }

  /** Nothing stays on the board: what's on it goes back to the player. */
  @EventHandler
  public void onBoardClose(InventoryCloseEvent event) {
    if (!(event.getInventory().getHolder(false) instanceof Board board)) return;
    Player player = (Player) event.getPlayer();
    for (int s : new int[] {BOARD_IN, BOARD_OUTS[0], BOARD_OUTS[1], BOARD_OUTS[2], BOARD_OUTS[3]}) {
      ItemStack it = board.inventory.getItem(s);
      if (it == null || it.isEmpty()) continue;
      board.inventory.setItem(s, null);
      player.getInventory().addItem(it).values().forEach(left -> player.getWorld().dropItemNaturally(player.getLocation(), left));
    }
  }

  // ---------------------------------------------------------------------------------------------------- keeping our items ours

  @EventHandler
  public void onCraft(PrepareItemCraftEvent event) {
    // our own recipes take our items; nothing else does (they're paper underneath)
    if (event.getRecipe() instanceof org.bukkit.Keyed keyed && keyed.getKey().getNamespace().equals(KowsDelight.NS)) return;
    for (ItemStack item : event.getInventory().getMatrix()) if (tag(item) != null) { event.getInventory().setResult(null); return; }
  }

  /** A crafter would take our items for the paper they're made of. */
  @EventHandler(ignoreCancelled = true)
  public void onCrafter(org.bukkit.event.block.CrafterCraftEvent event) {
    if (event.getRecipe().getKey().getNamespace().equals(KowsDelight.NS)) return;
    if (!(event.getBlock().getState(false) instanceof org.bukkit.block.Crafter crafter)) return;
    for (ItemStack item : crafter.getInventory().getContents()) if (tag(item) != null) { event.setCancelled(true); return; }
  }

  @EventHandler(ignoreCancelled = true)
  public void onTrade(InventoryClickEvent event) {
    if (!(event.getInventory() instanceof MerchantInventory)) return;
    if (tag(event.getCurrentItem()) != null || tag(event.getCursor()) != null) event.setCancelled(true);
  }
}
