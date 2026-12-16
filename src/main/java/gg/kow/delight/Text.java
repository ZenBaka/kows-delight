package gg.kow.delight;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.event.ClickEvent;
import net.kyori.adventure.text.event.HoverEvent;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextDecoration;
import org.bukkit.Location;
import org.bukkit.command.CommandSender;

/** Kow's Delight's messages: one look for all of them. */
final class Text {
  private Text() {}

  static void ok(CommandSender to, String text) { to.sendMessage(Component.text(text, NamedTextColor.GREEN)); }
  static void info(CommandSender to, String text) { to.sendMessage(Component.text(text, NamedTextColor.GRAY)); }
  static void err(CommandSender to, String text) { to.sendMessage(Component.text(text, NamedTextColor.RED)); }

  /** A clickable word in chat (Java players; Bedrock players can't click chat, so they also get a form). */
  static Component button(String label, NamedTextColor color, String command, String hover) {
    return Component.text("[" + label + "]", color, TextDecoration.BOLD)
      .clickEvent(ClickEvent.runCommand(command))
      .hoverEvent(HoverEvent.showText(Component.text(hover)));
  }

  /** Minutes and seconds, as 3:05. */
  static String clock(int seconds) { return seconds / 60 + ":" + String.format("%02d", seconds % 60); }

  /** A game material's key as words: SWEET_BERRIES is "Sweet Berries". */
  static String words(String key) {
    StringBuilder name = new StringBuilder();
    for (String w : key.toLowerCase(java.util.Locale.ROOT).split("_")) if (!w.isEmpty()) name.append(name.isEmpty() ? "" : " ").append(Character.toUpperCase(w.charAt(0))).append(w.substring(1));
    return name.toString();
  }

  static String where(Location at) {
    if (at == null || at.getWorld() == null) return "somewhere gone";
    String world = switch (at.getWorld().getEnvironment()) {
      case NETHER -> "the Nether";
      case THE_END -> "the End";
      default -> "the Overworld";
    };
    return at.getBlockX() + ", " + at.getBlockY() + ", " + at.getBlockZ() + " in " + world;
  }
}
