/**
 * Action-based input. Bind actions to KeyboardEvent.code values, then
 * query `down(action)` (held) or `pressed(action)` (went down since the
 * last `endFrame()`). Virtual buttons (touch) call `press`/`release`.
 */
export class Input {
  constructor(bindings) {
    this.map = {};
    for (const action in bindings) for (const code of bindings[action]) this.map[code] = action;
    this.held = new Set();
    this.hit = new Set();
    this._key = this._key.bind(this);
    this._blur = () => this.held.clear();
  }

  attach(target) {
    this.detach();
    this.target = target;
    target.addEventListener('keydown', this._key);
    target.addEventListener('keyup', this._key);
    target.addEventListener('blur', this._blur);
  }

  detach() {
    const t = this.target;
    if (!t) return;
    t.removeEventListener('keydown', this._key);
    t.removeEventListener('keyup', this._key);
    t.removeEventListener('blur', this._blur);
    this.target = null;
  }

  _key(e) {
    // let text fields (e.g. a room-code box inside the game's shadow DOM) receive their keys
    const el = e.composedPath ? e.composedPath()[0] : e.target;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
    const action = this.map[e.code];
    if (!action) return;
    e.preventDefault();
    if (e.type === 'keydown') {
      if (!e.repeat) this.press(action);
    } else this.release(action);
  }

  press(action) {
    if (!this.held.has(action)) this.hit.add(action);
    this.held.add(action);
  }

  release(action) {
    this.held.delete(action);
  }

  down(action) {
    return this.held.has(action);
  }

  pressed(action) {
    return this.hit.has(action);
  }

  /** Axis helper: returns -1, 0 or 1. */
  axis(neg, pos) {
    return (this.held.has(pos) ? 1 : 0) - (this.held.has(neg) ? 1 : 0);
  }

  endFrame() {
    this.hit.clear();
  }

  reset() {
    this.held.clear();
    this.hit.clear();
  }
}
