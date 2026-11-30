import { Entity, ellipse, clamp, rand, sign, approach, drawText } from '@labubu-brawler/engine';
import { drawMonster, drawCandy, drawStar, drawBox, FAKE_PALETTES } from './sprites.js';
import { W, LANE_TOP, LANE_BOTTOM } from './levels.js';

const G = 560; // gravity, px/s^2
const SHADOW = 'rgba(0,0,0,0.35)';
const JOY_COST = 40;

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

/** Pixel ring (ellipse outline), used for shockwaves. */
function ring(ctx, cx, cy, rx, ry, color) {
  ctx.fillStyle = color;
  for (let a = 0; a < 6.283; a += 0.12) ctx.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 2, 1);
}

/* ------------------------------------------------------------------ */
/* Player                                                              */
/* ------------------------------------------------------------------ */

export class Player extends Entity {
  constructor(hero, x, y) {
    super(x, y);
    this.hero = hero;
    this.maxHp = this.hp = hero.hp;
    this.joy = 20;
    this.state = 'idle';
    this.t = 0;
    this.anim = 0;
    this.inv = 0;
    this.stage = 0;
    this.comboT = 0;
    this.tapT = 9;
    this.tapDir = 0;
    this.hits = new Set();
  }

  set(state) {
    this.state = state;
    this.t = 0;
    this.hits.clear();
  }

