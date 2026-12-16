package gg.kow.delight;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import org.bukkit.NamespacedKey;
import org.bukkit.command.PluginCommand;
import org.bukkit.entity.Player;
import org.bukkit.event.Listener;
import org.bukkit.plugin.java.JavaPlugin;

/**
 * Kow's Delight: a Farmer's Delight port for Paper. Farmer's Delight is vectorwing's mod, MIT
 * licensed; its notice is LICENSE-FarmersDelight.txt in this jar. This plugin keeps the crops, kitchen and the furniture
 * engine they sit on (pieces: custom blocks on note block states, furniture on barriers with item displays), for Java
 * and Bedrock alike. A server's own plugin can add land protection and pieces of its own through {@link Hooks}.
 */
public final class KowsDelight extends JavaPlugin {
  /**
   * Every key this plugin saves (items, chunks, entities) is in this namespace. Worlds are full of it, so it stays.
   */
  public static final String NS = "kowsdelight";

  private Pieces pieces;
  private Kitchen kitchen;
  private Appliances appliances;
  private Plants plants;
  private Building building;
  private Menus menus;
  private final Setup setup = new Setup(this);
  private Hooks hooks = new Hooks() {};

  static NamespacedKey key(String name) { return new NamespacedKey(NS, name); }

  @Override
  public void onLoad() { setup.files(); }

  @Override
  public void onEnable() {
    saveDefaultConfig();
    menus = new Menus(this);
    getServer().getPluginManager().registerEvents(menus, this);
    if (getConfig().getBoolean("furniture", true)) {
      pieces = new Pieces(this);
      listen(pieces);
      pieces.shareLoaded();
      appliances = new Appliances(this);
      listen(appliances);
    }
    if (getConfig().getBoolean("kitchen.enabled", true)) {
      kitchen = new Kitchen(this);
      if (kitchen.any()) { listen(kitchen); kitchen.loadPots(); } else kitchen = null;
      if (kitchen != null) listen(new Foods(this));
      if (kitchen != null && pieces != null && pieces.buildingStates() != null) { building = new Building(this, pieces.buildingStates()); listen(building); }
      if (kitchen != null && kitchen.plantsData() != null) {
        try { plants = new Plants(this, kitchen.plantsData()); listen(plants); }
        catch (RuntimeException err) { getLogger().severe("Couldn't read the plants from pieces.json: " + err.getMessage()); }
      }
    }
    listen(new Renewal(this));
    if (setup.release()) { listen(setup); setup.check(); }
    Kitchen book = kitchen;
    command("recipes", (sender, cmd, label, args) -> {
      if (!(sender instanceof Player player)) { Text.err(sender, "That's for players."); return true; }
      if (book == null) { Text.err(sender, "The kitchen is switched off on this server."); return true; }
      book.recipeBook(player);
      return true;
    });
    command("kowsdelight", (sender, cmd, label, args) -> {
      if (args.length > 0 && args[0].equalsIgnoreCase("items") && sender instanceof Player player) {
        if (pieces == null) { Text.err(sender, "Furniture is switched off on this server."); return true; }
        pieces.catalog(player);
        return true;
      }
      if (args.length > 0 && args[0].equalsIgnoreCase("setup")) { setup.run(sender); return true; }
      if (args.length > 2 && args[0].equalsIgnoreCase("give")) return give(sender, args);
      Text.info(sender, "Kow's Delight, a Farmer's Delight port (Farmer's Delight by vectorwing, MIT). /kowsdelight items | give <player> <item> [wood] [count] | setup");
      return true;
    });
  }

  @Override
  public void onDisable() {
    if (kitchen != null) kitchen.saveAll();
    if (appliances != null) appliances.saveAll();
  }

  /** Hands out an item by its key (a kitchen item, else a piece): `/kowsdelight give`, and for other plugins. */
  public boolean give(org.bukkit.command.CommandSender sender, String[] args) {
    if (kitchen != null && kitchen.has(args[2].toLowerCase(java.util.Locale.ROOT))) return kitchen.give(sender, args);
    if (pieces == null) { Text.err(sender, "Furniture is switched off on this server."); return true; }
    return pieces.give(sender, args);
  }

  private void listen(Listener listener) { getServer().getPluginManager().registerEvents(listener, this); }

  private void command(String name, org.bukkit.command.CommandExecutor run) {
    PluginCommand command = getCommand(name);
    if (command != null) command.setExecutor(run);
  }

  /** Null while furniture is switched off. */
  public Pieces pieces() { return pieces; }
  /** Null while the kitchen is switched off (or the packs aren't built yet). */
  public Kitchen kitchen() { return kitchen; }
  /** Null while furniture is switched off: the stove, skillet, cabinets and baskets. */
  Appliances appliances() { return appliances; }
  /** Null while the kitchen is off: rope, wild crops, mushroom colonies, knife drops. */
  Plants plants() { return plants; }
  /** Null while the kitchen is off: rugs, nets, mats, rope fences and gates, canvas signs. */
  Building building() { return building; }
  Menus menus() { return menus; }
  Hooks hooks() { return hooks; }

  /** A server's own plugin sets these once, when it starts. */
  public void setHooks(Hooks hooks) { this.hooks = hooks == null ? new Hooks() {} : hooks; }
}
