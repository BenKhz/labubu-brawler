import { Game } from './game.js';

/** Every CustomEvent the element dispatches. All bubble and cross shadow roots. */
export const EVENTS = Object.freeze([
  'brawler-ready',
  'state-change',
  'character-select',
  'game-start',
  'level-start',
  'wave-start',
  'wave-clear',
  'enemy-defeated',
  'score-change',
  'combo',
  'player-hit',
  'player-heal',
  'player-special',
  'item-pickup',
  'life-lost',
  'level-complete',
  'game-over',
  'game-win',
  'pause',
  'resume',
  'dialogue',
  'story-card',
  'boss-part-destroyed',
  'boss-phase',
  'fullscreen-change',
]);

const CSS = `
:host{display:block;position:relative;width:100%;max-width:960px;aspect-ratio:16/9;background:#000;outline:none;
  user-select:none;-webkit-user-select:none;touch-action:none;-webkit-tap-highlight-color:transparent;container-type:size}
:host(:focus-visible){box-shadow:0 0 0 3px #f39ac0}
canvas{display:block;width:100%;height:100%;image-rendering:pixelated;image-rendering:crisp-edges}
/* fullscreen: fill the viewport, letterbox the 16:9 canvas */
:host([fullscreen]){position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;max-width:none;aspect-ratio:auto;z-index:2147483647;
  display:flex;align-items:center;justify-content:center;border-radius:0!important}
:host([fullscreen]) canvas{width:min(100vw,calc(100dvh * 16 / 9));height:auto;aspect-ratio:16/9}
button{font:700 13px/1 ui-monospace,monospace;color:#fff;background:rgba(20,10,36,.55);border:2px solid rgba(255,255,255,.55);padding:0;touch-action:none;cursor:pointer}
.top{position:absolute;top:11%;right:max(10px,env(safe-area-inset-right));display:flex;gap:8px;z-index:2}
.top button{height:30px;min-width:34px;padding:0 10px;border-radius:999px;opacity:.75}
.top button:hover{opacity:1}
:host(:not([fullscreen])) .top{top:auto;bottom:10px}
.st{display:none}
/* touch controls */
.pad{position:absolute;inset:0;display:none;pointer-events:none}
:host([touch-controls="on"]) .pad,:host([touch-controls="on"]) .st{display:block}
@media (pointer:coarse){:host(:not([touch-controls="off"])) .pad,:host(:not([touch-controls="off"])) .st{display:block}
  :host(:not([fullscreen])) .top{top:11%;bottom:auto}}
.zone{position:absolute;left:0;bottom:0;width:48%;height:78%;pointer-events:auto}
.stick{position:absolute;width:var(--base);height:var(--base);margin:calc(var(--base) / -2) 0 0 calc(var(--base) / -2);border-radius:50%;
  background:radial-gradient(circle,rgba(255,255,255,.08),rgba(255,255,255,.18));border:2px solid rgba(255,255,255,.45);
  box-shadow:inset 0 0 18px rgba(0,0,0,.4);opacity:.55;transition:opacity .15s;pointer-events:none}
.stick.on{opacity:1}
.knob{position:absolute;left:50%;top:50%;width:46%;height:46%;margin:-23% 0 0 -23%;border-radius:50%;background:rgba(243,154,192,.85);
  border:2px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,.4)}
.stick.run .knob{background:rgba(255,216,74,.95)}
.btns{position:absolute;right:max(14px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom));width:var(--cluster);height:var(--cluster);pointer-events:none}
.btns button{position:absolute;width:var(--b);height:var(--b);border-radius:50%;pointer-events:auto;font-size:calc(var(--b) * .3)}
.btns button::after{content:attr(data-l);position:absolute;left:0;right:0;bottom:-1.2em;font-size:10px;opacity:.8}
.btns [data-a=attack]{right:0;bottom:calc(var(--b) * .35);width:calc(var(--b) * 1.25);height:calc(var(--b) * 1.25);background:rgba(243,105,180,.55)}
.btns [data-a=jump]{right:calc(var(--b) * 1.45);bottom:0}
.btns [data-a=special]{right:calc(var(--b) * .15);bottom:calc(var(--b) * 1.95);background:rgba(255,216,74,.35)}
.btns [data-a=shoot]{right:calc(var(--b) * 1.55);bottom:calc(var(--b) * 1.3)}
button.on{background:rgba(243,154,192,.9)!important;transform:scale(.94)}
.pad{--base:clamp(56px,32cqh,150px);--b:clamp(26px,12cqh,64px);--cluster:calc(var(--b) * 2.8)}
@container (max-height:280px){.btns button::after{display:none}.top button{height:24px;min-width:28px;padding:0 7px;font-size:10px}}
:host([fullscreen]) .pad{--base:clamp(100px,26vmin,160px);--b:clamp(48px,12vmin,72px)}
`;