  update(dt, g) {
    const inp = g.input;
    const h = this.hero;
    this.t += dt;
    this.anim += dt;
    this.tapT += dt;
    if (this.inv > 0) this.inv -= dt;
    if (this.comboT > 0) this.comboT -= dt;
    if (this.shootCd > 0) this.shootCd -= dt;
    this.joy = Math.min(100, this.joy + dt * 2);
    const landed = fall(this, dt);
    if (inp.pressed('shoot') && /idle|walk|run|jump/.test(this.state)) this.shoot(g);

    switch (this.state) {
      case 'idle':
      case 'walk':
      case 'run': {
        const mx = inp.axis('left', 'right');
        const my = inp.axis('up', 'down');
        // double-tap a direction to sprint
        for (const d of [-1, 1]) {
          if (inp.pressed(d < 0 ? 'left' : 'right')) {
            if (this.tapDir === d && this.tapT < 0.28) this.state = 'run';
            this.tapDir = d;
            this.tapT = 0;
          }
        }
        if (this.state === 'run' && mx !== this.dir && mx !== 0) this.state = 'walk';
        // held sprint (Shift, or the touch joystick pushed to its rim)
        if (inp.down('sprint') && mx) {
          this.state = 'run';
          this.dir = mx;
        }
        const running = this.state === 'run' && mx !== 0;
        this.vx = mx * h.speed * (running ? 1.8 : 1);
        this.vy = my * h.speed * (running ? 0.3 : 0.6);
        if (mx) this.dir = mx;
        if (!running) this.state = mx || my ? 'walk' : 'idle';
        if (inp.pressed('attack')) {
          if (running) {
            this.set('dashatk');
            g.sfx('swing');
          } else this.attack(g);
        } else if (inp.pressed('jump')) {
          this.set('jump');
          this.vz = h.jump;
          this.jk = false;
          g.sfx('jump');
        } else if (inp.pressed('special')) this.special(g);
        break;
      }
      case 'attack': {
        const a = h.combo[this.stage - 1];
        if (this.t > a.a && this.t < a.b) this.strike(g, a.reach, a.dmg, a.knock);
        if (h.armor) this.vx = this.vy = 0;
        if (inp.pressed('attack') && this.t > a.a) this.queued = true;
        if (inp.pressed('special')) return this.special(g);
        if (this.t >= a.dur) {
          this.set('idle');
          this.comboT = 0.3;
          if (this.stage >= h.combo.length) this.stage = 0;
          if (this.queued) this.attack(g);
          this.queued = false;
        }
        break;
      }
      case 'dashatk':
        // running shoulder-rush: slides forward, knocks down, breaks guards
        this.vx = this.dir * h.speed * 2 * Math.max(0, 1 - this.t * 2.5);
        this.vy = 0;
        if (this.t < 0.3) this.strike(g, 16, 12, true, { brk: 1 });
        if (this.t > 0.4) this.set('idle');
        break;
      case 'jump': {
        if (Math.abs(this.vx) <= h.speed) this.vx = approach(this.vx, inp.axis('left', 'right') * h.speed, 300 * dt);
        this.vy = 0;
        if (inp.pressed('attack') && !this.jk) {
          this.jk = true;
          this.hits.clear();
          g.sfx('swing');
        }
        if (this.jk && this.z > 2) this.strike(g, h.air.reach, h.air.dmg, true, { brk: 1 });
        if (landed) this.set('idle');
        break;
      }
      case 'cast': // Mochi: Joy Wave
        this.vx = this.vy = 0;
        if (this.t > 0.15 && !this.fired) {
          this.fired = true;
          g.world.add(new LightWave(this.x + this.dir * 10, this.y, this.dir));
          g.sfx('wave');
        }
        if (this.t > 0.4) this.set('idle');
        break;
      case 'zip': // Pip: Zoomies
        this.vx = this.dir * 330;
        this.vy = 0;
        this.strike(g, 14, 14, true, { brk: 1 });
        if (Math.floor(this.t * 60) % 3 === 0) g.world.add(new Ghost(this));
        if (this.t > 0.38) {
          this.vx = 0;
          this.set('idle');
        }
        break;
      case 'pound': // Cocoa: Ground Pound
        this.vx = this.dir * 30;
        this.vy = 0;
        if (landed) {
          g.world.add(new Shock(this.x, this.y, 56, 20, 'player'));
          g.cam.shake(5, 0.35);
          g.sfx('slam');
          this.set('getup');
          this.inv = 0.3;
        }
        break;
      case 'cyclone': // Bramble: Twister, multi-hit + pulls enemies in
        this.vx = inp.axis('left', 'right') * 30;
        this.vy = inp.axis('up', 'down') * 20;
        if (Math.floor(this.t / 0.15) !== this.tick) {
          this.tick = Math.floor(this.t / 0.15);
          this.hits.clear();
        }
        for (const e of g.enemies()) {
          if (Math.abs(e.x - this.x) < 50 && Math.abs(e.y - this.y) < 16 && e.state !== 'dying') {
            e.x += sign(this.x - e.x) * 40 * dt;
            e.y += sign(this.y - e.y) * 20 * dt;
          }
        }
        this.strike(g, 24, 5, this.t > 0.7, { spin: 1, brk: 1 });
        if (this.t > 0.85) this.set('idle');
        break;
      case 'hurt':
        this.vx = approach(this.vx, 0, 200 * dt);
        this.vy = 0;
        if (this.t > 0.3) this.set('idle');
        break;
      case 'down':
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
      case 'getup':
        this.vx = 0;
        if (this.t > 0.3) this.set('idle');
        break;
    }

    this.x += this.vx * dt;
    this.y = clamp(this.y + this.vy * dt, LANE_TOP, LANE_BOTTOM);
    this.x = clamp(this.x, g.cam.x + 10, Math.min(g.cam.x + W - 10, g.wallX || 1e9));

    // sprint feedback: dust kicked up behind the feet + fading afterimages
    if (this.state === 'run' && this.vx) {
      if (Math.random() < 0.5) g.world.add(new Particle(this.x - this.dir * 5, this.y + 0.5, 1, -this.dir * rand(20, 50), rand(20, 50), '#d8c8b8', 2, 0.35));
      if ((this.ghostT = (this.ghostT || 0) + dt) > 0.07) {
        this.ghostT = 0;
        g.world.add(new Ghost(this, 'run'));
      }
    }
  }

  /** Joy Spark: a cheap homing shot every hero has (the only way to reach high targets). */
  shoot(g) {
    if (this.shootCd > 0) return;
    if (this.joy < 5) return g.sfx('block');
    this.joy -= 5;
    this.shootCd = 0.28;
    g.fireSpark(this);
  }

