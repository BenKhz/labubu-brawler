import { Entity, ellipse, clamp, rand, sign, approach, drawText } from '@labubu-brawler/engine';
import { drawMonster, drawCandy, drawStar, drawBox, FAKE_PALETTES } from './sprites.js';
import { W, LANE_TOP, LANE_BOTTOM } from './levels.js';

const G = 560; // gravity, px/s^2
const SHADOW = 'rgba(0,0,0,0.35)';

/** Shared vertical physics. Returns true on the frame the actor lands. */
function fall(e, dt) {
  if (e.z <= 0 && e.vz <= 0) return false;
  e.vz -= G * dt;
  e.z += e.vz * dt;
  if (e.z <= 0) {
    e.z = 0;
    e.vz = 0;
    return true;
  }
  return false;
}

function shadow(ctx, cam, e, rx = 7) {
  ellipse(ctx, cam.sx(e.x), e.y + cam.oy, Math.max(3, rx - e.z / 12), 2, SHADOW);
}

/* ------------------------------------------------------------------ */
/* Player                                                              */
/* ------------------------------------------------------------------ */

export class Player extends Entity {
  constructor(hero, x, y) {
    super(x, y);
    this.hero = hero;
    this.maxHp = 100;
    this.hp = 100;
    this.state = 'idle';
    this.t = 0;
    this.anim = 0;
    this.inv = 0;
    this.stage = 0;
    this.comboT = 0;
    this.hits = new Set();
  }

  set(state) {
    this.state = state;
    this.t = 0;
  }

  update(dt, g) {
    const inp = g.input;
    const h = this.hero;
    this.t += dt;
    this.anim += dt;
    if (this.inv > 0) this.inv -= dt;
    if (this.comboT > 0) this.comboT -= dt;
    const landed = fall(this, dt);

    switch (this.state) {
      case 'idle':
      case 'walk': {
        const mx = inp.axis('left', 'right');
        const my = inp.axis('up', 'down');
        this.vx = mx * h.speed;
        this.vy = my * h.speed * 0.6;
        if (mx) this.dir = mx;
        this.state = mx || my ? 'walk' : 'idle';
        if (inp.pressed('attack')) this.attack(g);
        else if (inp.pressed('jump')) {
          this.set('jump');
          this.vz = 215;
          this.jk = false;
          g.sfx('jump');
        } else if (inp.pressed('special')) this.special(g);
        break;
      }
      case 'attack': {
        const big = this.stage === 3;
        const dur = big ? 0.34 : 0.22;
        const on = big ? this.t > 0.1 && this.t < 0.2 : this.t > 0.05 && this.t < 0.13;
        if (on) this.strike(g, (big ? 22 : 17) + h.reach, (big ? 14 : 8) * h.power, big);
        if (inp.pressed('attack') && this.t > 0.06) this.queued = true;
        if (this.t >= dur) {
          this.set('idle');
          this.comboT = 0.3;
          if (big) this.stage = 0;
          if (this.queued) this.attack(g);
          this.queued = false;
        }
        break;
      }
      case 'jump': {
        this.vx = approach(this.vx, inp.axis('left', 'right') * h.speed, 300 * dt);
        this.vy = 0;
        if (inp.pressed('attack') && !this.jk) {
          this.jk = true;
          this.hits.clear();
          g.sfx('swing');
        }
        if (this.jk && this.z > 2) this.strike(g, 19 + h.reach, 12 * h.power, true);
        if (landed) this.set('idle');
        break;
      }
      case 'spin': {
        this.vx = this.vy = 0;
        this.strike(g, 26, 12 * h.power, true, true);
        if (this.t > 0.5) this.set('idle');
        break;
      }
      case 'hurt': {
        this.vx = approach(this.vx, 0, 200 * dt);
        this.vy = 0;
        if (this.t > 0.3) this.set('idle');
        break;
      }
      case 'down': {
        if (this.z === 0) this.vx = approach(this.vx, 0, 300 * dt);
        this.vy = 0;
        if (this.z === 0 && this.t > 1) {
          if (this.hp <= 0) g.playerDied();
          else {
            this.set('getup');
            this.inv = 1.4;
          }
        }
        break;
      }
      case 'getup':
        this.vx = 0;
        if (this.t > 0.3) this.set('idle');
        break;
    }

    this.x += this.vx * dt;
    this.y = clamp(this.y + this.vy * dt, LANE_TOP, LANE_BOTTOM);
    this.x = clamp(this.x, g.cam.x + 10, g.cam.x + W - 10);
  }

