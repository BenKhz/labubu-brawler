# Labubu Brawler

A 2.5D side-scrolling pixel beat-'em-up in the spirit of classic arcade brawlers. A rumor says the fuzzy monsters are demons; your job is to prove it wrong. Pick one of four very different monsters (Mochi, Pip, Cocoa, Bramble), fight through three stages of counterfeit "Fakes" and The Counterfeiter, then take down his giant horned machine, The Rumor Engine. Not Satan. Just mighty.

See [STORY.md](STORY.md) for the story outline.

It ships as a `<labubu-brawler>` web component that dispatches DOM `CustomEvent`s, so any page or framework can react to what happens in the game. All art and sound is generated in code; there are no image or audio files.

**Size:** ~60 KB minified, ~22 KB gzipped, zero runtime dependencies.

## Repo layout

```
packages/
  engine/        @labubu-brawler/engine  tiny reusable canvas engine (loop, input, camera, depth-sorted world, destructible terrain, bitmap font, synth)
  game/          labubu-brawler          the brawler + custom element, bundled to dist/
  snowed-earth/  snowed-earth            turn-based snowball artillery game + <snowed-earth> element
demo/            demo pages that log every event
scripts/    esbuild build / dev server
```

```bash
npm install
npm run dev      # http://localhost:8123/demo/ and /demo/snowed-earth.html
npm run build    # writes packages/game/dist and packages/snowed-earth/dist
```

## SnowedEarth

The repo also contains **SnowedEarth**, a turn-based artillery game on the same engine: snow critters lob snowballs at each other, every hit blasts the terrain, and loose snow collapses. Up to 4 players (human or CPU). See [packages/snowed-earth/README.md](packages/snowed-earth/README.md).

```html
<script type="module" src="/path/to/snowed-earth.js"></script>
<snowed-earth players="human,cpu"></snowed-earth>
```

## Using it on a page

```html
<script type="module" src="/path/to/labubu-brawler.js"></script>
<labubu-brawler></labubu-brawler>
```

Or from a bundler (after `npm install ../labubu-brawler/packages/game` or a `file:` dependency):

```js
import 'labubu-brawler'; // registers <labubu-brawler>

const game = document.querySelector('labubu-brawler');
game.addEventListener('score-change', (e) => console.log(e.detail.score));
game.addEventListener('game-over', (e) => saveScore(e.detail.score));
```

Want a different tag name, or no auto-registration? Import from `labubu-brawler/element` and call `define('my-brawler')`.

### Attributes

| Attribute | Effect |
| --- | --- |
| `autostart` | Skip the title screen and start immediately. |
| `character` | `mochi`, `pip`, `cocoa` or `bramble` (used by `autostart` / `start()`). |
| `level` | Starting stage, 1 to 4 (4 is the final boss). |
| `muted` | Silence sound effects and music. |
| `touch-controls` | `on` forces the on-screen pad, `off` hides it. By default it shows on touch devices. |
| `fullscreen` | Set by `toggleFullscreen()`. Uses the Fullscreen API where available, otherwise a fixed full-viewport overlay (iPhone Safari). |
| `global-keys` | Listen for keys on `window` instead of only while the element has focus (also disables pause-on-blur). |

### Methods and properties

`start({ character?, level? })`, `pause()`, `resume()`, `reset()` (back to title), `toggleFullscreen(force?)`, and read-only `state`, `score`, `lives`, `highScore`. `muted` is a settable boolean.

### Events

Every event bubbles and is `composed`, so it crosses shadow roots. The list is exported as `EVENTS`.

| Event | `detail` |
| --- | --- |
| `brawler-ready` | `{ events }` |
| `state-change` | `{ state, prev }` (title, select, card, intro, play, paused, clear, over, win) |
| `story-card` | `{ level, title, text }` (narrative title card; `level` is null for the epilogue) |
| `dialogue` | `{ speaker, text }` (a pop-up story line starts) |
| `character-select` | `{ character }` |
| `game-start` | `{ character, name, lives }` |
| `level-start` | `{ level, name, waves }` |
| `wave-start` | `{ level, wave, enemies, boss }` |
| `wave-clear` | `{ level, wave }` |
| `enemy-defeated` | `{ type, points, score, remaining }` |
| `score-change` | `{ score, delta }` |
| `combo` | `{ hits, bonus }` (a chain of 3+ hits ended) |
| `player-hit` | `{ damage, health, maxHealth }` |
| `player-heal` | `{ amount, health, maxHealth }` |
| `player-special` | `{ special, joy, health, maxHealth }` |
| `item-pickup` | `{ item }` (`candy` heals, `joy` fills the meter, `star` is points) |
| `boss-part-destroyed` | `{ part, remaining }` (final boss claws, horns and core) |
| `boss-phase` | `{ phase }` |
| `life-lost` | `{ lives }` |
| `level-complete` | `{ level, name, bonus, score }` |
| `game-over` | `{ score, level, highScore }` |
| `game-win` | `{ score, highScore }` |
| `pause` / `resume` | `{}` |
| `fullscreen-change` | `{ fullscreen }` |

TypeScript types (including a typed `addEventListener`) ship in `dist/labubu-brawler.d.ts`.

## Controls

| Action | Keys |
| --- | --- |
| Move (including up/down through the lanes) | Arrows or WASD |
| Sprint | Double-tap left or right |
| Attack (tap for a combo; sprint + attack = guard-breaking rush) | Z, J or Space |
| Jump (attack in the air for a jump kick) | X or K |
| Special (unique per hero; costs 40 Joy, or health if Joy is low) | C or L |
| Joy Spark (homing shot, costs a little Joy) | V or U |
| Start / pause / skip title card | Enter, P or Esc |
| Hold to sprint | Shift |

On touch screens: drag anywhere on the left half for a circle-in-circle joystick (push to the rim to sprint); Z / X / C / V buttons sit bottom-right; START and fullscreen are top-right. Tip: if the page puts the element inside an ancestor with `z-index` or `transform`, lift that ancestor while `[fullscreen]` is set so the overlay fallback can cover the page.

| Hero | Health | Speed | Combo | Special |
| --- | --- | --- | --- | --- |
| Mochi | 100 | medium | 3 hits | Joy Wave: a crescent of light that sweeps the lane |
| Pip | 80 | fast | 4 quick hits | Zoomies: a blur-dash through everything |
| Cocoa | 135 | slow | 2 huge hits, can't be flinched mid-swing | Ground Pound shockwave |
| Bramble | 100 | medium | 3 long-reach hits, high jump | Twister: multi-hit spin that pulls enemies in |

Enemies: Grunt (punch or low sweep you can jump), Thrower (straight or lobbed boxes), Hopper (pounces from range), Guard (blocks from the front; break it with a finisher, jump kick, rush or special), Heavy (super armor, slam shockwave), The Counterfeiter, and The Rumor Engine (break claws and horns, then the core).

## The engine

New to game engines? [packages/engine/GUIDE.md](packages/engine/GUIDE.md) walks through every piece: what it does, why it matters and how it works.

`@labubu-brawler/engine` is game-agnostic and meant to be reused for future mini games:

- `Loop` fixed-timestep update with per-frame render
- `Input` action bindings with held/pressed state and virtual buttons for touch
- `World` + `Entity` a 2.5D ground plane (x, depth y, height z) drawn back to front
- `Camera` follow, bounds, lock regions and screen shake
- `createScreen`, `ellipse` low-res pixel canvas helpers
- `drawText` 3x5 bitmap font
- `Synth` WebAudio blips, noise bursts and a looping bassline
- `Emitter` and math helpers (`clamp`, `approach`, `hash`, ...)
