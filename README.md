# Kow's Delight (beta)

A port of the **Farmer's Delight** mod to Paper servers, for Java and Bedrock players alike. Nobody has to install a mod.

Farmer's Delight is made by **vectorwing** and used here under its MIT license (`LICENSE-FarmersDelight.txt` in the
plugin and both packs). Kow's Delight is unofficial: it isn't made, endorsed or supported by Farmer's Delight's author,
so please bring problems here, not to them.

## What's in it

- Cooking Pot, Stove, Skillet and Cutting Board, with Farmer's Delight's own recipes
- Cabbages, tomatoes, onions, rice and rope, wild crops, mushroom colonies, rich soil
- Every Farmer's Delight food, pies and feast, and a few of our own (pizza, cheese and more)
- Cabinets, baskets, crates, canvas rugs and signs, tatami, safety nets, rope fences
- `/recipes`: a recipe book in the game

## What you need

- **Paper 1.21.11 or newer** (not Spigot or Folia), on Java 21 or newer
- For Bedrock players: the newest **Geyser and Floodgate, installed as plugins on the same server**. Geyser on a proxy
  (Velocity, BungeeCord) or on its own doesn't work: the plugin has to share furniture with it.

## Installing

1. Download `KowsDelight-1.0.0-beta.2.jar` from [Releases](https://github.com/ZenBaka/kows-delight/releases), put it in `plugins`
   and start the server.
2. In the console, run `kowsdelight setup`. It switches on two settings in `config/paper-global.yml`
   (`disable-noteblock-updates` and `disable-tripwire-updates`) and, if you have Geyser, custom content in its config.
3. Restart the server (not `/reload`).

The plugin puts Geyser's files in place and sends Java players the resource pack by itself.

**Back up your world first**, as with any beta.

## Good to know

- The blocks are note block and string states, so it can't share a server with other plugins that draw custom blocks on
  those (ItemsAdder, Oraxen, Nexo and the like) unless you merge the packs yourself.
- With those two settings on, note blocks always play the same note and string no longer connects by itself.
- Land protection plugins are asked before anything is placed or broken. Some don't stop strangers from *opening* a
  Cooking Pot, cabinet or basket in a protected area: test yours before keeping valuables in them.
- Taking the plugin out leaves its furniture as invisible barriers. Break your pieces first.

## Commands

| Command | Who | What |
|---|---|---|
| `/recipes` | everyone | The recipe book |
| `/kowsdelight items` | ops | Take any item |
| `/kowsdelight give <player> <item> [wood] [count]` | ops | Give an item |
| `/kowsdelight setup` | ops | Switch on the settings it needs |

Ops means the `kowsdelight.admin` permission.

## Building it yourself

You need a JDK 21:

```
./gradlew build
```

The plugin lands in `build/libs`, with the Java resource pack beside it.

| Folder | What's in it |
|---|---|
| `src/` | The Paper plugin |
| `geyser-extension/` | The Geyser add-on that shows furniture to Bedrock players (it goes inside the plugin) |
| `pack/` | What draws the packs and lists the items, crops and recipes, with Farmer's Delight's art in `pack/farmersdelight` |

The built packs are in `src/main/resources/release`. After changing anything in `pack/`, build them again with
[Bun](https://bun.sh): `cd pack && bun install && bun run build`.

Players download the Java pack from this repository's release of the same version. If you share a changed version, host
your own pack and set its link in `config.yml`.

## License

Kow's Delight's own code is under the MIT license (`LICENSE`). The art, models, names and recipes it takes from Farmer's
Delight are © vectorwing, under the MIT license in `LICENSE-FarmersDelight.txt`.
