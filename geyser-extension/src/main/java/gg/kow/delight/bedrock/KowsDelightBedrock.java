package gg.kow.delight.bedrock;

import java.util.Map;
import java.util.UUID;
import org.geysermc.event.subscribe.Subscribe;
import org.geysermc.geyser.api.entity.custom.CustomEntityDefinition;
import org.geysermc.geyser.api.entity.data.GeyserEntityDataTypes;
import org.geysermc.geyser.api.entity.property.type.GeyserIntEntityProperty;
import org.geysermc.geyser.api.event.java.ServerSpawnEntityEvent;
import org.geysermc.geyser.api.event.lifecycle.GeyserDefineEntitiesEvent;
import org.geysermc.geyser.api.event.lifecycle.GeyserDefineEntityPropertiesEvent;
import org.geysermc.geyser.api.extension.Extension;
import org.geysermc.geyser.api.util.Identifier;

/**
 * The Bedrock add-on: Bedrock has no item displays (and Geyser doesn't translate
 * them), so the furniture (an item display showing the piece's model, over a barrier) would be invisible there.
 * KowsDelight gives each piece a carrier, a marker armor stand only Bedrock players are sent, and Geyser spawns it for
 * them as our own entity, kowsdelight:furniture, from the Bedrock pack the builder makes, its piece and wood picked by two
 * properties.
 *
 * Which carriers are furniture, and what they are, comes from KowsDelight (a Paper plugin in the same server) through a
 * map it keeps in the system properties ("kowsdelight.furniture": display UUID to {piece, wood}), since Geyser loads
 * this add-on apart from Paper's plugins and it can't see their classes. Uses Geyser's Entity API, which Geyser
 * still marks experimental: check this after Geyser updates.
 */
public final class KowsDelightBedrock implements Extension {
  private static final Identifier FURNITURE = Identifier.of("kowsdelight", "furniture");
  // Geyser doesn't translate item displays, so KowsDelight gives each piece a carrier armor stand shown only to Bedrock
  // players: that's what arrives here and becomes the furniture
  private static final Identifier ARMOR_STAND = Identifier.of("minecraft", "armor_stand");

  private CustomEntityDefinition furniture;
  private GeyserIntEntityProperty piece;
  private GeyserIntEntityProperty wood;
  // said once each, so the log shows how far it got without filling up
  private boolean saidNoMap, saidShown;

  @Subscribe
  public void onDefineEntities(GeyserDefineEntitiesEvent event) {
    furniture = CustomEntityDefinition.of(FURNITURE);
    event.register(furniture);
    logger().info("Bedrock furniture: the kowsdelight:furniture entity is registered");
  }

  @Subscribe
  public void onDefineProperties(GeyserDefineEntityPropertiesEvent event) {
    piece = event.registerIntegerProperty(FURNITURE, Identifier.of("kowsdelight", "piece"), 0, 255, 0);
    wood = event.registerIntegerProperty(FURNITURE, Identifier.of("kowsdelight", "wood"), 0, 31, 0);
    logger().info("Bedrock furniture: its piece and wood properties are registered");
  }

  @SuppressWarnings("unchecked")
  private static Map<UUID, int[]> shared() {
    Object map = System.getProperties().get("kowsdelight.furniture");
    return map instanceof Map<?, ?> m ? (Map<UUID, int[]>) m : null;
  }

  @Subscribe
  public void onSpawn(ServerSpawnEntityEvent event) {
    if (furniture == null || piece == null || !event.entityType().is(ARMOR_STAND)) return;
    Map<UUID, int[]> map = shared();
    if (map == null && !saidNoMap) {
      saidNoMap = true;
      logger().warning("Bedrock furniture: KowsDelight's furniture list isn't there (is KowsDelight running with furniture on?)");
    }
    int[] what = map == null || event.uuid() == null ? null : map.get(event.uuid());
    if (what == null) return;
    event.definition(furniture);
    if (!saidShown) {
      saidShown = true;
      logger().info("Bedrock furniture: showing piece " + what[0] + " to a Bedrock player (and every piece after it, without saying)");
    }
    event.preSpawnConsumer(entity -> {
      entity.updateProperty(piece, what[0]);
      entity.updateProperty(wood, what[1]);
      // no hitbox of its own, so clicks reach the barrier underneath
      entity.override(GeyserEntityDataTypes.WIDTH, 0.0f);
      entity.override(GeyserEntityDataTypes.HEIGHT, 0.0f);
    });
  }
}
