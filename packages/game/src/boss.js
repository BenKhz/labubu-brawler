import { Entity, ellipse, clamp, rand, sign, drawText, pick } from '@labubu-brawler/engine';
import { W, H, LANE_TOP, LANE_BOTTOM } from './levels.js';
import { Enemy, Shock, Particle, Popup } from './actors.js';

/**
 * THE RUMOR ENGINE: a colossal horned "demon" fortress-machine the
 * Counterfeiter built to make his rumor look real. It fills the right side
 * of the screen. Original design: a skull-like TV head with screen eyes and
 * a hinged jaw, megaphone horns, an armored hull with a broadcast core and a
 * hatch that keeps plopping out fresh Fakes.
 *
 * Phase 1: break both claws (punch them while they're slammed into the floor)
 *          and both megaphone horns (Joy Sparks; the upper one is too high to punch).
 * Phase 2: the shutters blow open. Beat the core to finish the fight.
 */

const G = 560;
const IRON = '#5a4c62';
const IRON2 = '#3a2e42';
const IRON3 = '#76687e';
const EDGE = '#a898b0';
const RED = '#9a2638';
const RED2 = '#6e1a2a';
const GLOW = '#ff3355';
const GOLD = '#e8c94a';
const WHITE = '#ffffff';
const GROUND = LANE_TOP + 2; // reference ground line for part heights

class Part extends Entity {
  constructor(mech, name, hp, half) {
    super(0, 0);
    this.mech = mech;
    this.name = name;
    this.hp = this.maxHp = hp;
    this.half = half;
    this.flash = 0;
  }

  takeHit(g, dmg) {
    const m = this.mech;
    if (m.state !== 'fight') return false;
    if (this.name === 'core' && m.phase < 2) {
      this.flash = 0.04;
      g.sfx('block');
      return 'block';
    }
    this.hp -= dmg;
    this.flash = 0.08;
    if (this.hp <= 0) {
      this.dead = true;
      m.partDown(g, this);
    }
    return true;
  }

  draw() {}
}

class Claw extends Part {
  constructor(mech, i) {
    super(mech, i ? 'lower claw' : 'upper claw', 70, 10);
    this.i = i;
    this.mode = 'home';
    this.t = 0;
  }

  home() {
    const m = this.mech;
    return { x: m.x - 92 + m.off, y: LANE_TOP + (this.i ? 40 : 12), z: this.i ? 22 : 52 };
  }

  slamAt(x, y) {
    this.mode = 'aim';
    this.t = 0;
    this.tx = clamp(x, 24, this.mech.x - 82);
    this.ty = y;
  }

  update(dt, g) {
    this.t += dt;
    if (this.flash > 0) this.flash -= dt;
    const h = this.home();
    const lerp = (a, b, k) => a + (b - a) * Math.min(1, k * dt);
    if (this.mode === 'home') {
      this.x = lerp(this.x || h.x, h.x, 5);
      this.y = lerp(this.y || h.y, h.y, 5);
      this.z = lerp(this.z || h.z, h.z, 5) + Math.sin(g.time * 3 + this.i) * 0.2;
    } else if (this.mode === 'aim') {
      // hover over the target spot (the red ring is the telegraph)
      this.x = lerp(this.x, this.tx, 6);
      this.y = lerp(this.y, this.ty, 6);
      this.z = lerp(this.z, 70, 6);
      if (this.t > (this.mech.phase > 1 ? 0.6 : 0.85)) {
        this.mode = 'drop';
        this.vz = -60;
      }
    } else if (this.mode === 'drop') {
      this.vz -= G * 3 * dt;
      this.z += this.vz * dt;
      if (this.z <= 0) {
        this.z = 0;
        this.mode = 'stuck';
        this.t = 0;
        g.cam.shake(5, 0.3);
        g.sfx('slam');
        const p = g.player;
        if (Math.abs(p.x - this.x) < 16 && Math.abs(p.y - this.y) < 10 && p.z < 12) p.takeHit(g, 16, true, sign(p.x - this.x) || -1);
        g.world.add(new Shock(this.x, this.y, 34, 8, 'enemy'));
      }
    } else if (this.mode === 'stuck') {
      // vulnerable window: punch it!
      if (this.t > 1.8) this.mode = 'home';
    }
  }
}