  attack(g) {
    this.stage = this.comboT > 0 ? (this.stage % this.hero.combo.length) + 1 : 1;
    this.set('attack');
    this.vx = this.vy = 0;
    g.sfx('swing');
  }

  /** Each hero's special. Costs Joy, or a bit of health if the meter is low. */
  special(g) {
    if (this.joy >= JOY_COST) this.joy -= JOY_COST;
    else if (this.hp > 12) this.hp -= 10;
    else return;
    const sp = this.hero.special;
    this.queued = false;
    this.fired = false;
    this.tick = -1;
    this.set(sp === 'wave' ? 'cast' : sp === 'dash' ? 'zip' : sp);
    this.inv = Math.max(this.inv, sp === 'wave' ? 0.3 : 0.6);
    if (sp === 'pound') this.vz = 260;
    g.sfx(sp === 'wave' ? 'charge' : 'spin');
    g.emit('player-special', { special: this.hero.specialName, joy: Math.round(this.joy), health: this.hp, maxHealth: this.maxHp });
  }

  /** Check an attack box against everything hittable. */
  strike(g, reach, dmg, knock, o = {}) {
    for (const t of g.targets()) {
      if (this.hits.has(t)) continue;
      if (Math.abs(t.y - this.y) > 9 || Math.abs(t.z - this.z) > 26) continue;
      const half = t.half || 6;
      const dx = (t.x - this.x) * this.dir;
      const inRange = o.spin ? Math.abs(t.x - this.x) < reach + half : dx > -4 && dx < reach + half;
      if (!inRange) continue;
      const from = o.spin ? sign(t.x - this.x) || 1 : this.dir;
      const res = t.takeHit(g, dmg, knock, from, o.brk);
      if (res) {
        this.hits.add(t);
        g.onHit(t, knock, res === 'block' ? 0 : dmg);
      }
    }
  }

  takeHit(g, dmg, knock, from) {
    if (this.inv > 0 || /down|getup|cyclone|zip|pound/.test(this.state)) return false;
    this.hp = Math.max(0, this.hp - dmg);
    g.emit('player-hit', { damage: dmg, health: this.hp, maxHealth: this.maxHp });
    g.sfx('hurt');
    g.sparks(this.x, this.y, this.z + 16, '#fff');
    // Cocoa shrugs off light hits while swinging
    if (this.hero.armor && this.state === 'attack' && !knock && this.hp > 0) return true;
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
    if (st === 'walk' || st === 'run') p.step = Math.sin(this.anim * (st === 'run' ? 24 : 14)) > 0 ? 1 : -1;
    else if (st === 'attack') {
      const a = this.hero.combo[this.stage - 1];
      const on = this.t > a.a - 0.03 && this.t < a.b + 0.04;
      if (a.pose === 'kick') p.kick = on ? 7 : 2;
      else p.armF = on ? 7 : 2;
    } else if (st === 'dashatk' || st === 'zip') p.armF = 6;
    else if (st === 'cast') p.armF = this.t > 0.12 ? 8 : 1;
    else if (st === 'jump') {
      if (this.jk) p.kick = 7;
      else p.step = 1;
    } else if (st === 'pound') p.kick = this.vz < 0 ? 0 : 3;
    else if (st === 'hurt') p.hurt = 1;
    else if (st === 'down') {
      p.hurt = 1;
      p.lie = this.z < 6;
    } else if (st === 'cyclone') p.spin = 1;
    return p;
  }

  draw(ctx, cam) {
    shadow(ctx, cam, this);
    if (this.inv > 0 && !/cyclone|zip|cast|pound/.test(this.state) && Math.floor(this.inv * 20) % 2) return;
    const dir = this.state === 'cyclone' ? (Math.floor(this.t * 18) % 2 ? 1 : -1) : this.dir;
    const bob = this.state === 'idle' && Math.sin(this.anim * 4) > 0.6 ? 1 : 0;
    const x = cam.sx(this.x);
    const y = Math.round(this.y - this.z) + bob + cam.oy;
    if (this.state === 'cyclone') ring(ctx, x, y - 6, 22, 6, '#cfe4ff');
    if (this.state === 'run' && this.vx) {
      // speed lines streaming off the back
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 4; i++) {
        const len = 6 + ((this.anim * 60 + i * 7) % 10);
        const ly = y - 6 - i * 6 - (i % 2);
        ctx.fillRect(this.dir > 0 ? x - 10 - len : x + 10, ly, len, 1);
      }
    }
    if (this.state === 'cast' && this.t < 0.15) ring(ctx, x, y - 14, 14 - this.t * 60, 14 - this.t * 60, '#fff6b0');
    drawMonster(ctx, x, y, dir, this.hero, this.pose());
  }
}

