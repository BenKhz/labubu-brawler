import { Loop, Input, Synth, World, Camera, createScreen, drawText, rand } from '@labubu-brawler/engine';
import { LEVELS, W, H, LANE_TOP, LANE_BOTTOM, drawBackground } from './levels.js';
import { HEROES, drawMonster } from './sprites.js';
import { Player, Enemy, Crate, Particle, Popup } from './actors.js';

export const KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  attack: ['KeyJ', 'KeyZ', 'Space'],
  jump: ['KeyK', 'KeyX'],
  special: ['KeyL', 'KeyC'],
  start: ['Enter', 'KeyP', 'Escape'],
};

const HI_KEY = 'labubu-brawler:hi';
const LIVES = 3;

/**
 * The whole game. Framework-agnostic: give it a canvas and an `emit(type, detail)`
 * callback; the custom element turns those calls into DOM CustomEvents.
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
    this.loop = new Loop((dt) => this.update(dt), () => this.render());
    this.state = 'title';
    this.time = 0;
    this.sel = 0;
    this.score = 0;
    this.lives = LIVES;
    this.levelIndex = 0;
    try {
      this.hi = +localStorage.getItem(HI_KEY) || 0;
    } catch {
      this.hi = 0;
    }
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

  /** Start a run. `character` is a hero id or index; skips the select screen. */
  newGame({ character, level = 1 } = {}) {
    if (character != null) {
      const i = typeof character === 'number' ? character : HEROES.findIndex((h) => h.id === character);
      if (i >= 0) this.sel = i % HEROES.length;
    }
    this.synth.unlock();
    this.hero = HEROES[this.sel];
    this.score = 0;
    this.lives = LIVES;
    this.emit('score-change', { score: 0, delta: 0 });
    this.emit('game-start', { character: this.hero.id, name: this.hero.name, lives: this.lives });
    this.loadLevel(Math.max(0, Math.min(LEVELS.length - 1, level - 1)));
  }

  loadLevel(i) {
    const L = (this.level = LEVELS[i]);
    this.levelIndex = i;
    this.world.clear();
    this.cam.x = this.cam.min = 0;
    this.cam.max = L.length - W;
    this.player = this.world.add(new Player(this.hero, 50, 146));
    for (const x of L.crates) this.world.add(new Crate(x, rand(LANE_TOP + 6, LANE_BOTTOM - 6)));
    this.wave = 0;
    this.locked = false;
    this.queue = [];
    this.goT = 0;
    this.chain = 0;
    this.chainT = 0;
    this.freeze = 0;
    this.setState('intro');
    this.synth.song(L.music, 150);
    this.emit('level-start', { level: i + 1, name: L.name, waves: L.waves.length });
  }

  pause() {
    if (this.state !== 'play') return;
    this.setState('paused');
    this.synth.song(null);
    this.emit('pause', {});
  }

  resume() {
    if (this.state !== 'paused') return;
    this.setState('play');
    this.input.reset();
    this.synth.song(this.level.music, 150);
    this.emit('resume', {});
  }

  toTitle() {
    this.synth.song(null);
    this.world.clear();
    this.setState('title');
  }

  /* ------------------------------ helpers ------------------------------ */

  sfx(name) {
    const s = this.synth;
    switch (name) {
      case 'swing': return s.noise(0.06, 0.25, 3000);
      case 'hit': s.noise(0.08, 0.6, 900); return s.tone('square', 180, 60, 0.08, 0.3);
      case 'hurt': return s.tone('sawtooth', 300, 80, 0.2, 0.35);
      case 'jump': return s.tone('square', 220, 520, 0.12, 0.2);
      case 'spin': return s.tone('triangle', 200, 900, 0.4, 0.4);
      case 'throw': return s.tone('triangle', 500, 250, 0.12, 0.25);
      case 'crate': return s.noise(0.15, 0.5, 600);
      case 'pickup': s.tone('square', 660, 660, 0.06, 0.25); return s.tone('square', 990, 990, 0.1, 0.25, 0.06);
      case 'ko': return s.tone('square', 400, 50, 0.35, 0.3);
      case 'select': return s.tone('square', 880, 880, 0.05, 0.2);
      case 'clear': [523, 659, 784, 1047].forEach((f, i) => s.tone('square', f, f, 0.12, 0.25, i * 0.1)); return;
    }
  }

  targets() {
    return this.world.entities.filter((e) => e.takeHit && e !== this.player && !e.dead);
  }

  enemies() {
    return this.world.of(Enemy);
  }

  attackers() {
    return this.enemies().filter((e) => e.attacking).length;
  }

  sparks(x, y, z, color = '#ffd84a') {
    for (let i = 0; i < 6; i++) this.world.add(new Particle(x, y + 0.5, z, rand(-70, 70), rand(20, 110), i % 2 ? color : '#fff', 1, 0.3));
  }

  addScore(n) {
    if (!n) return;
    this.score += n;
    this.emit('score-change', { score: this.score, delta: n });
  }

  onHit(t, knock) {
    this.sfx('hit');
    this.sparks(t.x, t.y, t.z + 14 * (t.s || 0.6));
    this.freeze = knock ? 0.07 : 0.035;
    if (t instanceof Enemy) {
      this.chain++;
      this.chainT = 1.1;
    }
  }

  enemyDefeated(e) {
    this.sfx('ko');
    this.cam.shake(e.type === 'boss' ? 6 : 2, e.type === 'boss' ? 0.6 : 0.15);
    this.addScore(e.pts);
    this.world.add(new Popup(e.x, e.y, '+' + e.pts));
    this.emit('enemy-defeated', { type: e.type, points: e.pts, score: this.score, remaining: this.enemies().length - 1 + this.queue.length });
  }

  collect(kind) {
    this.sfx('pickup');
    const p = this.player;
    this.emit('item-pickup', { item: kind });
    if (kind === 'candy') {
      const amount = Math.min(30, p.maxHp - p.hp);
      p.hp += amount;
      this.world.add(new Popup(p.x, p.y, 'YUM', '#ff8fb0'));
      this.emit('player-heal', { amount, health: p.hp, maxHealth: p.maxHp });
    } else {
      this.addScore(500);
      this.world.add(new Popup(p.x, p.y, '+500'));
    }
  }

  playerDied() {
    this.lives--;
    this.emit('life-lost', { lives: this.lives });
    if (this.lives <= 0) return this.gameOver();
    const p = this.player;
    p.hp = p.maxHp;
    p.set('jump');
    p.z = 70;
    p.vz = 0;
    p.jk = false;
    p.inv = 2.5;
    for (const e of this.enemies()) if (Math.abs(e.x - p.x) < 80) e.takeHit(this, 0, true, Math.sign(e.x - p.x) || 1);
  }

  saveHi() {
    if (this.score > this.hi) {
      this.hi = this.score;
      try {
        localStorage.setItem(HI_KEY, this.hi);
      } catch {}
    }
  }

  gameOver() {
    this.synth.song(null);
    this.saveHi();
    this.setState('over');
    this.emit('game-over', { score: this.score, level: this.levelIndex + 1, highScore: this.hi });
  }

  levelComplete() {
    const bonus = this.player.hp * 10 + (this.levelIndex + 1) * 1000;
    this.addScore(bonus);
    this.bonus = bonus;
    this.synth.song(null);
    this.sfx('clear');
    this.setState('clear');
    this.emit('level-complete', { level: this.levelIndex + 1, name: this.level.name, bonus, score: this.score });
  }

  /* ------------------------------- update ------------------------------ */

  update(dt) {
    const inp = this.input;
    this.time += dt;
    this.stateT = (this.stateT || 0) + dt;
    const go = inp.pressed('start') || inp.pressed('attack');

    switch (this.state) {
      case 'title':
        if (go) {
          this.synth.unlock();
          this.sfx('select');
          this.setState('select');
        }
        break;
      case 'select': {
        const d = (inp.pressed('right') ? 1 : 0) - (inp.pressed('left') ? 1 : 0);
        if (d) {
          this.sel = (this.sel + d + HEROES.length) % HEROES.length;
          this.sfx('select');
          this.emit('character-select', { character: HEROES[this.sel].id });
        }
        if (go && this.stateT > 0.2) this.newGame();
        break;
      }
      case 'intro':
        this.cam.update(dt);
        if (this.stateT > 1.8) this.setState('play');
        break;
      case 'play':
        if (inp.pressed('start')) {
          inp.endFrame();
          return this.pause();
        }
        this.updatePlay(dt);
        break;
      case 'paused':
        if (inp.pressed('start')) this.resume();
        break;
      case 'clear':
        this.world.update(dt, this);
        if (this.stateT > 3.2) {
          if (this.levelIndex + 1 < LEVELS.length) this.loadLevel(this.levelIndex + 1);
          else {
            this.saveHi();
            this.setState('win');
            this.emit('game-win', { score: this.score, highScore: this.hi });
          }
        }
        break;
      case 'over':
      case 'win':
        if (go && this.stateT > 1.5) this.toTitle();
        break;
    }
    inp.endFrame();
  }

  updatePlay(dt) {
    this.cam.update(dt);
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    this.world.update(dt, this);
    if (this.state !== 'play') return; // died / game over during update

    const L = this.level;
    const cam = this.cam;
    if (!this.locked) {
      cam.follow(this.player.x, dt);
      cam.min = cam.x; // arcade rule: never scroll back
      const w = L.waves[this.wave];
      if (w && cam.x >= w.at - 1) {
        cam.x = cam.min = w.at;
        this.locked = true;
        this.queue = w.spawn.slice();
        this.spawnT = 0.3;
        this.side = 1;
        this.emit('wave-start', { level: this.levelIndex + 1, wave: this.wave + 1, enemies: w.spawn.length, boss: !!w.boss });
      }
      if (!w && this.player.x > L.length - 24) return this.levelComplete();
    } else {
      this.spawnT -= dt;
      const alive = this.enemies();
      if (this.queue.length && this.spawnT <= 0 && alive.length < 4) {
        const type = this.queue.shift();
        const side = type === 'boss' ? 1 : (this.side = -this.side);
        this.world.add(new Enemy(type, side > 0 ? cam.x + W + 24 : cam.x - 24, rand(LANE_TOP + 4, LANE_BOTTOM - 4)));
        this.spawnT = 0.8;
      }
      if (!this.queue.length && !alive.length) {
        this.locked = false;
        this.emit('wave-clear', { level: this.levelIndex + 1, wave: this.wave + 1 });
        this.wave++;
        this.goT = 3;
      }
    }

    if (this.goT > 0) this.goT -= dt;
    if (this.chainT > 0) {
      this.chainT -= dt;
      if (this.chainT <= 0) {
        if (this.chain >= 3) {
          const bonus = this.chain * 10;
          this.addScore(bonus);
          this.emit('combo', { hits: this.chain, bonus });
        }
        this.chain = 0;
      }
    }
  }

  /* ------------------------------- render ------------------------------ */

  render() {
    const ctx = this.ctx;
    const t = this.time;
    const st = this.state;
    if (st === 'title' || st === 'select') {
      drawBackground(ctx, LEVELS[0], t * 24, t);
      ctx.fillStyle = 'rgba(16,6,30,0.55)';
      ctx.fillRect(0, 0, W, H);
      return st === 'title' ? this.renderTitle(ctx, t) : this.renderSelect(ctx, t);
    }

    drawBackground(ctx, this.level, this.cam.x, t);
    this.world.draw(ctx, this.cam);
    this.renderHud(ctx, t);

    const banner = (a, b, color = '#ffd84a') => {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, 62, W, 44);
      drawText(ctx, a, W / 2, 70, color, 3, 'center', '#000');
      if (b) drawText(ctx, b, W / 2, 93, '#fff', 1, 'center');
    };
    if (st === 'intro') banner('STAGE ' + (this.levelIndex + 1), this.level.name);
    else if (st === 'paused') banner('PAUSED', 'PRESS ENTER TO RESUME', '#fff');
    else if (st === 'clear') banner('STAGE CLEAR!', 'BONUS ' + this.bonus);
    else if (st === 'over') banner('GAME OVER', 'SCORE ' + this.score + '   HI ' + this.hi, '#ff5a6a');
    else if (st === 'win') banner('YOU WIN!', 'THE FAKES ARE GONE  SCORE ' + this.score, '#8fe0b8');
  }

  renderTitle(ctx, t) {
    drawText(ctx, 'LABUBU', W / 2, 26, '#f39ac0', 6, 'center', '#2a1b2e');
    drawText(ctx, 'BRAWLER', W / 2, 62, '#ffd84a', 4, 'center', '#2a1b2e');
    HEROES.forEach((h, i) => {
      const x = 76 + i * 56;
      drawMonster(ctx, x, 140, i < 2 ? 1 : -1, h, { step: Math.sin(t * 8 + i) > 0 ? 1 : -1, s: 1 });
    });
    if (Math.floor(t * 2) % 2) drawText(ctx, 'PRESS ENTER', W / 2, 152, '#fff', 1, 'center', '#000');
    drawText(ctx, 'MOVE ARROWS  ATTACK Z  JUMP X  SPECIAL C', W / 2, 164, '#cbb8e8', 1, 'center');
    drawText(ctx, 'HI ' + this.hi, W / 2, 6, '#fff', 1, 'center');
  }

  renderSelect(ctx, t) {
    drawText(ctx, 'CHOOSE YOUR MONSTER', W / 2, 14, '#ffd84a', 2, 'center', '#000');
    HEROES.forEach((h, i) => {
      const cx = 46 + i * 76;
      const on = i === this.sel;
      ctx.fillStyle = on ? '#ffd84a' : '#3a2458';
      ctx.fillRect(cx - 32, 38, 64, 96);
      ctx.fillStyle = '#1b1036';
      ctx.fillRect(cx - 30, 40, 60, 92);
      const bob = on && Math.sin(t * 10) > 0 ? -1 : 0;
      drawMonster(ctx, cx, 112 + bob, 1, h, { s: 2, armF: on && Math.floor(t * 3) % 2 ? 4 : 0 });
      drawText(ctx, h.name, cx, 118, on ? '#fff' : '#9b8ab8', 1, 'center');
      drawText(ctx, h.blurb, cx, 125, h.m, 1, 'center');
      // stat bars
      const bar = (y, label, v) => {
        drawText(ctx, label, cx - 30, y, '#9b8ab8');
        ctx.fillStyle = '#3a2458';
        ctx.fillRect(cx - 14, y, 40, 5);
        ctx.fillStyle = h.m;
        ctx.fillRect(cx - 14, y, Math.round(40 * v), 5);
      };
      bar(140, 'SPD', h.speed / 80);
      bar(148, 'POW', h.power / 1.4);
    });
    if (Math.floor(t * 2) % 2) drawText(ctx, '< >  PICK     ENTER  GO', W / 2, 166, '#fff', 1, 'center');
  }

  renderHud(ctx, t) {
    const p = this.player;
    ctx.fillStyle = 'rgba(10,4,20,0.7)';
    ctx.fillRect(0, 0, W, 15);
    drawText(ctx, p.hero.name, 4, 2, p.hero.m);
    ctx.fillStyle = '#3a1a2a';
    ctx.fillRect(4, 9, 62, 4);
    ctx.fillStyle = p.hp > 30 ? '#8fe0b8' : '#ff5a6a';
    ctx.fillRect(4, 9, Math.round((62 * p.hp) / p.maxHp), 4);
    drawText(ctx, 'X' + this.lives, 70, 8, '#fff');
    drawText(ctx, 'STAGE ' + (this.levelIndex + 1), W / 2, 2, '#cbb8e8', 1, 'center');
    drawText(ctx, 'SCORE', W - 4, 2, '#cbb8e8', 1, 'right');
    drawText(ctx, String(this.score).padStart(7, '0'), W - 4, 8, '#ffd84a', 1, 'right');
    if (this.chain >= 2) drawText(ctx, this.chain + ' HITS', 4, 20, '#ffd84a', 2, 'left', '#000');
    if (this.goT > 0 && Math.floor(t * 4) % 2) drawText(ctx, 'GO >', W - 8, 40, '#ffd84a', 3, 'right', '#000');

    const boss = this.enemies().find((e) => e.type === 'boss');
    if (boss) {
      drawText(ctx, 'THE COUNTERFEITER', W / 2, H - 13, '#ff5a6a', 1, 'center', '#000');
      ctx.fillStyle = '#3a1a2a';
      ctx.fillRect(W / 2 - 60, H - 6, 120, 3);
      ctx.fillStyle = '#ff3355';
      ctx.fillRect(W / 2 - 60, H - 6, Math.round(Math.max(0, (120 * boss.hp) / boss.maxHp)), 3);
    }
  }
}

export { HEROES, LEVELS };
