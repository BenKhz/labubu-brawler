/**
 * Fixed-timestep game loop. `update(dt)` runs at a steady rate,
 * `render(alpha)` runs once per animation frame.
 */
export class Loop {
  constructor(update, render, step = 1 / 60) {
    this.update = update;
    this.render = render;
    this.step = step;
    this.running = false;
    this._tick = this._tick.bind(this);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.acc = 0;
    this.raf = requestAnimationFrame(this._tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  _tick(t) {
    if (!this.running) return;
    this.acc += Math.min(0.25, (t - this.last) / 1000);
    this.last = t;
    while (this.acc >= this.step) {
      this.update(this.step);
      this.acc -= this.step;
    }
    this.render(this.acc / this.step);
    this.raf = requestAnimationFrame(this._tick);
  }
}
