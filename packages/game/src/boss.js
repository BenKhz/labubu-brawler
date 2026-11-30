import { Entity, ellipse, clamp, rand, sign, drawText, pick } from '@labubu-brawler/engine';
import { W, LANE_TOP, LANE_BOTTOM } from './levels.js';
import { Enemy, Shock, Particle, Popup } from './actors.js';

/**
 * THE RUMOR ENGINE: a giant horned "demon" mech the Counterfeiter built to
 * make his rumor look real. Original design: megaphone horns, cardboard bat
 * wings, a TV-screen face and a broadcast core behind armored shutters.
 *
 * Phase 1: break both claws (melee them while they're slammed down) and
 *          both megaphone horns (only reachable with Joy Sparks).
 * Phase 2: the mech kneels and opens its core. Beat it to finish the fight.
 */

const G = 560;
const IRON = '#3a2e3e';
const IRON2 = '#2a1e2e';
const RED = '#9a2638';
const GLOW = '#ff3355';
const GOLD = '#e8c94a';
const WHITE = '#ffffff';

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
    if (m.state === 'dying' || m.state === 'rise') return false;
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
}

class Claw extends Part {
  constructor(mech, side) {
    super(mech, side < 0 ? 'left claw' : 'right claw', 70, 10);
    this.side = side;
    this.mode = 'home';
    this.t = 0;
  }

  home() {
    const m = this.mech;
    return { x: m.x + this.side * 50, y: m.y + 6, z: 26 - m.kneel * 0.3 + m.rise };
  }

  slamAt(x, y) {
    this.mode = 'aim';
    this.t = 0;
    this.tx = clamp(x, this.mech.x - 200, this.mech.x - 20);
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
      this.z = lerp(this.z || h.z, h.z, 5) + Math.sin(g.time * 3 + this.side) * 0.2;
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

  draw() {}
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
      const dx = tg.x - this.x, dy = tg.y - this.y, dz = (tg.z + (tg.aim || 10)) - this.z;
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
  constructor(x, z, tx, ty, my) {
    super(x, my);
    this.z = z;
    this.vz = 60;
    const T = (60 + Math.sqrt(3600 + 2 * G * z)) / G;
    this.vx = (tx - x) / T;
    this.vy = (ty - my) / T;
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
    this.state = 'rise';
    this.t = 0;
    this.cd = 2;
    this.phase = 1;
    this.kneel = 0;
    this.rise = 160;
    this.claws = [new Claw(this, -1), new Claw(this, 1)];
    this.horns = [-1, 1].map((s) => Object.assign(new Part(this, s < 0 ? 'left horn' : 'right horn', 45, 9), { side: s, aim: 0 }));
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
      this.state = 'kneel';
      this.t = 0;
      this.beam = null;
      g.emit('boss-phase', { phase: 2 });
      g.say('phase2');
    }
  }

  update(dt, g) {
    this.t += dt;
    const p = g.player;
    // keep part positions glued to the body
    for (const h of this.horns) {
      h.x = this.x + h.side * 46;
      h.y = this.y;
      h.z = 95 - this.kneel + this.rise;
      if (h.flash > 0) h.flash -= dt;
    }
    this.core.x = this.x;
    this.core.y = this.y + 2;
    this.core.z = 52 - this.kneel + this.rise;
    if (this.core.flash > 0) this.core.flash -= dt;

    switch (this.state) {
      case 'rise':
        // drops in from the sky
        this.rise = Math.max(0, 160 - this.t * this.t * 160);
        if (this.rise === 0) {
          this.state = 'fight';
          g.cam.shake(7, 0.6);
          g.sfx('slam');
          g.world.add(new Shock(this.x, this.y + 4, 90, 6, 'enemy'));
        }
        break;
      case 'kneel':
        this.kneel = Math.min(34, this.t * 30);
        if (this.t > 1.4) this.state = 'fight';
        break;
      case 'fight':
        this.cd -= dt;
        if (this.beam) this.updateBeam(dt, g);
        else if (this.cd <= 0) this.attack(g);
        break;
      case 'dying':
        this.beam = null;
        g.cam.shake(4, 0.2);
        if (Math.random() < 0.4) {
          for (let i = 0; i < 4; i++) g.world.add(new Particle(this.x + rand(-40, 40), this.y + 1, rand(10, 90), rand(-60, 60), rand(20, 120), pick([GLOW, GOLD, WHITE, '#ff9a3a']), 2, 0.8));
          g.sfx('crate');
        }
        if (this.t > 2.8 && !this.done) {
          this.done = true;
          g.mechDefeated(this);
        }
        break;
    }
  }

