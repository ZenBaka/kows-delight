package gg.kow.delight;

import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.inventory.InventoryOpenEvent;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.ItemStack;

/**
 * Items made before their names became Farmer's Delight's are made again under the new name,
 * the same number of them, when a player joins (their inventory and ender chest) and when any container is opened, so
 * recipes, the pot and the shop all know them.
 */
final class Renewal implements Listener {
  private final KowsDelight plugin;

  Renewal(KowsDelight plugin) { this.plugin = plugin; }

  @EventHandler
  public void onJoin(PlayerJoinEvent event) {
    Player player = event.getPlayer();
    renew(player.getInventory());
    renew(player.getEnderChest());
  }

  @EventHandler
  public void onOpen(InventoryOpenEvent event) { renew(event.getInventory()); }

  private void renew(Inventory inventory) {
    ItemStack[] contents = inventory.getContents();
    boolean changed = false;
    for (int i = 0; i < contents.length; i++) {
      ItemStack fresh = renewed(contents[i]);
      if (fresh != null) { contents[i] = fresh; changed = true; }
    }
    if (changed) inventory.setContents(contents);
  }

  private ItemStack renewed(ItemStack item) {
    if (item == null) return null;
    ItemStack fresh = plugin.kitchen() == null ? null : plugin.kitchen().renewed(item);
    if (fresh == null && plugin.pieces() != null) fresh = plugin.pieces().renewed(item);
    return fresh;
  }
}
