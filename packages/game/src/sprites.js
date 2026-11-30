/**
 * Procedural pixel "puppet" for every fuzzy monster in the game: the heroes,
 * the counterfeit "Fakes" and the boss. Nothing here is traced from existing
 * artwork; each body part is a handful of rectangles in a local coordinate
 * space (feet at 0,0, facing right) that gets flipped, scaled or rotated.
 */

// Attack templates: dur = total time, a..b = active window.
const hit = (dur, a, b, reach, dmg, pose, knock) => ({ dur, a, b, reach, dmg, pose, knock });

/**
 * Playable heroes. Each has its own health, speed, jump, combo string and
 * special move. `stats` are 0..1 values for the select screen.
 */
export const HEROES = [
  {
    id: 'mochi', name: 'MOCHI', m: '#f39ac0', s: '#c4648f', blurb: 'ALL-ROUNDER',
    hp: 100, speed: 62, jump: 215, special: 'wave', specialName: 'JOY WAVE',
    combo: [hit(0.22, 0.05, 0.13, 17, 8, 'arm'), hit(0.22, 0.05, 0.13, 17, 8, 'arm'), hit(0.34, 0.1, 0.2, 22, 14, 'kick', 1)],
    air: { reach: 19, dmg: 12 },
    stats: [0.6, 0.6, 0.6],
  },
  {
    id: 'pip', name: 'PIP', m: '#8fe0b8', s: '#4fa27f', blurb: 'SPEEDY',
    hp: 80, speed: 86, jump: 240, special: 'dash', specialName: 'ZOOMIES',
    combo: [hit(0.15, 0.03, 0.1, 15, 5, 'arm'), hit(0.15, 0.03, 0.1, 15, 5, 'arm'), hit(0.15, 0.03, 0.1, 15, 6, 'arm'), hit(0.3, 0.08, 0.18, 20, 11, 'kick', 1)],
    air: { reach: 18, dmg: 10 },
    stats: [0.4, 1, 0.4],
  },
  {
    id: 'cocoa', name: 'COCOA', m: '#b07a52', s: '#7a4c2d', blurb: 'HEAVY HITTER',
    hp: 135, speed: 48, jump: 190, special: 'pound', specialName: 'GROUND POUND', armor: 1,
    combo: [hit(0.3, 0.1, 0.18, 18, 13, 'arm'), hit(0.42, 0.16, 0.26, 21, 22, 'arm', 1)],
    air: { reach: 18, dmg: 16 },
    stats: [1, 0.3, 1],
  },
  {
    id: 'bramble', name: 'BRAMBLE', m: '#8fb6f2', s: '#5577bb', blurb: 'LONG REACH',
    hp: 100, speed: 58, jump: 255, special: 'cyclone', specialName: 'TWISTER',
    combo: [hit(0.24, 0.06, 0.15, 22, 7, 'arm'), hit(0.24, 0.06, 0.15, 22, 8, 'arm'), hit(0.36, 0.1, 0.22, 28, 13, 'kick', 1)],
    air: { reach: 24, dmg: 12 },
    stats: [0.6, 0.5, 0.5],
  },
];

const CREAM = '#ffe8cf';
const DARK = '#2a1b2e';
const EAR = '#ff8fb0';
const WHITE = '#ffffff';

export const FAKE_PALETTES = {
  grunt: { m: '#b9b48f', s: '#7f7a5c', c: '#e6e0c0', eye: '#d23c3c' },
  thrower: { m: '#d0a067', s: '#94683a', c: '#f0d8b0', eye: '#d23c3c' },
  heavy: { m: '#8d83b0', s: '#5d547f', c: '#d8d0ea', eye: '#ff5a2a' },
  hopper: { m: '#9cc25a', s: '#62863a', c: '#e4f0c0', eye: '#ff3355' },
  guard: { m: '#7f97a8', s: '#526a7a', c: '#d4dee6', eye: '#ffb02a' },
  boss: { m: '#4d4860', s: '#2e2a3d', c: '#bdb6cf', eye: '#ff3355' },
};

/**
 * Draw a monster.
 * @param ctx   2D context
 * @param ox,oy screen position of the feet
 * @param dir   1 = facing right, -1 = left
 * @param pal   { m: main, s: shade, c?: face, eye?: eye color }
 * @param pose  { step, armF, kick, lie, hurt, spin, flash, fake, hat, s }
 */
