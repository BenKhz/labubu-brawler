# SnowedEarth

A turn-based pixel artillery game. Little snow critters in beanies take turns setting the angle and power of their throw, account for the wind, and lob snowballs across a snowy ridge. Every impact blasts a crater out of the terrain, loose snow collapses, and critters tumble (and take fall damage) when the ground under them disappears. Last critter standing wins the round.

It ships as a `<snowed-earth>` web component built on `@labubu-brawler/engine` (the same engine as Labubu Brawler). It dispatches DOM `CustomEvent`s for everything that happens, and all art and sound is generated in code.

**Size:** ~52 KB minified, ~19 KB gzipped for the game. Online play adds a lazily loaded chunk (Trystero, ~57 KB gzipped) only when someone goes online.

## Use it

```html
<script type="module" src="/path/to/snowed-earth.js"></script>
<snowed-earth players="human,cpu" rounds="3"></snowed-earth>
```

From a bundler (e.g. a `file:../labubu-brawler/packages/snowed-earth` dependency):

```js
import 'snowed-earth'; // registers <snowed-earth>

const game = document.querySelector('snowed-earth');
game.addEventListener('turn-start', (e) => console.log(`${e.detail.name}'s turn, wind ${e.detail.wind}`));
game.addEventListener('match-end', (e) => console.log('Winner:', e.detail.name));
```

Import from `snowed-earth/element` and call `define('my-tag')` for a different tag name or no auto-registration.

## Online play (no server)

Pick **PLAY ONLINE** on the title screen. One player chooses **HOST A GAME** and gets a 4-character room code; friends enter the code and press **JOIN**. Up to 4 people per room, and the host can fill empty seats with CPUs. You can also link straight into a room with the `room` attribute (`<snowed-earth room="K7QX">`), e.g. from a `?room=` URL.

How it works:

- [Trystero](https://github.com/dmotz/trystero) finds the other players through public Nostr relays, then connects the browsers directly over WebRTC. You don't host anything. The room code doubles as the room password, so relays can't read the handshake.
- Only tiny messages travel: the match seed at the start, a live aim preview, and each shot (angle, power, weapon, position). Every browser simulates the throw itself.
- The host is the referee. After each turn it sends a snapshot (terrain, health, positions, wind, RNG state, about 3 KB) that guests apply, so browsers can never drift apart. The host also runs the CPU critters.
- If a guest drops, the host's CPU takes over their critter. If the host drops, everyone returns to the title screen.
- Online games can't be paused. Press Esc twice to leave the room.
- The networking code is a separate lazy chunk (~57 KB gzipped) that only downloads when someone goes online.

Limits: WebRTC can't get through some strict networks (roughly 10 to 15% of connections, mostly corporate or some mobile carriers). For those you can add a TURN relay:

```js
game.netOptions = { config: { turnConfig: [{ urls: 'turn:turn.example.com:3478', username: 'u', credential: 'p' }] } };
```

`netOptions.joinRoom` swaps in a different Trystero strategy (MQTT, Supabase, Firebase or a self-hosted relay) if the public Nostr relays are ever unreliable.

## Controls

| Action | Keyboard | Mouse / touch |
| --- | --- | --- |
| Aim (angle) | Left / Right | Press and drag on the field: direction from your critter |
| Power | Up / Down (or W / S) | Drag distance |
| Walk (limited fuel per turn, also for 4 s after throwing) | A / D | WALK button (toward your aim; away from it after the throw) |
| Jump (a short hop over walls and gaps, costs some walk fuel) | Shift (or J) | JUMP button |
| Change weapon | Q / E (or Tab) | WPN button |
| Throw | Space / Enter | THROW button |
| Pause | P / Esc | II button |

Tap a tiny step, hold to sweep faster. On the title screen use the arrows to set each slot to human, CPU or off, the number of rounds and the CPU skill.

## Scenery

Every round scatters a few pixel houses (snowy roofs, lit windows, chimneys) and Christmas trees (snowy tiers, ornaments, a star) over the ridge. They are stamped into the terrain itself, so they block shots, can be stood on, and get blasted apart like snow; knock out a trunk and the tree comes down. The layout comes from the match seed, so every online player sees the same village. CPU critters will walk or hop to a better spot before aiming when they have no clear shot, are standing in yellow snow or are too close to someone, and sometimes just for fun.

The version (`VERSION`, `SnowedEarth.version`, and `version` in `snowed-ready`) is shown in the corner of the title screen.

## Weapons

| Weapon | Ammo per round | What it does |
| --- | --- | --- |
| Snowball | unlimited | Small reliable blast. |
| Slush Bomb | 3 | Big crater, heavy damage. |
| Flurry | 2 | Three snowballs in a spread. |
| Snow Cone | 2 | Bursts into five snowlets at the top of its arc. |
| Icicle | 2 | Drills through snow, then pops. Good for digging under cover. |
| Snow Drift | 2 | Builds a mound of snow instead of destroying it. |
| Avalanche | 2 | Lands, then rolls along the ground in its travel direction (following slopes and growing) until it runs out, hits a wall or bowls into a critter. Then a big blast. |
| Yellow Snow | 2 | Small splat that stains about 36 px of the snow surface yellow. A critter that starts its turn in it takes 7 burn damage (`cause: 'melt'`). It fades a stage every turn and melts away (taking that snow with it) after 4 turns. |

After you throw you get about **4 seconds to keep walking or hopping** (Worms style) with whatever is left on your walk meter; press throw again to end the turn early. The walk meter shows in the HUD and under the active critter. Every impact pops a big comic sound effect (PIFF! WHAP! SPLORP! KA-SPLOOSH!).

## Attributes

| Attribute | Effect |
| --- | --- |
| `players` | Comma list of `human` / `cpu`, 2 to 4 entries. Sets the title menu and `start()` default. |
| `rounds` | Rounds in a match (a majority wins early). |
| `cpu-level` | `easy`, `normal` or `hard`. |
| `seed` | Integer for reproducible terrain, spawns and wind. |
| `room` | Join this online room code as soon as the element loads. |
| `autostart` | Skip the title screen. |
| `muted` | Silence sound. |
| `touch-controls` | `on` forces the on-screen pad, `off` hides it. Shown on touch devices by default. |
| `global-keys` | Listen for keys on `window` instead of only while focused. |
| `fullscreen` | Set by `toggleFullscreen()`. |

## Methods and properties

`start({ players?, rounds?, seed?, cpuLevel? })`, `pause()`, `resume()`, `reset()`, `aim({ angle?, power? })`, `fire()`, `selectWeapon(id)`, `toggleFullscreen(force?)`. `aim`, `fire` and `selectWeapon` only act on a human player's turn, so you can build your own page UI around the game.

Online: `host(code?)` resolves to the room code, `join(code)`, `leaveRoom()`, `startOnline()` (host, from the lobby), read-only `roomCode`, `online`, `isHost`, and the `netOptions` property.

Read-only: `state` (`title` / `lobby` / `play` / `paused` / `round-over` / `match-over`), `round`, `wind` (-10 to 10), `players`, `currentPlayer`. `muted` is settable.

## Events

All bubble and are `composed`. `EVENTS` exports the full list; `src/snowed-earth.d.ts` types every `detail`.

| Event | Detail |
| --- | --- |
| `snowed-ready` | `{ events, weapons, version }` |
| `state-change` | `{ state, prev }` |
| `match-start` | `{ players, rounds, seed }` |
| `round-start` | `{ round, rounds, theme, wind, players }` |
| `turn-start` | `{ player, name, kind, wind, angle, power, weapon, fuel }` |
| `aim-change` | `{ player, angle, power }` (after the aim settles) |
| `weapon-change` | `{ player, weapon, name, ammo }` |
| `fire` | `{ player, name, weapon, angle, power, wind, ammo }` |
| `impact` | `{ x, y, radius, weapon, player, hits: [{ player, damage }], miss? }` |
| `terrain-change` | `{ kind: 'crater' \| 'build', x, y, radius, pixels }` |
| `player-hit` | `{ player, name, damage, health, maxHealth, by, self, cause: 'snow' \| 'fall' \| 'melt' }` |
| `player-fall` | `{ player, name, distance, damage }` |
| `player-eliminated` | `{ player, name, by, cause, remaining }` |
| `turn-end` | `{ player, name }` |
| `round-end` | `{ round, winner, name, standings }` |
| `match-end` | `{ winner, name, standings, rounds }` (`winner` is null on a tie) |
| `pause`, `resume` | `{}` |
| `fullscreen-change` | `{ fullscreen }` |
| `net-status` | `{ status: 'hosting' \| 'connecting' \| 'joined' \| 'left' \| 'host-left' \| 'room-full' \| 'match-in-progress', code, host }` |
| `net-error` | `{ code, message }` |
| `peer-join`, `peer-leave` | `{ peer, count }` |
| `lobby-change` | `{ code, rounds, cpuLevel, slots, host, canStart }` |

## How it uses the engine

- `Loop` runs the fixed 60 Hz update, so arcs are identical on every screen.
- `Input` maps keys and the touch pad to actions (`left`, `fire`, ...).
- `World` holds projectiles, snow particles, blast rings and damage popups; `Camera` does screen shake.
- `Terrain` (new in the engine for this game) is a per-pixel material map: `carve()` blasts craters, `fill()` builds drifts, `settle()` drops loose snow a pixel per step, and `draw()` re-renders an offscreen canvas only when something changed.
- `Synth`, `drawText` and the math helpers are shared as-is.

The CPU aims by simulating shots through the current terrain and wind with the same physics, picking the best angle and power, then adding error based on its skill level.
