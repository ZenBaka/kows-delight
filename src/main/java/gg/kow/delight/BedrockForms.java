package gg.kow.delight;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.function.IntConsumer;
import org.geysermc.cumulus.form.CustomForm;
import org.geysermc.cumulus.form.ModalForm;
import org.geysermc.cumulus.form.SimpleForm;
import org.geysermc.cumulus.util.FormImage;
import org.geysermc.floodgate.api.FloodgateApi;

/**
 * Bedrock's own forms, through Floodgate. Kept in its own class so nothing loads Floodgate's classes on a server
 * without it. Form answers arrive off the main thread: callers hand them back to it.
 */
final class BedrockForms {
  private final FloodgateApi api;

  private BedrockForms(FloodgateApi api) { this.api = api; }

  static BedrockForms create() { return new BedrockForms(FloodgateApi.getInstance()); }

  boolean isBedrock(UUID id) { return api.isFloodgatePlayer(id); }

  void simple(UUID to, String title, String body, List<Menus.Button> buttons, IntConsumer clicked) {
    SimpleForm.Builder form = SimpleForm.builder().title(title).content(body == null ? "" : body);
    for (Menus.Button button : buttons) {
      if (button.bedrockIcon() != null) form.button(button.label(), FormImage.Type.PATH, button.bedrockIcon());
      else form.button(button.label());
    }
    form.validResultHandler(response -> clicked.accept(response.clickedButtonId()));
    api.sendForm(to, form);
  }

  void modal(UUID to, String title, String question, String yes, String no, Consumer<Boolean> answered) {
    api.sendForm(to, ModalForm.builder().title(title).content(question).button1(yes).button2(no)
      .validResultHandler(response -> answered.accept(response.clickedFirst())));
  }

  void input(UUID to, String title, String label, String placeholder, Consumer<String> answered) {
    api.sendForm(to, CustomForm.builder().title(title).input(label, placeholder)
      .validResultHandler(response -> {
        String text = response.asInput(0);
        if (text != null && !text.isBlank()) answered.accept(text.trim());
      }));
  }

  void lines(UUID to, String title, String[] now, Consumer<List<String>> answered) {
    CustomForm.Builder form = CustomForm.builder().title(title);
    for (int i = 0; i < now.length; i++) form.input("Line " + (i + 1), "", now[i]);
    form.validResultHandler(response -> {
      List<String> lines = new ArrayList<>();
      for (int i = 0; i < now.length; i++) { String line = response.asInput(i); lines.add(line == null ? "" : line); }
      answered.accept(lines);
    });
    api.sendForm(to, form);
  }
}
