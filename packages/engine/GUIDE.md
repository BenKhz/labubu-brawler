# How this engine works: a guided tour

This is a walkthrough of `@labubu-brawler/engine`, about 400 lines of plain JavaScript with no dependencies. It's written for learning how to build a small game engine, so it's ordered the way you'd build one from scratch. Each section covers **what** a piece does, **why** an engine needs it, and **how** it works, with links into the source.

At the end there's a section on how the Labubu Brawler game wires the pieces together, and some ideas for what to build next.

```
packages/engine/src/
  loop.js     heartbeat: runs update + render every frame
  input.js    keyboard/touch -> "actions" the game can ask about
  world.js    entities on a 2.5D floor, depth sorting, camera
  screen.js   low-res pixel canvas + drawing helpers
  font.js     3x5 bitmap font
  audio.js    WebAudio sound effects and a looping bassline
  emitter.js  tiny publish/subscribe event bus
  math.js     clamp, approach, hash and friends
  index.js    re-exports everything
```

---

## 0. The big idea: a game is a loop

A web page reacts to events: you click, something happens, then it waits. A game is different. It runs **continuously**, many times per second, even when you aren't touching anything, because enemies keep walking, timers keep ticking and animations keep playing.

Every game engine is built around one cycle:

```
read input  ->  update the world (move, collide, think)  ->  draw the world  ->  repeat
```

Everything else in this package exists to make one part of that cycle easier.

---

## 1. The loop and timing (`loop.js`)

**What:** [`Loop`](src/loop.js) calls your `update(dt)` function at a **fixed rate** (60 times a second) and your `render()` function once per screen refresh.

**Why it matters:** this is the single most important design decision in an engine. A naive loop moves things "a little bit every frame":

```js
// naive: speed depends on the monitor!
function frame() { player.x += 2; draw(); requestAnimationFrame(frame); }
```

On a 60 Hz screen the player moves 120 px a second. On a 144 Hz gaming monitor they move 288 px a second, and if the browser hiccups they stutter. Physics like gravity and jump arcs become inconsistent, and so does collision.

**How it works:** the browser gives us `requestAnimationFrame(callback)`, which fires once per screen refresh along with a timestamp. The loop measures real elapsed time and spends it in fixed-size chunks:

```js
_tick(t) {
  this.acc += Math.min(0.25, (t - this.last) / 1000); // real seconds since last frame
  this.last = t;
  while (this.acc >= this.step) {   // step = 1/60 s
    this.update(this.step);         // always the same dt
    this.acc -= this.step;
  }
  this.render(this.acc / this.step);
  this.raf = requestAnimationFrame(this._tick);
}
```

([loop.js:27](src/loop.js))

- **The accumulator** (`acc`) is a bank account of time. A fast monitor deposits small amounts, so some frames run zero updates. A slow frame deposits a lot, so the loop runs two or three updates to catch up. Either way, the game simulates exactly 60 steps per real second.
- **Fixed `dt`** means `x += speed * dt` and `vz -= gravity * dt` behave identically on every machine. That makes jumps, knockback and hit timing deterministic.
- **The `0.25` cap** prevents the "spiral of death": if you switch tabs for 10 seconds, the game doesn't try to run 600 updates at once when you come back.
- `render(alpha)` receives how far we are between two updates (0..1). This engine ignores it, but a smoother engine would use it to **interpolate** positions for buttery motion on high-refresh screens.

> **Try it:** change `step` to `1/20` in the game and watch everything still move at the right speed, just choppier.

---

## 2. Input (`input.js`)

**What:** [`Input`](src/input.js) turns raw key codes into named **actions** (`'left'`, `'attack'`, `'jump'`) and answers two questions: *is it held?* and *was it just pressed?*

**Why it matters:**

1. **Decoupling.** The player code says `input.pressed('attack')`, never `e.code === 'KeyZ'`. Remapping keys, supporting WASD and arrows, or adding a touch joystick doesn't touch game logic. The touch controls in the web component just call `input.press('attack')` like a virtual key.
2. **Events vs. state.** The browser gives you *events* ("keydown happened at some moment"), but a game loop asks about *state* on its own schedule ("on this update, is jump held?"). Input bridges the two.
3. **Held vs. pressed.** Walking needs "held". Attacking and jumping need "pressed once": you don't want a jump every frame while the key is down.

