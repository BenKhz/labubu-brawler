import { Loop, Input, Synth, World, Camera, Entity, Terrain, createScreen, drawText, textWidth, clamp, approach, rand, pick, hash } from '@labubu-brawler/engine';
import { TEAMS, drawCritter, drawBall, drawIcicle } from './sprites.js';
import { WEAPONS, SNOWLET } from './weapons.js';

export const W = 320;
export const H = 180;
const HUD_H = 12;

/** Gravity (px/s^2), launch speed per power point, wind acceleration per wind point. */
export const PHYSICS = { gravity: 150, speedPerPower: 3, windAccel: 4, maxWind: 10 };
const FUEL = 90; // pixels a critter may walk per turn (before and after the throw)
const RETREAT = 4; // seconds to keep walking after a throw
const JUMP = { vy: -72, vx: 42, cost: 10 }; // a short hop: ~17px high, ~38px forward
const VERSION = typeof __SNOWED_VERSION__ !== 'undefined' ? __SNOWED_VERSION__ : 'dev';
export { VERSION };
const BURN = 7; // damage for starting a turn in yellow snow
const FALL_SAFE = 14; // falls shorter than this are free
const MAX_HP = 100;

export const KEYS = {
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  walkL: ['KeyA'],
  walkR: ['KeyD'],
  jump: ['ShiftLeft', 'ShiftRight', 'KeyJ'],
  prev: ['KeyQ'],
  next: ['KeyE', 'Tab'],
  fire: ['Space', 'Enter'],
  pause: ['KeyP', 'Escape'],
};

// Terrain materials (index into PALETTE).
const SNOW = 1, PACKED = 2, ICE = 3, ROCK = 4, DRIFT = 5;
// Yellow snow ages one stage per turn (fresh -> nearly melted), then melts away.
const YELLOW = [6, 7, 8, 9];
const isYellow = (m) => m >= YELLOW[0] && m <= YELLOW[3];
// Scenery materials: houses and Christmas trees are stamped into the terrain, so they block shots and get blasted like snow.
const WALLS = [10, 11, 12], ROOFS = [13, 14], WINDOW = 15, DOOR = 16, NEEDLE = 17, NEEDLE2 = 18, TRUNK = 19, STAR = 20, BULBS = [21, 22, 20], BRICK = 23;
const PALETTE = [
  '', '#f2f7ff', '#d3e2f4', '#9db9de', '#5d5675', '#ffffff', '#f2d94a', '#ecd65e', '#e6d88a', '#e8e4bc',
  '#b0683e', '#5f80b8', '#6f9a6a', '#a8344a', '#4f3f78', '#ffd36e', '#5a3420', '#2f7a4a', '#22603f', '#6b4226', '#ffe066', '#ff5a6a', '#6ab8ff', '#8a4a3a',
];

/** Comic sound effects for hits, by size. */
const WORDS = {
  direct: ['BONK!', 'WHAP!', 'THWAK!', 'BOFF!'],
  small: ['PIFF!', 'PAF!', 'FWUMP!', 'SPLAT!', 'PLAP!'],
  medium: ['SPLORP!', 'THWUMP!', 'SPLOOSH!', 'WHUMPF!'],
  big: ['KA-SPLOOSH!', 'KER-THWUMP!', 'KA-BLOOF!', 'SPLA-DOOM!'],
  yellow: ['SPLORP!', 'SPLURT!', 'SPLOOT!'],
  build: ['FWOOMP!', 'FLUMP!'],
  melt: ['SIZZLE!', 'HSSSS!', 'EWWW!'],
  fall: ['OOF!', 'THUD!'],
};

const THEMES = [
  { name: 'DUSK', sky: ['#1c1838', '#55407a', '#e08aa0'], far: '#4a4778', near: '#6a5f96', stars: 0.5, moon: '#ffe9c4' },
  { name: 'AURORA', sky: ['#060a1c', '#0f2240', '#1f4a5e'], far: '#1c3550', near: '#2b4b6b', stars: 1, aurora: true, moon: '#e8f4ff' },
  { name: 'BLUEBIRD', sky: ['#3d7fd6', '#79b4f0', '#cfe8ff'], far: '#7f9fd2', near: '#6787bf', stars: 0, sun: '#fff6c8' },
];

const HI_KEY = 'snowed-earth:wins';

/** Small seeded PRNG so a `seed` reproduces the same terrain, spawns and wind. */
function mulberry32(a) {
  const next = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // state access so online games can keep every peer's generator in step
  next.get = () => a;
  next.set = (v) => (a = v);
  return next;
}

const b64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
};
const unb64 = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));

/* ------------------------------------------------------------------ */
/* Entities                                                            */
/* ------------------------------------------------------------------ */

class Projectile extends Entity {
  constructor(game, x, y, vx, vy, weapon, owner) {
    super(x, y);
    this.layer = 3;
    this.vx = vx;
    this.vy = vy;
    this.w = weapon;
    this.owner = owner;
    this.x0 = x;
    this.y0 = y;
    this.t = 0;
    this.trail = [];
    this.digLeft = weapon.dig || 0;
    this.digging = false;
    this.rolling = false;
    this.blocking = true; // the turn waits for this
  }

  update(dt, g) {
    this.t += dt;
    const steps = Math.ceil((Math.hypot(this.vx, this.vy) * dt) / 0.75) + 1;
    const h = dt / steps;
    for (let i = 0; i < steps && !this.dead; i++) this.step(h, g);
    if ((this.t * 60) % 2 < 1) this.trail.push([this.x, this.y]);
    if (this.trail.length > 14) this.trail.shift();
  }

  step(h, g) {
    const wasRising = this.vy < 0;
    if (this.digging) {
      // drill in a straight line, carving a tunnel
      const sp = Math.hypot(this.vx, this.vy) || 1;
      this.x += (this.vx / sp) * 110 * h;
      this.y += (this.vy / sp) * 110 * h;
      this.digLeft -= 110 * h;
      g.terrain.carve(this.x, this.y, 3);
      if (this.digLeft <= 0 || this.y > H) return this.burst(g);
      return;
    }
    if (this.rolling) return this.roll(h, g);
    this.vx += g.wind * PHYSICS.windAccel * h;
    this.vy += PHYSICS.gravity * h;
    this.x += this.vx * h;
    this.y += this.vy * h;

    if (this.w.split && wasRising && this.vy >= 0) return this.splitUp(g);
    if (this.x < -30 || this.x > W + 30 || this.y > H + 4) {
      this.dead = true;
      g.onMiss(this);
      return;
    }
    // critters
    for (const p of g.players) {
      if (!p.alive || (p === this.owner && this.t < 0.25)) continue;
      if (Math.abs(this.x - p.x) <= 4 && this.y >= p.y - 13 && this.y <= p.y) return this.burst(g, p);
    }
    // terrain (shots pass through snow right at the mitten so buried critters can dig out)
    const near = Math.hypot(this.x - this.x0, this.y - this.y0) < 8;
    if (!near && g.terrain.solid(this.x, this.y)) {
      if (this.digLeft > 0) {
        this.digging = true;
        g.sfx('drill');
        return;
      }
      if (this.w.roll) {
        // avalanche: land and start rolling the way it was flying
        this.rolling = true;
        this.rollDir = this.vx < 0 ? -1 : 1;
        this.rollLeft = this.w.roll;
        this.y = g.terrain.surface(Math.round(this.x), Math.round(this.y) - 8) - 1;
        this.vy = 0;
        g.sfx('roll');
        return;
      }
      this.burst(g);
    }
  }

  /** Avalanche: roll along the surface, following slopes, until it runs out, hits a wall or a critter. */
  roll(h, g) {
    const nx = this.x + this.rollDir * 48 * h;
    if (nx < 1 || nx > W - 2) return this.burst(g);
    const top = g.terrain.surface(Math.round(nx), Math.round(this.y) - 5) - 1;
    if (top < this.y - 4) return this.burst(g); // too steep: smack into it
    this.x = nx;
    this.rollLeft -= 48 * h;
    if (top > this.y + 0.5) {
      // ground drops away: tumble down
      this.vy = Math.min(this.vy + PHYSICS.gravity * h, 140);
      this.y = Math.min(top, this.y + this.vy * h);
    } else {
      this.y = top;
      this.vy = 0;
    }
    if (this.y > H) {
      this.dead = true;
      return g.onMiss(this);
    }
    for (const p of g.players) {
      if (!p.alive || (p === this.owner && this.t < 0.4)) continue;
      if (Math.abs(this.x - p.x) <= 5 && this.y >= p.y - 13 && this.y <= p.y + 1) return this.burst(g, p);
    }
    if (this.rollLeft <= 0) this.burst(g);
  }

  splitUp(g) {
    this.dead = true;
    const n = this.w.split;
    for (let i = 0; i < n; i++) {
      const k = i - (n - 1) / 2;
      g.world.add(new Projectile(g, this.x, this.y, this.vx + k * 22, this.vy - 10 + Math.abs(k) * 6, SNOWLET, this.owner));
    }
    g.sfx('split');
    g.burstParticles(this.x, this.y, 8, '#ffd6ec', 50);
  }

  burst(g, direct) {
    this.dead = true;
    g.explode(this.x, this.y, this.w, this.owner, direct);
  }

  draw(ctx) {
    for (let i = 0; i < this.trail.length; i++) {
      const [x, y] = this.trail[i];
      ctx.globalAlpha = (i / this.trail.length) * 0.5;
      ctx.fillStyle = this.w.color;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
    ctx.globalAlpha = 1;
    if (this.w.dig) drawIcicle(ctx, this.x, this.y, this.vx, this.vy);
    else if (this.rolling) {
      // a snowball that grows as it rolls, with a tumbling highlight
      const s = this.w.size + Math.floor(((this.w.roll - this.rollLeft) / this.w.roll) * 3);
      drawBall(ctx, this.x, this.y - s, s + 1, this.w.color);
      const a = (this.x / (s + 1)) * this.rollDir;
      ctx.fillStyle = '#9db9de';
      ctx.fillRect(Math.round(this.x + Math.cos(a) * s * 0.6), Math.round(this.y - s + Math.sin(a) * s * 0.6), 1, 1);
    } else drawBall(ctx, this.x, this.y, this.w.size, this.w.color);
    if (this.y < HUD_H + 2) {
      // off the top of the screen: show where it is
      const x = clamp(Math.round(this.x), 2, W - 3);
      ctx.fillStyle = this.w.color;
      ctx.fillRect(x, HUD_H + 1, 1, 3);
      ctx.fillRect(x - 1, HUD_H + 2, 3, 1);
    }
  }
}

class Particle extends Entity {
  constructor(x, y, vx, vy, color, life = 0.8, grav = 1) {
    super(x, y);
    this.layer = 4;
    this.vx = vx;
    this.vy = vy;
    this.color = color;
    this.life = this.max = life;
    this.grav = grav;
  }
  update(dt, g) {
    this.life -= dt;
    if (this.life <= 0) this.dead = true;
    this.vy += PHYSICS.gravity * this.grav * dt;
    this.vx += g.wind * 2 * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.grav && g.terrain.solid(this.x, this.y)) {
      this.vy *= -0.25;
      this.vx *= 0.5;
      this.y -= 1;
    }
  }
  draw(ctx) {
    ctx.globalAlpha = Math.min(1, (this.life / this.max) * 2);
    ctx.fillStyle = this.color;
    ctx.fillRect(Math.round(this.x), Math.round(this.y), 1, 1);
    ctx.globalAlpha = 1;
  }
}

