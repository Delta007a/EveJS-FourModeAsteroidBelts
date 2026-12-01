# FourModeAsteroidBelts 0.3.1

Adds native EveJS 261130.2 compatibility.

Restores the native context actions for historical asteroid belts. The session adapter answers missing map parent and item lookups from the belt list supplied by the server.

Adds optional restoration of historical asteroid belts in claimable nullsec. The local candidate includes 10,430 belts in 1,027 systems that had belts in the November 28, 2019 CCP SDE and have none in EveJS 261126.2.

Adds verified EveJS 261126.2 support. Belt generation, quantity and chat command hooks validate their own server source.

Adds EveJS 261125.3 support. Normal belt quantity calculations read the loaded policy and environment overrides directly. Both belt commands retain their staff permissions and live refresh.

Restores `/beltmode` and `/beltvolume` through the EveJS 261115.2 client command dispatcher. The commands retain their staff-only permissions.

On EveJS 261108.1, accepted belt generations retain their composition and geometry through ordinary reloads. Fresh retail belts use the native counts where available. Mode or volume changes with refresh rebuild normal belts in the current system. Other systems keep their accepted generations until a local refresh or native downtime reset.

Supports native EveJS `0.12.8`, `0.12.9`, `261018.1`, `261028.1`, `261108.1`, `261115.2`, `261125.3`, `261126.2`. The 261028.1 port was checked with **EveJS Launcher 1.0.76** and EVE client **build 3396210**. The user confirmed all four mods passed in-game verification on 2026-10-31; the automated port checks remain separate evidence. Older declared server support is retained, without claiming a new full certification of those versions.

The maintainer confirmed the four updated mods work together in-game on EveJS 261108.1.

## Install and update

Add `EveJS-FourModeAsteroidBelts-0.3.1.zip` through Launcher **Mods > Add ZIP**, enable the mod and open **Configure**. Fresh ZIP installs start disabled. Configuration changes require a Game server restart.

The package contains no personal `settings.json`, `.env`, runtime database or client archive. Launcher carries forward package-local files declared by the settings schema. Back up personal configuration before updating or removing a mod. For legacy customized source installations, transfer settings to the documented JSON configuration before updating; source files are replaced by updates.

## Behavior and defaults

Four distribution modes: `retail`, `evejs-fixed`, `pre-scarcity`, `pre-scarcity-enriched`.

| Setting | Default |
| --- | --- |
| Distribution | evejs-fixed |
| Belt volume multiplier | 1x |
| Restore historical asteroid belts | Off |

Configure writes `config/fourModeAsteroidBelts.json` under the EveJS root; no personal policy file is shipped. This file is outside the package and remains after an update/removal. Process environment `EVEJS_ASTEROID_BELT_ORE_DISTRIBUTION` / `EVEJS_MINING_BELT_VOLUME_MULTIPLIER` takes precedence over persisted policy, then defaults. The multiplier range is 0.01 through 1000.

Staff commands `/beltmode` and `/beltvolume` share the persisted policy and live belt refresh behavior. Belt-only scaling affects normal asteroid belts; Moon/Homefront rocks, missions, anomalies and unrelated resource entities are outside that scope. New upstream mining notifications and chat commands are retained. Source transforms operate in memory on owned semantic seams.

## Historical belts

Enable **Restore historical asteroid belts** in Configure, restart Game and reconnect. Restored belts use their original item IDs, names and positions. They use the active distribution, volume multiplier and native belt NPC settings. Retail mode uses FourMode's existing security-band ore pools for restored systems with no modern ore pool.

The server provides the belt locations to the client's normal Asteroid Belts menu. A session-only adapter augments the local map in compatible client builds. The maintainer verified historical belt listings, native context menus, warp, ore and belt NPCs in game on EveJS 261126.2 with client build 3724492.

Data comes from the [CCP Tranquility SDE snapshot from 2019-11-28](https://data.everef.net/ccp/sde/2019/sde-20191128-TRANQUILITY.zip).

## Removal

Disable in Launcher and use your normal Game server restart procedure. Remove deletes the package but leaves the root policy file for reuse.

License: AGPL-3.0-only. No vendor source is included.