  attack(g) {
    this.stage = this.comboT > 0 ? (this.stage % 3) + 1 : 1;
    this.set('attack');
    this.hits.clear();
    this.vx = this.vy = 0;
    g.sfx('swing');
  }

  special(g) {
    if (this.hp <= 8) return;
    this.hp -= 6;
    this.set('spin');
    this.hits.clear();
    this.inv = Math.max(this.inv, 0.5);
    g.sfx('spin');
    g.emit('player-special', { health: this.hp, maxHealth: this.maxHp });
  }

  /** Check the attack box against every hittable thing. */
  strike(g, reach, dmg, knock, spin) {
    for (const t of g.targets()) {
      if (this.hits.has(t)) continue;
      if (Math.abs(t.y - this.y) > 9 || Math.abs(t.z - this.z) > 26) continue;
      const half = t.half || 6;
      const dx = (t.x - this.x) * this.dir;
      const inRange = spin ? Math.abs(t.x - this.x) < reach + half : dx > -4 && dx < reach + half;
      if (!inRange) continue;
      const from = spin ? sign(t.x - this.x) || 1 : this.dir;
      if (t.takeHit(g, Math.round(dmg), knock, from)) {
        this.hits.add(t);
        g.onHit(t, knock);
      }
    }
  }

  takeHit(g, dmg, knock, from) {
    if (this.inv > 0 || /down|getup|spin/.test(this.state)) return false;
    this.hp = Math.max(0, this.hp - dmg);
    g.emit('player-hit', { damage: dmg, health: this.hp, maxHealth: this.maxHp });
    g.sfx('hurt');
    g.sparks(this.x, this.y, this.z + 16, '#fff');
    this.dir = -from;
    if (knock || this.hp <= 0) {
      this.set('down');
      this.vz = 150;
      this.vx = from * 70;
      g.cam.shake(3, 0.25);
    } else {
      this.set('hurt');
      this.vx = from * 40;
    }
    return true;
  }

  pose() {
    const st = this.state;
    const p = {};
    if (st === 'walk') p.step = Math.sin(this.anim * 14) > 0 ? 1 : -1;
    else if (st === 'attack') {
      if (this.stage === 3) p.kick = this.t > 0.08 && this.t < 0.24 ? 7 : 2;
      else p.armF = this.t > 0.04 && this.t < 0.16 ? 7 : 2;
    } else if (st === 'jump') {
      if (this.jk) p.kick = 7;
      else p.step = 1;
    } else if (st === 'hurt') p.hurt = 1;
    else if (st === 'down') {
      p.hurt = 1;
      p.lie = this.z < 6;
    } else if (st === 'spin') p.spin = 1;
    return p;
  }

  draw(ctx, cam) {
    shadow(ctx, cam, this);
    if (this.inv > 0 && this.state !== 'spin' && Math.floor(this.inv * 20) % 2) return;
    const dir = this.state === 'spin' ? (Math.floor(this.t * 18) % 2 ? 1 : -1) : this.dir;
    const bob = this.state === 'idle' && Math.sin(this.anim * 4) > 0.6 ? 1 : 0;
    drawMonster(ctx, cam.sx(this.x), Math.round(this.y - this.z) + bob + cam.oy, dir, this.hero, this.pose());
  }
}

/* ------------------------------------------------------------------ */
/* Enemies: the counterfeit "Fakes"                                     */
/* ------------------------------------------------------------------ */