class Ring extends Entity {
  constructor(x, y, r, color) {
    super(x, y);
    this.layer = 5;
    this.r = r;
    this.t = 0;
    this.color = color;
  }
  update(dt) {
    this.t += dt;
    if (this.t > 0.25) this.dead = true;
  }
  draw(ctx) {
    const k = this.t / 0.25;
    const r = this.r * (0.4 + k * 0.8);
    ctx.globalAlpha = 1 - k;
    ctx.fillStyle = this.color;
    for (let a = 0; a < 32; a++) {
      const t = (a / 32) * Math.PI * 2;
      ctx.fillRect(Math.round(this.x + Math.cos(t) * r), Math.round(this.y + Math.sin(t) * r), 1, 1);
    }
    ctx.globalAlpha = 1;
  }
}

class Popup extends Entity {
  constructor(x, y, text, color) {
    super(x, y);
    this.layer = 6;
    this.text = text;
    this.color = color;
    this.t = 0;
  }
  update(dt) {
    this.t += dt;
    this.y -= 14 * dt;
    if (this.t > 1.1) this.dead = true;
  }
  draw(ctx) {
    drawText(ctx, this.text, this.x, this.y, this.color, 1, 'center', '#1d1830');
  }
}

/** Yellow snow spreading out from where it landed, staining the top of the snow. */
class Stain extends Entity {
  constructor(x, y, reach) {
    super(x, y);
    this.reach = reach;
    this.done = -1;
    this.t = 0;
    this.blocking = true;
  }
  update(dt, g) {
    this.t += dt;
    const r = Math.min(this.reach, Math.floor(this.t * 50));
    for (let d = this.done + 1; d <= r; d++) {
      const thick = d < this.reach - 6 ? 4 : d < this.reach - 2 ? 3 : 2;
      this.paint(g, Math.round(this.x) - d, thick);
      if (d) this.paint(g, Math.round(this.x) + d, thick);
    }
    this.done = r;
    if (r >= this.reach) this.dead = true;
  }
  paint(g, x, thick) {
    if (x < 0 || x >= W) return;
    const top = g.terrain.surface(x, Math.max(HUD_H, Math.round(this.y) - 24));
    if (top >= H || Math.abs(top - this.y) > 24) return;
    for (let y = top; y < top + thick; y++) if (g.terrain.solid(x, y)) g.terrain.set(x, y, YELLOW[0]);
  }
}

/** A big cartoon sound effect over a jagged comic burst. */
class ComicPop extends Entity {
  constructor(x, y, text, scale = 2, ink = '#e8344e') {
    super(x, y);
    this.layer = 7;
    this.text = text;
    this.scale = scale;
    this.ink = ink;
    this.t = 0;
    this.spin = Math.random() * 6;
    this.tw = textWidth(text, scale);
    this.x = clamp(x, this.tw / 2 + 8, W - this.tw / 2 - 8);
    this.y = clamp(y, HUD_H + 14, H - 14);
  }
  update(dt) {
    this.t += dt;
    this.y -= 6 * dt;
    if (this.t > 0.95) this.dead = true;
  }
  draw(ctx) {
    const t = this.t;
    // pop in past full size, settle, then fade
    const k = t < 0.1 ? t / 0.1 * 1.25 : t < 0.18 ? 1.25 - ((t - 0.1) / 0.08) * 0.25 : 1;
    ctx.globalAlpha = t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.25) : 1;
    const cx = Math.round(this.x), cy = Math.round(this.y);
    const rx = (this.tw / 2 + 7) * k, ry = (this.scale * 3.5 + 6) * k;
    const spikes = 11, spin = this.spin;
    const burst = (grow, color) => {
      ctx.fillStyle = color;
      const R = Math.ceil(Math.max(rx, ry) * (1.3 + grow));
      for (let dy = -R; dy <= R; dy++) {
        let run = null;
        for (let dx = -R; dx <= R + 1; dx++) {
          let inside = false;
          if (dx <= R) {
            const a = Math.atan2(dy, dx);
            const tri = Math.abs(((((a + spin) / (Math.PI * 2)) * spikes) % 1 + 1) % 1 - 0.5) * 2; // 0 at a spike tip, 1 between
            const f = 1.3 - tri * 0.35 + grow;
            const ex = dx / rx, ey = dy / ry;
            inside = ex * ex + ey * ey <= f * f;
          }
          if (inside && run === null) run = dx;
          if (!inside && run !== null) {
            ctx.fillRect(cx + run, cy + dy, dx - run, 1);
            run = null;
          }
        }
      }
    };
    burst(0.12, '#1d1830');
    burst(0, '#ffd84a');
    burst(-0.45, '#fff6c8');
    if (t > 0.04) {
      const wob = t < 0.3 ? Math.round(Math.sin(t * 60)) : 0;
      const s = this.scale + (t < 0.12 ? 1 : 0);
      drawText(ctx, this.text, cx + wob, cy - Math.round(s * 2.5), this.ink, s, 'center', '#1d1830');
    }
    ctx.globalAlpha = 1;
  }
}

/* ------------------------------------------------------------------ */
/* Game                                                                */
/* ------------------------------------------------------------------ */

/**
 * SnowedEarth: a turn-based snowball artillery game. Framework-agnostic: give it
 * a canvas and an `emit(type, detail)` callback.
 */
export class Game {
  constructor(canvas, emit = () => {}) {
    this.screen = createScreen(canvas, W, H);
    this.ctx = this.screen.ctx;
    this.emit = emit;
    this.input = new Input(KEYS);
    this.synth = new Synth();
    this.world = new World();
    this.cam = new Camera(W, H);
    this.terrain = new Terrain(W, H, PALETTE, (x, y, m) => (hash(x * 7.3 + y * 131.1) - 0.5) * (m === ROCK ? 0.25 : 0.08));
    this.loop = new Loop((dt) => this.update(dt), () => this.render());
    this.state = 'title';
    this.time = 0;
    this.stateT = 0;
    this.players = [];
    this.wind = 0;
    this.round = 0;
    this.rounds = 3;
    this.cpuLevel = 'normal';
    this.setup = ['human', 'cpu', 'off', 'off'];
    this.menu = 0;
    this.flakes = Array.from({ length: 70 }, () => ({ x: rand(0, W), y: rand(0, H), s: rand(0.5, 1) }));
    this.held = { ang: 0, pow: 0 };
    try {
      this.totalWins = JSON.parse(localStorage.getItem(HI_KEY)) || {};
    } catch {
      this.totalWins = {};
    }
    this.rng = mulberry32((Math.random() * 2 ** 31) | 0);
    this.newTerrain(THEMES[0]);
  }

  /* ----------------------------- lifecycle ----------------------------- */

  run() {
    this.loop.start();
  }

  destroy() {
    this.loop.stop();
    this.input.detach();
    this.synth.close();
  }

  setState(s) {
    const prev = this.state;
    if (prev === s) return;
    this.state = s;
    this.stateT = 0;
    this.emit('state-change', { state: s, prev });
  }

  pause() {
    if (this.state !== 'play' || this.net) return;
    this.setState('paused');
    this.input.reset();
    this.emit('pause', {});
  }

  resume() {
    if (this.state !== 'paused') return;
    this.setState('play');
    this.emit('resume', {});
  }

  toTitle() {
    this.world.clear();
    this.players = [];
    this.synth.song(null);
    this.newTerrain(THEMES[0]);
    this.setState('title');
  }

  /**
   * Start a match.
   * @param players  array of 'human' | 'cpu' (2 to 4 entries), default from the title menu
   * @param rounds   rounds in the match
   * @param seed     integer for reproducible terrain and wind
   */
  newMatch({ players, rounds, seed, cpuLevel, controls } = {}) {
    this.synth.unlock();
    this.synth.song(null);
    const kinds = (players || this.setup).filter((k) => k === 'human' || k === 'cpu').slice(0, 4);
    while (kinds.length < 2) kinds.push('cpu');
    if (rounds) this.rounds = Math.max(1, rounds | 0);
    if (cpuLevel) this.cpuLevel = cpuLevel;
    this.rng = mulberry32(seed != null ? seed | 0 : (Math.random() * 2 ** 31) | 0);
    this.seed = seed;
    this.players = kinds.map((kind, i) => ({
      index: i,
      name: TEAMS[i].name,
      team: TEAMS[i],
      kind,
      // who drives this critter on this machine: 'local' keyboard, 'ai', or 'remote' (network)
      control: controls?.[i] ?? (kind === 'cpu' ? 'ai' : 'local'),
      wins: 0,
      hp: MAX_HP,
      alive: true,
      x: 0,
      y: 0,
    }));
    this.round = 0;
    this.turnNo = 0;
    this.emit('match-start', { players: this.playerInfo(), rounds: this.rounds, seed: seed ?? null });
    this.nextRound();
  }

  nextRound() {
    this.round++;
    this.world.clear();
    const theme = THEMES[(this.round - 1) % THEMES.length];
    this.newTerrain(theme);
    const n = this.players.length;
    const slots = this.players.map((_, i) => i);
    for (let i = slots.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }
    for (const p of this.players) {
      const x = Math.round(W * ((slots[p.index] + 0.5) / n) + (this.rng() - 0.5) * (W / n) * 0.4);
      p.x = clamp(x, 10, W - 11);
      this.flatten(p.x);
      p.y = this.terrain.surface(p.x);
      p.hp = MAX_HP;
      p.alive = true;
      p.angle = p.x < W / 2 ? 50 : 130;
      p.power = 55;
      p.weapon = 0;
      p.ammo = WEAPONS.map((w) => w.ammo);
      p.vy = 0;
      p.falling = false;
      p.hurtT = 0;
      p.damageDealt = 0;
    }
    this.decorate();
    this.wind = Math.round((this.rng() * 2 - 1) * 6);
    this.turnIndex = Math.floor(this.rng() * n) - 1;
    this.setState('play');
    this.emit('round-start', { round: this.round, rounds: this.rounds, theme: theme.name, wind: this.wind, players: this.playerInfo() });
    this.sfx('round');
    this.banner = { text: 'ROUND ' + this.round, sub: theme.name, t: 0 };
    this.phase = 'intro';
    this.phaseT = 0;
  }