const PAD = `
<div class="pad" part="touch-controls">
  <div class="zone"><div class="stick"><div class="knob"></div></div></div>
  <div class="btns">
    <button data-a="shoot" data-l="SHOOT">V</button><button data-a="special" data-l="SPECIAL">C</button>
    <button data-a="jump" data-l="JUMP">X</button><button data-a="attack" data-l="HIT">Z</button>
  </div>
</div>
<div class="top">
  <button class="st" data-a="start" title="Start / pause">START</button>
  <button class="fs" title="Fullscreen" aria-label="Toggle fullscreen">⛶</button>
</div>`;

/**
 * <labubu-brawler> custom element.
 *
 * Attributes: autostart, character, level, muted, touch-controls ("on" | "off"),
 * global-keys (listen on window instead of only when focused), fullscreen.
 */
export class LabubuBrawler extends HTMLElement {
  static get observedAttributes() {
    return ['muted', 'global-keys'];
  }

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${CSS}</style><canvas part="canvas" aria-label="Labubu Brawler game"></canvas>${PAD}`;
    this._canvas = root.querySelector('canvas');
    this._pad = root.querySelector('.pad');
    this._top = root.querySelector('.top');
  }

  connectedCallback() {
    if (this.game) return;
    if (!this.hasAttribute('tabindex')) this.tabIndex = 0;
    this.setAttribute('role', 'application');
    this.game = new Game(this._canvas, (type, detail) =>
      this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }))
    );
    this.game.synth.setMuted(this.muted);
    this._bindKeys();
    this._onPointer = () => {
      this.focus({ preventScroll: true });
      this.game.synth.unlock();
    };
    // Pause when keyboard focus leaves the game (unless keys are global).
    this._onBlur = () =>
      setTimeout(() => {
        const inside = document.activeElement === this || this.shadowRoot.activeElement;
        if (this.game && !inside && !this.hasAttribute('global-keys')) this.game.pause();
      });
    this.addEventListener('pointerdown', this._onPointer);
    this.addEventListener('blur', this._onBlur);
    // leaving native fullscreen (Esc, system gesture) also leaves our fullscreen mode
    this._onFsChange = () => {
      if (!(document.fullscreenElement || document.webkitFullscreenElement) && this._native) {
        this._native = false;
        this.toggleFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', this._onFsChange);
    document.addEventListener('webkitfullscreenchange', this._onFsChange);
    this._bindPad();
    this.game.run();
    // Defer so listeners added right after the import/upgrade still hear it.
    setTimeout(() => {
      if (!this.game) return;
      this.dispatchEvent(new CustomEvent('brawler-ready', { detail: { events: EVENTS }, bubbles: true, composed: true }));
      if (this.hasAttribute('autostart')) this.start();
    });
  }

  disconnectedCallback() {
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

  _bindKeys() {
    this.game.input.attach(this.hasAttribute('global-keys') ? window : this);
  }

  _bindPad() {
    const input = this.game.input;
    const hold = (b, a) => {
      const down = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.game.synth.unlock();
        b.classList.add('on');
        input.press(a);
      };
      const up = () => {
        b.classList.remove('on');
        input.release(a);
      };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', up);
    };
    for (const b of this.shadowRoot.querySelectorAll('[data-a]')) hold(b, b.dataset.a);
    this._top.querySelector('.fs').addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleFullscreen();
    });

    // Circle-in-circle joystick. The base appears under the thumb anywhere in the
    // left zone; the knob follows the drag. Pushing to the rim sprints.
    const zone = this._pad.querySelector('.zone');
    const stick = zone.querySelector('.stick');
    const knob = stick.querySelector('.knob');
    const dirs = ['left', 'right', 'up', 'down', 'sprint'];
    let id = null, cx = 0, cy = 0;
    const home = () => {
      stick.style.left = '24%';
      stick.style.top = '62%';
    };
    const set = (dx, dy) => {
      const R = stick.offsetWidth / 2;
      const d = Math.hypot(dx, dy);
      const k = d > R ? R / d : 1;
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      const nx = dx / R, ny = dy / R;
      const want = { left: nx < -0.35, right: nx > 0.35, up: ny < -0.4, down: ny > 0.4, sprint: d > R * 0.95 && Math.abs(nx) > 0.7 };
      for (const a of dirs) (want[a] ? input.press(a) : input.release(a));
      stick.classList.toggle('run', want.sprint);
    };
    zone.addEventListener('pointerdown', (e) => {
      if (id !== null) return;
      e.preventDefault();
      this.game.synth.unlock();
      id = e.pointerId;
      try {
        zone.setPointerCapture(id);
      } catch {}
      const r = zone.getBoundingClientRect();
      const R = stick.offsetWidth / 2;
      // center the base under the thumb (only nudged in if it would leave the zone)
      cx = Math.min(Math.max(e.clientX - r.left, R * 0.5), r.width - R * 0.5);
      cy = Math.min(Math.max(e.clientY - r.top, R * 0.5), r.height - R * 0.5);
      stick.style.left = cx + 'px';
      stick.style.top = cy + 'px';
      stick.classList.add('on');
      set(e.clientX - r.left - cx, e.clientY - r.top - cy);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const r = zone.getBoundingClientRect();
      set(e.clientX - r.left - cx, e.clientY - r.top - cy);
    });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      set(0, 0);
      knob.style.transform = '';
      stick.classList.remove('on', 'run');
      home();
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    home();
  }

  /**
   * Toggle fullscreen. Uses the Fullscreen API where available (and tries to lock
   * landscape on phones); otherwise falls back to a fixed full-viewport overlay.
   */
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
      // native fullscreen refused (e.g. iPhone Safari): the CSS overlay still applies
    }
    this.focus({ preventScroll: true });
    this.dispatchEvent(new CustomEvent('fullscreen-change', { detail: { fullscreen: on }, bubbles: true, composed: true }));
  }

  get fullscreen() {
    return this.hasAttribute('fullscreen');
  }

  /* ----------------------------- public API ---------------------------- */

  /** Start a new run, skipping the title. Options default to the attributes. */
  start(opts = {}) {
    this.game.newGame({
      character: opts.character ?? this.getAttribute('character') ?? undefined,
      level: opts.level ?? (+this.getAttribute('level') || 1),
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

  get state() {
    return this.game?.state;
  }

  get score() {
    return this.game?.score ?? 0;
  }

  get lives() {
    return this.game?.lives ?? 0;
  }

  get highScore() {
    return this.game?.hi ?? 0;
  }

  get muted() {
    return this.hasAttribute('muted');
  }

  set muted(v) {
    this.toggleAttribute('muted', !!v);
  }
}

/** Register the element under `tag` (a subclass is used so several tags can coexist). */
export function define(tag = 'labubu-brawler') {
  if (!customElements.get(tag)) customElements.define(tag, class extends LabubuBrawler {});
  return customElements.get(tag);
}
