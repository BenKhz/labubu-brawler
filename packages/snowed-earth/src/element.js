import { Game, W, H, VERSION } from './game.js';
import { WEAPONS } from './weapons.js';
// The networking code (and Trystero) loads on demand, so offline play stays small.
const loadNet = () => import('./net.js').then((m) => m.Net);
const normalizeCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

/** Every CustomEvent the element dispatches. All bubble and cross shadow roots. */
export const EVENTS = Object.freeze([
  'snowed-ready',
  'state-change',
  'match-start',
  'round-start',
  'turn-start',
  'aim-change',
  'weapon-change',
  'fire',
  'impact',
  'terrain-change',
  'player-hit',
  'player-fall',
  'player-eliminated',
  'turn-end',
  'round-end',
  'match-end',
  'pause',
  'resume',
  'fullscreen-change',
  'net-status',
  'net-error',
  'peer-join',
  'peer-leave',
  'lobby-change',
]);

const CSS = `
:host{display:block;position:relative;width:100%;max-width:960px;aspect-ratio:16/9;background:#000;outline:none;
  user-select:none;-webkit-user-select:none;touch-action:none;-webkit-tap-highlight-color:transparent;container-type:size}
:host(:focus-visible){box-shadow:0 0 0 3px #8fd0ff}
canvas{display:block;width:100%;height:100%;image-rendering:pixelated;image-rendering:crisp-edges;cursor:crosshair}
:host([fullscreen]){position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;max-width:none;aspect-ratio:auto;z-index:2147483647;
  display:flex;align-items:center;justify-content:center;border-radius:0!important}
:host([fullscreen]) canvas{width:min(100vw,calc(100dvh * 16 / 9));height:auto;aspect-ratio:16/9}
button{font:700 12px/1 ui-monospace,monospace;color:#fff;background:rgba(16,24,48,.55);border:2px solid rgba(255,255,255,.55);padding:0;touch-action:none;cursor:pointer}
.top{position:absolute;right:max(10px,env(safe-area-inset-right));bottom:10px;display:flex;gap:8px;z-index:2}
.top button{height:30px;min-width:34px;padding:0 10px;border-radius:999px;opacity:.75}
.top button:hover{opacity:1}
.st{display:none}
.pad{position:absolute;inset:0;display:none;pointer-events:none}
:host([touch-controls="on"]) .pad,:host([touch-controls="on"]) .st{display:block}
@media (pointer:coarse){:host(:not([touch-controls="off"])) .pad,:host(:not([touch-controls="off"])) .st{display:block}
  .top{top:16%;bottom:auto}}
:host([touch-controls="on"]) .top{top:16%;bottom:auto}
.l,.r{position:absolute;bottom:max(10px,env(safe-area-inset-bottom));display:grid;gap:6px;pointer-events:none}
.l{left:max(10px,env(safe-area-inset-left));grid-template-columns:repeat(3,var(--b))}
.r{right:max(10px,env(safe-area-inset-right));grid-template-columns:var(--b) calc(var(--b) * 1.5);align-items:end}
.pad button{width:var(--b);height:var(--b);border-radius:12px;pointer-events:auto;font-size:calc(var(--b) * .32)}
.pad [data-a=fire]{width:calc(var(--b) * 1.5);height:calc(var(--b) * 1.5);border-radius:50%;background:rgba(143,208,255,.55);grid-row:span 2}
.pad .sm{font-size:calc(var(--b) * .22)}
.net{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(10,14,30,.6);z-index:3}
.net[hidden]{display:none}
.net .box{background:#18233d;border:3px solid #8fd0ff;border-radius:10px;padding:14px 16px;display:grid;gap:9px;width:min(78%,300px);
  font:700 12px/1.3 ui-monospace,monospace;color:#dfeaff;text-align:center;box-shadow:0 6px 0 rgba(0,0,0,.35)}
.net h3{margin:0;font-size:15px;letter-spacing:2px;color:#fff}
.net button{height:34px;border-radius:8px;font-size:12px;letter-spacing:1px}
.net .host{background:#2f6fb8}
.net .row{display:flex;gap:6px}
.net input{flex:1;min-width:0;height:34px;border-radius:8px;border:2px solid rgba(255,255,255,.55);background:#0d1426;color:#fff;
  font:700 16px ui-monospace,monospace;text-align:center;letter-spacing:4px;text-transform:uppercase}
.net .msg{min-height:1.3em;color:#ffd84a;margin:0}
.net .back{background:transparent;border-color:rgba(255,255,255,.3)}
button.on{background:rgba(143,208,255,.9)!important;transform:scale(.94)}
.pad{--b:clamp(28px,13cqh,58px)}
:host([fullscreen]) .pad{--b:clamp(44px,11vmin,64px)}
`;