**How it works:**

```js
constructor(bindings) {          // { attack: ['KeyZ', 'Space'], ... }
  for (const action in bindings)
    for (const code of bindings[action]) this.map[code] = action;
  this.held = new Set();          // currently down
  this.hit = new Set();           // went down since the last endFrame()
}
press(action)  { if (!this.held.has(action)) this.hit.add(action); this.held.add(action); }
release(action){ this.held.delete(action); }
endFrame()     { this.hit.clear(); }
```

([input.js:7](src/input.js))

- Keyboard events update two sets. `held` is what's down right now. `hit` is what went down since the last update.
- The game calls `endFrame()` once per update, so a press is seen by **exactly one** update, even if the key is tapped and released between frames.
- `e.repeat` is ignored, so the OS auto-repeat doesn't spam attacks. `preventDefault()` stops arrow keys from scrolling the page.
- On `blur` (tabbing away) everything is released, so a key isn't "stuck" down forever.
- `axis('left', 'right')` returns -1, 0 or 1, which is handy for movement.

---

## 3. The world: entities on a 2.5D floor (`world.js`)

This is where the "2.5D" in a classic arcade brawler comes from.

### Entity

**What:** [`Entity`](src/world.js) is the base class for anything that lives in the game: players, enemies, projectiles, particles, pickups.

```js
class Entity {
  constructor(x = 0, y = 0) {
    this.x = x;  // position along the level (left/right)
    this.y = y;  // DEPTH: which row of the floor you stand on
    this.z = 0;  // HEIGHT above the floor (jumping, knockback)
    this.vx = this.vy = this.vz = 0;
    this.dir = 1;       // facing
    this.dead = false;  // set true to be removed
  }
  update(dt, game) {}
  draw(ctx, camera) {}
}
```

**Why 3 coordinates for a 2D game?** Brawlers fake depth. The floor is a band across the screen, and walking "up" moves you *farther away*. Jumping is separate: a jumping character's **shadow stays on the floor** while the sprite rises. So:

- Screen position of the **feet** = `(x - camera.x, y - z)`
- The **shadow** is drawn at `(x - camera.x, y)`, ignoring `z`

Keeping `y` (depth) and `z` (height) separate makes everything easier: gravity only touches `z`, lane checks only compare `y`, and "is this a jump kick?" is `z > 0`.

### World

**What:** [`World`](src/world.js) is a list of entities that updates them, removes dead ones, and draws them in the right order.

```js
update(dt, game) {
  for (const e of this.entities) if (!e.dead) e.update(dt, game);
  this.entities = this.entities.filter((e) => !e.dead);
}
draw(ctx, cam) {
  const sorted = this.entities.slice().sort((a, b) => a.y - b.y || (a.layer || 0) - (b.layer || 0));
  for (const e of sorted) e.draw(ctx, cam);
}
```

**Why sorting matters:** this is the **painter's algorithm**. Draw the farthest things first, so nearer things paint over them. In a brawler "farther" means a smaller `y` (higher on screen). Sort by `y` and an enemy standing in front of you correctly overlaps you, then you overlap them when you walk in front. `layer` breaks ties, so sparks draw over the character they hit.

**Why "mark dead, filter later":** removing items from an array while you loop over it skips elements. Marking `dead = true` and filtering after the loop is the simple, safe pattern.

### Camera

**What:** [`Camera`](src/world.js) decides which slice of the level is on screen, follows the player smoothly, and does screen shake.

```js
follow(targetX, dt, speed = 6) {
  const want = clamp(targetX - this.w * 0.42, this.min, this.max);
  this.x += (want - this.x) * Math.min(1, dt * speed);   // ease toward target
}
sx(x) { return Math.round(x - this.x + this.ox); }      // world x -> screen x
```

([world.js:51](src/world.js))

- **Easing** (moving a fraction of the remaining distance each step) feels smoother than snapping.
- The player is kept at 42% from the left, so you can see more of what's coming.
- `min`/`max` clamp to the level edges. The game also raises `min` as you advance (no backtracking) and locks the camera during enemy waves. That arcade "the screen stops until you beat everyone" feel is just `camera.min = camera.max = waveX`.
- **Screen shake** is a random offset (`ox`, `oy`) for a short time, added when drawing. It's a cheap trick that massively improves the feel of hits.
- `Math.round` everywhere keeps sprites on whole pixels, so pixel art never blurs.