const STATS = {
  grunt: { hp: 30, speed: 38, dmg: 6, range: 15, pts: 100, s: 1, windup: 0.4 },
  thrower: { hp: 26, speed: 34, dmg: 8, range: 15, pts: 150, s: 1, windup: 0.45 },
  heavy: { hp: 70, speed: 26, dmg: 12, range: 20, pts: 300, s: 1.4, windup: 0.55, armor: 1 },
  boss: { hp: 280, speed: 36, dmg: 14, range: 28, pts: 2000, s: 2, windup: 0.5, armor: 1 },
};

export class Enemy extends Entity {
  constructor(type, x, y) {
    super(x, y);
    this.type = type;
    Object.assign(this, STATS[type]);
    this.maxHp = this.hp;
    this.half = 6 * this.s;
    this.pal = FAKE_PALETTES[type];
    this.state = 'enter';
    this.t = 0;
    this.anim = Math.random() * 3;
    this.cd = rand(0.6, 1.4);
    this.flash = 0;
    this.yOff = rand(-6, 6);
  }

  set(state) {
    this.state = state;
    this.t = 0;
  }

  get attacking() {
    return this.state === 'windup' || this.state === 'strike';
  }

  update(dt, g) {
    const p = g.player;
    this.t += dt;
    this.anim += dt;
    if (this.cd > 0) this.cd -= dt;
    if (this.flash > 0) this.flash -= dt;
    const landed = fall(this, dt);
    const dx = p.x - this.x;
    const dy = p.y + this.yOff * (this.type === 'thrower' ? 0 : 1) - this.y;

    switch (this.state) {
      case 'enter':
      case 'walk': {
        this.dir = sign(dx) || this.dir;
        let tx, ty = p.y + this.yOff;
        if (this.type === 'thrower') {
          tx = p.x - sign(dx || 1) * 95;
          ty = p.y;
        } else tx = p.x - sign(dx || 1) * (this.range - 2);
        // stay where the player can see (and reach) us; flip sides if squeezed
        if (tx < g.cam.x + 14 || tx > g.cam.x + W - 14) {
          tx = p.x + sign(dx || 1) * (this.type === 'thrower' ? 95 : this.range - 2);
          tx = clamp(tx, g.cam.x + 14, g.cam.x + W - 14);
        }
        const ex = tx - this.x;
        const ey = ty - this.y;
        const sp = this.speed * (this.state === 'enter' ? 1.3 : 1);
        this.vx = Math.abs(ex) > 3 ? sign(ex) * sp : 0;
        this.vy = Math.abs(ey) > 2 ? sign(ey) * sp * 0.6 : 0;
        if (this.state === 'enter' && this.x > g.cam.x + 8 && this.x < g.cam.x + W - 8) this.set('walk');
        if (this.state !== 'walk' || this.cd > 0 || p.state === 'down') break;
        const close = Math.abs(dy) < 5;
        if (this.type === 'thrower' && close && Math.abs(dx) > 40) this.set('throw');
        else if (this.type === 'boss' && close && Math.abs(dx) > 70) {
          this.set('charge');
          this.hitP = false;
        } else if (close && Math.abs(dx) < this.range + 4 && (this.type === 'boss' || g.attackers() < 2)) {
          this.set('windup');
        }
        break;
      }
      case 'windup':
        this.vx = this.vy = 0;
        if (this.t > this.windup) {
          this.set('strike');
          g.sfx('swing');
        }
        break;
      case 'strike':
        if (this.t < 0.15 && !this.hitP) {
          const fx = (p.x - this.x) * this.dir;
          if (fx > -4 && fx < this.range + 6 && Math.abs(p.y - this.y) < 8 && p.z < 18) {
            this.hitP = p.takeHit(g, this.dmg, !!this.armor, this.dir);
          }
        }
        if (this.t > 0.45) {
          this.hitP = false;
          this.cd = rand(0.8, 1.8);
          this.set('walk');
        }
        break;
      case 'throw':
        this.vx = this.vy = 0;
        this.dir = sign(dx) || this.dir;
        if (this.t > 0.45 && !this.thrown) {
          this.thrown = true;
          g.world.add(new Projectile(this.x + this.dir * 8, this.y, this.dir));
          g.sfx('throw');
        }
        if (this.t > 0.8) {
          this.thrown = false;
          this.cd = rand(1.6, 2.8);
          this.set('walk');
        }
        break;
      case 'charge': {
        this.vy = 0;
        if (this.t < 0.45) this.vx = 0; // telegraph
        else {
          this.vx = this.dir * 170;
          if (!this.hitP && Math.abs(p.x - this.x) < 14 && Math.abs(p.y - this.y) < 9 && p.z < 18) {
            this.hitP = p.takeHit(g, 16, true, this.dir);
          }
          const out = this.x < g.cam.x + 14 || this.x > g.cam.x + W - 14;
          if (this.t > 1.4 || out) {
            this.cd = rand(1, 2);
            this.hitP = false;
            this.set('walk');
          }
        }
        break;
      }
      case 'hurt':
        this.vx = approach(this.vx, 0, 200 * dt);
        this.vy = 0;
        if (this.t > 0.3) this.set('walk');
        break;
      case 'down':
      case 'dying':
        this.vy = 0;
        if (this.z === 0) this.vx = approach(this.vx, 0, 300 * dt);
        if (landed) g.cam.shake(this.s > 1 ? 3 : 1.5, 0.12);
        if (this.state === 'down' && this.z === 0 && this.t > 0.9) this.set('getup');
        if (this.state === 'dying' && this.t > 1.4) this.dead = true;
        break;
      case 'getup':
        this.vx = 0;
        if (this.t > 0.4) {
          this.cd = rand(0.3, 1);
          this.set('walk');
        }
        break;
    }

    this.x += this.vx * dt;
    this.y = clamp(this.y + this.vy * dt, LANE_TOP, LANE_BOTTOM);
    if (this.state !== 'enter') this.x = clamp(this.x, g.cam.x - 30, g.cam.x + W + 30);
  }