  /* ----------------------------- terrain -------------------------------- */

  newTerrain(theme) {
    this.theme = theme;
    const r = this.rng;
    const style = Math.floor(r() * 4); // 0 hills, 1 valley, 2 peak, 3 plateaus
    const waves = [0, 1, 2, 3].map((i) => ({ a: [26, 13, 6, 2.5][i] * (0.6 + r() * 0.8), f: (0.008 + r() * 0.01) * 2 ** i, p: r() * 7 }));
    const steps = 3 + Math.floor(r() * 3);
    this.terrain.generate(
      (x) => {
        let y = H * 0.62;
        for (const w of waves) y += Math.sin(x * w.f + w.p) * w.a;
        const u = x / W - 0.5;
        if (style === 1) y -= 40 * (u * u * 4 - 0.35);
        if (style === 2) y += 60 * (Math.abs(u) - 0.25);
        if (style === 3) y = y * 0.5 + (Math.round((y / H) * steps) / steps) * H * 0.5;
        return clamp(y, 42, H - 14);
      },
      (depth, x) => {
        const wob = Math.sin(x * 0.15) * 2 + hash(x) * 2;
        if (depth < 2) return SNOW;
        if (depth < 12 + wob) return PACKED;
        if (depth < 30 + wob * 2) return ICE;
        return ROCK;
      }
    );
    this.bg = this.paintBackground(theme);
  }

  /**
   * Scatter a few houses and Christmas trees over the ridge, stamped into the
   * terrain. Uses the seeded rng, so every online peer builds the same village.
   */
  decorate() {
    const r = this.rng, t = this.terrain;
    const taken = this.players.map((p) => [p.x - 12, p.x + 12]); // keep spawn ledges clear
    const free = (a, b) => a > 6 && b < W - 7 && taken.every(([c, d]) => b + 3 < c || a - 3 > d);
    const place = (half, ok, stamp) => {
      for (let k = 0; k < 14; k++) {
        const cx = Math.round(10 + half + r() * (W - 20 - half * 2));
        if (!free(cx - half, cx + half) || !ok(cx)) continue;
        taken.push([cx - half, cx + half]);
        stamp(cx);
        return;
      }
    };
    const houses = 1 + Math.floor(r() * 3), trees = 3 + Math.floor(r() * 4);
    for (let i = 0; i < houses; i++) {
      const w = 15 + Math.floor(r() * 5) * 2, half = (w >> 1) + 1;
      const wallH = 8 + Math.floor(r() * 5), wall = WALLS[Math.floor(r() * WALLS.length)], roof = ROOFS[Math.floor(r() * ROOFS.length)];
      const chimney = r() < 0.7 ? (r() < 0.5 ? -1 : 1) : 0, doorAt = Math.floor(r() * 3);
      place(half, (cx) => {
        let lo = 0, hi = H;
        for (let x = cx - half; x <= cx + half; x++) (lo = Math.max(lo, t.surface(x))), (hi = Math.min(hi, t.surface(x)));
        return lo - hi <= 9 && lo - wallH - half - 6 > HUD_H + 2;
      }, (cx) => this.stampHouse(cx, w, wallH, wall, roof, chimney, doorAt));
    }
    for (let i = 0; i < trees; i++) {
      const h = 13 + Math.floor(r() * 9), half = Math.round(h * 0.33) + 1;
      place(half, (cx) => t.surface(cx) - h - 6 > HUD_H + 2, (cx) => this.stampTree(cx, h, half));
    }
  }

  stampHouse(cx, w, wallH, wall, roof, chimney, doorAt) {
    const t = this.terrain, half = w >> 1, r = this.rng;
    let base = 0;
    for (let x = cx - half - 1; x <= cx + half + 1; x++) base = Math.max(base, t.surface(x));
    const roofH = half + 2, top = base - wallH - roofH - 6;
    // dig the plot level, then build
    for (let x = cx - half - 1; x <= cx + half + 1; x++) for (let y = Math.max(0, top); y < base; y++) t.set(x, y, 0);
    for (let x = cx - half; x <= cx + half; x++) for (let y = base - wallH; y < base; y++) t.set(x, y, wall);
    // door and windows
    const door = cx + (doorAt - 1) * Math.max(2, half - 4);
    for (let x = door - 1; x <= door + 1; x++) for (let y = base - 5; y < base; y++) t.set(x, y, DOOR);
    const wy = base - wallH + 2;
    for (const wx of [cx - half + 2, cx + half - 4]) {
      if (Math.abs(wx + 1 - door) < 4) continue;
      for (let x = wx; x < wx + 3; x++) for (let y = wy; y < wy + 3; y++) t.set(x, y, WINDOW);
    }
    // chimney first, so the roof overlaps its foot
    if (chimney) {
      const chx = cx + chimney * Math.round(half * 0.5);
      for (let x = chx - 1; x <= chx + 1; x++) for (let y = base - wallH - roofH + 1; y < base - wallH - 2; y++) t.set(x, y, BRICK);
      for (let x = chx - 1; x <= chx + 1; x++) t.set(x, base - wallH - roofH, SNOW);
    }
    // pitched roof with snow along the eaves and ridge
    for (let k = 0; k < roofH; k++) {
      const y = base - wallH - 1 - k, hw = half + 2 - k;
      if (hw < 0) break;
      for (let x = cx - hw; x <= cx + hw; x++) t.set(x, y, Math.abs(x - cx) >= hw - 1 ? SNOW : roof);
    }
    t.set(cx, base - wallH - 1 - roofH, SNOW);
  }

  stampTree(cx, h, half) {
    const t = this.terrain, r = this.rng;
    const base = t.surface(cx);
    // trunk, reaching down to the ground on uneven slopes
    for (let x = cx - 1; x <= cx + 1; x++) for (let y = base - 3; y < t.surface(x) && y < H; y++) t.set(x, y, TRUNK);
    const tiers = 3, tierH = Math.ceil(h / tiers), bottom = base - 4;
    for (let k = 0; k < h; k++) {
      const y = bottom - k, tier = Math.floor(k / tierH), into = k % tierH;
      const hw = Math.max(0, Math.round(half - tier * (half / tiers) - into * 0.9 + (into === 0 ? 1 : 0)));
      for (let x = cx - hw; x <= cx + hw; x++) t.set(x, y, (x + y) % 3 === 0 ? NEEDLE2 : NEEDLE);
    }
    // snow on the top of each tier, then ornaments
    for (let k = 0; k < h; k++) {
      const y = bottom - k;
      for (let x = cx - half - 1; x <= cx + half + 1; x++) {
        const m = t.get(x, y);
        if (m !== NEEDLE && m !== NEEDLE2) continue;
        if (!t.solid(x, y - 1) && r() < 0.75) t.set(x, y, SNOW);
        else if (t.solid(x, y - 1) && r() < 0.09) t.set(x, y, BULBS[Math.floor(r() * BULBS.length)]);
      }
    }
    const tip = bottom - h;
    t.set(cx, tip, STAR);
    t.set(cx - 1, tip + 1, STAR);
    t.set(cx + 1, tip + 1, STAR);
    t.set(cx, tip - 1, STAR);
  }

  /** Level out a little ledge for a critter to stand on. */
  flatten(x) {
    const y0 = this.terrain.surface(x);
    for (let dx = -5; dx <= 5; dx++) {
      for (let y = 0; y < y0; y++) this.terrain.set(x + dx, y, 0);
      for (let y = y0; y < Math.min(H, y0 + 4); y++) if (!this.terrain.solid(x + dx, y)) this.terrain.set(x + dx, y, PACKED);
    }
  }

  paintBackground(t) {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    // banded sky (pixel-art friendly instead of a smooth gradient)
    const bands = 18;
    for (let i = 0; i < bands; i++) {
      const k = i / (bands - 1);
      g.fillStyle = mix(k < 0.5 ? t.sky[0] : t.sky[1], k < 0.5 ? t.sky[1] : t.sky[2], k < 0.5 ? k * 2 : (k - 0.5) * 2);
      g.fillRect(0, Math.floor((i * H) / bands), W, Math.ceil(H / bands) + 1);
    }
    if (t.stars) {
      for (let i = 0; i < 90 * t.stars; i++) {
        const x = Math.floor(hash(i, 3) * W), y = Math.floor(hash(i, 7) ** 1.6 * H * 0.6);
        g.fillStyle = hash(i, 9) > 0.8 ? '#fff' : 'rgba(255,255,255,.55)';
        g.fillRect(x, y, 1, 1);
      }
    }
    if (t.aurora) {
      for (let x = 0; x < W; x++) {
        const y = 30 + Math.sin(x * 0.03) * 10 + Math.sin(x * 0.11) * 4;
        for (let k = 0; k < 18; k++) {
          g.fillStyle = `rgba(${90 + k * 4},${255 - k * 6},${170 + k * 3},${0.22 * (1 - k / 18)})`;
          g.fillRect(x, Math.round(y + k), 1, 1);
        }
      }
    }
    if (t.moon) {
      g.fillStyle = t.moon;
      disc(g, 262, 34, 9);
      g.fillStyle = t.sky[0];
      disc(g, 266, 31, 8);
    }
    if (t.sun) {
      g.fillStyle = 'rgba(255,246,200,.35)';
      disc(g, 60, 34, 14);
      g.fillStyle = t.sun;
      disc(g, 60, 34, 9);
    }
    // two parallax-style mountain ranges for depth
    const range = (base, amp, color, seed) => {
      g.fillStyle = color;
      for (let x = 0; x < W; x++) {
        let y = base;
        for (let o = 1; o <= 3; o++) y -= Math.abs(Math.sin(x * 0.012 * o + hash(o, seed) * 9)) * (amp / o);
        g.fillRect(x, Math.round(y), 1, H - Math.round(y));
        // snowcaps
        g.fillStyle = 'rgba(255,255,255,.35)';
        if (y < base - amp * 0.85) g.fillRect(x, Math.round(y), 1, 2);
        g.fillStyle = color;
      }
    };
    range(H * 0.5, 50, t.far, 1);
    range(H * 0.62, 36, t.near, 2);
    return c;
  }

  /* ----------------------------- turns ---------------------------------- */

  get current() {
    return this.players[this.turnIndex];
  }

  alivePlayers() {
    return this.players.filter((p) => p.alive);
  }

