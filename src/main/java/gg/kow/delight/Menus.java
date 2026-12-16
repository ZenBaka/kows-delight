package gg.kow.delight;

import io.papermc.paper.event.player.AsyncChatEvent;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextDecoration;
import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.event.inventory.InventoryDragEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.ItemFlag;
import org.bukkit.inventory.InventoryHolder;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;

/**
 * One description of a menu, drawn two ways: Bedrock players (Floodgate) get Bedrock's own forms, with big buttons
 * and a keyboard for text; Java players get a chest menu, and type text in chat. Nothing else in the plugin needs to
 * know which edition a player is on.
 */
final class Menus implements Listener {
  /** A menu button. `bedrockIcon` is a texture path in Bedrock's own resources (null for none). */
  record Button(String label, Material javaIcon, String bedrockIcon, Consumer<Player> action) {}

  /** The chest a Java menu is drawn in, holding what each slot does. */
  private static final class Chest implements InventoryHolder {
    final List<Button> buttons;
    Inventory inventory;
    Chest(List<Button> buttons) { this.buttons = buttons; }
    @Override public Inventory getInventory() { return inventory; }
  }

  private final KowsDelight plugin;
  private final BedrockForms forms;
  // Java players typing an answer in chat: what to do with it
  private final Map<UUID, Consumer<String>> asking = new ConcurrentHashMap<>();

  Menus(KowsDelight plugin) {
    this.plugin = plugin;
    this.forms = Bukkit.getPluginManager().isPluginEnabled("floodgate") ? BedrockForms.create() : null;
  }

  boolean bedrock() { return forms != null; }

  boolean isBedrock(Player player) {
    return forms != null && forms.isBedrock(player.getUniqueId());
  }

  /** A menu of buttons, with a line of text above them. */
  void open(Player player, String title, String body, List<Button> buttons) {
    if (isBedrock(player)) {
      forms.simple(player.getUniqueId(), title, body, buttons, i -> run(player, buttons.get(i)));
      return;
    }
    // a chest has room for 54: more than that goes over pages
    if (buttons.size() > 54) { page(player, title, buttons, 0); if (body != null && !body.isEmpty()) Text.info(player, body); return; }
    Chest chest = new Chest(buttons);
    int size = Math.min(54, Math.max(9, (buttons.size() + 8) / 9 * 9));
    Inventory inventory = Bukkit.createInventory(chest, size, Component.text(title));
    chest.inventory = inventory;
    for (int i = 0; i < buttons.size() && i < size; i++) inventory.setItem(i, icon(buttons.get(i)));
    player.openInventory(inventory);
    if (body != null && !body.isEmpty()) Text.info(player, body);
  }

  /** One page of a long Java menu: 45 buttons, and the ways back and on in the bottom row. */
  private void page(Player player, String title, List<Button> buttons, int page) {
    int pages = (buttons.size() + 44) / 45;
    List<Button> shown = new java.util.ArrayList<>(buttons.subList(page * 45, Math.min(buttons.size(), page * 45 + 45)));
    while (shown.size() < 54) shown.add(null);
    if (page > 0) shown.set(45, new Button("Previous page", Material.ARROW, null, p -> page(p, title, buttons, page - 1)));
    if (page < pages - 1) shown.set(53, new Button("Next page", Material.ARROW, null, p -> page(p, title, buttons, page + 1)));
    Chest chest = new Chest(shown);
    Inventory inventory = Bukkit.createInventory(chest, 54, Component.text(title + " (" + (page + 1) + " of " + pages + ")"));
    chest.inventory = inventory;
    for (int i = 0; i < 54; i++) if (shown.get(i) != null) inventory.setItem(i, icon(shown.get(i)));
    player.openInventory(inventory);
  }

  /** A yes or no question. */
  void confirm(Player player, String title, String question, String yes, String no, Runnable onYes) {
    if (isBedrock(player)) {
      forms.modal(player.getUniqueId(), title, question, yes, no, accepted -> {
        if (accepted) Bukkit.getScheduler().runTask(plugin, onYes);
      });
      return;
    }
    open(player, title, question, List.of(
      new Button(yes, Material.LIME_WOOL, null, p -> onYes.run()),
      new Button(no, Material.RED_WOOL, null, p -> {})));
  }