/** Homing spark of joy, every hero's ranged shot (needed for the horns). */
export class JoySpark extends Entity {
  constructor(p, target) {
    super(p.x + p.dir * 8, p.y);
    this.z = p.z + 14;
    this.dir = p.dir;
    this.vx = p.dir * 200;
    this.vy = 0;
    this.vz = 0;
    this.target = target;
    this.t = 0;
    this.layer = 8;
  }

  update(dt, g) {
    this.t += dt;
    const tg = this.target;
    if (tg && !tg.dead) {
      // steer toward the target in all three axes
      const dx = tg.x - this.x, dy = tg.y - this.y, dz = tg.z + (tg.aim || 10) - this.z;
      const d = Math.hypot(dx, dy, dz) || 1;
      const k = Math.min(1, dt * 8);
      this.vx += ((dx / d) * 240 - this.vx) * k;
      this.vy += ((dy / d) * 240 - this.vy) * k;
      this.vz += ((dz / d) * 240 - this.vz) * k;
      if (Math.abs(dx) < (tg.half || 6) + 4 && Math.abs(dy) < 10 && Math.abs(dz) < 14) {
        const res = tg.takeHit(g, 7, false, sign(this.vx) || 1, false);
        if (res) g.onHit(tg, false, res === 'block' ? 0 : 7);
        this.dead = true;
      }
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;
    if (Math.random() < 0.5) g.world.add(new Particle(this.x, this.y, this.z, 0, 10, '#fff6b0', 1, 0.2));
    if (this.t > 1.6 || this.z < 0) this.dead = true;
  }

  draw(ctx, cam) {
    const x = cam.sx(this.x), y = Math.round(this.y - this.z) + cam.oy;
    ctx.fillStyle = '#ffe66b';
    ctx.fillRect(x - 2, y - 1, 5, 3);
    ctx.fillRect(x - 1, y - 2, 3, 5);
    ctx.fillStyle = WHITE;
    ctx.fillRect(x, y, 1, 1);
  }
}

/** Red "rumor" orb lobbed from a megaphone horn. */
class Orb extends Entity {
  constructor(x, z, tx, ty, y) {
    super(x, y);
    this.z = z;
    this.vz = 60;
    const T = (60 + Math.sqrt(3600 + 2 * G * z)) / G;
    this.vx = (tx - x) / T;
    this.vy = (ty - y) / T;
    this.layer = 7;
  }

  update(dt, g) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vz -= G * dt;
    this.z += this.vz * dt;
    if (this.z <= 0) {
      this.dead = true;
      g.world.add(new Shock(this.x, this.y, 20, 9, 'enemy'));
      g.sfx('crate');
    }
  }

  draw(ctx, cam) {
    ellipse(ctx, cam.sx(this.x), this.y + cam.oy, 4, 1, 'rgba(255,40,60,0.4)');
    const x = cam.sx(this.x), y = Math.round(this.y - this.z) + cam.oy;
    ctx.fillStyle = GLOW;
    ctx.fillRect(x - 3, y - 3, 6, 6);
    ctx.fillStyle = '#ffd0d8';
    ctx.fillRect(x - 1, y - 2, 2, 2);
  }
}

