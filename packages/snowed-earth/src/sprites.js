/**
 * Procedural pixel art for SnowedEarth. Everything is drawn with fillRect;
 * there are no image files.
 */

/** Team colors. `b` = beanie, `d` = beanie shade, `f` = fur, `s` = fur shade. */
export const TEAMS = [
  { id: 'red', name: 'PUFF', b: '#ff5a6a', d: '#b8323f', f: '#ffe9ee', s: '#e6bcc6' },
  { id: 'blue', name: 'NUBS', b: '#4fa3ff', d: '#2a64b8', f: '#e8f3ff', s: '#b9cfe8' },
  { id: 'green', name: 'TOQUE', b: '#5fd38a', d: '#2f8f55', f: '#effff3', s: '#bfe2c9' },
  { id: 'gold', name: 'MITTS', b: '#ffc93c', d: '#c48a10', f: '#fff8e6', s: '#e8d6ae' },
];

const DARK = '#1d1830';
const CHEEK = '#ff9fb4';
const WHITE = '#ffffff';

/**
 * Draw a snow critter standing with its feet on row `y` (it occupies y-1 and up).
 * @param angle aim in degrees (0 = right, 90 = up, 180 = left)
 * @param pose  { blink, hurt, dead, bob, mitten }
 */
export function drawCritter(ctx, x, y, team, angle = 45, pose = {}) {
  x = Math.round(x);
  y = Math.round(y);
  const r = (dx, dy, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(x + dx, y + dy, w, h);
  };
  if (pose.dead) {
    // a little snow mound with the beanie left on top
    r(-5, -3, 11, 3, '#e4ecf8');
    r(-4, -4, 9, 1, '#f4f8ff');
    r(-3, -6, 6, 2, team.b);
    r(-2, -7, 4, 1, team.b);
    r(-1, -8, 2, 1, WHITE);
    return;
  }
  const dir = angle > 90 ? -1 : 1;
  const bob = pose.bob ? 1 : 0;
  const fx = (dx, w) => (dir > 0 ? dx : -dx - w + 1);
  const p = (dx, dy, w, h, c) => r(fx(dx, w), dy + (dy < -1 ? bob : 0), w, h, c);

  // feet
  p(-3, -1, 2, 1, DARK);
  p(1, -1, 2, 1, DARK);
  // fluffy round body
  const f = pose.hurt ? WHITE : team.f;
  p(-3, -10, 7, 1, f);
  p(-4, -9, 9, 7, f);
  p(-3, -2, 7, 1, team.s);
  p(-4, -4, 1, 2, team.s);
  // scarf
  p(-4, -5, 9, 1, team.d);
  p(-3, -4, 2, 2, team.d);
  // face
  if (pose.hurt) {
    p(1, -8, 1, 1, DARK);
    p(3, -8, 1, 1, DARK);
    p(2, -7, 1, 1, DARK);
  } else if (pose.blink) {
    p(1, -7, 1, 1, DARK);
    p(3, -7, 1, 1, DARK);
  } else {
    p(1, -8, 1, 2, DARK);
    p(3, -8, 1, 2, DARK);
  }
  p(0, -6, 1, 1, CHEEK);
  p(4, -6, 1, 1, CHEEK);
  // beanie + pom-pom
  p(-4, -12, 9, 2, team.b);
  p(-3, -13, 7, 1, team.b);
  p(-4, -10, 9, 1, team.d);
  p(-1, -15, 3, 2, WHITE);

  // mitten arm, along the aim angle
  const a = (angle * Math.PI) / 180;
  const ax = x, ay = y - 5 + bob;
  ctx.fillStyle = team.s;
  for (let i = 2; i <= 5; i++) ctx.fillRect(Math.round(ax + Math.cos(a) * i), Math.round(ay - Math.sin(a) * i), 1, 1);
  ctx.fillStyle = pose.mitten || team.b;
  ctx.fillRect(Math.round(ax + Math.cos(a) * 6) - 1, Math.round(ay - Math.sin(a) * 6) - 1, 2, 2);
}

/** Small ball with a highlight. */
export function drawBall(ctx, x, y, size, color) {
  x = Math.round(x);
  y = Math.round(y);
  ctx.fillStyle = color;
  if (size <= 1) return ctx.fillRect(x, y, 1, 1);
  if (size === 2) return ctx.fillRect(x - 1, y - 1, 2, 2);
  ctx.fillRect(x - 1, y - 2, 3, 5);
  ctx.fillRect(x - 2, y - 1, 5, 3);
  ctx.fillStyle = WHITE;
  ctx.fillRect(x - 1, y - 1, 1, 1);
}

/** Icicle pointing along its velocity. */
export function drawIcicle(ctx, x, y, vx, vy) {
  const d = Math.hypot(vx, vy) || 1;
  const ux = vx / d, uy = vy / d;
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i < 2 ? WHITE : i < 4 ? '#cfeaff' : '#8fc4f0';
    ctx.fillRect(Math.round(x - ux * i), Math.round(y - uy * i), 1, 1);
  }
}