  takeHit(g, dmg, knock, from) {
    if (this.state === 'dying' || this.state === 'getup' || (this.state === 'down' && this.z === 0)) return false;
    this.hp -= dmg;
    this.flash = 0.08;
    if (this.hp <= 0) {
      this.set('dying');
      this.vz = 170;
      this.vx = from * 90;
      this.dir = -from;
      g.enemyDefeated(this);
    } else if (knock && !(this.type === 'boss' && dmg < 12)) {
      this.set('down');
      this.vz = 140;
      this.vx = from * 70;
      this.dir = -from;
    } else if (!(this.armor && (this.attacking || this.state === 'charge'))) {
      this.set('hurt');
      this.vx = from * 40;
      this.dir = -from;
    }
    return true;
  }

  draw(ctx, cam) {
    shadow(ctx, cam, this, 7 * this.s);
    if (this.state === 'dying' && this.t > 0.8 && Math.floor(this.t * 20) % 2) return;
    const st = this.state;
    const pose = { s: this.s, fake: 1, hat: this.type === 'boss', flash: this.flash > 0 };
    if (st === 'walk' || st === 'enter') {
      if (this.vx || this.vy) pose.step = Math.sin(this.anim * 12) > 0 ? 1 : -1;
    } else if (st === 'windup') {
      pose.armF = 1;
      pose.flash = Math.floor(this.t * 16) % 2 === 0 && this.t > this.windup - 0.2;
    } else if (st === 'strike') pose.armF = this.t < 0.2 ? 7 : 3;
    else if (st === 'throw') pose.armF = this.t > 0.4 ? 6 : 0;
    else if (st === 'charge') {
      pose.step = Math.sin(this.anim * 24) > 0 ? 1 : -1;
      pose.armF = this.t > 0.45 ? 5 : 0;
      if (this.t < 0.45) pose.flash = Math.floor(this.t * 16) % 2 === 0;
    } else if (st === 'hurt') pose.hurt = 1;
    else if (st === 'down' || st === 'dying') {
      pose.hurt = 1;
      pose.lie = this.z < 6;
    }
    const x = cam.sx(this.x);
    const y = Math.round(this.y - this.z) + cam.oy;
    drawMonster(ctx, x, y, this.dir, this.pal, pose);
    if (st === 'throw' && this.t < 0.45) drawBox(ctx, x, y - 36 * this.s + 4, 7);
  }
}

