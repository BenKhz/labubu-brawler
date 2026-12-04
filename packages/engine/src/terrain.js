import { hash } from './math.js';

/**
 * Destructible pixel terrain for side-view games (artillery, worms-likes).
 *
 * Every pixel holds a material id (0 = empty). You can carve circles out of it,
 * add material, and let loose pixels "settle" (fall) a step at a time so a
 * crater's overhang collapses visibly. Rendering goes through an offscreen
 * canvas that is only rebuilt when something changed.
 *
 *   const t = new Terrain(320, 180, ['', '#fff', '#cde']);
 *   t.generate((x) => 120 + Math.sin(x / 30) * 20, (depth) => (depth < 3 ? 1 : 2));
 *   t.carve(160, 110, 12);
 *   t.settle();            // call each update until it returns false
 *   t.draw(ctx);
 */
export class Terrain {
  /**
   * @param width,height size in pixels
   * @param palette      CSS colors indexed by material id (index 0 unused)
   * @param shade        optional (x, y, material) => -1..1 brightness jitter for texture
   */
  constructor(width, height, palette = ['', '#fff'], shade) {
    this.w = width;
    this.h = height;
    this.data = new Uint8Array(width * height);
    this.palette = palette.map(parseColor);
    this.shade = shade || ((x, y) => (hash(x * 7 + y * 131) - 0.5) * 0.12);
    this.dirty = true;
    this.loose = new Set(); // columns that may still have falling pixels
    if (typeof document !== 'undefined') {
      this.canvas = document.createElement('canvas');
      this.canvas.width = width;
      this.canvas.height = height;
      this.cctx = this.canvas.getContext('2d');
      this.img = this.cctx.createImageData(width, height);
    }
  }

  inside(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  get(x, y) {
    x |= 0;
    y |= 0;
    return this.inside(x, y) ? this.data[y * this.w + x] : 0;
  }

  set(x, y, m) {
    x |= 0;
    y |= 0;
    if (!this.inside(x, y)) return;
    this.data[y * this.w + x] = m;
    this.dirty = true;
  }

  solid(x, y) {
    return this.get(x, y) !== 0;
  }

  /** First solid y in column x scanning down from `from` (or h if none). */
  surface(x, from = 0) {
    x |= 0;
    if (x < 0 || x >= this.w) return this.h;
    for (let y = Math.max(0, from | 0); y < this.h; y++) if (this.data[y * this.w + x]) return y;
    return this.h;
  }

  /**
   * Fill the terrain from a height function. `heightAt(x)` gives the surface y,
   * `materialAt(depth, x, y)` picks the material for a pixel `depth` below it.
   */
  generate(heightAt, materialAt = () => 1) {
    this.data.fill(0);
    for (let x = 0; x < this.w; x++) {
      const top = Math.round(heightAt(x));
      for (let y = Math.max(0, top); y < this.h; y++) this.data[y * this.w + x] = materialAt(y - top, x, y);
    }
    this.loose.clear();
    this.dirty = true;
  }

  /** Remove a filled circle. Returns how many pixels were removed. */
  carve(cx, cy, r) {
    let n = 0;
    const r2 = r * r;
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        if (!this.inside(x, y)) continue;
        const dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy > r2) continue;
        const i = y * this.w + x;
        if (this.data[i]) {
          this.data[i] = 0;
          n++;
        }
        this.loose.add(x);
      }
    }
    if (n) this.dirty = true;
    return n;
  }

  /** Add material `m` to the empty pixels of a filled circle. Returns pixels added. */
  fill(cx, cy, r, m) {
    let n = 0;
    const r2 = r * r;
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        if (!this.inside(x, y)) continue;
        const dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy > r2) continue;
        const i = y * this.w + x;
        if (!this.data[i]) {
          this.data[i] = m;
          n++;
        }
        this.loose.add(x);
      }
    }
    if (n) this.dirty = true;
    return n;
  }

  /**
   * Let unsupported pixels fall one pixel. Call once (or a few times) per update.
   * Returns true while anything is still moving.
   */
  settle() {
    if (!this.loose.size) return false;
    const { w, h, data } = this;
    for (const x of this.loose) {
      let moved = false;
      // bottom-up, so a whole floating chunk drops one pixel per call
      for (let y = h - 2; y >= 0; y--) {
        const i = y * w + x;
        if (data[i] && !data[i + w]) {
          data[i + w] = data[i];
          data[i] = 0;
          moved = true;
        }
      }
      if (moved) this.dirty = true;
      else this.loose.delete(x);
    }
    return this.loose.size > 0;
  }

  /**
   * Compact copy of the terrain (column-major run-length pairs of
   * [material, count]). Usually a few KB, handy for network sync or saves.
   */
  serialize() {
    const { w, h, data } = this;
    const out = [];
    let cur = -1, n = 0;
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) {
        const m = data[y * w + x];
        if (m === cur && n < 255) n++;
        else {
          if (n) out.push(cur, n);
          cur = m;
          n = 1;
        }
      }
    }
    if (n) out.push(cur, n);
    return Uint8Array.from(out);
  }

  /** Restore from `serialize()` output. */
  load(bytes) {
    const { w, h, data } = this;
    let i = 0;
    for (let k = 0; k < bytes.length; k += 2) {
      for (let c = 0; c < bytes[k + 1]; c++, i++) {
        const x = (i / h) | 0, y = i % h;
        if (x < w) data[y * w + x] = bytes[k];
      }
    }
    this.loose.clear();
    this.dirty = true;
  }

  /** Rebuild the offscreen image if needed and draw it at (x, y). */
  draw(ctx, x = 0, y = 0) {
    if (!this.canvas) return;
    if (this.dirty) this._render();
    ctx.drawImage(this.canvas, Math.round(x), Math.round(y));
  }

  _render() {
    const { w, h, data, palette } = this;
    const px = this.img.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const m = data[i];
        const o = i * 4;
        if (!m) {
          px[o + 3] = 0;
          continue;
        }
        const c = palette[m] || palette[1];
        // light edge on exposed tops gives craters a readable rim
        const k = 1 + this.shade(x, y, m) + (y > 0 && !data[i - w] ? 0.12 : 0);
        px[o] = Math.min(255, c[0] * k);
        px[o + 1] = Math.min(255, c[1] * k);
        px[o + 2] = Math.min(255, c[2] * k);
        px[o + 3] = 255;
      }
    }
    this.cctx.putImageData(this.img, 0, 0);
    this.dirty = false;
  }
}

function parseColor(c) {
  if (!c) return [0, 0, 0];
  const n = c.replace('#', '');
  const full = n.length === 3 ? n.replace(/./g, '$&$&') : n;
  const v = parseInt(full, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
