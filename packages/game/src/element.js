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
]);

const CSS = `
:host{display:block;position:relative;width:100%;max-width:960px;aspect-ratio:16/9;background:#000;outline:none;
  user-select:none;-webkit-user-select:none;touch-action:none;-webkit-tap-highlight-color:transparent}
:host(:focus-visible){box-shadow:0 0 0 3px #f39ac0}
canvas{display:block;width:100%;height:100%;image-rendering:pixelated;image-rendering:crisp-edges}
.pad{position:absolute;inset:auto 0 0 0;display:none;justify-content:space-between;padding:4%;pointer-events:none}
:host([touch-controls="on"]) .pad{display:flex}
@media (pointer:coarse){:host(:not([touch-controls="off"])) .pad{display:flex}}
.grp{display:grid;gap:6px;pointer-events:auto}
.dpad{grid-template:repeat(3,44px)/repeat(3,44px)}
.btns{grid-template-columns:repeat(2,52px);align-items:end}
button{font:bold 14px monospace;color:#fff;background:#0007;border:2px solid #fff8;border-radius:10px;padding:0;touch-action:none}
.btns button{height:52px;border-radius:50%}
button.on{background:#f39ac0aa}
[data-a=up]{grid-area:1/2}[data-a=left]{grid-area:2/1}[data-a=right]{grid-area:2/3}[data-a=down]{grid-area:3/2}
.st{position:absolute;top:11%;left:50%;transform:translateX(-50%);height:28px;width:64px;font-size:11px;pointer-events:auto}
`;

const PAD = `
<div class="pad" part="touch-controls">
  <div class="grp dpad"><button data-a="up">▲</button><button data-a="left">◀</button><button data-a="right">▶</button><button data-a="down">▼</button></div>
  <div class="grp btns"><button data-a="shoot">V</button><button data-a="special">C</button><button data-a="jump">X</button><button data-a="attack">Z</button></div>
  <button class="st" data-a="start">START</button>
</div>`;

/**
 * <labubu-brawler> custom element.
 *
 * Attributes: autostart, character, level, muted, touch-controls ("on" | "off"),
 * global-keys (listen on window instead of only when focused).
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
    for (const b of this._pad.querySelectorAll('button')) {
      const a = b.dataset.a;
      const down = (e) => {
        e.preventDefault();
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
    }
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