/* ------------------------------------------------------------------ */
/* Enemies: the counterfeit "Fakes"                                     */
/* ------------------------------------------------------------------ */

const STATS = {
  grunt: { hp: 32, speed: 42, dmg: 8, range: 15, pts: 100, s: 1, windup: 0.35 },
  thrower: { hp: 26, speed: 36, dmg: 9, range: 15, pts: 150, s: 1, windup: 0.4 },
  hopper: { hp: 22, speed: 58, dmg: 10, range: 13, pts: 150, s: 0.85, windup: 0.25 },
  guard: { hp: 44, speed: 32, dmg: 10, range: 18, pts: 250, s: 1.1, windup: 0.45 },
  heavy: { hp: 80, speed: 28, dmg: 14, range: 20, pts: 300, s: 1.4, windup: 0.5, armor: 1 },
  boss: { hp: 340, speed: 38, dmg: 15, range: 28, pts: 3000, s: 2, windup: 0.45, armor: 1 },
};

export class Enemy extends Entity {
  constructor(type, x, y, level = 0) {
    super(x, y);
    this.type = type;
    Object.assign(this, STATS[type]);
    // later stages hit harder and take more punishment
    const k = 1 + level * 0.18;
    this.hp = Math.round(this.hp * k);
    this.dmg = Math.round(this.dmg * k);
    this.speed *= 1 + level * 0.06;
    this.maxHp = this.hp;
    this.half = 6 * this.s;
    this.pal = FAKE_PALETTES[type];
    this.shield = type === 'guard';
    this.state = 'enter';
    this.t = 0;
    this.anim = Math.random() * 3;
    this.cd = rand(0.5, 1.2);
    this.flash = 0;
    this.yOff = rand(-6, 6);
  }

  set(state) {
    this.state = state;
    this.t = 0;
    this.hitP = false;
  }

  get attacking() {
    return /windup|strike|crouch|leap|charge/.test(this.state);
  }

  get enraged() {
    return this.type === 'boss' && this.hp < this.maxHp / 2;
  }

  /** Begin an attack of the given kind with its telegraph. */
  begin(kind) {
    this.atk = kind;
    this.set('windup');
  }