export function drawMonster(ctx, ox, oy, dir, pal, pose = {}) {
  const s = pose.s || 1;
  const lie = pose.lie;
  const r = (x, y, w, h, color) => {
    let nx = x, ny = y, nw = w, nh = h;
    if (lie) {
      nx = y;
      nw = h;
      ny = -(x + w) - 6;
      nh = w;
    }
    if (dir < 0) nx = -(nx + nw);
    const x0 = Math.round(ox + nx * s);
    const y0 = Math.round(oy + ny * s);
    ctx.fillStyle = pose.flash ? WHITE : color;
    ctx.fillRect(x0, y0, Math.round(ox + (nx + nw) * s) - x0, Math.round(oy + (ny + nh) * s) - y0);
  };

  const M = pal.m, S = pal.s, C = pal.c || CREAM;
  const step = pose.step || 0;
  const fake = pose.fake;

  // ears (behind the head). Fakes get one droopy ear.
  r(-5, -31, 3, 7, S);
  r(-6, -34, 2, 4, S);
  if (fake) {
    r(2, -29, 3, 4, M);
    r(5, -28, 3, 2, M);
    r(3, -28, 1, 2, EAR);
  } else {
    r(2, -32, 3, 8, M);
    r(3, -35, 2, 4, M);
    r(3, -31, 1, 5, EAR);
  }
  r(-4, -30, 1, 4, EAR);

  // back arm
  if (pose.spin) r(-10, -11, 5, 3, S);
  else r(-6, -11, 2, 5, S);

  // legs + feet
  const backLift = step > 0 ? 1 : 0;
  const frontLift = step < 0 ? 1 : 0;
  r(-3, -4 - backLift, 2, 3, S);
  r(-4, -2 - backLift, 3, 2, DARK);
  if (pose.kick) {
    r(1, -7, 2 + pose.kick, 3, M);
    r(2 + pose.kick, -8, 3, 4, DARK);
  } else {
    r(1, -4 - frontLift, 2, 3, M);
    r(1, -2 - frontLift, 3, 2, DARK);
  }

  // body (rounded fuzzy blob) + belly
  r(-4, -13, 8, 10, M);
  r(-5, -12, 10, 8, M);
  r(-5, -6, 1, 2, S);
  r(-1, -10, 4, 5, C);

  // head
  r(-5, -26, 10, 13, M);
  r(-6, -25, 12, 10, M);
  r(-6, -17, 1, 2, S);
  r(-3, -27, 1, 1, S);
  r(1, -27, 1, 1, S);
  // face
  r(-2, -23, 7, 8, C);
  r(-3, -22, 9, 6, C);

  // eyes
  if (pose.hurt) {
    r(-1, -21, 3, 1, DARK);
    r(3, -21, 3, 1, DARK);
  } else if (fake) {
    r(-1, -22, 3, 3, DARK);
    r(0, -21, 1, 1, pal.eye);
    r(4, -21, 1, 1, pal.eye);
  } else {
    r(-1, -22, 2, 3, DARK);
    r(3, -22, 2, 3, DARK);
    r(-1, -22, 1, 1, WHITE);
    r(3, -22, 1, 1, WHITE);
  }

  // the toothy grin
  r(-1, -18, 6, 2, DARK);
  if (fake) {
    r(0, -18, 1, 1, WHITE);
    r(3, -17, 1, 1, WHITE);
  } else {
    r(-1, -18, 1, 1, WHITE);
    r(1, -18, 1, 1, WHITE);
    r(3, -18, 1, 1, WHITE);
    r(0, -17, 1, 1, WHITE);
    r(2, -17, 1, 1, WHITE);
    r(4, -17, 1, 1, WHITE);
  }

  // front arm: resting, punching, or spinning
  if (pose.armF) {
    r(3, -11, 2 + pose.armF, 3, M);
    r(4 + pose.armF, -12, 3, 4, M);
    r(6 + pose.armF, -11, 1, 2, S);
  } else if (pose.spin) {
    r(4, -11, 6, 3, M);
  } else {
    r(3, -11, 2, 5, M);
  }

  // boss accessories: a top hat and a monocle
  if (pose.hat) {
    r(-6, -29, 13, 2, DARK);
    r(-4, -37, 9, 8, DARK);
    r(-4, -31, 9, 1, '#a0283c');
    r(3, -23, 3, 3, '#e8c94a');
    r(4, -22, 1, 1, pal.eye);
  }
}

/** Little wrapped candy pickup. */
export function drawCandy(ctx, x, y) {
  ctx.fillStyle = '#ff5fa2';
  ctx.fillRect(x - 3, y - 3, 6, 5);
  ctx.fillStyle = '#ffd1e6';
  ctx.fillRect(x - 6, y - 2, 3, 3);
  ctx.fillRect(x + 3, y - 2, 3, 3);
  ctx.fillStyle = '#fff';
  ctx.fillRect(x - 2, y - 2, 2, 1);
}

/** Spinning star pickup (worth points). */
export function drawStar(ctx, x, y, t) {
  const w = Math.max(1, Math.round(Math.abs(Math.cos(t * 6)) * 3));
  ctx.fillStyle = '#ffd84a';
  ctx.fillRect(x - w, y - 4, w * 2, 8);
  ctx.fillRect(x - 4 * (w / 3), y - 1, 8 * (w / 3), 2);
  ctx.fillStyle = '#fff6b0';
  ctx.fillRect(x - 1, y - 3, 1, 2);
}

/** Mystery-box crate / thrown box. */
export function drawBox(ctx, x, y, size = 12, crack = 0) {
  const h = size / 2;
  ctx.fillStyle = '#5b3a8a';
  ctx.fillRect(x - h, y - size, size, size);
  ctx.fillStyle = '#7d55b8';
  ctx.fillRect(x - h + 1, y - size + 1, size - 2, size - 2);
  ctx.fillStyle = '#ffd84a';
  ctx.fillRect(x - 1, y - size, 2, size);
  ctx.fillRect(x - h, y - h - 1, size, 2);
  if (size >= 10) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - 1, y - h - 4, 2, 1);
    ctx.fillRect(x, y - h - 3, 1, 1);
  }
  if (crack) {
    ctx.fillStyle = DARK;
    ctx.fillRect(x - h + 2, y - size + 3, 1, 4);
    ctx.fillRect(x - h + 3, y - size + 6, 2, 1);
  }
}