export class Mech extends Entity {
  constructor(x, level) {
    super(x, LANE_TOP);
    this.level = level;
    this.layer = -5;
    this.state = 'enter';
    this.t = 0;
    this.cd = 2.5;
    this.phase = 1;
    this.off = 220; // slides in from the right
    this.slump = 0;
    this.door = 0; // 0 closed .. 1 open
    this.doorT = 4;
    this.claws = [new Claw(this, 0), new Claw(this, 1)];
    // upper horn: on the head (Joy Sparks only). lower horn: on the hull shoulder.
    this.horns = [
      Object.assign(new Part(this, 'upper horn', 45, 9), { dx: -104, sy: 32, aim: 0 }),
      Object.assign(new Part(this, 'lower horn', 45, 9), { dx: -84, sy: 80, aim: 0 }),
    ];
    this.core = Object.assign(new Part(this, 'core', 240, 16), { aim: 0 });
    this.parts = [...this.claws, ...this.horns, this.core];
    this.beam = null;
  }

  /** Called once by the game after adding the mech to the world. */
  spawnParts(g) {
    for (const p of this.parts) g.world.add(p);
  }

  get alive() {
    return this.parts.filter((p) => !p.dead && p !== this.core);
  }

  partDown(g, part) {
    if (part === this.core) {
      this.state = 'dying';
      this.t = 0;
      this.beam = null;
      g.emit('boss-part-destroyed', { part: 'core', remaining: 0 });
      g.sfx('ko');
      return;
    }
    g.sfx('ko');
    g.cam.shake(4, 0.3);
    g.addScore(500);
    g.world.add(new Popup(part.x, part.y, part.name.toUpperCase() + ' DOWN!', '#ffd84a'));
    for (let i = 0; i < 14; i++) g.world.add(new Particle(part.x, part.y, part.z + 8, rand(-80, 80), rand(40, 160), i % 2 ? GOLD : GLOW, 2, 0.7));
    g.emit('boss-part-destroyed', { part: part.name, remaining: this.alive.length });
    if (!this.alive.length) {
      this.phase = 2;
      this.beam = null;
      this.t = 0;
      g.cam.shake(6, 0.5);
      g.emit('boss-phase', { phase: 2 });
      g.say('phase2');
    }
  }

  update(dt, g) {
    this.t += dt;
    // keep part positions glued to the body
    for (const h of this.horns) {
      h.x = this.x + h.dx + this.off - 8;
      h.y = GROUND;
      h.z = GROUND - h.sy - (h.sy < 50 ? this.slump : 0);
      if (h.flash > 0) h.flash -= dt;
    }
    this.core.x = this.x - 43 + this.off;
    this.core.y = GROUND;
    this.core.z = GROUND - 98;
    if (this.core.flash > 0) this.core.flash -= dt;
    if (this.phase > 1) this.slump = Math.min(8, this.slump + dt * 12);

    switch (this.state) {
      case 'enter':
        this.off = Math.max(0, 220 - this.t * 110);
        g.cam.shake(2, 0.1);
        if (this.off === 0) {
          this.state = 'fight';
          g.cam.shake(6, 0.5);
          g.sfx('slam');
        }
        break;
      case 'fight':
        this.cd -= dt;
        this.updateDoor(dt, g);
        if (this.beam) this.updateBeam(dt, g);
        else if (this.cd <= 0) this.attack(g);
        break;
      case 'dying':
        this.door = Math.max(0, this.door - dt * 2);
        g.cam.shake(4, 0.2);
        if (Math.random() < 0.5) {
          const ex = this.x + rand(-90, 50);
          for (let i = 0; i < 5; i++) g.world.add(new Particle(ex, GROUND + 1, rand(0, 110), rand(-60, 60), rand(20, 120), pick([GLOW, GOLD, WHITE, '#ff9a3a']), 2, 0.8));
          g.sfx('crate');
        }
        if (this.t > 3 && !this.done) {
          this.done = true;
          g.mechDefeated(this);
        }
        break;
    }
  }