---

## 4. Rendering (`screen.js`, `font.js`)

### The low-res screen

**What:** [`createScreen`](src/screen.js) sets up a canvas at a tiny fixed size (the game uses **320×180**) and turns off smoothing.

**Why:** pixel art lives at low resolution. You draw at 320×180, and CSS scales the canvas up with `image-rendering: pixelated`, so every logical pixel becomes a crisp square block. Benefits:

- Your coordinates are simple (the screen is always 320 wide, whatever the device).
- Drawing is cheap: there are only 57,600 pixels.
- It looks authentically retro without any sprite sheets.

```js
canvas.width = 320; canvas.height = 180;               // logical size
const ctx = canvas.getContext('2d', { alpha: false });  // opaque = faster
ctx.imageSmoothingEnabled = false;                      // keep hard edges
```

`ellipse()` draws a filled pixel ellipse row by row (used for shadows). It's a nice small example of rasterizing a shape yourself instead of using `ctx.ellipse`, which would anti-alias it.

**All art in this game is code:** characters are drawn with `fillRect` calls (see `packages/game/src/sprites.js`). That's why there are no image files and the bundle stays small.

### Bitmap font

**What:** [`drawText`](src/font.js) draws text with a hand-made 3×5 pixel font.

**Why:** normal `ctx.fillText` gets anti-aliased into blurry mush at this resolution. A bitmap font stays crisp and matches the art.

**How:** each glyph is 15 bits (3 wide × 5 tall), row by row. `"010101111101101"` is an "A":

```
.#.
#.#
###
#.#
#.#
```

```js
for (let b = 0; b < 15; b++) {
  if (glyph & (1 << (14 - b))) {        // is bit b set?
    ctx.fillRect(x + (b % 3) * scale,    // column = b mod 3
                 y + ((b / 3) | 0) * scale, // row = b / 3
                 scale, scale);
  }
}
```

([font.js:28](src/font.js))

Each character advances 4 pixels (3 wide plus 1 gap). `scale` makes big title text, and the optional `shadow` draws the text once offset in a dark color first. The whole font costs under 1 KB.

---

## 5. Events (`emitter.js`)

**What:** [`Emitter`](src/emitter.js) is a tiny publish/subscribe bus: `on(type, fn)`, `off(type, fn)`, `emit(type, detail)`. A `'*'` listener hears everything.

**Why:** it lets systems talk without knowing about each other. "An enemy died" can update the score, play a sound, spawn particles and tell the web page, without the enemy code importing any of those.

**Honest note:** the Labubu Brawler game ended up not needing `Emitter` itself. `Game` takes a single `emit(type, detail)` callback, and the custom element turns each call into a DOM `CustomEvent`, which is the browser's built-in pub/sub. `Emitter` stays in the engine for games that aren't wrapped in a web component, or for in-game wiring.

```js
emit(type, detail) {
  for (const fn of this.handlers[type] || []) fn(detail, type);
  for (const fn of this.handlers['*'] || []) fn(detail, type);
}
```

---

## 6. Audio (`audio.js`)

**What:** [`Synth`](src/audio.js) makes retro sound effects and a looping bassline with the WebAudio API. There are no sound files at all.

**Why:** sound is half of game feel (a punch with no "thwack" feels like nothing), and synthesizing it costs about 1 KB instead of hundreds of KB of audio files.

**How:** WebAudio is a graph of nodes: a **source** (oscillator or noise) → **gain** (volume) → speakers.

```js
tone(type, f0, f1, dur, vol) {
  const o = ctx.createOscillator();   // square / triangle / sawtooth / sine wave
  const g = ctx.createGain();
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);  // pitch sweep
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);    // fade out
  o.connect(g).connect(this.out);
  o.start(t); o.stop(t + dur);
}
```

- **Pitch sweeps** are the secret sauce: up = jump or pickup, down = hurt or KO.
- `noise()` fills a buffer with random samples, then filters it. Low cutoff gives a thud or explosion, high gives a whoosh.
- `song()` steps through a list of MIDI note numbers on a timer. It converts with `440 * 2 ** ((n - 69) / 12)`, the standard formula: note 69 is A at 440 Hz, and each semitone multiplies the frequency by the 12th root of 2.
- **Autoplay rule:** browsers block audio until the user interacts, so the `AudioContext` is only created in `unlock()`, which the game calls on the first click or keypress.