  update(dt, g) {
    const p = g.player;
    const rage = this.enraged ? 1.35 : 1;
    this.t += dt;
    this.anim += dt;
    if (this.cd > 0) this.cd -= dt * rage;
    if (this.flash > 0) this.flash -= dt;
    const landed = fall(this, dt);
    const dx = p.x - this.x;
    const ady = Math.abs(p.y - this.y);
    if (this.fromDoor) {
      // marching out of the boss's hatch onto the floor
      this.dir = -1;
      this.x -= this.speed * 1.2 * dt;
      this.anim += dt;
      this.vx = -1;
      if (this.x < g.wallX - 6) this.fromDoor = false;
      return;
    }
    const ranged = this.type === 'thrower' || this.type === 'hopper';
    const keep = this.type === 'thrower' ? 95 : this.type === 'hopper' ? 60 : this.range - 2;

    switch (this.state) {
      case 'enter':
      case 'walk': {
        this.dir = sign(dx) || this.dir;
        let tx = p.x - sign(dx || 1) * keep;
        const ty = p.y + (ranged ? 0 : this.yOff);
        // stay on screen; flip to the player's other side if squeezed
        if (tx < g.cam.x + 14 || tx > g.cam.x + W - 14) tx = clamp(p.x + sign(dx || 1) * keep, g.cam.x + 14, g.cam.x + W - 14);
        const ex = tx - this.x;
        const ey = ty - this.y;
        const sp = this.speed * rage * (this.state === 'enter' ? 1.3 : 1);
        this.vx = Math.abs(ex) > 3 ? sign(ex) * sp : 0;
        this.vy = Math.abs(ey) > 2 ? sign(ey) * sp * 0.6 : 0;
        if (this.state === 'enter' && this.x > g.cam.x + 8 && this.x < g.cam.x + W - 8) this.set('walk');
        if (this.state !== 'walk' || this.cd > 0 || p.state === 'down') break;
        this.think(g, Math.abs(dx), ady);
        break;
      }
      case 'windup':
        this.vx = this.vy = 0;
        if (this.t > this.windupFor()) {
          this.set('strike');
          this.act(g);
        }
        break;
      case 'strike':
        this.resolve(g, p);
        if (this.t > (this.atk === 'slam' ? 0.6 : 0.45)) this.recover(rand(0.6, 1.4));
        break;
      case 'leap': // hopper dive
        if (!this.hitP && Math.abs(p.x - this.x) < 11 && ady < 8 && p.z < 20) this.hitP = p.takeHit(g, this.dmg, true, this.dir);
        if (landed) {
          this.vx = 0;
          this.recover(rand(0.9, 1.6));
        }
        break;
      case 'charge': {
        this.vy = 0;
        if (this.t < 0.45) this.vx = 0; // telegraph
        else {
          this.vx = this.dir * 175 * rage;
          if (!this.hitP && Math.abs(p.x - this.x) < 14 && ady < 9 && p.z < 18) this.hitP = p.takeHit(g, this.dmg + 2, true, this.dir);
          if (this.t > 1.4 || this.x < g.cam.x + 14 || this.x > g.cam.x + W - 14) this.recover(rand(0.8, 1.6));
        }
        break;
      }
      case 'hurt':
      case 'stun':
        this.vx = approach(this.vx, 0, 200 * dt);
        this.vy = 0;
        if (this.t > (this.state === 'stun' ? 0.9 : 0.3)) this.set('walk');
        break;
      case 'down':
      case 'dying':
        this.vy = 0;
        if (this.z === 0) this.vx = approach(this.vx, 0, 300 * dt);
        if (landed) g.cam.shake(this.s > 1 ? 3 : 1.5, 0.12);
        if (this.state === 'down' && this.z === 0 && this.t > 0.8) this.set('getup');
        if (this.state === 'dying' && this.t > 1.4) this.dead = true;
        break;
      case 'getup':
        this.vx = 0;
        if (this.t > 0.35) this.recover(rand(0.2, 0.8));
        break;
    }

    this.x += this.vx * dt;
    this.y = clamp(this.y + this.vy * dt, LANE_TOP, LANE_BOTTOM);
    if (this.state !== 'enter') this.x = clamp(this.x, g.cam.x - 30, Math.min(g.cam.x + W + 30, g.wallX || 1e9));
  }

  recover(cd) {
    this.cd = cd;
    this.vx = 0;
    this.set('walk');
  }

  /** Pick an attack. Each enemy type has its own menu. */
  think(g, adx, ady) {
    const r = Math.random();
    const near = adx < this.range + 4 && ady < 5;
    const lined = ady < 5;
    const slots = this.type === 'boss' || g.attackers() < g.maxAttackers;
    if (!slots) return;
    switch (this.type) {
      case 'grunt':
        if (near) this.begin(r < 0.3 ? 'sweep' : 'punch');
        break;
      case 'thrower':
        if (near) this.begin('punch');
        else if (lined && adx > 40) this.begin(r < 0.5 ? 'lob' : 'throw');
        else if (adx > 50 && ady < 30 && r < 0.02) this.begin('lob');
        break;
      case 'hopper':
        if (near) this.begin('punch');
        else if (lined && adx > 30 && adx < 110) this.begin('pounce');
        break;
      case 'guard':
        if (near) this.begin(r < 0.5 ? 'bash' : 'punch');
        break;
      case 'heavy':
        if (adx < 40 && ady < 12 && r < 0.35) this.begin('slam');
        else if (near) this.begin('punch');
        break;
      case 'boss':
        if (lined && adx > 70 && r < 0.6) {
          this.set('charge');
        } else if (r < 0.25) this.begin('slam');
        else if (r < 0.5 && adx > 40) this.begin('volley');
        else if (near) this.begin(r < 0.75 ? 'punch' : 'sweep');
        break;
    }
  }

