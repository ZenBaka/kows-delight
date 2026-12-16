package gg.kow.delight;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.bukkit.Bukkit;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerJoinEvent;

/**
 * The plugin sets itself up: its jar carries the piece list, the packs, Geyser's mappings and the Bedrock add-on under
 * `release/`, put where they belong before Geyser reads its folders. A jar built without them (for a server whose own
 * install script does this job) leaves everything alone.
 *
 * Two of Paper's settings have to be on, or the custom blocks change by themselves. They're another program's settings,
 * so the plugin only asks: `/kowsdelight setup` switches them on.
 */
final class Setup implements Listener {
  private static final UUID PACK_ID = UUID.fromString("3d5e6c0a-5a53-4b0f-8a3e-6f1f7c9d2b10");
  /** Where each version's Java pack is downloaded from. */
  private static final String PACKS = "https://github.com/ZenBaka/kows-delight/releases/download/";
  private static final List<String> PAPER_KEYS = List.of("disable-noteblock-updates", "disable-tripwire-updates");
  private static final List<String> GEYSER_KEYS = List.of("enable-custom-content");

  private final KowsDelight plugin;
  private String url, sha1;

  Setup(KowsDelight plugin) { this.plugin = plugin; }

  /** Whether this jar carries its packs. */
  boolean release() { return plugin.getResource("release/pieces.json") != null; }

  private File plugins() { return plugin.getDataFolder().getParentFile(); }
  private File geyser() { return new File(plugins(), "Geyser-Spigot"); }
  private static File paperGlobal() { return new File("config/paper-global.yml"); }

  /** Before Geyser loads (plugin.yml's loadbefore): everything in its place. */
  void files() {
    if (!release()) return;
    try {
      put("pieces.json", new File(plugin.getDataFolder(), "pieces.json"));
      put("kowsdelight-java.zip", new File(plugin.getDataFolder(), "packs/KowsDelight-Java.zip"));
      put("kowsdelight-bedrock.mcpack", new File(plugin.getDataFolder(), "packs/KowsDelight-Bedrock.mcpack"));
      if (geyserHere()) {
        put("kowsdelight-bedrock.mcpack", new File(geyser(), "packs/KowsDelight.mcpack"));
        put("geyser/kowsdelight-blocks.json", new File(geyser(), "custom_mappings/kowsdelight-blocks.json"));
        put("geyser/kowsdelight-items.json", new File(geyser(), "custom_mappings/kowsdelight-items.json"));
        put("geyser/KowsDelightBedrock.jar", new File(geyser(), "extensions/KowsDelightBedrock.jar"));
      }
      String version = plugin.getPluginMeta().getVersion();
      url = PACKS + "v" + version + "/KowsDelight-Java-" + version + ".zip";
      sha1 = new String(read("kowsdelight-java.sha1"), StandardCharsets.UTF_8).trim();
    } catch (IOException | RuntimeException err) {
      plugin.getLogger().severe("Couldn't put Kow's Delight's files in place: " + err.getMessage());
    }
  }

  /** Geyser's folder, or its jar on a first start. */
  private boolean geyserHere() {
    if (geyser().isDirectory()) return true;
    String[] jars = plugins().list((dir, name) -> name.toLowerCase(java.util.Locale.ROOT).matches("geyser.*\\.jar"));
    return jars != null && jars.length > 0;
  }

  private byte[] read(String name) throws IOException {
    try (InputStream in = plugin.getResource("release/" + name)) {
      if (in == null) throw new IOException(name + " isn't in the jar");
      return in.readAllBytes();
    }
  }

  private void put(String name, File to) throws IOException {
    byte[] bytes = read(name);
    if (to.isFile() && Arrays.equals(Files.readAllBytes(to.toPath()), bytes)) return;
    Files.createDirectories(to.toPath().getParent());
    Files.write(to.toPath(), bytes);
  }

  /** Once the server is up: says what still needs doing, in the console. */
  void check() {
    if (!release()) return;
    if (!missing().isEmpty()) {
      plugin.getLogger().warning("Kow's Delight isn't finished setting up: " + String.join(", ", missing()) + ".");
      plugin.getLogger().warning("Run \"kowsdelight setup\" here, then restart the server. Until then its blocks and crops can change by themselves.");
    }
  }

  /** The settings that have to be on and aren't. */
  private List<String> missing() {
    List<String> out = new ArrayList<>();
    for (String key : off(text(paperGlobal()), PAPER_KEYS)) out.add(key + " is off in config/paper-global.yml");
    if (geyserHere()) for (String key : off(text(new File(geyser(), "config.yml")), GEYSER_KEYS)) out.add(key + " is off in Geyser's config.yml");
    return out;
  }

  /** `/kowsdelight setup` */
  void run(CommandSender sender) {
    if (!release()) { Text.info(sender, "This build is set up by its own install script."); return; }
    if (missing().isEmpty()) { Text.info(sender, "Everything Kow's Delight needs is switched on."); return; }
    try {
      turnOn(paperGlobal(), PAPER_KEYS);
      if (geyserHere()) turnOn(new File(geyser(), "config.yml"), GEYSER_KEYS);
    } catch (IOException err) {
      Text.err(sender, "Couldn't change the settings: " + err.getMessage());
      return;
    }
    List<String> left = missing();
    if (left.isEmpty()) Text.info(sender, "Done. Restart the server to finish (a reload isn't enough).");
    else Text.err(sender, "Still to do by hand: " + String.join(", ", left) + ".");
  }

  private static void turnOn(File file, List<String> keys) throws IOException {
    if (!file.isFile()) return;
    String before = Files.readString(file.toPath()), after = switchedOn(before, keys);
    if (!after.equals(before)) Files.writeString(file.toPath(), after);
  }

  private static String text(File file) {
    try { return file.isFile() ? Files.readString(file.toPath()) : ""; }
    catch (IOException err) { return ""; }
  }

  private static Pattern line(String key) { return Pattern.compile("(?m)^([ \\t]*" + Pattern.quote(key) + ":[ \\t]*)false\\b"); }

  /** Which of these settings say false in a config file's text. One that isn't there is left alone. */
  static List<String> off(String text, List<String> keys) { return keys.stream().filter(k -> line(k).matcher(text).find()).toList(); }

  /** A config file's text with these settings on, and nothing else in it touched. */
  static String switchedOn(String text, List<String> keys) {
    for (String key : keys) text = line(key).matcher(text).replaceAll(m -> Matcher.quoteReplacement(m.group(1) + "true"));
    return text;
  }

  /** Java players get the pack on joining, beside any the server already sends. Bedrock players have theirs from Geyser. */
  @EventHandler
  public void onJoin(PlayerJoinEvent event) {
    Player player = event.getPlayer();
    if (player.hasPermission("kowsdelight.admin") && !missing().isEmpty())
      Text.err(player, "Kow's Delight isn't finished setting up. Run /kowsdelight setup, then restart the server.");
    var config = plugin.getConfig();
    if (!config.getBoolean("resource-pack.send", true) || plugin.menus().isBedrock(player)) return;
    String own = config.getString("resource-pack.url", "");
    boolean ours = own == null || own.isBlank();
    String from = ours ? url : own, hash = ours ? sha1 : config.getString("resource-pack.sha1", "");
    if (from == null) return;
    byte[] sum = hash != null && hash.matches("[0-9a-fA-F]{40}") ? HexFormat.of().parseHex(hash) : null;
    player.addResourcePack(PACK_ID, from, sum, config.getString("resource-pack.prompt", ""), config.getBoolean("resource-pack.required", true));
  }
}