  /** The hatch: opens every few seconds and a fresh Fake walks out. */
  updateDoor(dt, g) {
    this.doorT -= dt;
    if (this.doorT > 0) {
      this.door = Math.max(0, this.door - dt * 2);
      return;
    }
    this.door = Math.min(1, this.door + dt * 2.5);
    if (this.door === 1 && !this.spawned) {
      this.spawned = true;
      const n = 1;
      for (let i = 0; i < n; i++) {
        const type = pick(this.phase > 1 ? ['grunt', 'hopper', 'guard', 'thrower'] : ['grunt', 'grunt', 'hopper', 'thrower']);
        const e = g.world.add(new Enemy(type, this.x - 44 + i * 6, 150 + i * 8, g.levelIndex));
        e.state = 'walk';
        e.fromDoor = true;
        e.cd = 1;
        if (Math.random() < 0.5) g.bubble(e, pick(['FRESH FAKE!', 'DEMON?!', 'FOR THE BRAND!']));
      }
      g.sfx('throw');
    }
    if (this.doorT < -1.2) {
      this.spawned = false;
      // only reopen when the floor isn't already crowded
      this.doorT = g.enemies().length >= 3 ? 3 : this.phase > 1 ? rand(5, 7) : rand(6, 8);
    }
  }

  attack(g) {
    const p = g.player;
    const fast = this.phase > 1;
    const claws = this.claws.filter((c) => !c.dead && c.mode === 'home');
    const horns = this.horns.filter((h) => !h.dead);
    const opts = ['laser'];
    if (claws.length) opts.push('claw', 'claw');
    if (horns.length) opts.push('horn');
    if (fast) opts.push('laser', 'horn');
    const a = pick(opts);
    if (a === 'claw') {
      pick(claws).slamAt(p.x, p.y);
      this.cd = fast ? 1.4 : 2.2;
    } else if (a === 'horn') {
      const from = horns.length ? horns : [{ x: this.x - 90, z: 60 }];
      for (const h of from) g.world.add(new Orb(h.x - 10, h.z, p.x + rand(-20, 20), clamp(p.y + rand(-10, 10), LANE_TOP, LANE_BOTTOM), GROUND));
      g.sfx('throw');
      this.cd = fast ? 1.4 : 2;
    } else {
      this.beam = { y: p.y, t: 0, hit: false };
      g.sfx('charge');
      this.cd = fast ? 1.6 : 2.4;
    }
  }

  updateBeam(dt, g) {
    const b = this.beam;
    b.t += dt;
    const warn = this.phase > 1 ? 0.7 : 0.9;
    if (b.t > warn && b.t < warn + 0.45 && !b.hit) {
      const p = g.player;
      if (Math.abs(p.y - b.y) < 7 && p.z < 14) b.hit = p.takeHit(g, 18, true, -1);
      if (b.t < warn + 0.05) {
        g.sfx('spin');
        g.cam.shake(3, 0.45);
      }
    }
    if (b.t > warn + 0.5) this.beam = null;
  }

