package gg.kow.delight;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;

import org.bukkit.GameMode;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.Particle;
import org.bukkit.Sound;
import org.bukkit.attribute.Attribute;
import org.bukkit.entity.AbstractHorse;
import org.bukkit.entity.EntityType;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;
import org.bukkit.entity.Snowball;
import org.bukkit.entity.Tameable;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.entity.EntityDamageByEntityEvent;
import org.bukkit.event.entity.ProjectileHitEvent;
import org.bukkit.event.player.PlayerInteractEntityEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.player.PlayerItemConsumeEvent;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.inventory.ItemStack;
import org.bukkit.persistence.PersistentDataType;
import org.bukkit.potion.PotionEffect;
import org.bukkit.potion.PotionEffectType;

/**
 * Farmer's Delight's foods that do more than fill you up:
 *
 * - Milk Bottle takes away one of your effects at random (a bucket of milk takes them all).
 * - Melon Juice heals a heart; a Melon Popsicle puts you out if you're burning.
 * - Rotten Tomatoes are thrown, and splat on whatever they hit without hurting it.
 * - Dog Food heals a tamed wolf to full and makes it quick, strong and tough for 5 minutes; Horse Feed does the same
 *   for a tamed horse, donkey or mule, making it fast and springy.
 */
final class Foods implements Listener {
  private static final Set<EntityType> HORSES = Set.of(EntityType.HORSE, EntityType.DONKEY, EntityType.MULE);
  private static final int FIVE_MINUTES = 6000;

  private final KowsDelight plugin;
  private final NamespacedKey tomatoKey;

  Foods(KowsDelight plugin) {
    this.plugin = plugin;
    this.tomatoKey = KowsDelight.key("rotten_tomato");
  }

  private String tag(ItemStack item) { return plugin.kitchen() == null ? null : plugin.kitchen().tag(item); }

  @EventHandler(ignoreCancelled = true)
  public void onConsume(PlayerItemConsumeEvent event) {
    String id = tag(event.getItem());
    if (id == null) return;
    Player player = event.getPlayer();
    switch (id) {
      case "milk_bottle" -> {
        List<PotionEffectType> active = new ArrayList<>();
        for (PotionEffect fx : player.getActivePotionEffects()) active.add(fx.getType());
        if (!active.isEmpty()) player.removePotionEffect(active.get(ThreadLocalRandom.current().nextInt(active.size())));
      }
      case "melon_juice" -> player.heal(2.0);
      case "melon_popsicle" -> player.setFireTicks(0);
      default -> { }
    }
  }

  // ---------------------------------------------------------------------------------------------------- rotten tomatoes

  @EventHandler(priority = EventPriority.HIGH)
  public void onThrow(PlayerInteractEvent event) {
    if (event.getHand() != EquipmentSlot.HAND || (event.getAction() != Action.RIGHT_CLICK_AIR && event.getAction() != Action.RIGHT_CLICK_BLOCK)) return;
    ItemStack held = event.getItem();
    if (!"rotten_tomato".equals(tag(held))) return;
    event.setCancelled(true);
    Player player = event.getPlayer();
    Snowball tomato = player.launchProjectile(Snowball.class);
    tomato.setItem(held.asOne());
    tomato.getPersistentDataContainer().set(tomatoKey, PersistentDataType.BYTE, (byte) 1);
    player.getWorld().playSound(player.getLocation(), Sound.ENTITY_SNOWBALL_THROW, 0.5f, 0.4f / (ThreadLocalRandom.current().nextFloat() * 0.4f + 0.8f));
    if (player.getGameMode() != GameMode.CREATIVE) held.setAmount(held.getAmount() - 1);
    player.swingHand(EquipmentSlot.HAND);
  }

  private boolean isTomato(org.bukkit.entity.Entity entity) {
    return entity instanceof Snowball s && s.getPersistentDataContainer().has(tomatoKey, PersistentDataType.BYTE);
  }

  @EventHandler
  public void onSplat(ProjectileHitEvent event) {
    if (!isTomato(event.getEntity())) return;
    var at = event.getEntity().getLocation();
    at.getWorld().spawnParticle(Particle.ITEM, at, 8, 0.1, 0.1, 0.1, 0.08, ((Snowball) event.getEntity()).getItem());
    at.getWorld().playSound(at, Sound.BLOCK_SLIME_BLOCK_BREAK, 1f, 1f + (ThreadLocalRandom.current().nextFloat() - ThreadLocalRandom.current().nextFloat()) * 0.2f);
  }

  /** A rotten tomato only splats: no harm done (a snowball hurts blazes, a tomato doesn't). */
  @EventHandler(ignoreCancelled = true)
  public void onHit(EntityDamageByEntityEvent event) {
    if (isTomato(event.getDamager())) event.setDamage(0);
  }

  // ---------------------------------------------------------------------------------------------------- feeding tamed animals

  @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
  public void onFeed(PlayerInteractEntityEvent event) {
    if (event.getHand() != EquipmentSlot.HAND || !(event.getRightClicked() instanceof LivingEntity animal)) return;
    Player player = event.getPlayer();
    ItemStack held = player.getInventory().getItemInMainHand();
    String id = tag(held);
    boolean dog = "dog_food".equals(id) && animal.getType() == EntityType.WOLF && animal instanceof Tameable t && t.isTamed();
    boolean horse = "horse_feed".equals(id) && HORSES.contains(animal.getType()) && animal instanceof AbstractHorse h && h.isTamed();
    if (!dog && !horse) return;
    event.setCancelled(true);
    if (plugin.hooks().refusal(player, animal.getLocation()) != null) return;
    var max = animal.getAttribute(Attribute.MAX_HEALTH);
    if (max != null) animal.setHealth(max.getValue());
    if (dog) {
      animal.addPotionEffect(new PotionEffect(PotionEffectType.SPEED, FIVE_MINUTES, 0));
      animal.addPotionEffect(new PotionEffect(PotionEffectType.STRENGTH, FIVE_MINUTES, 0));
      animal.addPotionEffect(new PotionEffect(PotionEffectType.RESISTANCE, FIVE_MINUTES, 0));
    } else {
      animal.addPotionEffect(new PotionEffect(PotionEffectType.SPEED, FIVE_MINUTES, 1));
      animal.addPotionEffect(new PotionEffect(PotionEffectType.JUMP_BOOST, FIVE_MINUTES, 0));
    }
    animal.getWorld().playSound(animal.getLocation(), dog ? Sound.ENTITY_GENERIC_EAT : Sound.ENTITY_HORSE_EAT, 0.8f, 0.8f);
    animal.getWorld().spawnParticle(Particle.HAPPY_VILLAGER, animal.getLocation().add(0, animal.getHeight() / 2 + 0.3, 0), 6, 0.4, 0.3, 0.4);
    if (player.getGameMode() != GameMode.CREATIVE) {
      held.setAmount(held.getAmount() - 1);
      // dog food comes in a bowl
      if (dog) player.getInventory().addItem(new ItemStack(Material.BOWL)).values().forEach(left -> player.getWorld().dropItemNaturally(player.getLocation(), left));
    }
    player.swingHand(EquipmentSlot.HAND);
  }
}