  windupFor() {
    const w = { slam: 0.7, volley: 0.5, pounce: 0.35, sweep: 0.3, bash: 0.4 }[this.atk] || this.windup;
    return this.enraged ? w * 0.7 : w;
  }

  /** The instant an attack fires (projectiles, shockwaves, leaps). */
  act(g) {
    const p = g.player;
    g.sfx('swing');
    if (this.atk === 'throw') g.world.add(new Projectile(this.x + this.dir * 8, this.y, this.dir, this.dmg));
    else if (this.atk === 'lob') g.world.add(new Projectile(this.x, this.y, this.dir, this.dmg, p.x, p.y));
    else if (this.atk === 'volley') {
      for (const off of [-36, 0, 36]) g.world.add(new Projectile(this.x, this.y, this.dir, this.dmg - 4, p.x + off, clamp(p.y + rand(-8, 8), LANE_TOP, LANE_BOTTOM)));
    } else if (this.atk === 'slam') {
      g.world.add(new Shock(this.x + this.dir * 10, this.y, this.type === 'boss' ? 70 : 44, this.dmg, 'enemy'));
      g.cam.shake(4, 0.3);
      g.sfx('slam');
    } else if (this.atk === 'pounce') {
      this.state = 'leap';
      this.vz = 190;
      this.vx = clamp((p.x - this.x) / 0.65, -160, 160);
    }
  }

  /** Melee hit check during the strike window. */
  resolve(g, p) {
    if (this.hitP || this.t > 0.15 || !/punch|sweep|bash/.test(this.atk)) return;
    const fx = (p.x - this.x) * this.dir;
    if (fx < -4 || fx > this.range + 6 || Math.abs(p.y - this.y) > 8) return;
    if (this.atk === 'sweep') {
      // low kick: jump over it!
      if (p.z < 4) this.hitP = p.takeHit(g, this.dmg, true, this.dir);
    } else if (p.z < 18) {
      this.hitP = p.takeHit(g, this.dmg, this.atk === 'bash' || !!this.armor, this.dir);
    }
  }