const PAD = `
<div class="pad" part="touch-controls">
  <div class="l">
    <span></span><button data-a="up" aria-label="More power">▲</button><span></span>
    <button data-a="left" aria-label="Aim left">◀</button><button data-a="down" aria-label="Less power">▼</button><button data-a="right" aria-label="Aim right">▶</button>
  </div>
  <div class="r">
    <button data-a="next" class="sm" aria-label="Next weapon">WPN</button>
    <button data-a="fire" aria-label="Throw">THROW</button>
    <button data-a="walk" class="sm" aria-label="Walk toward aim">WALK</button>
    <button data-a="jump" class="sm" aria-label="Jump">JUMP</button>
  </div>
</div>
<div class="net" hidden part="online-panel">
  <div class="box">
    <h3>PLAY ONLINE</h3>
    <button class="host" data-net="host">HOST A GAME</button>
    <div class="row"><input maxlength="8" placeholder="CODE" autocomplete="off" spellcheck="false" aria-label="Room code"><button data-net="join" style="width:70px">JOIN</button></div>
    <p class="msg"></p>
    <button class="back" data-net="close">BACK</button>
  </div>
</div>
<div class="top">
  <button class="st" data-a="pause" title="Pause">II</button>
  <button class="fs" title="Fullscreen" aria-label="Toggle fullscreen">⛶</button>
</div>`;

/**
 * <snowed-earth> custom element: turn-based snowball artillery.
 *
 * Attributes: autostart, players ("human,cpu,cpu"), rounds, cpu-level
 * ("easy" | "normal" | "hard"), seed, room (join an online room on load),
 * muted, touch-controls ("on" | "off"), global-keys, fullscreen.
 */
export class SnowedEarth extends HTMLElement {
  /** Package version, e.g. "0.3.0". */
  static version = VERSION;

