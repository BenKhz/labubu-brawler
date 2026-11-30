import { Loop, Input, Synth, World, Camera, createScreen, drawText, rand, pick, hash } from '@labubu-brawler/engine';
import { LEVELS, ENDING, ENDING_SONG, TAUNTS, QUIPS, W, H, LANE_TOP, LANE_BOTTOM, drawBackground } from './levels.js';
import { HEROES, FAKE_PALETTES, drawMonster } from './sprites.js';
import { Player, Enemy, Crate, Pickup, Particle, Popup } from './actors.js';
import { Mech, JoySpark } from './boss.js';

export const KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  attack: ['KeyJ', 'KeyZ', 'Space'],
  jump: ['KeyK', 'KeyX'],
  special: ['KeyL', 'KeyC'],
  shoot: ['KeyU', 'KeyV'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  start: ['Enter', 'KeyP', 'Escape'],
};

const HI_KEY = 'labubu-brawler:hi';
const LIVES = 3;
const SPEAKER_COLORS = { NARRATOR: '#cbb8e8', FAKE: '#d8d27a', COUNTERFEITER: '#ff5a6a' };

/** Greedy word wrap to `max` characters per line. */
function wrap(text, max) {
  const out = [];
  let line = '';
  for (const w of text.split(' ')) {
    if (line && (line + ' ' + w).length > max) {
      out.push(line);
      line = w;
    } else line = line ? line + ' ' + w : w;
  }
  if (line) out.push(line);
  return out;
}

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
    this.dlg = [];
    this.bubbles = [];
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

  /** Pixel wipe: cover the screen left to right, swap scenes, then reveal. */
  transition(fn) {
    if (this.wipe) return;
    this.wipe = { t: 0, fn };
    this.sfx('wipe');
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
    const i = Math.max(0, Math.min(LEVELS.length - 1, level - 1));
    this.wipe = null;
    this.transition(() => this.showCard(i));
  }

  /** Narrative title card shown between stages (and the multi-page resolution). */
  showCard(i, ending) {
    this.synth.song(ending ? ENDING_SONG : null, 120);
    this.world.clear();
    this.cardNext = i;
    const pages = ending ? ENDING : [LEVELS[i].card];
    this.card = { title: ending ? 'RESOLUTION' : 'STAGE ' + (i + 1), sub: ending ? 'NOT SATAN. JUST MIGHTY.' : LEVELS[i].name, pages, page: -1, ending };
    this.cardPage(0);
    this.emit('story-card', { level: ending ? null : i + 1, title: this.card.sub, text: pages.flat().join(' ') });
  }

  cardPage(n) {
    const c = this.card;
    c.page = n;
    c.lines = c.pages[n].flatMap((p) => [...wrap(p, 62), '']);
    c.chars = c.lines.join('').length;
    this.state === 'card' ? (this.stateT = 0) : this.setState('card');
  }

  loadLevel(i) {
    const L = (this.level = LEVELS[i]);
    this.levelIndex = i;
    this.world.clear();
    this.cam.x = this.cam.min = 0;
    this.cam.max = L.length - W;
    const prev = this.player;
    this.player = this.world.add(new Player(this.hero, 50, 146));
    if (prev && prev.hero === this.hero) this.player.joy = prev.joy;
    for (const x of L.crates) this.world.add(new Crate(x, rand(LANE_TOP + 6, LANE_BOTTOM - 6)));
    this.wave = 0;
    this.locked = false;
    this.queue = [];
    this.goT = 0;
    this.chain = 0;
    this.chainT = 0;
    this.freeze = 0;
    this.dlg = [];
    this.bubbles = [];
    this.saidHalf = false;
    this.maxAttackers = i === 0 ? 2 : 3;
    this.mech = null;
    this.wallX = 0;
    if (L.mech) {
      this.mech = this.world.add(new Mech(260, i));
      this.mech.spawnParts(this);
      this.wallX = 188;
      this.locked = true;
    }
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
    this.wipe = null;
    this.setState('title');
  }

  /* ------------------------------ helpers ------------------------------ */

  sfx(name) {
    const s = this.synth;
    switch (name) {
      case 'swing': return s.noise(0.06, 0.25, 3000);
      case 'hit': s.noise(0.08, 0.6, 900); return s.tone('square', 180, 60, 0.08, 0.3);
      case 'block': return s.tone('square', 1400, 1200, 0.05, 0.2);
      case 'hurt': return s.tone('sawtooth', 300, 80, 0.2, 0.35);
      case 'jump': return s.tone('square', 220, 520, 0.12, 0.2);
      case 'spin': return s.tone('triangle', 200, 900, 0.4, 0.4);
      case 'charge': return s.tone('sine', 300, 1200, 0.25, 0.3);
      case 'wave': [660, 880, 1320].forEach((f, i) => s.tone('triangle', f, f * 1.5, 0.3, 0.25, i * 0.05)); return;
      case 'shot': return s.tone('square', 1200, 1800, 0.06, 0.12);
      case 'slam': s.noise(0.3, 0.8, 300); return s.tone('sawtooth', 120, 40, 0.3, 0.4);
      case 'throw': return s.tone('triangle', 500, 250, 0.12, 0.25);
      case 'crate': return s.noise(0.15, 0.5, 600);
      case 'pickup': s.tone('square', 660, 660, 0.06, 0.25); return s.tone('square', 990, 990, 0.1, 0.25, 0.06);
      case 'ko': return s.tone('square', 400, 50, 0.35, 0.3);
      case 'select': return s.tone('square', 880, 880, 0.05, 0.2);
      case 'wipe': return s.noise(0.5, 0.25, 2500);
      case 'type': return s.tone('square', 600 + Math.random() * 200, 600, 0.02, 0.05);
      case 'clear': [523, 659, 784, 1047].forEach((f, i) => s.tone('square', f, f, 0.12, 0.25, i * 0.1)); return;
      case 'victory': {
        // little fanfare: melody on square, bass on triangle
        let at = 0;
        for (const [n, d] of [[72, 0.12], [76, 0.12], [79, 0.12], [84, 0.28], [79, 0.12], [84, 0.12], [88, 0.5], [86, 0.14], [84, 0.14], [83, 0.14], [84, 0.7]]) {
          const f = 440 * 2 ** ((n - 69) / 12);
          s.tone('square', f, f, d * 0.95, 0.22, at);
          at += d;
        }
        [[48, 0], [55, 0.64], [48, 1.26], [43, 1.9], [48, 2.32]].forEach(([n, w]) => {
          const f = 440 * 2 ** ((n - 69) / 12);
          s.tone('triangle', f, f, 0.5, 0.3, w);
        });
        return;
      }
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

  /** Fire a Joy Spark at the best target in front of `p` (boss parts first). */
  fireSpark(p) {
    let best = null;
    let bestD = 1e9;
    for (const t of this.targets()) {
      const dx = (t.x - p.x) * p.dir;
      if (dx < -8 || (t.state && /dying|down/.test(t.state))) continue;
      const d = Math.hypot(dx, (t.y - p.y) * 2, t.z - p.z) - (t.mech ? 60 : 0) + (t.name === 'core' && t.mech.phase < 2 ? 200 : 0);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    this.world.add(new JoySpark(p, best));
    this.sfx('shot');
  }

  sparks(x, y, z, color = '#ffd84a') {
    for (let i = 0; i < 6; i++) this.world.add(new Particle(x, y + 0.5, z, rand(-70, 70), rand(20, 110), i % 2 ? color : '#fff', 1, 0.3));
  }

  addScore(n) {
    if (!n) return;
    this.score += n;
    this.emit('score-change', { score: this.score, delta: n });
  }

  onHit(t, knock, dmg = 8) {
    this.sfx(dmg ? 'hit' : 'block');
    this.sparks(t.x, t.y, t.z + 14 * (t.s || 0.6), dmg ? '#ffd84a' : '#9aa');
    this.freeze = knock ? 0.07 : 0.035;
    // specials don't refill the meter that pays for them
    if (!/cyclone|zip|cast|pound/.test(this.player.state)) this.player.joy = Math.min(100, this.player.joy + dmg * 0.9);
    if (t instanceof Enemy && dmg) {
      this.chain++;
      this.chainT = 1.1;
    }
  }

  /** Queue dialogue lines from the current stage's script. */
  say(key) {
    const lines = this.level && this.level.script && this.level.script[key];
    if (lines) for (const [who, text] of lines) this.dlg.push({ who: who === 'HERO' ? this.hero.name : who, text, t: 0 });
  }

  /** Speech bubble over an entity's head. */
  bubble(who, text) {
    this.bubbles = this.bubbles.filter((b) => b.who !== who);
    this.bubbles.push({ who, text, t: 0 });
  }

  enemyDefeated(e) {
    this.sfx('ko');
    this.cam.shake(e.type === 'boss' ? 6 : 2, e.type === 'boss' ? 0.6 : 0.15);
    this.addScore(e.pts);
    this.world.add(new Popup(e.x, e.y, '+' + e.pts));
    if (Math.random() < 0.25) this.bubble(this.player, pick(QUIPS));
    // fakes sometimes drop a little joy
    if (Math.random() < 0.15) this.world.add(new Pickup(e.x, e.y, 'joy'));
    this.emit('enemy-defeated', { type: e.type, points: e.pts, score: this.score, remaining: this.enemies().length - 1 + this.queue.length });
  }

  collect(kind) {
    this.sfx('pickup');
    const p = this.player;
    this.emit('item-pickup', { item: kind });
    if (kind === 'candy') {
      const amount = Math.min(35, p.maxHp - p.hp);
      p.hp += amount;
      this.world.add(new Popup(p.x, p.y, 'YUM', '#ff8fb0'));
      this.emit('player-heal', { amount, health: p.hp, maxHealth: p.maxHp });
    } else if (kind === 'joy') {
      p.joy = Math.min(100, p.joy + 50);
      this.world.add(new Popup(p.x, p.y, 'JOY!', '#ffe66b'));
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
    p.joy = 100;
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
    this.sfx(this.mech ? 'victory' : 'clear');
    this.setState('clear');
    this.say('clear');
    this.emit('level-complete', { level: this.levelIndex + 1, name: this.level.name, bonus, score: this.score });
  }

  mechDefeated() {
    this.addScore(10000);
    this.levelComplete();
  }

  /* ------------------------------- update ------------------------------ */

  update(dt) {
    const inp = this.input;
    this.time += dt;
    this.stateT = (this.stateT || 0) + dt;

    if (this.wipe) {
      const w = this.wipe;
      w.t += dt;
      if (w.t >= 0.45 && w.fn) {
        const fn = w.fn;
        w.fn = null;
        fn();
      }
      if (w.t >= 0.95) this.wipe = null;
      inp.endFrame();
      return;
    }

    const go = inp.pressed('start') || inp.pressed('attack');
    this.updateTalk(dt);

    switch (this.state) {
      case 'title':
        if (go) {
          this.synth.unlock();
          this.sfx('select');
          this.transition(() => this.setState('select'));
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
      case 'card': {
        const shown = this.stateT * 40;
        if (Math.floor(shown) !== Math.floor(shown - dt * 40) && shown < this.card.chars) this.sfx('type');
        if (go && this.stateT > 0.4) {
          if (shown < this.card.chars) this.stateT = this.card.chars / 40;
          else if (this.card.page < this.card.pages.length - 1) this.transition(() => this.cardPage(this.card.page + 1));
          else if (this.card.ending) this.transition(() => this.finish());
          else this.transition(() => this.loadLevel(this.cardNext));
        }
        break;
      }
      case 'intro':
        this.cam.update(dt);
        if (this.mech) this.mech.update(dt, this);
        if (this.stateT > 1.4) {
          this.setState('play');
          this.say('start');
        }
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
        if (this.stateT > 2.6 && !this.dlg.length) {
          if (this.levelIndex + 1 < LEVELS.length) this.transition(() => this.showCard(this.levelIndex + 1));
          else this.transition(() => this.showCard(0, true));
        }
        break;
      case 'over':
      case 'win':
        if (go && this.stateT > 1.5) this.transition(() => this.toTitle());
        break;
    }
    inp.endFrame();
  }

  finish() {
    this.synth.song(ENDING_SONG, 120);
    this.saveHi();
    this.setState('win');
    this.emit('game-win', { score: this.score, highScore: this.hi });
  }

  updateTalk(dt) {
    const d = this.dlg[0];
    if (d) {
      if (d.t === 0) this.emit('dialogue', { speaker: d.who, text: d.text });
      d.t += dt;
      if (d.t > 1.4 + d.text.length * 0.05) this.dlg.shift();
    }
    for (const b of this.bubbles) b.t += dt;
    this.bubbles = this.bubbles.filter((b) => b.t < 1.6 && !b.who.dead);
  }

  updatePlay(dt) {
    this.cam.update(dt);
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    this.world.update(dt, this);
    if (this.state !== 'play') return; // died / game over / boss down during update

    const L = this.level;
    const cam = this.cam;
    if (L.mech) {
      // fixed arena; the mech runs its own show
    } else if (!this.locked) {
      cam.follow(this.player.x, dt);
      cam.min = cam.x; // arcade rule: never scroll back
      const w = L.waves[this.wave];
      if (w && cam.x >= w.at - 1) {
        cam.x = cam.min = w.at;
        this.locked = true;
        this.queue = w.spawn.slice();
        this.spawnT = 0.3;
        this.side = 1;
        this.say('wave' + (this.wave + 1));
        this.emit('wave-start', { level: this.levelIndex + 1, wave: this.wave + 1, enemies: w.spawn.length, boss: !!w.boss });
      }
      if (!w && this.player.x > L.length - 24) return this.levelComplete();
    } else {
      this.spawnT -= dt;
      const alive = this.enemies();
      if (this.queue.length && this.spawnT <= 0 && alive.length < (this.levelIndex > 1 ? 5 : 4)) {
        const type = this.queue.shift();
        const side = type === 'boss' ? 1 : (this.side = -this.side);
        const e = this.world.add(new Enemy(type, side > 0 ? cam.x + W + 24 : cam.x - 24, rand(LANE_TOP + 4, LANE_BOTTOM - 4), this.levelIndex));
        if (type === 'boss') this.say('boss');
        else if (Math.random() < 0.3) this.bubble(e, pick(TAUNTS));
        this.spawnT = 0.7;
      }
      if (!this.queue.length && !alive.length) {
        this.locked = false;
        this.emit('wave-clear', { level: this.levelIndex + 1, wave: this.wave + 1 });
        this.wave++;
        this.goT = 3;
      }
      const boss = alive.find((e) => e.type === 'boss');
      if (boss && boss.enraged && !this.saidHalf) {
        this.saidHalf = true;
        this.say('bossHalf');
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
      st === 'title' ? this.renderTitle(ctx, t) : this.renderSelect(ctx, t);
    } else if (st === 'card') this.renderCard(ctx);
    else if (st === 'win') this.renderWin(ctx, t);
    else {
      drawBackground(ctx, this.level, this.cam.x, t);
      this.world.draw(ctx, this.cam);
      this.renderBubbles(ctx);
      this.renderHud(ctx, t);
      this.renderTalk(ctx);

      const banner = (a, b, color = '#ffd84a') => {
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(0, 62, W, 44);
        drawText(ctx, a, W / 2, 70, color, 3, 'center', '#000');
        if (b) drawText(ctx, b, W / 2, 93, '#fff', 1, 'center');
      };
      if (st === 'intro') banner('STAGE ' + (this.levelIndex + 1), this.level.name);
      else if (st === 'paused') banner('PAUSED', 'PRESS ENTER TO RESUME', '#fff');
      else if (st === 'clear') banner(this.mech ? 'VICTORY!' : 'STAGE CLEAR!', 'BONUS ' + this.bonus);
      else if (st === 'over') banner('GAME OVER', 'SCORE ' + this.score + '   HI ' + this.hi, '#ff5a6a');
    }
    if (this.wipe) this.renderWipe(ctx);
  }

  renderWipe(ctx) {
    const t = this.wipe.t;
    const S = 10;
    const covering = t < 0.45;
    const p = covering ? t / 0.4 : (t - 0.5) / 0.4;
    for (let i = 0; i < W / S; i++) {
      for (let j = 0; j < H / S; j++) {
        const th = (i / (W / S)) * 0.85 + hash(i * 7 + j * 13, 3) * 0.15;
        const on = covering ? p > th : p < th;
        if (!on) continue;
        const edge = Math.abs(p - th) < 0.04;
        ctx.fillStyle = edge ? (j % 2 ? '#f39ac0' : '#ffd84a') : '#12061f';
        ctx.fillRect(i * S, j * S, S, S);
      }
    }
  }

  renderCard(ctx) {
    const c = this.card;
    ctx.fillStyle = '#0c0418';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#2a1442';
    ctx.fillRect(10, 10, W - 20, 1);
    ctx.fillRect(10, H - 11, W - 20, 1);
    drawText(ctx, c.title, W / 2, 18, '#f39ac0', 2, 'center', '#000');
    drawText(ctx, c.sub, W / 2, 34, '#ffd84a', 1, 'center');
    let left = Math.floor(this.stateT * 40);
    c.lines.forEach((line, i) => {
      if (left <= 0) return;
      drawText(ctx, line.slice(0, left), 36, 52 + i * 8, '#eadcff');
      left -= line.length;
    });
    if (left > 0 && Math.floor(this.time * 2) % 2) drawText(ctx, 'PRESS Z', W - 18, H - 22, '#cbb8e8', 1, 'right');
    const t = this.time;
    if (c.ending && c.page === 0) {
      // the hero standing over the dazed Counterfeiter, hat in the dust
      ctx.fillStyle = '#2a1442';
      ctx.fillRect(110, 158, 100, 3);
      drawMonster(ctx, 140, 158, 1, this.hero, { armF: Math.floor(t * 2) % 2 ? 7 : 0 });
      drawMonster(ctx, 176, 158, -1, FAKE_PALETTES.boss, { hurt: 1, fake: 1, lie: 1, s: 1.2 });
      ctx.fillStyle = '#2a1b2e';
      ctx.fillRect(196, 152, 9, 6);
      ctx.fillRect(194, 157, 13, 2);
      if (Math.floor(t * 3) % 2) drawText(ctx, '?', 168, 136, '#ffd84a');
    } else if (c.ending) {
      // everyone back at the night market under the lanterns
      ctx.fillStyle = '#120a20';
      ctx.fillRect(40, 132, 240, 1);
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = Math.sin(t * 3 + i) > 0 ? '#ffb347' : '#ff8a3d';
        ctx.fillRect(48 + i * 30, 133, 6, 7);
      }
      HEROES.forEach((h, i) => drawMonster(ctx, 100 + i * 40, 166 - (Math.sin(t * 8 + i) > 0.4 ? 4 : 0), i < 2 ? 1 : -1, h, { armF: Math.floor(t * 4 + i) % 2 ? 6 : 0 }));
    } else if (this.hero) drawMonster(ctx, 22, H - 18, 1, this.hero, { step: Math.sin(t * 6) > 0 ? 1 : -1 });
  }

  renderWin(ctx, t) {
    drawBackground(ctx, LEVELS[2], t * 10, t);
    ctx.fillStyle = 'rgba(16,6,30,0.5)';
    ctx.fillRect(0, 0, W, H);
    drawText(ctx, 'NOT SATAN.', W / 2, 24, '#f39ac0', 4, 'center', '#000');
    drawText(ctx, 'JUST MIGHTY.', W / 2, 50, '#ffd84a', 4, 'center', '#000');
    HEROES.forEach((h, i) => drawMonster(ctx, 70 + i * 60, 136 + (Math.sin(t * 8 + i) > 0.5 ? -4 : 0), 1, h, { armF: h === this.hero ? 7 : 0 }));
    drawText(ctx, 'SCORE ' + this.score + '   HI ' + this.hi, W / 2, 148, '#fff', 1, 'center', '#000');
    if (Math.floor(t * 2) % 2) drawText(ctx, 'PRESS ENTER', W / 2, 160, '#cbb8e8', 1, 'center');
  }

  renderTitle(ctx, t) {
    drawText(ctx, 'LABUBU', W / 2, 20, '#f39ac0', 6, 'center', '#2a1b2e');
    drawText(ctx, 'BRAWLER', W / 2, 54, '#ffd84a', 4, 'center', '#2a1b2e');
    drawText(ctx, 'NOT SATAN. JUST MIGHTY.', W / 2, 78, '#fff', 1, 'center', '#2a1b2e');
    HEROES.forEach((h, i) => {
      drawMonster(ctx, 76 + i * 56, 134, i < 2 ? 1 : -1, h, { step: Math.sin(t * 8 + i) > 0 ? 1 : -1 });
    });
    if (Math.floor(t * 2) % 2) drawText(ctx, 'PRESS ENTER', W / 2, 144, '#fff', 1, 'center', '#000');
    drawText(ctx, 'ARROWS MOVE  Z ATTACK  X JUMP  C SPECIAL  V SHOOT', W / 2, 158, '#cbb8e8', 1, 'center');
    drawText(ctx, 'HOLD SHIFT TO RUN, RUN + Z TO RUSH', W / 2, 166, '#9b8ab8', 1, 'center');
    drawText(ctx, 'HI ' + this.hi, W / 2, 6, '#fff', 1, 'center');
  }

  renderSelect(ctx, t) {
    drawText(ctx, 'CHOOSE YOUR MONSTER', W / 2, 12, '#ffd84a', 2, 'center', '#000');
    HEROES.forEach((h, i) => {
      const cx = 46 + i * 76;
      const on = i === this.sel;
      ctx.fillStyle = on ? '#ffd84a' : '#3a2458';
      ctx.fillRect(cx - 34, 28, 68, 132);
      ctx.fillStyle = '#1b1036';
      ctx.fillRect(cx - 32, 30, 64, 128);
      const bob = on && Math.sin(t * 10) > 0 ? -1 : 0;
      drawMonster(ctx, cx, 96 + bob, 1, h, { s: 1.7, armF: on && Math.floor(t * 3) % 2 ? 4 : 0 });
      drawText(ctx, h.name, cx, 101, on ? '#fff' : '#9b8ab8', 1, 'center');
      drawText(ctx, h.blurb, cx, 108, h.m, 1, 'center');
      const bar = (y, label, v) => {
        drawText(ctx, label, cx - 29, y, '#9b8ab8');
        ctx.fillStyle = '#3a2458';
        ctx.fillRect(cx - 14, y, 42, 5);
        ctx.fillStyle = h.m;
        ctx.fillRect(cx - 14, y, Math.round(42 * v), 5);
      };
      bar(118, 'HP', h.stats[0]);
      bar(126, 'SPD', h.stats[1]);
      bar(134, 'POW', h.stats[2]);
      drawText(ctx, 'SPECIAL', cx, 143, '#9b8ab8', 1, 'center');
      drawText(ctx, h.specialName, cx, 150, '#ffe66b', 1, 'center');
    });
    if (Math.floor(t * 2) % 2) drawText(ctx, '< >  PICK     ENTER  GO', W / 2, 168, '#fff', 1, 'center');
  }

  renderBubbles(ctx) {
    for (const b of this.bubbles) {
      const e = b.who;
      const x = this.cam.sx(e.x);
      const y = Math.round(e.y - e.z - 40 * (e.s || 1)) + this.cam.oy;
      const w = b.text.length * 4 + 5;
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - w / 2, y - 9, w, 9);
      ctx.fillRect(x - 1, y, 3, 2);
      drawText(ctx, b.text, x, y - 7, e === this.player ? '#c4648f' : '#a0283c', 1, 'center');
    }
  }

  renderTalk(ctx) {
    const d = this.dlg[0];
    if (!d) return;
    const color = SPEAKER_COLORS[d.who] || this.hero.m;
    const lines = wrap(d.text, 70);
    const h = 12 + lines.length * 7;
    const y = H - h - 3;
    ctx.fillStyle = 'rgba(8,3,16,0.88)';
    ctx.fillRect(4, y, W - 8, h);
    ctx.fillStyle = color;
    ctx.fillRect(4, y, W - 8, 1);
    ctx.fillRect(4, y, 2, h);
    drawText(ctx, d.who, 10, y + 3, color);
    let left = Math.floor(d.t * 45);
    lines.forEach((l, i) => {
      if (left > 0) drawText(ctx, l.slice(0, left), 10, y + 10 + i * 7, '#fff');
      left -= l.length + 1;
    });
  }

  renderHud(ctx, t) {
    const p = this.player;
    ctx.fillStyle = 'rgba(10,4,20,0.7)';
    ctx.fillRect(0, 0, W, 16);
    drawText(ctx, p.hero.name, 4, 2, p.hero.m);
    ctx.fillStyle = '#3a1a2a';
    ctx.fillRect(4, 8, 62, 4);
    ctx.fillStyle = p.hp > p.maxHp * 0.3 ? '#8fe0b8' : '#ff5a6a';
    ctx.fillRect(4, 8, Math.round((62 * p.hp) / p.maxHp), 4);
    // joy meter: glows when a special is ready
    ctx.fillStyle = '#2a2410';
    ctx.fillRect(4, 13, 62, 2);
    ctx.fillStyle = p.joy >= 40 && Math.floor(t * 6) % 2 ? '#fff6b0' : '#ffe66b';
    ctx.fillRect(4, 13, Math.round(0.62 * p.joy), 2);
    drawText(ctx, 'X' + this.lives, 70, 8, '#fff');
    drawText(ctx, 'JOY', 70, 2, '#ffe66b');
    drawText(ctx, 'STAGE ' + (this.levelIndex + 1), W / 2, 2, '#cbb8e8', 1, 'center');
    drawText(ctx, 'SCORE', W - 4, 2, '#cbb8e8', 1, 'right');
    drawText(ctx, String(this.score).padStart(7, '0'), W - 4, 8, '#ffd84a', 1, 'right');
    if (this.chain >= 2) drawText(ctx, this.chain + ' HITS', 4, 21, '#ffd84a', 2, 'left', '#000');
    if (this.goT > 0 && Math.floor(t * 4) % 2) drawText(ctx, 'GO >', W - 8, 40, '#ffd84a', 3, 'right', '#000');

    const bar = (name, frac, y = 19) => {
      drawText(ctx, name, W / 2, y, '#ff5a6a', 1, 'center', '#000');
      ctx.fillStyle = '#3a1a2a';
      ctx.fillRect(W / 2 - 60, y + 7, 120, 3);
      ctx.fillStyle = '#ff3355';
      ctx.fillRect(W / 2 - 60, y + 7, Math.round(Math.max(0, 120 * frac)), 3);
    };
    const boss = this.enemies().find((e) => e.type === 'boss');
    if (boss) bar('THE COUNTERFEITER', boss.hp / boss.maxHp);
    const m = this.mech;
    if (m && m.state !== 'dying') {
      if (m.phase < 2) {
        drawText(ctx, 'THE RUMOR ENGINE', W / 2, 19, '#ff5a6a', 1, 'center', '#000');
        m.parts.slice(0, 4).forEach((part, i) => {
          const x = W / 2 - 38 + i * 20;
          ctx.fillStyle = part.dead ? '#3a1a2a' : '#ff3355';
          ctx.fillRect(x, 26, 16, 4);
          ctx.fillStyle = '#ffd84a';
          if (!part.dead) ctx.fillRect(x, 26, Math.round((16 * part.hp) / part.maxHp), 1);
        });
      } else bar('CORE EXPOSED!', m.core.hp / m.core.maxHp);
    }
  }
}

export { HEROES, LEVELS };