  nextTurn() {
    const n = this.players.length;
    for (let k = 1; k <= n; k++) {
      const i = (this.turnIndex + k + n) % n;
      if (this.players[i].alive) {
        this.turnIndex = i;
        break;
      }
    }
    const p = this.current;
    // wind drifts a little every turn
    this.wind = clamp(this.wind + Math.round((this.rng() * 2 - 1) * 3), -PHYSICS.maxWind, PHYSICS.maxWind);
    p.fuel = FUEL;
    for (const q of this.players) q.remoteAir = false;
    this.phase = 'aim';
    this.phaseT = 0;
    this.retreatT = 0;
    this.shots = 0;
    this.aimQuietT = 0;
    this.aimDirty = false;
    this.turnNo++;
    this.plan = p.control === 'ai' ? this.planShot(p) : null;
    this.lastAimSent = '';
    this.emit('turn-start', { player: p.index, name: p.name, kind: p.kind, wind: this.wind, angle: Math.round(p.angle), power: Math.round(p.power), weapon: WEAPONS[p.weapon].id, fuel: p.fuel });
    this.sfx('turn');
    this.meltYellow(p);
  }

  /**
   * Start of a turn: the critter whose turn it is gets burned if it's standing in
   * yellow snow, then every yellow pixel ages a stage (the oldest melt away).
   * Deterministic, and it all lives in the terrain, so online snapshots carry it.
   */
  meltYellow(p) {
    const t = this.terrain;
    let found = false;
    for (let y = Math.round(p.y) - 12; y <= Math.round(p.y) + 2 && !found; y++) for (let dx = -4; dx <= 4; dx++) if (isYellow(t.get(p.x + dx, y))) found = true;
    let any = false;
    const d = t.data;
    for (let i = 0; i < d.length; i++) {
      const m = d[i];
      if (!isYellow(m)) continue;
      any = true;
      d[i] = m === YELLOW[3] ? 0 : m + 1;
    }
    if (any) t.dirty = true;
    if (found && p.alive) {
      this.pop(p.x, p.y - 26, 'melt');
      this.burstParticles(p.x, p.y - 2, 8, '#f2d94a', 30);
      this.sfx('sizzle');
      this.damage(p, BURN, null, 'melt');
    }
  }

  /** Big comic word over an impact. */
  pop(x, y, kind, scale) {
    const list = WORDS[kind] || WORDS.small;
    const sc = scale ?? (kind === 'big' || kind === 'direct' ? 3 : 2);
    this.world.add(new ComicPop(x, y, pick(list), sc, kind === 'melt' || kind === 'yellow' ? '#7a4a00' : kind === 'build' ? '#3a5f9a' : '#e8344e'));
  }

  /** Fire the current critter's weapon (also used by the element's `fire()`). */
  fire(fromNet) {
    if (this.state !== 'play' || this.phase !== 'aim') return false;
    const p = this.current;
    if (this.net && !fromNet && p.control === 'remote') return false;
    if (p.jumping && !fromNet) return false;
    const w = WEAPONS[p.weapon];
    if (!(p.ammo[p.weapon] > 0)) return false;
    p.ammo[p.weapon]--;
    const a = (p.angle * Math.PI) / 180;
    const sp = p.power * PHYSICS.speedPerPower;
    const x = p.x + Math.cos(a) * 7, y = p.y - 5 - Math.sin(a) * 7;
    const offs = w.spread ? [-4, 0, 4].slice(0, w.spread) : [0];
    for (const o of offs) {
      const b = ((p.angle + o) * Math.PI) / 180;
      this.world.add(new Projectile(this, x, y, Math.cos(b) * sp, -Math.sin(b) * sp, w, p));
    }
    this.phase = 'resolve';
    this.phaseT = 0;
    this.retreatT = RETREAT; // Worms-style: a few seconds to scurry off after throwing
    if (this.net && !fromNet) this.net.shot({ turn: this.turnNo, player: p.index, x: p.x, y: p.y, angle: p.angle, power: p.power, weapon: WEAPONS.indexOf(w) });
    this.emit('fire', { player: p.index, name: p.name, weapon: w.id, angle: Math.round(p.angle), power: Math.round(p.power), wind: this.wind, ammo: p.ammo[p.weapon] === Infinity ? null : p.ammo[p.weapon] });
    this.sfx('fire');
    this.burstParticles(x, y, 5, '#fff', 30);
    if (p.ammo[p.weapon] <= 0) p.weapon = 0;
    return true;
  }

  setAim(angle, power) {
    const p = this.current;
    if (!p || p.control !== 'local' || this.state !== 'play' || this.phase !== 'aim') return;
    if (angle != null) p.angle = clamp(Math.round(angle), 0, 180);
    if (power != null) p.power = clamp(Math.round(power), 5, 100);
    this.aimDirty = true;
    this.aimQuietT = 0;
  }

  selectWeapon(idOrStep) {
    const p = this.current;
    if (!p || this.phase !== 'aim') return;
    const n = WEAPONS.length;
    let i = p.weapon;
    if (typeof idOrStep === 'string') {
      const j = WEAPONS.findIndex((w) => w.id === idOrStep);
      if (j < 0 || !(p.ammo[j] > 0)) return;
      i = j;
    } else {
      for (let k = 0; k < n; k++) {
        i = (i + idOrStep + n) % n;
        if (p.ammo[i] > 0) break;
      }
    }
    if (i === p.weapon) return;
    p.weapon = i;
    this.sfx('blip');
    this.emit('weapon-change', { player: p.index, weapon: WEAPONS[i].id, name: WEAPONS[i].name, ammo: p.ammo[i] === Infinity ? null : p.ammo[i] });
  }

  walk(p, dir, dt) {
    p.face = dir;
    if (p.fuel <= 0 || p.falling || p.jumping) return false;
    const nx = p.x + dir * 24 * dt;
    if (nx < 4 || nx > W - 5) return false;
    const top = this.terrain.surface(Math.round(nx), p.y - 4);
    if (top < p.y - 3) return false; // too steep: jump it
    p.fuel = Math.max(0, p.fuel - Math.abs(nx - p.x));
    p.x = nx;
    if (top <= p.y) p.y = top;
    p.walking = true;
    return true;
  }

  supported(p, y = p.y) {
    return [-2, -1, 0, 1, 2].some((dx) => this.terrain.solid(p.x + dx, Math.round(y)));
  }

  /** Hop toward `dir` (-1 / 1). Costs walk fuel. */
  jump(p, dir) {
    if (!p.alive || p.jumping || p.falling || (p.fuel ?? 0) < JUMP.cost || !this.supported(p)) return false;
    p.fuel -= JUMP.cost;
    p.face = dir;
    p.jumping = true;
    p.vy = JUMP.vy;
    p.jvx = dir * JUMP.vx;
    p.jumpFrom = p.y;
    this.sfx('jump');
    this.burstParticles(p.x, p.y, 4, null, 20);
    return true;
  }

  /** Move hopping critters along their arc. Returns true while anyone is in the air. */
  updateJumps(dt) {
    let any = false;
    const t = this.terrain;
    for (const p of this.players) {
      if (!p.jumping) continue;
      if (!p.alive) {
        p.jumping = false;
        continue;
      }
      any = true;
      // sideways, stopping at walls (but stepping up small ledges)
      const nx = p.x + p.jvx * dt, side = Math.sign(p.jvx);
      if (nx < 4 || nx > W - 5) p.jvx = 0;
      else if (side) {
        const fx = Math.round(nx + side * 2);
        let wall = false;
        for (let y = Math.round(p.y) - 12; y <= Math.round(p.y) - 4; y++) if (t.solid(fx, y)) wall = true;
        if (wall) p.jvx = 0;
        else {
          p.x = nx;
          const top = t.surface(Math.round(p.x), Math.round(p.y) - 3);
          if (top < p.y) p.y = top;
        }
      }
      p.vy = Math.min(p.vy + PHYSICS.gravity * dt, 160);
      const ny = p.y + p.vy * dt;
      if (p.vy < 0) {
        // bonk heads on overhangs
        if ([-1, 0, 1].some((dx) => t.solid(p.x + dx, Math.round(ny) - 13))) p.vy = 0;
        else p.y = ny;
      } else {
        let landed = false;
        for (let y = Math.ceil(p.y); y <= Math.ceil(ny); y++) {
          if (this.supported(p, y)) {
            p.y = y;
            landed = true;
            break;
          }
        }
        if (!landed) p.y = ny;
        if (landed || this.supported(p)) {
          p.jumping = false;
          p.vy = 0;
          this.sfx('land');
          const drop = p.y - p.jumpFrom;
          if (drop > FALL_SAFE) {
            const dmg = Math.round((drop - FALL_SAFE) * 0.7);
            this.emit('player-fall', { player: p.index, name: p.name, distance: Math.round(drop), damage: dmg });
            if (dmg > 0) {
              if (dmg >= 8) this.pop(p.x, p.y - 26, 'fall', 2);
              this.damage(p, dmg, null, 'fall');
            }
          }
        }
      }
      if (p.y > H + 8) {
        p.jumping = false;
        this.emit('player-fall', { player: p.index, name: p.name, distance: Math.round(p.y - p.jumpFrom), damage: p.hp });
        this.eliminate(p, null, 'fall');
      }
    }
    return any;
  }

  /* ----------------------------- combat -------------------------------- */

