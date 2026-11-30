# Labubu Brawler

A 2.5D side-scrolling pixel beat-'em-up in the spirit of classic arcade brawlers. Pick one of four fuzzy monsters (Mochi, Pip, Cocoa, Bramble) and clear three stages of counterfeit "Fakes" ending in a showdown with The Counterfeiter.

It ships as a `<labubu-brawler>` web component that dispatches DOM `CustomEvent`s, so any page or framework can react to what happens in the game. All art and sound is generated in code; there are no image or audio files.

**Size:** ~34 KB minified, ~13 KB gzipped, zero runtime dependencies.

## Repo layout

```
packages/
  engine/   @labubu-brawler/engine  tiny reusable canvas engine (loop, input, camera, depth-sorted world, bitmap font, synth)
  game/     labubu-brawler          the game + custom element, bundled to dist/
demo/       demo page that logs every event
scripts/    esbuild build / dev server
```

```bash
npm install
npm run dev      # http://localhost:8123/demo/
npm run build    # writes packages/game/dist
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
| `level` | Starting stage, 1 to 3. |
| `muted` | Silence sound effects and music. |
| `touch-controls` | `on` forces the on-screen pad, `off` hides it. By default it shows on touch devices. |
| `global-keys` | Listen for keys on `window` instead of only while the element has focus (also disables pause-on-blur). |

### Methods and properties

`start({ character?, level? })`, `pause()`, `resume()`, `reset()` (back to title), and read-only `state`, `score`, `lives`, `highScore`. `muted` is a settable boolean.

### Events

Every event bubbles and is `composed`, so it crosses shadow roots. The list is exported as `EVENTS`.

| Event | `detail` |
| --- | --- |
| `brawler-ready` | `{ events }` |
| `state-change` | `{ state, prev }` (title, select, intro, play, paused, clear, over, win) |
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
| `player-special` | `{ health, maxHealth }` |
| `item-pickup` | `{ item }` (`candy` heals, `star` is points) |
| `life-lost` | `{ lives }` |
| `level-complete` | `{ level, name, bonus, score }` |
| `game-over` | `{ score, level, highScore }` |
| `game-win` | `{ score, highScore }` |
| `pause` / `resume` | `{}` |

TypeScript types (including a typed `addEventListener`) ship in `dist/labubu-brawler.d.ts`.

## Controls

| Action | Keys |
| --- | --- |
| Move (including up/down through the lanes) | Arrows or WASD |
| Attack (tap for a 3-hit combo) | Z, J or Space |
| Jump (attack in the air for a jump kick) | X or K |
| Special spin (hits all around, costs a little health) | C or L |
| Start / pause | Enter, P or Esc |

## The engine

`@labubu-brawler/engine` is game-agnostic and meant to be reused for future mini games:

- `Loop` fixed-timestep update with per-frame render
- `Input` action bindings with held/pressed state and virtual buttons for touch
- `World` + `Entity` a 2.5D ground plane (x, depth y, height z) drawn back to front
- `Camera` follow, bounds, lock regions and screen shake
- `createScreen`, `ellipse` low-res pixel canvas helpers
- `drawText` 3x5 bitmap font
- `Synth` WebAudio blips, noise bursts and a looping bassline
- `Emitter` and math helpers (`clamp`, `approach`, `hash`, ...)