  static get observedAttributes() {
    return ['muted', 'global-keys'];
  }

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${CSS}</style><canvas part="canvas" aria-label="SnowedEarth game"></canvas>${PAD}`;
    this._canvas = root.querySelector('canvas');
    this._pad = root.querySelector('.pad');
    this._top = root.querySelector('.top');
    this._netPanel = root.querySelector('.net');
  }

  connectedCallback() {
    if (this.game) return;
    if (!this.hasAttribute('tabindex')) this.tabIndex = 0;
    this.setAttribute('role', 'application');
    this.game = new Game(this._canvas, (type, detail) =>
      this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }))
    );
    this.game.synth.setMuted(this.muted);
    this._applyAttrs();
    this._bindKeys();
    this._onPointer = () => {
      this.focus({ preventScroll: true });
      this.game.synth.unlock();
    };
    this._onBlur = () =>
      setTimeout(() => {
        const inside = document.activeElement === this || this.shadowRoot.activeElement;
        if (this.game && !inside && !this.hasAttribute('global-keys')) this.game.pause();
      });
    this.addEventListener('pointerdown', this._onPointer);
    this.addEventListener('blur', this._onBlur);
    this._onFsChange = () => {
      if (!(document.fullscreenElement || document.webkitFullscreenElement) && this._native) {
        this._native = false;
        this.toggleFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', this._onFsChange);
    document.addEventListener('webkitfullscreenchange', this._onFsChange);
    this._bindPad();
    this._bindAim();
    this._bindNet();
    this.game.run();
    setTimeout(() => {
      if (!this.game) return;
      this.dispatchEvent(new CustomEvent('snowed-ready', { detail: { events: EVENTS, weapons: WEAPONS.map((w) => w.id), version: VERSION }, bubbles: true, composed: true }));
      if (this.getAttribute('room')) this.join(this.getAttribute('room')).catch(() => {});
      else if (this.hasAttribute('autostart')) this.start();
    });
  }

  _bindNet() {
    const panel = this._netPanel;
    const input = panel.querySelector('input');
    const msg = panel.querySelector('.msg');
    this.game.onOnline = () => {
      msg.textContent = '';
      panel.hidden = false;
      input.focus();
    };
    const close = () => {
      panel.hidden = true;
      this.focus({ preventScroll: true });
    };
    const busy = async (text, fn) => {
      msg.textContent = text;
      for (const b of panel.querySelectorAll('button')) b.disabled = true;
      try {
        await fn();
        close();
      } catch (e) {
        msg.textContent = (e && e.message) || 'Could not connect';
      } finally {
        for (const b of panel.querySelectorAll('button')) b.disabled = false;
      }
    };
    panel.addEventListener('pointerdown', (e) => e.stopPropagation());
    panel.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && document.activeElement && this.shadowRoot.activeElement === input) panel.querySelector('[data-net=join]').click();
      if (e.key === 'Escape') close();
    });
    panel.querySelector('[data-net=host]').onclick = () => busy('CREATING ROOM...', () => this.host());
    panel.querySelector('[data-net=join]').onclick = () => {
      if (!normalizeCode(input.value)) return (msg.textContent = 'ENTER A ROOM CODE');
      busy('JOINING ' + normalizeCode(input.value) + '...', () => this.join(input.value));
    };
    panel.querySelector('[data-net=close]').onclick = close;
  }

  disconnectedCallback() {
    this.game?.net?.leave();
    this.removeEventListener('pointerdown', this._onPointer);
    this.removeEventListener('blur', this._onBlur);
    document.removeEventListener('fullscreenchange', this._onFsChange);
    document.removeEventListener('webkitfullscreenchange', this._onFsChange);
    this.game?.destroy();
    this.game = null;
  }

  attributeChangedCallback(name) {
    if (!this.game) return;
    if (name === 'muted') this.game.synth.setMuted(this.muted);
    if (name === 'global-keys') this._bindKeys();
  }

  /** Seed the title-screen menu from attributes. */
  _applyAttrs() {
    const players = this._players();
    if (players) for (let i = 0; i < 4; i++) this.game.setup[i] = players[i] || 'off';
    if (this.hasAttribute('rounds')) this.game.rounds = Math.max(1, +this.getAttribute('rounds') || 3);
    if (this.hasAttribute('cpu-level')) this.game.cpuLevel = this.getAttribute('cpu-level');
  }

  _players() {
    const a = this.getAttribute('players');
    return a ? a.split(',').map((s) => s.trim().toLowerCase()) : null;
  }

  _bindKeys() {
    this.game.input.attach(this.hasAttribute('global-keys') ? window : this);
  }

  _bindPad() {
    const input = this.game.input;
    for (const b of this.shadowRoot.querySelectorAll('[data-a]')) {
      const a = b.dataset.a;
      const down = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.game.synth.unlock();
        b.classList.add('on');
        if (a === 'pause') return this.game.state === 'paused' ? this.resume() : this.pause();
        if (a === 'walk') {
          // walk toward where you're aiming; after the throw, retreat away from it
          const p = this.game.current;
          const away = this.game.phase === 'resolve';
          this._walk = p && (p.angle > 90) !== away ? 'walkL' : 'walkR';
          return input.press(this._walk);
        }
        input.press(a);
      };
      const up = () => {
        b.classList.remove('on');
        if (a === 'walk') this._walk && input.release(this._walk);
        else input.release(a);
      };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', up);
    }
    this._top.querySelector('.fs').addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleFullscreen();
    });
  }

  /**
   * Mouse / touch aiming: press and drag on the field to set angle (direction
   * from your critter) and power (distance). Tapping the title or results
   * screen acts like the fire button.
   */
  _bindAim() {
    const c = this._canvas;
    let drag = false;
    const aimAt = (e) => {
      const g = this.game;
      const p = g.current;
      if (!p || p.control !== 'local' || g.state !== 'play' || g.phase !== 'aim') return;
      const r = c.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H;
      const dx = x - p.x, dy = p.y - 5 - y;
      if (Math.hypot(dx, dy) < 4) return;
      g.setAim((Math.atan2(Math.max(0, dy), dx) * 180) / Math.PI, Math.hypot(dx, dy) * 0.9);
    };
    c.addEventListener('pointerdown', (e) => {
      const g = this.game;
      if (g.state === 'title' || g.state === 'lobby' || g.state === 'round-over' || g.state === 'match-over' || g.state === 'paused') {
        // touch: tap to continue (a mouse click just focuses the game)
        if (e.pointerType === 'mouse') return;
        g.input.press('fire');
        setTimeout(() => g.input.release('fire'), 50);
        return;
      }
      drag = true;
      try {
        c.setPointerCapture(e.pointerId);
      } catch {}
      aimAt(e);
    });
    c.addEventListener('pointermove', (e) => drag && aimAt(e));
    const end = () => (drag = false);
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
  }

  async toggleFullscreen(force) {
    const on = force ?? !this.hasAttribute('fullscreen');
    if (on === this.hasAttribute('fullscreen')) return;
    this.toggleAttribute('fullscreen', on);
    document.documentElement.style.overflow = on ? 'hidden' : '';
    try {
      if (on) {
        const req = this.requestFullscreen || this.webkitRequestFullscreen;
        if (req && !(document.fullscreenElement || document.webkitFullscreenElement)) {
          await req.call(this, { navigationUI: 'hide' });
          this._native = true;
        }
        await screen.orientation?.lock?.('landscape').catch(() => {});
      } else {
        if (this._native) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
        this._native = false;
        screen.orientation?.unlock?.();
      }
    } catch {
      // native fullscreen refused: the CSS overlay still applies
    }
    this.focus({ preventScroll: true });
    this.dispatchEvent(new CustomEvent('fullscreen-change', { detail: { fullscreen: on }, bubbles: true, composed: true }));
  }

  get fullscreen() {
    return this.hasAttribute('fullscreen');
  }

  /* ----------------------------- public API ---------------------------- */

  /** Start a match, skipping the title. Options default to the attributes / title menu. */
  start(opts = {}) {
    if (this.game.net) return;
    const seedAttr = this.getAttribute('seed');
    this.game.newMatch({
      players: opts.players ?? this._players() ?? undefined,
      rounds: opts.rounds ?? (+this.getAttribute('rounds') || undefined),
      seed: opts.seed ?? (seedAttr != null && seedAttr !== '' ? +seedAttr : undefined),
      cpuLevel: opts.cpuLevel ?? this.getAttribute('cpu-level') ?? undefined,
    });
    this.focus({ preventScroll: true });
  }

  pause() {
    this.game.pause();
  }

  resume() {
    this.game.resume();
  }

  /** Back to the title screen. */
  reset() {
    this.game.toTitle();
  }

  /** Set the current player's aim (human turns only). Angle 0-180 (90 = straight up), power 5-100. */
  aim({ angle, power } = {}) {
    this.game.setAim(angle, power);
  }

  /** Throw for the current player. Returns false if it isn't anyone's aiming phase. */
  fire() {
    return this.game.current?.control === 'local' ? this.game.fire() : false;
  }

  /** Pick a weapon by id ('snowball', 'slush', 'flurry', 'cone', 'icicle', 'drift'). */
  selectWeapon(id) {
    if (this.game.current?.control === 'local') this.game.selectWeapon(id);
  }

  /* ----------------------------- online ------------------------------- */

  /** Host an online room. Resolves to the room code to share. */
  async host(code) {
    this.game.synth.unlock();
    await this.game.net?.leave();
    const Net = await loadNet();
    const net = new Net(this.game, (type, detail) => this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true })), this.netOptions);
    return net.host(code);
  }

  /** Join a friend's room by code. */
  async join(code) {
    this.game.synth.unlock();
    await this.game.net?.leave();
    const Net = await loadNet();
    const net = new Net(this.game, (type, detail) => this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true })), this.netOptions);
    return net.join(code);
  }

  /**
   * Optional networking overrides, set before host()/join():
   * `{ config: { turnConfig: [...] } }` adds TURN servers for strict networks,
   * `{ joinRoom }` swaps the Trystero strategy (MQTT, Supabase, your own relay...).
   */
  netOptions = undefined;

  /** Leave the online room (back to the title screen). */
  leaveRoom() {
    return this.game.net?.leave();
  }

  /** Current room code, or null when offline. */
  get roomCode() {
    return this.game?.net?.lobby?.code ?? null;
  }

  get online() {
    return !!this.game?.net;
  }

  get isHost() {
    return !!this.game?.net?.isHost;
  }

  /** Host only: start the online match from the lobby. Returns false if not enough players. */
  startOnline() {
    return this.game.net?.isHost ? this.game.net.startMatch() : false;
  }

  get state() {
    return this.game?.state;
  }

  get round() {
    return this.game?.round ?? 0;
  }

  get wind() {
    return this.game?.wind ?? 0;
  }

  get players() {
    return this.game?.playerInfo() ?? [];
  }

  get currentPlayer() {
    const p = this.game?.current;
    if (!p || this.game.state === 'title') return null;
    const w = WEAPONS[p.weapon];
    return { index: p.index, name: p.name, kind: p.kind, angle: Math.round(p.angle), power: Math.round(p.power), weapon: w.id, ammo: p.ammo[p.weapon] === Infinity ? null : p.ammo[p.weapon], health: p.hp, fuel: Math.round(p.fuel ?? 0) };
  }

  get muted() {
    return this.hasAttribute('muted');
  }

  set muted(v) {
    this.toggleAttribute('muted', !!v);
  }
}

/** Register the element under `tag` (a subclass is used so several tags can coexist). */
export function define(tag = 'snowed-earth') {
  if (!customElements.get(tag)) customElements.define(tag, class extends SnowedEarth {});
  return customElements.get(tag);
}