  /** A line of text from the player: Bedrock's keyboard, or the next thing a Java player says in chat. */
  void ask(Player player, String title, String label, String placeholder, Consumer<String> then) {
    if (isBedrock(player)) {
      forms.input(player.getUniqueId(), title, label, placeholder, text -> Bukkit.getScheduler().runTask(plugin, () -> then.accept(text)));
      return;
    }
    player.closeInventory();
    asking.put(player.getUniqueId(), then);
    Text.info(player, label + " Type it in chat, or type cancel.");
    UUID id = player.getUniqueId();
    Bukkit.getScheduler().runTaskLater(plugin, () -> { if (asking.remove(id, then)) Text.info(player, "Stopped waiting for an answer."); }, 20L * 60);
  }

  /** Lines of text to change, on Bedrock only (a sign's four). An empty one is allowed. */
  void lines(Player player, String title, String[] now, Consumer<List<String>> then) {
    forms.lines(player.getUniqueId(), title, now, lines -> Bukkit.getScheduler().runTask(plugin, () -> { if (player.isOnline()) then.accept(lines); }));
  }

  private void run(Player player, Button button) {
    Bukkit.getScheduler().runTask(plugin, () -> button.action().accept(player));
  }

  private static ItemStack icon(Button button) {
    ItemStack item = new ItemStack(button.javaIcon() == null ? Material.PAPER : button.javaIcon());
    ItemMeta meta = item.getItemMeta();
    // a chest menu's item name is one line (a line break shows as a box), so the rest of the label goes under it
    String[] lines = button.label().split("\n");
    meta.displayName(Component.text(lines[0], NamedTextColor.WHITE).decoration(TextDecoration.ITALIC, false));
    if (lines.length > 1) {
      List<Component> lore = new java.util.ArrayList<>();
      for (int i = 1; i < lines.length; i++) lore.add(Component.text(lines[i], NamedTextColor.GRAY).decoration(TextDecoration.ITALIC, false));
      meta.lore(lore);
    }
    // no "When in Main Hand: Attack Damage" under a shovel or sword used as an icon
    meta.setAttributeModifiers(com.google.common.collect.ImmutableMultimap.of());
    meta.addItemFlags(ItemFlag.HIDE_ATTRIBUTES);
    item.setItemMeta(meta);
    return item;
  }

  @EventHandler(priority = EventPriority.HIGHEST)
  public void onClick(InventoryClickEvent event) {
    if (!(event.getInventory().getHolder(false) instanceof Chest chest)) return;
    event.setCancelled(true);
    if (event.getClickedInventory() != event.getInventory() || !(event.getWhoClicked() instanceof Player player)) return;
    int slot = event.getSlot();
    if (slot < 0 || slot >= chest.buttons.size()) return;
    Button button = chest.buttons.get(slot);
    if (button == null) return;
    player.closeInventory();
    run(player, button);
  }

  @EventHandler(priority = EventPriority.HIGHEST)
  public void onDrag(InventoryDragEvent event) {
    if (event.getInventory().getHolder(false) instanceof Chest) event.setCancelled(true);
  }

  @EventHandler(priority = EventPriority.LOWEST)
  public void onChat(AsyncChatEvent event) {
    Consumer<String> then = asking.remove(event.getPlayer().getUniqueId());
    if (then == null) return;
    event.setCancelled(true);
    String text = event.signedMessage().message().trim();
    Player player = event.getPlayer();
    Bukkit.getScheduler().runTask(plugin, () -> {
      if (text.equalsIgnoreCase("cancel")) Text.info(player, "Cancelled.");
      else then.accept(text);
    });
  }

  @EventHandler
  public void onQuit(PlayerQuitEvent event) {
    asking.remove(event.getPlayer().getUniqueId());
  }
}