  attack(g) {
    const p = g.player;
    const fast = this.phase > 1;
    const claws = this.claws.filter((c) => !c.dead && c.mode === 'home');
    const horns = this.horns.filter((h) => !h.dead);
    const opts = [];
    if (claws.length) opts.push('claw', 'claw');
    if (horns.length) opts.push('horn');
    opts.push('laser');
    if (fast) opts.push('laser');
    if (g.enemies().length < 2 && Math.random() < 0.35) opts.push('summon');
    const pickA = pick(opts);
    if (pickA === 'claw') {
      pick(claws).slamAt(p.x, p.y);
      this.cd = fast ? 1.4 : 2.2;
    } else if (pickA === 'horn') {
      for (const h of horns) g.world.add(new Orb(h.x, h.z, p.x + rand(-20, 20), clamp(p.y + rand(-10, 10), LANE_TOP, LANE_BOTTOM), this.y));
      g.sfx('throw');
      this.cd = fast ? 1.4 : 2;
    } else if (pickA === 'laser') {
      this.beam = { y: p.y, t: 0, hit: false };
      g.sfx('charge');
      this.cd = fast ? 1.6 : 2.4;
    } else {
      for (let i = 0; i < 2; i++) {
        const e = g.world.add(new Enemy(Math.random() < 0.5 ? 'grunt' : 'hopper', g.cam.x + rand(40, 180), rand(LANE_TOP + 4, LANE_BOTTOM - 4), g.levelIndex));
        e.z = 110;
        e.state = 'walk';
      }
      this.cd = 2;
    }
  }

  updateBeam(dt, g) {
    const b = this.beam;
    b.t += dt;
    const warn = this.phase > 1 ? 0.7 : 0.9;
    if (b.t > warn && b.t < warn + 0.45 && !b.hit) {
      const p = g.player;
      if (Math.abs(p.y - b.y) < 7 && p.z < 14 && p.x < this.x) b.hit = p.takeHit(g, 18, true, -1);
      if (b.t < warn + 0.05) {
        g.sfx('spin');
        g.cam.shake(3, 0.45);
      }
    }
    if (b.t > warn + 0.5) this.beam = null;
  }