  takeHit(g, dmg, knock, from, brk) {
    if (this.state === 'dying' || this.state === 'getup' || (this.state === 'down' && this.z === 0)) return false;
    // Guards block from the front until broken by a finisher, jump kick, dash or special
    if (this.shield && from === -this.dir && this.state !== 'stun' && !this.attacking) {
      if (!knock && !brk) {
        this.flash = 0.05;
        this.x -= from * -3;
        g.sfx('block');
        return 'block';
      }
      this.shield = false;
      this.set('stun');
      this.vx = from * 50;
      g.sfx('crate');
      g.world.add(new Popup(this.x, this.y, 'BREAK!', '#ffb02a'));
      return true;
    }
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
    } else if (!(this.armor && this.attacking)) {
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
    const blink = Math.floor(this.t * 16) % 2 === 0;
    if (st === 'walk' || st === 'enter') {
      if (this.vx || this.vy) pose.step = Math.sin(this.anim * 12) > 0 ? 1 : -1;
    } else if (st === 'windup') {
      if (this.atk === 'sweep') pose.kick = 1;
      else if (this.atk !== 'slam') pose.armF = 1;
      pose.flash = blink && this.t > this.windupFor() - 0.2;
    } else if (st === 'strike') {
      if (this.atk === 'sweep') pose.kick = this.t < 0.2 ? 7 : 2;
      else pose.armF = this.t < 0.2 ? 7 : 3;
    } else if (st === 'leap') pose.armF = 5;
    else if (st === 'charge') {
      pose.step = Math.sin(this.anim * 24) > 0 ? 1 : -1;
      pose.armF = this.t > 0.45 ? 5 : 0;
      if (this.t < 0.45) pose.flash = blink;
    } else if (st === 'hurt' || st === 'stun') pose.hurt = 1;
    else if (st === 'down' || st === 'dying') {
      pose.hurt = 1;
      pose.lie = this.z < 6;
    }
    const x = cam.sx(this.x);
    const y = Math.round(this.y - this.z) + cam.oy;
    // slam telegraph: arms up + warning ring on the ground
    if (st === 'windup' && this.atk === 'slam') ring(ctx, x, this.y + cam.oy, this.type === 'boss' ? 70 : 44, (this.type === 'boss' ? 70 : 44) / 3.5, blink ? '#ff5a6a' : '#802030');
    drawMonster(ctx, x, y, this.dir, this.pal, pose);
    if (st === 'windup' && /throw|lob|volley/.test(this.atk)) drawBox(ctx, x, y - 36 * this.s + 4, 7);
    if (st === 'stun' && blink) drawText(ctx, '?', x, y - 44 * this.s, '#ffd84a', 1, 'center');
    if (this.shield && !pose.lie) {
      // cardboard shield held in front
      const sx = x + this.dir * 7;
      ctx.fillStyle = '#8a6a3a';
      ctx.fillRect(sx - 3, y - 20, 6, 16);
      ctx.fillStyle = '#b8945a';
      ctx.fillRect(sx - 2, y - 19, 4, 14);
      ctx.fillStyle = '#ffd84a';
      ctx.fillRect(sx - 1, y - 14, 2, 4);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Projectiles & effects                                               */
/* ------------------------------------------------------------------ */

/** Thrown mystery box: straight, or lobbed in an arc at (tx, ty). */
export class Projectile extends Entity {
  constructor(x, y, dir, dmg, tx, ty) {
    super(x, y);
    this.z = 14;
    this.dmg = dmg;
    this.life = 3;
    if (tx == null) this.vx = dir * 125;
    else {
      this.lob = true;
      this.vz = 200;
      const T = 0.78;
      this.vx = (tx - x) / T;
      this.vy = (ty - y) / T;
    }
  }

  update(dt, g) {
    this.life -= dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const p = g.player;
    if (this.lob) {
      if (fall(this, dt)) {
        this.dead = true;
        g.sfx('crate');
        for (let i = 0; i < 5; i++) g.world.add(new Particle(this.x, this.y, 2, rand(-50, 50), rand(40, 90), '#7d55b8', 2, 0.4));
        if (Math.abs(p.x - this.x) < 12 && Math.abs(p.y - this.y) < 8 && p.z < 8) p.takeHit(g, this.dmg, false, sign(this.vx) || 1);
      }
    } else if (Math.abs(p.x - this.x) < 8 && Math.abs(p.y - this.y) < 6 && p.z < 22) {
      if (p.takeHit(g, this.dmg, false, sign(this.vx))) this.dead = true;
    }
    if (this.life <= 0) this.dead = true;
  }

  draw(ctx, cam) {
    shadow(ctx, cam, this, 4);
    drawBox(ctx, cam.sx(this.x), Math.round(this.y - this.z) + cam.oy, 7);
  }
}

/** Mochi's Joy Wave: a growing crescent of happy light. */
export class LightWave extends Entity {
  constructor(x, y, dir) {
    super(x, y);
    this.dir = dir;
    this.vx = dir * 210;
    this.t = 0;
    this.hits = new Set();
    this.layer = 8;
  }

  update(dt, g) {
    this.t += dt;
    this.x += this.vx * dt;
    const reach = 8 + this.t * 18;
    for (const e of g.targets()) {
      if (this.hits.has(e) || Math.abs(e.x - this.x) > 10 + (e.half || 6) || Math.abs(e.y - this.y) > reach) continue;
      if (e.takeHit(g, 18, true, this.dir, true)) {
        this.hits.add(e);
        g.onHit(e, true, 18);
      }
    }
    if (Math.random() < 0.6) g.world.add(new Particle(this.x, this.y + rand(-4, 4), rand(4, 24), -this.vx * 0.2, rand(10, 50), Math.random() < 0.5 ? '#fff6b0' : '#ff9ed2', 1, 0.4));
    if (this.t > 1.1) this.dead = true;
  }

  draw(ctx, cam) {
    const x = cam.sx(this.x);
    const h = Math.round(10 + this.t * 14);
    const cols = ['#ff9ed2', '#9ff0ff', '#ffe66b', '#ffffff'];
    cols.forEach((c, k) => {
      ctx.fillStyle = c;
      for (let i = -h; i <= h; i++) {
        const bend = (1 - (i / h) ** 2) * 7;
        ctx.fillRect(Math.round(x + this.dir * (bend + k * 2 - 6)), this.y - 14 + Math.round(i * 0.8) + cam.oy, 2, 1);
      }
    });
  }
}

/** Expanding ground shockwave. Hurts whoever is on the ground and not its owner. */
export class Shock extends Entity {
  constructor(x, y, radius, dmg, owner) {
    super(x, y);
    this.r = radius;
    this.dmg = dmg;
    this.owner = owner;
    this.t = 0;
    this.hits = new Set();
    this.layer = -1;
  }

  update(dt, g) {
    this.t += dt;
    const cur = this.r * Math.min(1, this.t / 0.3);
    const list = this.owner === 'player' ? g.targets() : [g.player];
    for (const e of list) {
      if (this.hits.has(e) || e.z > 4) continue;
      const d = Math.hypot(e.x - this.x, (e.y - this.y) * 3.5);
      if (d > cur) continue;
      this.hits.add(e);
      const from = sign(e.x - this.x) || 1;
      if (this.owner === 'player') {
        if (e.takeHit(g, this.dmg, true, from, true)) g.onHit(e, true, this.dmg);
      } else e.takeHit(g, this.dmg, true, from);
    }
    if (this.t > 0.4) this.dead = true;
  }

  draw(ctx, cam) {
    const cur = this.r * Math.min(1, this.t / 0.3);
    const c = this.owner === 'player' ? '#ffe66b' : '#ff5a6a';
    ring(ctx, cam.sx(this.x), this.y + cam.oy, cur, cur / 3.5, c);
    ring(ctx, cam.sx(this.x), this.y + cam.oy, cur * 0.7, cur / 5, '#fff');
  }
}

/** Afterimage for Pip's Zoomies. */
class Ghost extends Entity {
  constructor(p, mode) {
    super(p.x, p.y - 0.5);
    this.z = p.z;
    this.dir = p.dir;
    this.hero = p.hero;
    this.mode = mode;
    this.t = 0;
  }
  update(dt) {
    this.t += dt;
    if (this.t > 0.15) this.dead = true;
  }
  draw(ctx, cam) {
    ctx.globalAlpha = this.mode ? 0.3 - this.t : 0.4;
    drawMonster(ctx, cam.sx(this.x), Math.round(this.y - this.z) + cam.oy, this.dir, this.hero, this.mode ? { step: 1 } : { armF: 6 });
    ctx.globalAlpha = 1;
  }
}

/* ------------------------------------------------------------------ */
/* Props                                                               */
/* ------------------------------------------------------------------ */

export class Crate extends Entity {
  constructor(x, y) {
    super(x, y);
    this.half = 7;
  }

  takeHit(g) {
    this.dead = true;
    g.sfx('crate');
    for (let i = 0; i < 8; i++) g.world.add(new Particle(this.x, this.y, 6, rand(-60, 60), rand(60, 140), i % 2 ? '#7d55b8' : '#ffd84a', 2));
    const r = Math.random();
    g.world.add(new Pickup(this.x, this.y + 1, r < 0.5 ? 'candy' : r < 0.75 ? 'joy' : 'star'));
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
    else if (this.kind === 'star') drawStar(ctx, x, y, this.t);
    else {
      // joy heart
      ctx.fillStyle = '#ffe66b';
      ctx.fillRect(x - 4, y - 3, 3, 3);
      ctx.fillRect(x + 1, y - 3, 3, 3);
      ctx.fillRect(x - 4, y - 1, 8, 2);
      ctx.fillRect(x - 2, y + 1, 4, 2);
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - 3, y - 2, 1, 1);
    }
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
