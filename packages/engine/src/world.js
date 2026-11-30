/**
 * 2.5D world helpers. Entities live on a ground plane: `x` runs along the
 * level, `y` is depth (screen row of the feet), `z` is height above ground.
 */
export class Entity {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.dir = 1;
    this.dead = false;
  }
  update() {}
  draw() {}
}

export class World {
  constructor() {
    this.entities = [];
  }

  add(e) {
    this.entities.push(e);
    return e;
  }

  update(dt, ctx) {
    for (const e of this.entities) if (!e.dead) e.update(dt, ctx);
    this.entities = this.entities.filter((e) => !e.dead);
  }

  /** Draw back-to-front by depth so nearer entities overlap farther ones. */
  draw(g, cam) {
    const sorted = this.entities.slice().sort((a, b) => a.y - b.y || (a.layer || 0) - (b.layer || 0));
    for (const e of sorted) e.draw(g, cam);
  }

  of(Type) {
    return this.entities.filter((e) => e instanceof Type && !e.dead);
  }

  clear() {
    this.entities = [];
  }
}

/** Side-scrolling camera with optional lock region and screen shake. */
export class Camera {
  constructor(width, height) {
    this.w = width;
    this.h = height;
    this.x = 0;
    this.min = 0;
    this.max = 0;
    this.shakeT = 0;
    this.shakeMag = 0;
    this.ox = 0;
    this.oy = 0;
  }

  follow(targetX, dt, speed = 6) {
    const want = Math.min(Math.max(targetX - this.w * 0.42, this.min), this.max);
    this.x += (want - this.x) * Math.min(1, dt * speed);
  }

  shake(mag = 3, t = 0.2) {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeT = Math.max(this.shakeT, t);
  }

  update(dt) {
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      this.ox = Math.round((Math.random() * 2 - 1) * this.shakeMag);
      this.oy = Math.round((Math.random() * 2 - 1) * this.shakeMag);
    } else {
      this.ox = this.oy = 0;
      this.shakeMag = 0;
    }
  }

  /** Screen-space x for a world x. */
  sx(x) {
    return Math.round(x - this.x + this.ox);
  }
}