  draw(ctx, cam) {
    const bx = cam.sx(this.x);
    const gy0 = Math.round(this.y - this.rise) + cam.oy; // ground line
    const k = Math.round(this.kneel);
    const by = gy0 + k; // body baseline (lowers when kneeling)
    const R = (x, y, w, h, c) => {
      ctx.fillStyle = c;
      ctx.fillRect(bx + x, by + y, w, h);
    };
    const dying = this.state === 'dying' && Math.floor(this.t * 12) % 2;

    // cardboard bat wings
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const w = 40 - i * 6;
        ctx.fillStyle = i % 2 ? IRON2 : '#4a3a4e';
        ctx.fillRect(s < 0 ? bx - 36 - w : bx + 36, by - 96 + i * 9, w, 9);
      }
    }
    // legs + hooves (these stay planted; the body lowers into a kneel)
    ctx.fillStyle = IRON;
    ctx.fillRect(bx - 28, by - 24, 14, Math.max(4, 19 - k));
    ctx.fillRect(bx + 14, by - 24, 14, Math.max(4, 19 - k));
    ctx.fillStyle = '#1a1218';
    ctx.fillRect(bx - 31, gy0 - 6, 18, 6);
    ctx.fillRect(bx + 12, gy0 - 6, 18, 6);
    ctx.fillStyle = '#000';
    ctx.fillRect(bx - 22, gy0 - 6, 1, 6);
    ctx.fillRect(bx + 21, gy0 - 6, 1, 6);
    // hips + torso
    R(-32, -32, 64, 8, IRON);
    R(-36, -70, 72, 38, dying ? WHITE : RED);
    R(-36, -70, 6, 38, '#6e1a2a');
    R(30, -70, 6, 38, '#6e1a2a');
    R(-36, -70, 72, 2, GOLD);
    // scrolling marquee of lies
    R(-30, -38, 60, 6, '#120810');
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx - 30, by - 38, 60, 6);
    ctx.clip();
    drawText(ctx, 'DEMON ALERT! BUY FAKES! DEMON ALERT! BUY FAKES!', bx - 30 - ((this.t * 20) % 96), by - 38, GLOW);
    ctx.restore();
    // core behind shutters
    const open = this.phase > 1 ? Math.min(14, (this.state === 'kneel' ? this.t : 2) * 14) : 0;
    const c = this.core;
    const pulse = Math.floor(this.t * 6) % 2 ? GLOW : '#ffd84a';
    if (!c.dead) R(-9, -58, 18, 12, c.flash > 0 ? WHITE : pulse);
    R(-14 - open, -62, 14, 20, c.flash > 0 && this.phase < 2 ? WHITE : '#6b6070');
    R(0 + open, -62, 14, 20, c.flash > 0 && this.phase < 2 ? WHITE : '#6b6070');
    R(-1 - open, -62, 1, 20, '#4a4050');
    R(13 + open, -62, 1, 20, '#4a4050');
    // head with TV face
    R(-24, -92, 48, 22, IRON);
    R(-20, -89, 40, 16, '#1a0d14');
    const eye = this.beam && Math.floor(this.beam.t * 16) % 2 ? WHITE : GLOW;
    R(-15, -86, 9, 3, eye);
    R(6, -86, 9, 3, eye);
    R(-13, -88, 4, 1, eye);
    R(9, -88, 4, 1, eye);
    R(-12, -79, 24, 4, GLOW);
    for (let i = 0; i < 6; i++) R(-11 + i * 4, i % 2 ? -77 : -79, 2, 2, '#1a0d14');
    // megaphone horns
    for (const h of this.horns) {
      const s = h.side;
      const col = h.flash > 0 ? WHITE : GOLD;
      const X = (x, w) => (s < 0 ? x : -x - w);
      if (h.dead) {
        R(X(-30, 8), -96, 8, 6, '#555');
        continue;
      }
      R(X(-30, 8), -96, 8, 6, IRON);
      R(X(-38, 8), -100, 8, 6, IRON);
      R(X(-54, 16), -101, 16, 12, col);
      R(X(-54, 3), -99, 3, 8, '#1a0d14');
    }

    // claws + arms
    for (const cl of this.claws) {
      const sx = bx + cl.side * 36;
      const sy = by - 64;
      const cx = cam.sx(cl.x);
      const cy = Math.round(cl.y - cl.z) + cam.oy;
      if (cl.dead) {
        R(cl.side * 36 - 3, -64, 6, 14, '#555');
        continue;
      }
      if (cl.mode === 'aim') {
        ellipse(ctx, cam.sx(cl.tx), cl.ty + cam.oy, 14, 4, Math.floor(cl.t * 14) % 2 ? 'rgba(255,40,60,0.6)' : 'rgba(255,40,60,0.25)');
      } else ellipse(ctx, cx, cl.y + cam.oy, Math.max(4, 12 - cl.z / 8), 3, 'rgba(0,0,0,0.35)');
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        ctx.fillStyle = i % 2 ? IRON : RED;
        ctx.fillRect(Math.round(sx + (cx - sx) * t) - 3, Math.round(sy + (cy - 10 - sy) * t) - 3, 6, 6);
      }
      ctx.fillStyle = cl.flash > 0 ? WHITE : '#6b6070';
      ctx.fillRect(cx - 9, cy - 11, 18, 10);
      ctx.fillStyle = cl.flash > 0 ? WHITE : GOLD;
      ctx.fillRect(cx - 9, cy - 1, 3, 6);
      ctx.fillRect(cx - 2, cy - 1, 3, 7);
      ctx.fillRect(cx + 5, cy - 1, 3, 6);
      if (cl.mode === 'stuck' && Math.floor(cl.t * 6) % 2) drawText(ctx, 'HIT!', cx, cy - 20, '#ffd84a', 1, 'center', '#000');
    }

    // laser: warning line, then a thick beam along the floor
    const b = this.beam;
    if (b) {
      const ey = by - 85;
      const warn = this.phase > 1 ? 0.7 : 0.9;
      const firing = b.t > warn;
      const gy = b.y + cam.oy - 4;
      ctx.fillStyle = firing ? GLOW : Math.floor(b.t * 12) % 2 ? GLOW : '#601020';
      const thick = firing ? 7 : 1;
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        ctx.fillRect(Math.round(bx - 10 + (bx - 50 - (bx - 10)) * t), Math.round(ey + (gy - ey) * t), thick, thick);
      }
      ctx.fillRect(0, gy - (thick >> 1), bx - 50, thick);
      if (firing) {
        ctx.fillStyle = WHITE;
        ctx.fillRect(0, gy - 1, bx - 50, 2);
      }
    }
  }
}

export { W };