The game's actual effect recipes (hit, slam, victory fanfare) live in `Game.sfx()` in `packages/game/src/game.js`. The engine only provides the instruments.

---

## 7. Math helpers (`math.js`)

Small functions every game needs, worth knowing by name:

| Helper | What it's for |
| --- | --- |
| `clamp(v, lo, hi)` | Keep the player inside the lane and on screen |
| `lerp(a, b, t)` | Blend between two values |
| `approach(v, target, step)` | Move toward a value by at most `step`: friction, accel, slowing a knockback |
| `sign(v)` | -1, 0 or 1: "which way is the player?" |
| `rand`, `randInt`, `pick` | Variety in spawns, particles, taunts |
| `hash(i, seed)` | A *repeatable* random number for index `i` |

`hash` deserves a mention: the scrolling buildings and windows are generated from `hash(buildingIndex)`. The same building always gets the same height when it scrolls back into view, and nothing has to be stored, so you get an infinite city for free. This is the core trick of **procedural generation**.

---

## 8. Putting it together: how the game uses the engine

`packages/game/src/game.js` builds the engine pieces in its constructor ([game.js:44](../game/src/game.js)):

```js
this.screen = createScreen(canvas, 320, 180);
this.input  = new Input(KEYS);
this.synth  = new Synth();
this.world  = new World();
this.cam    = new Camera(320, 180);
this.loop   = new Loop((dt) => this.update(dt), () => this.render());
```

Each update, roughly:

```
update(dt):
  if a screen wipe is playing -> advance it, skip the rest
  switch (state):                         // title, select, card, intro, play, paused, ...
    'play':
      camera.update(dt)                   // shake
      if hit-stop freeze -> wait          // a few frames of pause on big hits = "impact"
      world.update(dt, game)              // every entity thinks, moves, collides
      camera follow / lock for waves
      spawn queued enemies, check wave cleared, check level end
  input.endFrame()

render():
  drawBackground(camera.x)                // parallax layers from hash()
  world.draw(ctx, camera)                 // depth-sorted entities
  HUD, dialogue box, banners, wipe overlay
```

A few patterns from the game worth stealing:

- **State machines everywhere.** The game has states (`title`, `play`, `paused`...), and so does each actor (`idle`, `walk`, `attack`, `hurt`, `down`...) with a timer `t` reset on every change. Most "AI" and animation is just *"what state am I in, and how long have I been in it?"*
- **Collision is per-entity, not an engine system.** Attacks compare `x` (reach in front), `y` (same lane, within about 9 px) and `z` (similar height). See `Player.strike()` in `actors.js`. For a brawler that's simpler and more controllable than a general physics engine.
- **Hit-stop and screen shake** (`game.freeze`, `cam.shake`) cost a few lines and are most of why hits feel good.
- **Data-driven levels.** Stages are plain objects in `levels.js` (length, wave positions, spawn lists, story text), so adding a stage is editing data, not code.

---

## 9. Where to go next (exercises)

If you want to grow this into a more general engine for future mini games:

1. **Interpolated rendering.** Use the `alpha` that `render()` already receives to draw entities between their previous and current positions, for smoother motion on 120 Hz screens.
2. **A collision helper.** Move the repeated "x reach + y lane + z height" checks into `world.js` (for example `overlaps(a, b, { reach, depth, height })`) so every game gets them.
3. **Scenes.** Formalize the `switch (state)` in `Game` into scene objects with `enter/update/render/exit`, and a scene manager in the engine.
4. **Sprite sheets.** Add an optional image-based sprite helper (slice a sheet into frames, flip, animate) alongside the procedural drawing.
5. **Gamepad support.** Feed `navigator.getGamepads()` into `Input.press`/`release` each frame, just like the touch controls do.
6. **Object pooling.** Particles are created and garbage-collected constantly. Reusing a fixed pool is a classic optimization once you have hundreds of them.

Each of these is a small, self-contained change, which is the nice thing about an engine this size: you can read all of it in an afternoon and change any part of it.