  draw(ctx, cam) {
    const bx = cam.sx(this.x) + Math.round(this.off);
    const oy = cam.oy;
    const sl = Math.round(this.slump);
    const dying = this.state === 'dying' && Math.floor(this.t * 12) % 2;
    const R = (x, y, w, h, c) => {
      ctx.fillStyle = c;
      ctx.fillRect(bx + x, y + oy, w, h);
    };
    const jaw = this.beam ? Math.min(8, this.beam.t * 30) : this.state === 'dying' ? 10 : 0;

    // ---- hull (the body; runs off the right edge and down to the floor)
    R(-65, 65, 241, H - 65, EDGE);
    R(-64, 66, 240, H - 66, dying ? '#ffffff' : IRON);
    R(-64, 66, 6, H - 66, IRON2);
    R(-64, 66, 240, 2, GOLD);
    R(-50, 74, 34, 6, RED);
    R(-6, 74, 60, 30, RED);
    R(-6, 74, 60, 2, '#c03048');
    R(64, 74, 60, 30, RED2);
    for (let yy = 112; yy < H; yy += 14) R(-58, yy, 236, 1, IRON2);
    for (let yy = 82; yy < H; yy += 10) for (let xx = -2; xx < 170; xx += 12) R(xx, yy, 1, 1, IRON3);
    // exhaust stacks puffing smoke
    for (const sx of [20, 60]) {
      R(sx, 50, 10, 16, IRON3);
      R(sx - 1, 48, 12, 3, IRON2);
      const puff = (this.t * 20 + sx) % 24;
      R(sx + 2 - puff / 6, 44 - puff, 6 + puff / 4, 4, 'rgba(120,100,120,' + (0.5 - puff / 50) + ')');
    }
    // cables
    for (let i = 0; i < 6; i++) R(-2 + i * 3, 104 + (i % 2), 2, 30 - i * 3, i % 2 ? '#6b6070' : '#2a2230');

    // ---- hatch the Fakes come out of
    const d = this.door;
    R(-60, 120, 36, 52, GOLD);
    R(-57, 123, 30, 49, '#1a0810');
    if (d > 0) R(-55, 125, 26, 47, Math.floor(this.t * 8) % 2 ? '#5a1020' : '#3a0814');
    const ph = Math.round(47 * (1 - d));
    R(-57, 123, 30, ph, '#6b6070');
    for (let i = 0; i < 30; i += 6) R(-57 + i, 123 + ph - 3, 3, 3, i % 12 ? '#1a1218' : GOLD);
    drawText(ctx, 'FAKES', bx - 42, 113 + oy, Math.floor(this.t * 2) % 2 ? GLOW : RED, 1, 'center');

    // ---- broadcast core behind armored shutters
    const open = this.phase > 1 ? Math.min(16, this.t * 30) : 0;
    const c = this.core;
    if (!c.dead) R(-52, 88, 18, 16, c.flash > 0 ? WHITE : Math.floor(this.t * 6) % 2 ? GLOW : '#ffd84a');
    const shut = c.flash > 0 && this.phase < 2 ? WHITE : '#7a7080';
    R(-60 - open, 84, 17, 24, shut);
    R(-43 + open, 84, 17, 24, shut);
    R(-44 + open, 84, 1, 24, '#4a4050');

    // ---- head: horned skull-TV with a hinged jaw (slumps in phase 2)
    const hy = 10 + sl;
    R(-85, hy - 1, 182, 50, EDGE);
    R(-84, hy, 180, 48, dying ? '#ffffff' : IRON);
    R(-84, hy, 180, 3, IRON3);
    R(-90, hy + 6, 10, 30, IRON2);
    // brow + screen eyes
    R(-80, hy + 8, 68, 6, IRON2);
    const eye = this.beam && Math.floor(this.beam.t * 16) % 2 ? WHITE : this.state === 'dying' ? '#401018' : GLOW;
    for (const ex of [-76, -44]) {
      R(ex, hy + 15, 26, 16, '#1a0d14');
      R(ex + 2, hy + 17, 22, 12, eye);
      for (let s = 0; s < 12; s += 3) R(ex + 2, hy + 17 + s, 22, 1, 'rgba(0,0,0,0.3)');
      R(ex + 10, hy + 18, 4, 10, '#1a0d14');
    }
    // nose vents
    R(-62, hy + 34, 4, 4, '#1a0d14');
    R(-52, hy + 34, 4, 4, '#1a0d14');
    // upper teeth, mouth glow, lower jaw
    R(-86, hy + 40, 64, 4 + jaw, jaw ? GLOW : '#1a0d14');
    for (let i = 0; i < 8; i++) R(-84 + i * 8, hy + 40, 5, 4, GOLD);
    R(-86, hy + 44 + jaw, 64, 12, IRON3);
    for (let i = 0; i < 8; i++) R(-82 + i * 8, hy + 41 + jaw, 4, 3, GOLD);
    R(-86, hy + 54 + jaw, 64, 2, IRON2);
    // big curled horns running off the top of the screen
    for (let i = 0; i < 6; i++) {
      R(-30 + i * 6, hy - 6 - i * 4, 12, 8, i % 2 ? '#5a4a5e' : '#6e5e72');
      R(40 + i * 6, hy - 4 - i * 5, 12, 8, i % 2 ? '#5a4a5e' : '#6e5e72');
    }

    // ---- megaphone horns (targets)
    for (const h of this.horns) {
      const hx = h.dx;
      const yy = h.sy - (h.sy < 50 ? -sl : 0) - 8;
      if (h.dead) {
        R(hx + 14, yy + 4, 10, 8, '#555');
        continue;
      }
      const col = h.flash > 0 ? WHITE : GOLD;
      R(hx + 16, yy + 5, 12, 6, IRON2);
      R(hx + 6, yy + 3, 10, 10, IRON3);
      R(hx - 8, yy - 2, 14, 20, col);
      R(hx - 8, yy + 1, 3, 14, '#1a0d14');
      if (Math.floor(this.t * 4) % 2) R(hx - 12, yy + 7, 3, 2, GLOW);
    }

    // ---- claws + arms
    const shoulders = [[-64, 100], [-64, 124]];
    for (const cl of this.claws) {
      const [sxo, syo] = shoulders[cl.i];
      const sx = bx + sxo;
      const sy = syo + oy;
      const cx = cam.sx(cl.x);
      const cy = Math.round(cl.y - cl.z) + oy;
      if (cl.dead) {
        R(sxo - 6, syo - 3, 8, 8, '#555');
        continue;
      }
      if (cl.mode === 'aim') ellipse(ctx, cam.sx(cl.tx), cl.ty + oy, 14, 4, Math.floor(cl.t * 14) % 2 ? 'rgba(255,40,60,0.6)' : 'rgba(255,40,60,0.25)');
      else ellipse(ctx, cx, cl.y + oy, Math.max(4, 12 - cl.z / 8), 3, 'rgba(0,0,0,0.35)');
      for (let i = 0; i <= 7; i++) {
        const t = i / 7;
        ctx.fillStyle = i % 2 ? IRON3 : RED;
        ctx.fillRect(Math.round(sx + (cx - sx) * t) - 4, Math.round(sy + (cy - 12 - sy) * t) - 4, 8, 8);
      }
      ctx.fillStyle = cl.flash > 0 ? WHITE : '#7a7080';
      ctx.fillRect(cx - 11, cy - 14, 22, 13);
      ctx.fillStyle = cl.flash > 0 ? WHITE : GOLD;
      ctx.fillRect(cx - 11, cy - 1, 4, 7);
      ctx.fillRect(cx - 2, cy - 1, 4, 8);
      ctx.fillRect(cx + 7, cy - 1, 4, 7);
      if (cl.mode === 'stuck' && Math.floor(cl.t * 6) % 2) drawText(ctx, 'HIT!', cx, cy - 24, '#ffd84a', 1, 'center', '#000');
    }

    // ---- mouth laser: warning line, then a thick beam along the floor
    const b = this.beam;
    if (b) {
      const ey = hy + 44 + oy;
      const warn = this.phase > 1 ? 0.7 : 0.9;
      const firing = b.t > warn;
      const gy = b.y + oy - 4;
      const x0 = bx - 86;
      const x1 = bx - 120;
      ctx.fillStyle = firing ? GLOW : Math.floor(b.t * 12) % 2 ? GLOW : '#601020';
      const thick = firing ? 7 : 1;
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        ctx.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(ey + (gy - ey) * t), thick, thick);
      }
      ctx.fillRect(0, gy - (thick >> 1), x1, thick);
      if (firing) {
        ctx.fillStyle = WHITE;
        ctx.fillRect(0, gy - 1, x1, 2);
      }
    }
  }
}