  explode(x, y, w, owner, direct) {
    if (w.build) {
      const keep = this.players.filter((p) => p.alive);
      // don't bury anyone completely: leave an air pocket around each critter
      const n = this.terrain.fill(x, y, w.r, DRIFT);
      for (const p of keep) for (let dy = 1; dy <= 14; dy++) for (let dx = -4; dx <= 4; dx++) if (this.terrain.get(p.x + dx, p.y - dy) === DRIFT) this.terrain.set(p.x + dx, p.y - dy, 0);
      this.burstParticles(x, y, 16, '#fff', 60);
      this.pop(x, y - 10, 'build');
      this.sfx('build');
      this.emit('impact', { x: Math.round(x), y: Math.round(y), radius: w.r, weapon: w.id, player: owner.index, hits: [] });
      this.emit('terrain-change', { kind: 'build', x: Math.round(x), y: Math.round(y), radius: w.r, pixels: n });
      return;
    }
    const removed = this.terrain.carve(x, y, w.r);
    this.world.add(new Ring(x, y, w.r, '#ffffff'));
    this.burstParticles(x, y, 10 + w.r * 2, null, 40 + w.r * 5);
    this.cam.shake(Math.min(5, 1 + w.r / 5), 0.25);
    this.sfx(w.r > 12 ? 'boom' : 'splat');
    const hits = [];
    for (const p of this.players) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - x, p.y - 6 - y);
      const reach = w.r + 6;
      if (p !== direct && d >= reach) continue;
      const dmg = Math.max(1, Math.round(w.dmg * (p === direct ? 1 : 1 - d / reach)));
      hits.push({ player: p.index, damage: dmg });
      this.damage(p, dmg, owner, 'snow');
    }
    if (w.stain) {
      this.world.add(new Stain(x, y, w.stain));
      this.burstParticles(x, y, 14, '#f2d94a', 50);
      this.sfx('splorp');
    }
    const kind = w.stain ? 'yellow' : direct ? 'direct' : w.r >= 15 ? 'big' : w.r >= 10 || hits.length ? 'medium' : 'small';
    this.pop(x, y - 12 - w.r * 0.5, kind);
    this.emit('impact', { x: Math.round(x), y: Math.round(y), radius: w.r, weapon: w.id, player: owner.index, hits });
    if (removed) this.emit('terrain-change', { kind: 'crater', x: Math.round(x), y: Math.round(y), radius: w.r, pixels: removed });
  }

  damage(p, dmg, by, cause) {
    p.hp = Math.max(0, p.hp - dmg);
    p.hurtT = 0.4;
    if (by && by !== p) by.damageDealt = (by.damageDealt || 0) + dmg;
    this.world.add(new Popup(p.x, p.y - 22, '-' + dmg, cause === 'fall' ? '#ffd84a' : cause === 'melt' ? '#f2d94a' : '#ff8fa0'));
    this.emit('player-hit', { player: p.index, name: p.name, damage: dmg, health: p.hp, maxHealth: MAX_HP, by: by ? by.index : null, self: by === p, cause });
    this.sfx('hurt');
    if (p.hp <= 0) this.eliminate(p, by, cause);
  }

  eliminate(p, by, cause) {
    if (!p.alive) return;
    p.alive = false;
    p.hp = 0;
    this.burstParticles(p.x, p.y - 6, 24, p.team.b, 70);
    this.burstParticles(p.x, p.y - 6, 16, '#fff', 60);
    this.world.add(new Popup(p.x, p.y - 30, 'SNOWED!', p.team.b));
    this.emit('player-eliminated', { player: p.index, name: p.name, by: by ? by.index : null, cause, remaining: this.alivePlayers().length });
    this.sfx('ko');
  }

  onMiss(proj) {
    this.emit('impact', { x: Math.round(proj.x), y: Math.round(proj.y), radius: 0, weapon: proj.w.id, player: proj.owner.index, hits: [], miss: true });
  }

  burstParticles(x, y, n, color, speed = 50) {
    const cols = ['#ffffff', '#e8f2ff', '#cfe0f5', '#b9d0ee'];
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), s = rand(0.3, 1) * speed;
      this.world.add(new Particle(x, y, Math.cos(a) * s, Math.sin(a) * s - speed * 0.4, color || pick(cols), rand(0.4, 1.1)));
    }
  }

  /** Critters fall when the snow under them is blasted away. Returns true if any moved. */
  settlePlayers(dt) {
    let moving = false;
    for (const p of this.players) {
      if (!p.alive) {
        // leftover snow mounds just drop, no damage or events
        if (p.y < H + 8 && ![-2, -1, 0, 1, 2].some((dx) => this.terrain.solid(p.x + dx, p.y))) p.y++;
        continue;
      }
      if (p.jumping || p.remoteAir) {
        moving = true;
        continue;
      }
      const supported = [-2, -1, 0, 1, 2].some((dx) => this.terrain.solid(p.x + dx, p.y));
      if (supported && !p.falling) continue;
      if (!p.falling) {
        p.falling = true;
        p.fallFrom = p.y;
        p.vy = 0;
      }
      moving = true;
      p.vy = Math.min(p.vy + PHYSICS.gravity * dt, 160);
      let dy = p.vy * dt;
      while (dy > 0) {
        const s = Math.min(1, dy);
        dy -= s;
        p.y += s;
        if ([-2, -1, 0, 1, 2].some((dx) => this.terrain.solid(p.x + dx, Math.round(p.y)))) {
          p.y = Math.round(p.y);
          p.falling = false;
          const dist = p.y - p.fallFrom;
          if (dist > FALL_SAFE) {
            const dmg = Math.round((dist - FALL_SAFE) * 0.7);
            this.emit('player-fall', { player: p.index, name: p.name, distance: Math.round(dist), damage: dmg });
            if (dmg > 0) {
              if (dmg >= 8) this.pop(p.x, p.y - 26, 'fall', 2);
              this.damage(p, dmg, null, 'fall');
            }
          }
          this.sfx('land');
          break;
        }
      }
      if (p.y > H + 8) {
        p.falling = false;
        this.emit('player-fall', { player: p.index, name: p.name, distance: Math.round(p.y - p.fallFrom), damage: p.hp });
        this.eliminate(p, null, 'fall');
      }
    }
    return moving;
  }

  /* ----------------------------- CPU ----------------------------------- */

  /** Trace a shot through the current terrain. Returns closest approach to (tx, ty). */
  simulate(x, y, angle, power, tx, ty) {
    const a = (angle * Math.PI) / 180;
    let vx = Math.cos(a) * power * PHYSICS.speedPerPower, vy = -Math.sin(a) * power * PHYSICS.speedPerPower;
    const x0 = x, y0 = y, h = 1 / 120;
    let best = Infinity;
    for (let i = 0; i < 1200; i++) {
      vx += this.wind * PHYSICS.windAccel * h;
      vy += PHYSICS.gravity * h;
      x += vx * h;
      y += vy * h;
      const d = Math.hypot(x - tx, y - ty);
      if (d < best) best = d;
      if (x < -30 || x > W + 30 || y > H) break;
      if (Math.hypot(x - x0, y - y0) > 8 && this.terrain.solid(x, y)) break;
    }
    return { best, x, y };
  }

  planShot(p) {
    const foes = this.players.filter((q) => q.alive && q !== p);
    foes.sort((a, b) => Math.abs(a.x - p.x) + a.hp - (Math.abs(b.x - p.x) + b.hp));
    const t = Math.random() < 0.75 ? foes[0] : pick(foes);
    const err = { easy: [9, 6], normal: [4, 2.5], hard: [1.2, 0.6] }[this.cpuLevel] || [4, 2.5];
    let best = { score: Infinity, angle: p.angle, power: p.power };
    for (let ang = 10; ang <= 170; ang += 3) {
      for (let pow = 15; pow <= 100; pow += 3) {
        const a = (ang * Math.PI) / 180;
        const r = this.simulate(p.x + Math.cos(a) * 7, p.y - 5 - Math.sin(a) * 7, ang, pow, t.x, t.y - 6);
        // stay clear of our own blast
        const self = Math.hypot(r.x - p.x, r.y - p.y);
        const score = r.best + (self < 24 ? 200 : 0) + Math.abs(ang - p.angle) * 0.02;
        if (score < best.score) best = { score, angle: ang, power: pow };
      }
    }
    // pick a weapon: save the big stuff for when we're on target
    const has = (id) => p.ammo[WEAPONS.findIndex((w) => w.id === id)] > 0;
    let weapon = 'snowball';
    const roll = Math.random();
    if (best.score < 10 && has('slush') && roll < 0.5) weapon = 'slush';
    else if (has('flurry') && roll < 0.3) weapon = 'flurry';
    else if (has('cone') && roll > 0.85) weapon = 'cone';
    else if (best.score > 40 && has('icicle')) weapon = 'icicle';
    else if (best.score < 16 && has('yellow') && roll > 0.7) weapon = 'yellow';
    else if (best.score < 25 && has('avalanche') && roll > 0.55) weapon = 'avalanche';
    return {
      target: t.index,
      angle: clamp(Math.round(best.angle + (Math.random() * 2 - 1) * err[1]), 0, 180),
      power: clamp(Math.round(best.power + (Math.random() * 2 - 1) * err[0]), 5, 100),
      weapon,
      score: best.score,
    };
  }

  /* ----------------------------- update -------------------------------- */

  update(dt) {
    const inp = this.input;
    this.time += dt;
    this.stateT += dt;
    if (this.wipeT != null) this.wipeT += dt;

    for (const f of this.flakes) {
      f.y += (10 + f.s * 10) * dt;
      f.x += (this.wind * 3 + Math.sin(this.time + f.s * 9) * 3) * f.s * dt;
      if (f.y > H) (f.y = HUD_H), (f.x = rand(0, W));
      if (f.x < 0) f.x += W;
      if (f.x > W) f.x -= W;
    }

    if (this.leaveAsk > 0) this.leaveAsk -= dt;
    if (inp.pressed('pause') && this.net && this.state !== 'lobby') {
      // online games can't pause; Esc twice leaves the room
      if (this.leaveAsk > 0) this.net.leave();
      else this.leaveAsk = 2;
    } else if (inp.pressed('pause')) {
      if (this.state === 'play') this.pause();
      else if (this.state === 'paused') this.resume();
    }

    if (this.state === 'title') this.updateTitle(dt);
    else if (this.state === 'lobby') this.updateLobby(dt);
    else if (this.state === 'play') this.updatePlay(dt);
    else if (this.state === 'paused') {
      if (inp.pressed('fire')) this.resume();
    } else if (this.state === 'round-over') {
      this.world.update(dt, this);
      this.terrain.settle();
      if (this.net && !this.net.isHost) {
        const adv = this.net.take('advance', this.round);
        if (adv) {
          this.rng.set(adv.rng);
          this.afterRound();
        }
      } else if ((this.stateT > 1 && inp.pressed('fire')) || this.stateT > 4) {
        this.net?.advance(this.round, this.rng.get());
        this.afterRound();
      }
    } else if (this.state === 'match-over') {
      this.world.update(dt, this);
      if (this.stateT > 1.2 && inp.pressed('fire')) {
        if (!this.net) this.toTitle();
        else if (this.net.isHost) this.net.backToLobby();
      }
    }
    this.cam.update(dt);
    inp.endFrame();
  }

  updateTitle() {
    const inp = this.input;
    const rows = this.onOnline ? 8 : 7; // 4 players, rounds, cpu level, start, online
    if (inp.pressed('up')) (this.menu = (this.menu + rows - 1) % rows), this.sfx('blip');
    if (inp.pressed('down')) (this.menu = (this.menu + 1) % rows), this.sfx('blip');
    const d = (inp.pressed('right') || inp.pressed('walkR') ? 1 : 0) - (inp.pressed('left') || inp.pressed('walkL') ? 1 : 0);
    if (d) {
      this.sfx('blip');
      if (this.menu < 4) {
        const opts = this.menu < 2 ? ['human', 'cpu'] : ['off', 'human', 'cpu'];
        const i = opts.indexOf(this.setup[this.menu]);
        this.setup[this.menu] = opts[(i + d + opts.length) % opts.length];
      } else if (this.menu === 4) {
        const opts = [1, 3, 5, 7];
        this.rounds = opts[(opts.indexOf(this.rounds) + d + opts.length) % opts.length] || 3;
      } else if (this.menu === 5) {
        const opts = ['easy', 'normal', 'hard'];
        this.cpuLevel = opts[(opts.indexOf(this.cpuLevel) + d + 3) % 3];
      }
    }
    if (inp.pressed('fire') && this.stateT > 0.2) {
      if (this.menu === 7) this.onOnline();
      else this.newMatch();
    }
  }

  updatePlay(dt) {
    const inp = this.input;
    this.phaseT += dt;
    this.world.update(dt, this);
    const settling = this.terrain.settle() | this.terrain.settle();
    const hopping = this.updateJumps(dt);
    const falling = this.settlePlayers(dt) || hopping;
    for (const p of this.players) if (p.hurtT > 0) p.hurtT -= dt;
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t > 1.6) this.banner = null;
    }

    if (this.phase === 'intro') {
      if (this.phaseT > 1.2 && !falling) this.nextTurn();
      return;
    }

    if (this.phase === 'aim') {
      const p = this.current;
      if (!p.alive) return this.endTurn();
      p.walking = false;
      if (p.control === 'local') this.humanAim(p, dt);
      else if (p.control === 'ai') this.cpuAim(p, dt);
      else this.remoteAim(p);
      if (this.net && p.control !== 'remote') this.net.aim(this.turnNo, p);
      if (this.aimDirty) {
        this.aimQuietT += dt;
        if (this.aimQuietT > 0.3) {
          this.aimDirty = false;
          this.emit('aim-change', { player: p.index, angle: Math.round(p.angle), power: Math.round(p.power) });
        }
      }
      return;
    }

    if (this.phase === 'resolve') {
      this.retreat(dt);
      const busy = this.world.entities.some((e) => e.blocking) || settling || falling || this.retreatT > 0;
      if (busy) this.phaseT = Math.min(this.phaseT, 0);
      if (!busy && this.phaseT > 0.6) {
        if (this.net && !this.net.isHost) this.phase = 'wait';
        else {
          this.net?.sync(this.snapshot());
          this.endTurn();
        }
      }
    }
    if (this.phase === 'wait') {
      // guests wait for the host's word on how the turn ended
      const snap = this.net && this.net.take('sync', this.turnNo);
      if (snap) {
        this.applySnapshot(snap);
        this.endTurn();
      }
    }
  }

  /** After the throw: a few seconds to keep walking with whatever is left on the walk meter. */
  retreat(dt) {
    const p = this.current;
    if (!p) return;
    p.walking = false;
    if (this.retreatT > 0) {
      this.retreatT -= dt;
      if (!p.alive) this.retreatT = 0;
      else if (p.control === 'local') {
        const d = this.input.axis('walkL', 'walkR');
        if (d) this.walk(p, d, dt);
        if (this.input.pressed('jump')) this.jump(p, d || (p.angle > 90 ? 1 : -1)); // no direction held: hop away from the target
        if ((p.fuel <= 0 && !p.jumping) || (this.input.pressed('fire') && this.phaseT > 0.3)) this.retreatT = 0;
      } else if (p.control === 'ai') {
        // CPU: scuttle a few steps away from where it threw
        const plan = this.plan || (this.plan = {});
        if (plan.retreat == null) plan.retreat = Math.min(p.fuel ?? 0, 10 + Math.random() * 10);
        const before = p.x, dir = p.angle > 90 ? 1 : -1;
        if (plan.retreat > 0 && this.phaseT > 0.3 && !p.jumping) {
          if (!this.walk(p, dir, dt) && !plan.hopped) plan.hopped = this.jump(p, dir) || 'no';
        }
        plan.retreat -= Math.abs(p.x - before);
        if (this.phaseT > 0.3 && !p.jumping && (plan.retreat <= 0 || (p.x === before && plan.hopped))) this.retreatT = 0;
      }
      // remote critters: positions arrive through remoteAimUpdate; wait out the window
    }
    if (this.net && p.control !== 'remote') this.net.aim(this.turnNo, p);
  }

  humanAim(p, dt) {
    const inp = this.input;
    const rep = (key, axis) => {
      // tap = 1 step, hold = accelerate
      const d = axis;
      if (!d) return (this.held[key] = 0), 0;
      this.held[key] += dt;
      if (this.held[key] === dt) return d;
      const t = this.held[key];
      return t > 0.25 ? d * dt * (t > 1 ? 70 : 30) : 0;
    };
    const da = rep('ang', inp.axis('right', 'left'));
    const dp = rep('pow', inp.axis('down', 'up'));
    if (da || dp) {
      p.angleF = clamp((p.angleF ?? p.angle) + da, 0, 180);
      p.powerF = clamp((p.powerF ?? p.power) + dp, 5, 100);
      const na = Math.round(p.angleF), np = Math.round(p.powerF);
      if (na !== p.angle || np !== p.power) {
        p.angle = na;
        p.power = np;
        this.aimDirty = true;
        this.aimQuietT = 0;
        if ((this.time * 30) % 2 < 1) this.sfx('tick');
      }
    } else {
      p.angleF = p.angle;
      p.powerF = p.power;
    }
    const walk = inp.axis('walkL', 'walkR');
    if (walk) this.walk(p, walk, dt);
    if (inp.pressed('jump')) this.jump(p, walk || p.face || (p.angle > 90 ? -1 : 1));
    if (inp.pressed('prev')) this.selectWeapon(-1);
    if (inp.pressed('next')) this.selectWeapon(1);
    if (inp.pressed('fire') && this.phaseT > 0.15) this.fire();
  }

  /** CPU: is it worth walking (or hopping) somewhere better before aiming? Returns {x} or null. */
  decideMove(p, plan) {
    const t = this.terrain;
    const foes = this.players.filter((q) => q.alive && q !== p);
    const target = this.players[plan.target] || foes[0];
    if (!target) return null;
    const inYellow = (x, y) => {
      for (let yy = Math.round(y) - 3; yy <= Math.round(y) + 2; yy++) for (let dx = -4; dx <= 4; dx++) if (isYellow(t.get(x + dx, yy))) return true;
      return false;
    };
    const near = foes.some((q) => Math.abs(q.x - p.x) < 26);
    const hazard = inYellow(p.x, p.y);
    const bad = plan.score > 20;
    if (!hazard && !near && !bad && Math.random() > 0.35) return null;
    const reach = Math.max(0, (p.fuel ?? 0) - 18); // keep some fuel to scurry off after throwing
    if (reach < 8) return null;
    const scoreAt = (x, y) => {
      let best = Infinity;
      for (let ang = 10; ang <= 170; ang += 8) {
        const a = (ang * Math.PI) / 180;
        for (let pow = 20; pow <= 100; pow += 8) {
          const s = this.simulate(x + Math.cos(a) * 7, y - 5 - Math.sin(a) * 7, ang, pow, target.x, target.y - 6);
          const self = Math.hypot(s.x - x, s.y - y);
          best = Math.min(best, s.best + (self < 24 ? 200 : 0));
        }
      }
      return best;
    };
    let pick = null, here = Infinity;
    for (let dx = -Math.min(reach, 60); dx <= Math.min(reach, 60); dx += 10) {
      const x = Math.round(p.x + dx);
      if (x < 8 || x > W - 9) continue;
      const y = t.surface(x, Math.max(HUD_H, Math.round(p.y) - 20));
      if (y >= H - 2 || y < HUD_H + 14) continue;
      let s = scoreAt(x, y);
      s += (y - p.y) * 0.4; // a little higher ground is nice
      s += Math.abs(dx) * 0.08 + Math.random() * 4;
      if (inYellow(x, y)) s += 120;
      if (foes.some((q) => Math.abs(q.x - x) < 22)) s += 30;
      if (dx === 0) here = s;
      if (!pick || s < pick.s) pick = { x, s };
    }
    if (!pick || pick.x === Math.round(p.x) || (!hazard && here - pick.s < 6 && Math.random() < 0.5)) return null;
    return { x: pick.x, t: 0 };
  }

  cpuAim(p, dt) {
    let plan = this.plan;
    if (this.phaseT < 0.5) return;
    if (plan.move === undefined) plan.move = this.decideMove(p, plan);
    if (plan.move) {
      const m = plan.move;
      m.t += dt;
      if (p.jumping || p.falling) return;
      const dir = Math.sign(m.x - p.x);
      if (!dir || Math.abs(m.x - p.x) < 1.5 || (p.fuel ?? 0) <= 12 || m.t > 5) {
        // arrived (or gave up): aim from here
        this.plan = plan = this.planShot(p);
        plan.move = null;
        return;
      }
      if (!this.walk(p, dir, dt) && !this.jump(p, dir)) m.t = 99;
      return;
    }
    if (this.phaseT < 0.7) return;
    const wi = WEAPONS.findIndex((w) => w.id === plan.weapon);
    if (wi >= 0 && p.weapon !== wi && p.ammo[wi] > 0) this.selectWeapon(plan.weapon);
    const a = approach(p.angle, plan.angle, 80 * dt), pw = approach(p.power, plan.power, 60 * dt);
    if (Math.round(a) !== Math.round(p.angle) || Math.round(pw) !== Math.round(p.power)) {
      this.aimDirty = true;
      this.aimQuietT = 0;
    }
    p.angle = a;
    p.power = pw;
    if (a === plan.angle && pw === plan.power) {
      plan.ready = (plan.ready || 0) + dt;
      if (plan.ready > 0.35) {
        p.angle = Math.round(p.angle);
        p.power = Math.round(p.power);
        this.fire();
      }
    }
  }

  /** Apply a shot that arrived over the network for the current (remote) critter. */
  remoteAim(p) {
    const shot = this.net && this.net.take('shot', this.turnNo);
    if (!shot || shot.player !== p.index) return;
    p.x = shot.x;
    p.y = shot.y;
    p.angle = shot.angle;
    p.power = shot.power;
    if (p.ammo[shot.weapon] > 0) p.weapon = shot.weapon;
    this.fire(true);
  }

  /** Live aim preview from the network (cosmetic; the shot message is authoritative). */
  remoteAimUpdate(m) {
    const p = this.current;
    if (this.state !== 'play' || (this.phase !== 'aim' && this.phase !== 'resolve') || m.turn !== this.turnNo || !p || p.index !== m.player || p.control !== 'remote') return;
    p.walking = Math.abs(p.x - m.x) > 0.01;
    p.x = m.x;
    p.y = m.y;
    p.remoteAir = !!m.air;
    if (m.fuel != null) p.fuel = m.fuel;
    if (this.phase === 'resolve') return; // after the throw only the retreat walk matters
    p.angle = m.angle;
    p.power = m.power;
    if (p.ammo[m.weapon] > 0) p.weapon = m.weapon;
  }

  /** Everything a peer needs to agree with the host after a turn. */
  snapshot() {
    return {
      turn: this.turnNo,
      turnIndex: this.turnIndex,
      rng: this.rng.get(),
      wind: this.wind,
      players: this.players.map((p) => ({ x: p.x, y: p.y, hp: p.hp, alive: p.alive, wins: p.wins, weapon: p.weapon, angle: p.angle, power: p.power, ammo: p.ammo.map((a) => (a === Infinity ? -1 : a)) })),
      terrain: b64(this.terrain.serialize()),
    };
  }

  applySnapshot(s) {
    this.turnIndex = s.turnIndex;
    this.rng.set(s.rng);
    this.wind = s.wind;
    s.players.forEach((q, i) => {
      const p = this.players[i];
      if (!p) return;
      Object.assign(p, { x: q.x, y: q.y, hp: q.hp, alive: q.alive, wins: q.wins, weapon: q.weapon, angle: q.angle, power: q.power, falling: false, jumping: false, remoteAir: false });
      p.ammo = q.ammo.map((a) => (a < 0 ? Infinity : a));
    });
    this.terrain.load(unb64(s.terrain));
  }

  /** A remote player left: the host's CPU takes over their critter. */
  takeOver(index, control) {
    const p = this.players[index];
    if (!p) return;
    p.kind = 'cpu';
    p.control = control;
    if (this.state === 'play' && this.phase === 'aim' && this.current === p && control === 'ai') this.plan = this.planShot(p);
  }

  /* ----------------------------- online lobby -------------------------- */

  updateLobby() {
    const inp = this.input;
    const net = this.net;
    if (!net) return this.setState('title');
    if (inp.pressed('pause')) return net.leave();
    if (!net.isHost) return;
    const L = net.lobby;
    const rows = 7; // 4 slots, rounds, cpu level, start
    if (inp.pressed('up')) (this.menu = (this.menu + rows - 1) % rows), this.sfx('blip');
    if (inp.pressed('down')) (this.menu = (this.menu + 1) % rows), this.sfx('blip');
    const d = (inp.pressed('right') || inp.pressed('walkR') ? 1 : 0) - (inp.pressed('left') || inp.pressed('walkL') ? 1 : 0);
    if (d) {
      if (this.menu >= 1 && this.menu < 4 && !L.slots[this.menu].peer) {
        const opts = ['open', 'cpu', 'off'];
        const sl = L.slots[this.menu];
        sl.kind = opts[(opts.indexOf(sl.kind) + d + 3) % 3];
      } else if (this.menu === 4) {
        const opts = [1, 3, 5, 7];
        L.rounds = opts[(opts.indexOf(L.rounds) + d + opts.length) % opts.length] || 3;
      } else if (this.menu === 5) {
        const opts = ['easy', 'normal', 'hard'];
        L.cpuLevel = opts[(opts.indexOf(L.cpuLevel) + d + 3) % 3];
      }
      this.sfx('blip');
      net.broadcastLobby();
    }
    if (inp.pressed('fire') && this.menu === 6 && this.stateT > 0.2) {
      if (!net.startMatch()) this.sfx('hurt');
    }
  }

  drawLobby() {
    const ctx = this.ctx;
    const net = this.net;
    this.shade(0.35);
    if (!net) return;
    const L = net.lobby;
    drawText(ctx, 'ONLINE ROOM', W / 2, 14, '#cfe0f5', 1, 'center', '#1d1830');
    drawText(ctx, L.code || '....', W / 2, 24, '#ffffff', 4, 'center', '#3a5f9a');
    const host = net.isHost;
    const rows = [
      ...L.slots.map((sl, i) => {
        const val = sl.peer ? (sl.you ? 'YOU' : 'PLAYER') : sl.kind === 'open' ? 'OPEN' : sl.kind.toUpperCase();
        return [TEAMS[i].name, val + (i === 0 ? ' HOST' : ''), TEAMS[i].b, sl.kind === 'off', i > 0 && !sl.peer];
      }),
      ['ROUNDS', String(L.rounds), '#fff', false, true],
      ['CPU SKILL', L.cpuLevel.toUpperCase(), '#fff', false, true],
      ...(host ? [['START', '', '#ffd84a', !net.canStart(), false]] : []),
    ];
    ctx.fillStyle = 'rgba(16,12,32,.6)';
    ctx.fillRect(W / 2 - 66, 50, 132, rows.length * 9 + 6);
    rows.forEach(([label, val, col, dim, editable], i) => {
      const y = 54 + i * 9;
      const sel = host && this.menu === i;
      if (sel) drawText(ctx, '>', W / 2 - 60, y, '#ffd84a');
      drawText(ctx, label, W / 2 - 52, y, dim ? '#6a6088' : col);
      const arrows = sel && editable;
      if (val) drawText(ctx, (arrows ? '< ' : '') + val + (arrows ? ' >' : ''), W / 2 + 58, y, dim ? '#6a6088' : '#fff', 1, 'right');
    });
    const msg = host
      ? net.canStart()
        ? 'SHARE THE CODE, THEN START'
        : 'WAITING FOR A FRIEND TO JOIN...'
      : 'WAITING FOR THE HOST TO START...';
    if ((this.time * 2) % 2 < 1.5) drawText(ctx, msg, W / 2, 128, '#fff', 1, 'center', '#1d1830');
    drawText(ctx, (net.peerCount() + 1) + ' CONNECTED  ESC TO LEAVE', W / 2, 140, '#9d93c0', 1, 'center', '#1d1830');
  }

  endTurn() {
    const p = this.current;
    if (p) this.emit('turn-end', { player: p.index, name: p.name });
    const alive = this.alivePlayers();
    if (alive.length <= 1) return this.endRound(alive[0] || null);
    this.nextTurn();
  }

  endRound(winner) {
    if (winner) {
      winner.wins++;
      this.sfx('win');
    } else this.sfx('ko');
    this.roundWinner = winner;
    this.setState('round-over');
    this.emit('round-end', { round: this.round, winner: winner ? winner.index : null, name: winner ? winner.name : null, standings: this.playerInfo() });
  }

  afterRound() {
    const need = Math.floor(this.rounds / 2) + 1;
    const leader = this.players.slice().sort((a, b) => b.wins - a.wins)[0];
    if (this.round >= this.rounds || leader.wins >= need) {
      const top = this.players.filter((p) => p.wins === leader.wins);
      const champ = top.length === 1 ? leader : null;
      if (champ && champ.kind === 'human') {
        this.totalWins[champ.team.id] = (this.totalWins[champ.team.id] || 0) + 1;
        try {
          localStorage.setItem(HI_KEY, JSON.stringify(this.totalWins));
        } catch {}
      }
      this.champ = champ;
      this.setState('match-over');
      this.synth.song([64, 0, 67, 0, 72, 0, 71, 72, 0, 0, 0, 0], 150);
      setTimeout(() => this.synth.song(null), 2400);
      this.emit('match-end', { winner: champ ? champ.index : null, name: champ ? champ.name : null, standings: this.playerInfo(), rounds: this.round });
    } else this.nextRound();
  }

  playerInfo() {
    return this.players.map((p) => ({ index: p.index, name: p.name, kind: p.kind, color: p.team.b, health: p.hp, alive: p.alive, wins: p.wins }));
  }

  /* ----------------------------- audio --------------------------------- */

  sfx(name) {
    const s = this.synth;
    switch (name) {
      case 'fire': s.tone('square', 180, 520, 0.12, 0.25); s.noise(0.12, 0.25, 900); break;
      case 'splat': s.noise(0.25, 0.5, 700); s.tone('triangle', 200, 60, 0.2, 0.4); break;
      case 'boom': s.noise(0.5, 0.7, 400); s.tone('sawtooth', 120, 30, 0.45, 0.35); break;
      case 'build': s.noise(0.3, 0.35, 2400); s.tone('triangle', 300, 600, 0.2, 0.25); break;
      case 'drill': s.tone('sawtooth', 900, 300, 0.3, 0.12); break;
      case 'split': s.tone('square', 900, 1400, 0.08, 0.2); break;
      case 'hurt': s.tone('square', 520, 160, 0.18, 0.3); break;
      case 'ko': s.tone('square', 440, 60, 0.6, 0.35); s.noise(0.4, 0.3, 1200); break;
      case 'land': s.noise(0.08, 0.25, 500); break;
      case 'turn': s.tone('triangle', 660, 660, 0.06, 0.2); s.tone('triangle', 990, 990, 0.08, 0.2, 0.07); break;
      case 'round': [523, 659, 784].forEach((f, i) => s.tone('square', f, f, 0.1, 0.2, i * 0.1)); break;
      case 'win': [523, 659, 784, 1047].forEach((f, i) => s.tone('square', f, f, 0.14, 0.22, i * 0.12)); break;
      case 'blip': s.tone('square', 700, 900, 0.04, 0.15); break;
      case 'tick': s.tone('square', 1200, 1200, 0.015, 0.06); break;
      case 'roll': s.noise(0.5, 0.3, 300); s.tone('triangle', 90, 60, 0.5, 0.25); break;
      case 'splorp': s.tone('sine', 500, 90, 0.25, 0.4); s.noise(0.2, 0.3, 1500); break;
      case 'sizzle': s.noise(0.6, 0.3, 4000); break;
      case 'jump': s.tone('square', 300, 700, 0.1, 0.18); break;
    }
  }

  /* ----------------------------- render -------------------------------- */

  render() {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(this.cam.ox, this.cam.oy);
    if (this.bg) ctx.drawImage(this.bg, 0, 0);
    else this.screen.clear('#1c1838');
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    for (const f of this.flakes) if (f.s < 0.75) ctx.fillRect(Math.round(f.x), Math.round(f.y), 1, 1);
    this.terrain.draw(ctx);

    if (this.state !== 'title' && this.state !== 'lobby') {
      for (const p of this.players) this.drawPlayer(p);
      this.world.draw(ctx, this.cam);
    }
    ctx.fillStyle = '#fff';
    for (const f of this.flakes) if (f.s >= 0.75) ctx.fillRect(Math.round(f.x), Math.round(f.y), 1, 1);
    ctx.restore();

    if (this.state === 'title') return this.drawTitle();
    if (this.state === 'lobby') return this.drawLobby();
    this.drawHud();
    if (this.banner) {
      const b = this.banner;
      const y = 62 - Math.max(0, 0.25 - b.t) * 120;
      drawText(ctx, b.text, W / 2, y, '#fff', 3, 'center', '#1d1830');
      drawText(ctx, b.sub, W / 2, y + 20, '#cfe0f5', 1, 'center', '#1d1830');
    }
    if (this.net && this.state === 'play' && this.phase === 'aim' && this.current) {
      const p = this.current;
      const mine = p.control === 'local';
      const t = mine ? 'YOUR TURN!' : 'WAITING FOR ' + p.name + '...';
      if (mine ? this.phaseT < 1.5 : (this.time * 2) % 2 < 1.5) drawText(this.ctx, t, W / 2, H - 12, mine ? '#ffd84a' : '#cfe0f5', 1, 'center', '#1d1830');
    }
    if (this.leaveAsk > 0 && this.net) drawText(this.ctx, 'PRESS ESC AGAIN TO LEAVE THE ROOM', W / 2, HUD_H + 4, '#ff8fa0', 1, 'center', '#1d1830');
    if (this.state === 'paused') {
      this.shade(0.55);
      drawText(ctx, 'PAUSED', W / 2, 70, '#fff', 3, 'center', '#1d1830');
      drawText(ctx, 'PRESS P OR FIRE TO RESUME', W / 2, 96, '#cfe0f5', 1, 'center');
    }
    if (this.state === 'round-over') this.drawStandings(this.roundWinner ? this.roundWinner.name + ' WINS THE ROUND!' : 'EVERYONE GOT SNOWED!', 'NEXT ROUND...');
    if (this.state === 'match-over') this.drawStandings(this.champ ? this.champ.name + ' WINS THE MATCH!' : "IT'S A DRAW!", 'PRESS FIRE');
  }

  shade(a) {
    this.ctx.fillStyle = `rgba(16,12,32,${a})`;
    this.ctx.fillRect(0, 0, W, H);
  }

  drawPlayer(p) {
    const ctx = this.ctx;
    const active = this.state === 'play' && this.phase === 'aim' && this.current === p;
    if (!p.alive) {
      drawCritter(ctx, p.x, p.y, p.team, 90, { dead: true });
      return;
    }
    const blink = (this.time + p.index * 1.7) % 3.2 < 0.12;
    drawCritter(ctx, p.x, p.y, p.team, p.angle, { blink, hurt: p.hurtT > 0, bob: p.walking && (this.time * 8) % 2 < 1 });
    // health bar
    const bw = 12, hx = Math.round(p.x) - 6, hy = Math.round(p.y) - 20;
    ctx.fillStyle = '#1d1830';
    ctx.fillRect(hx - 1, hy - 1, bw + 2, 4);
    ctx.fillStyle = '#3a2f55';
    ctx.fillRect(hx, hy, bw, 2);
    ctx.fillStyle = p.hp > 50 ? '#7cf0a0' : p.hp > 25 ? '#ffd84a' : '#ff5a6a';
    ctx.fillRect(hx, hy, Math.ceil((bw * p.hp) / MAX_HP), 2);
    // walk meter, while this critter can still walk (aiming or retreating)
    const retreating = this.state === 'play' && this.phase === 'resolve' && this.current === p && this.retreatT > 0;
    if (active || retreating) {
      ctx.fillStyle = '#1d1830';
      ctx.fillRect(hx - 1, hy + 2, bw + 2, 3);
      ctx.fillStyle = '#3a2f55';
      ctx.fillRect(hx, hy + 3, bw, 1);
      ctx.fillStyle = (p.fuel ?? 0) > FUEL * 0.25 ? '#8fd0ff' : '#ff8fa0';
      ctx.fillRect(hx, hy + 3, Math.ceil((bw * (p.fuel ?? 0)) / FUEL), 1);
    }
    if (retreating && (p.fuel ?? 0) > 0) {
      const flash = (this.time * 6) % 2 < 1.4;
      if (flash) drawText(ctx, 'RUN! ' + Math.ceil(this.retreatT), p.x, hy - 8, '#ffd84a', 1, 'center', '#1d1830');
    }
    if (this.net && p.control === 'local' && !active && !retreating) drawText(ctx, 'YOU', p.x, hy - 7, p.team.b, 1, 'center', '#1d1830');
    if (active) {
      // bouncing marker + aim guide
      const by = hy - 6 - (Math.sin(this.time * 6) > 0 ? 1 : 0);
      ctx.fillStyle = p.team.b;
      ctx.fillRect(Math.round(p.x) - 2, by, 5, 1);
      ctx.fillRect(Math.round(p.x) - 1, by + 1, 3, 1);
      ctx.fillRect(Math.round(p.x), by + 2, 1, 1);
      const a = (p.angle * Math.PI) / 180;
      const len = 10 + p.power * 0.22;
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      for (let i = 9; i < len; i += 3) ctx.fillRect(Math.round(p.x + Math.cos(a) * i), Math.round(p.y - 5 - Math.sin(a) * i), 1, 1);
    }
  }

  drawHud() {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(16,12,32,.72)';
    ctx.fillRect(0, 0, W, HUD_H - 1);
    const p = this.current;
    if (p && this.state !== 'title') {
      const w = WEAPONS[p.weapon];
      drawText(ctx, p.name, 4, 3, p.team.b);
      let x = 4 + textWidth(p.name) + 6;
      if (p.kind === 'cpu') {
        drawText(ctx, 'CPU', x, 3, '#9d93c0');
        x += 16;
      }
      drawText(ctx, 'ANG', x, 3, '#9d93c0');
      drawText(ctx, String(Math.round(p.angle)).padStart(3, ' '), x + 14, 3, '#fff');
      x += 32;
      drawText(ctx, 'POW', x, 3, '#9d93c0');
      drawText(ctx, String(Math.round(p.power)).padStart(3, ' '), x + 14, 3, '#fff');
      x += 32;
      const ammo = p.ammo[p.weapon] === Infinity ? '' : ' X' + p.ammo[p.weapon];
      drawText(ctx, w.name + ammo, x, 3, '#ffd84a');
      x += textWidth(w.name + ammo) + 6;
      // walk meter
      if (x + 46 < W - 62) {
        const f = clamp((p.fuel ?? 0) / FUEL, 0, 1);
        drawText(ctx, 'WALK', x, 3, '#9d93c0');
        ctx.fillStyle = '#1d1830';
        ctx.fillRect(x + 17, 2, 26, 7);
        ctx.fillStyle = '#3a2f55';
        ctx.fillRect(x + 18, 3, 24, 5);
        ctx.fillStyle = f > 0.25 ? '#8fd0ff' : '#ff8fa0';
        ctx.fillRect(x + 18, 3, Math.ceil(24 * f), 5);
        if (this.phase === 'resolve' && this.retreatT > 0 && f > 0) drawText(ctx, 'RUN!', x + 46, 3, '#ffd84a');
      }
    }
    // wind
    const wx = W - 58;
    drawText(ctx, 'WIND', wx, 3, '#9d93c0');
    const wv = Math.abs(this.wind);
    const arrow = this.wind === 0 ? '-' : (this.wind > 0 ? '>' : '<').repeat(Math.min(3, Math.ceil(wv / 3.4)));
    drawText(ctx, arrow + wv, wx + 20, 3, wv > 6 ? '#ff8fa0' : '#fff');
    // round
    drawText(ctx, this.round + '/' + this.rounds, W - 4, 3, '#9d93c0', 1, 'right');
  }

  drawStandings(title, foot) {
    const ctx = this.ctx;
    this.shade(0.5);
    drawText(ctx, title, W / 2, 44, '#fff', 2, 'center', '#1d1830');
    const rows = this.players;
    rows.forEach((p, i) => {
      const y = 72 + i * 16;
      drawCritter(ctx, W / 2 - 60, y + 10, p.team, 45, { dead: !p.alive && this.state === 'round-over' });
      drawText(ctx, p.name + (p.kind === 'cpu' ? ' CPU' : ''), W / 2 - 48, y + 2, p.team.b);
      for (let k = 0; k < p.wins; k++) drawBall(ctx, W / 2 + 20 + k * 7, y + 4, 3, '#fff');
    });
    if ((this.stateT * 2) % 2 < 1.4) drawText(ctx, foot, W / 2, 152, '#cfe0f5', 1, 'center');
  }

  drawTitle() {
    const ctx = this.ctx;
    this.shade(0.25);
    const bob = Math.round(Math.sin(this.time * 2) * 2);
    drawText(ctx, 'SNOWED', W / 2, 20 + bob, '#ffffff', 4, 'center', '#3a5f9a');
    drawText(ctx, 'EARTH', W / 2, 44 + bob, '#bfe6ff', 4, 'center', '#3a5f9a');
    drawCritter(ctx, 70, this.terrain.surface(70), TEAMS[0], 30 + Math.sin(this.time) * 20, { blink: this.time % 3 < 0.1 });
    drawCritter(ctx, 250, this.terrain.surface(250), TEAMS[1], 150 - Math.sin(this.time) * 20, { blink: (this.time + 1) % 3 < 0.1 });

    const rows = [
      ...this.setup.map((k, i) => [TEAMS[i].name, k.toUpperCase(), TEAMS[i].b, k === 'off']),
      ['ROUNDS', String(this.rounds), '#fff'],
      ['CPU SKILL', this.cpuLevel.toUpperCase(), '#fff'],
      ['START', '', '#ffd84a'],
      ...(this.onOnline ? [['PLAY ONLINE', '', '#8fd0ff']] : []),
    ];
    ctx.fillStyle = 'rgba(16,12,32,.6)';
    ctx.fillRect(W / 2 - 62, 72, 124, rows.length * 9 + 6);
    rows.forEach(([label, val, col, dim], i) => {
      const y = 76 + i * 9;
      const sel = this.menu === i;
      if (sel) drawText(ctx, '>', W / 2 - 56, y, '#ffd84a');
      drawText(ctx, label, W / 2 - 48, y, dim ? '#6a6088' : col);
      if (val) drawText(ctx, (sel ? '< ' : '') + val + (sel ? ' >' : ''), W / 2 + 54, y, dim ? '#6a6088' : '#fff', 1, 'right');
    });
    drawText(ctx, 'ARROWS AIM  A/D WALK  SHIFT JUMP  Q/E WEAPON  SPACE THROW', W / 2, 154, '#cfe0f5', 1, 'center', '#1d1830');
    drawText(ctx, 'V' + VERSION, W - 3, H - 8, '#6a6088', 1, 'right');
    if ((this.time * 2) % 2 < 1.4) drawText(ctx, 'PRESS SPACE TO START', W / 2, 166, '#fff', 1, 'center', '#1d1830');
  }
}

function disc(g, cx, cy, r) {
  for (let dy = -r; dy <= r; dy++) {
    const w = Math.round(Math.sqrt(r * r - dy * dy));
    g.fillRect(cx - w, cy + dy, w * 2, 1);
  }
}

function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const c = [16, 8, 0].map((s) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t));
  return `rgb(${c.join(',')})`;
}