/* ------------------------------------------------------------------ */
/* Props                                                               */
/* ------------------------------------------------------------------ */

export class Projectile extends Entity {
  constructor(x, y, dir) {
    super(x, y);
    this.z = 14;
    this.vx = dir * 120;
    this.life = 3;
  }

  update(dt, g) {
    this.life -= dt;
    this.x += this.vx * dt;
    const p = g.player;
    if (Math.abs(p.x - this.x) < 8 && Math.abs(p.y - this.y) < 6 && p.z < 22) {
      if (p.takeHit(g, 8, false, sign(this.vx))) this.dead = true;
    }
    if (this.life <= 0) this.dead = true;
  }

  draw(ctx, cam) {
    shadow(ctx, cam, this, 4);
    drawBox(ctx, cam.sx(this.x), Math.round(this.y - this.z) + cam.oy, 7);
  }
}

export class Crate extends Entity {
  constructor(x, y) {
    super(x, y);
    this.half = 7;
  }

  takeHit(g) {
    this.dead = true;
    g.sfx('crate');
    for (let i = 0; i < 8; i++) g.world.add(new Particle(this.x, this.y, 6, rand(-60, 60), rand(60, 140), i % 2 ? '#7d55b8' : '#ffd84a', 2));
    g.world.add(new Pickup(this.x, this.y + 1, Math.random() < 0.6 ? 'candy' : 'star'));
    g.addScore(50);
    return true;
  }

  draw(ctx, cam) {
    shadow(ctx, cam, this, 8);
    drawBox(ctx, cam.sx(this.x), this.y + cam.oy, 14);
  }
}

export class Pickup extends Entity {
  constructor(x, y, kind) {
    super(x, y);
    this.kind = kind;
    this.t = 0;
  }

  update(dt, g) {
    this.t += dt;
    const p = g.player;
    if (this.t > 0.3 && Math.abs(p.x - this.x) < 10 && Math.abs(p.y - this.y) < 8 && p.z < 10) {
      this.dead = true;
      g.collect(this.kind);
    }
    if (this.t > 12) this.dead = true;
  }

  draw(ctx, cam) {
    if (this.t > 9 && Math.floor(this.t * 10) % 2) return;
    const x = cam.sx(this.x);
    const y = this.y - 5 - Math.round(Math.abs(Math.sin(this.t * 4)) * 3) + cam.oy;
    ellipse(ctx, x, this.y + cam.oy, 4, 1, SHADOW);
    if (this.kind === 'candy') drawCandy(ctx, x, y);
    else drawStar(ctx, x, y, this.t);
  }
}

export class Particle extends Entity {
  constructor(x, y, z, vx, vz, color, size = 1, life = 0.5) {
    super(x, y);
    this.z = z;
    this.vx = vx;
    this.vz = vz;
    this.color = color;
    this.size = size;
    this.life = life;
    this.layer = 9;
  }

  update(dt) {
    this.life -= dt;
    this.x += this.vx * dt;
    fall(this, dt);
    if (this.life <= 0) this.dead = true;
  }

  draw(ctx, cam) {
    ctx.fillStyle = this.color;
    ctx.fillRect(cam.sx(this.x), Math.round(this.y - this.z) + cam.oy, this.size, this.size);
  }
}

export class Popup extends Entity {
  constructor(x, y, text, color = '#ffd84a') {
    super(x, y);
    this.text = text;
    this.color = color;
    this.z = 34;
    this.t = 0;
    this.layer = 10;
  }

  update(dt) {
    this.t += dt;
    this.z += 18 * dt;
    if (this.t > 0.9) this.dead = true;
  }

  draw(ctx, cam) {
    drawText(ctx, this.text, cam.sx(this.x), this.y - this.z + cam.oy, this.color, 1, 'center', '#000');
  }
}
