import { hash } from '@labubu-brawler/engine';

export const W = 320;
export const H = 180;
export const LANE_TOP = 116;
export const LANE_BOTTOM = 172;
const HORIZON = 108;

/**
 * Stage data. `waves[].at` is the camera x where the screen locks; enemies
 * in `spawn` enter from the sides. `crates` are breakable mystery boxes.
 */
export const LEVELS = [
  {
    name: 'NIGHT MARKET',
    theme: 0,
    length: 1500,
    music: [45, 0, 45, 57, 0, 45, 55, 0, 43, 0, 43, 55, 0, 43, 52, 0],
    crates: [380, 860, 1240],
    waves: [
      { at: 160, spawn: ['grunt', 'grunt'] },
      { at: 540, spawn: ['grunt', 'grunt', 'thrower'] },
      { at: 900, spawn: ['grunt', 'thrower', 'grunt', 'grunt'] },
      { at: 1180, spawn: ['heavy', 'grunt', 'grunt'] },
    ],
  },
  {
    name: 'TOY FACTORY',
    theme: 1,
    length: 1700,
    music: [50, 0, 50, 62, 50, 0, 53, 55, 48, 0, 48, 60, 48, 0, 51, 53],
    crates: [300, 720, 1120, 1500],
    waves: [
      { at: 140, spawn: ['grunt', 'thrower', 'grunt'] },
      { at: 500, spawn: ['heavy', 'grunt', 'thrower'] },
      { at: 860, spawn: ['grunt', 'grunt', 'grunt', 'thrower', 'grunt'] },
      { at: 1380, spawn: ['heavy', 'thrower', 'heavy', 'grunt'] },
    ],
  },
  {
    name: 'ROOFTOP SHOWDOWN',
    theme: 2,
    length: 1400,
    music: [40, 40, 52, 40, 43, 0, 47, 45, 40, 40, 52, 40, 38, 0, 50, 47],
    crates: [320, 760],
    waves: [
      { at: 160, spawn: ['grunt', 'heavy', 'thrower', 'grunt'] },
      { at: 560, spawn: ['thrower', 'thrower', 'heavy', 'grunt', 'grunt'] },
      { at: 1080, spawn: ['boss', 'grunt', 'thrower'], boss: true },
    ],
  },
];

const THEMES = [
  {
    // night market: purple sky, lanterns, striped stall awnings
    sky: ['#1b1036', '#2b1650', '#43206a', '#5d2b7a'],
    far: '#251443',
    win: '#ffcf6a',
    wall: '#3a2458',
    wall2: '#2d1b47',
    walk: '#6b5a7e',
    road: '#463a57',
    line: '#54476a',
    accentA: '#e8476a',
    accentB: '#f6e6c8',
  },
  {
    // toy factory: teal walls, pipes, conveyor
    sky: ['#0f2a33', '#123744', '#164654', '#1d5665'],
    far: '#0b2129',
    win: '#7cf0e0',
    wall: '#2f5f63',
    wall2: '#244b4f',
    walk: '#8a8f7c',
    road: '#5a5e52',
    line: '#6c705f',
    accentA: '#f08a2a',
    accentB: '#ffd84a',
  },
  {
    // rooftops at sunset
    sky: ['#ff9e6b', '#f67a6a', '#d9576f', '#a43f74'],
    far: '#6a2f5e',
    win: '#ffe08a',
    wall: '#5a3a52',
    wall2: '#472c41',
    walk: '#8c6f7a',
    road: '#6e5662',
    line: '#7d6470',
    accentA: '#3dd6c0',
    accentB: '#f0e3d0',
  },
];

/** Draw the scrolling backdrop for a stage at camera x. */
export function drawBackground(ctx, level, camX, t) {
  const th = THEMES[level.theme];
  const R = (x, y, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };

  // sky bands
  th.sky.forEach((c, i) => R(0, i * 16, W, 16, c));
  R(0, 64, W, 60, th.sky[3]);

  // moon / sun
  if (level.theme === 0) {
    R(250, 14, 14, 14, '#f8f0d0');
    R(248, 16, 18, 10, '#f8f0d0');
    R(255, 17, 3, 3, '#e0d6b0');
  } else if (level.theme === 2) {
    R(60, 48, 40, 14, '#ffd27a');
    R(64, 44, 32, 4, '#ffd27a');
  }

  // far skyline (parallax 0.3)
  const px = camX * 0.3;
  for (let i = Math.floor(px / 22) - 1; i < (px + W) / 22 + 1; i++) {
    const h = 24 + hash(i, level.theme) * 44;
    const x = i * 22 - px;
    R(x, HORIZON - 30 - h, 20, h + 30, th.far);
    for (let wy = 0; wy < h - 6; wy += 6)
      for (let wx = 3; wx < 17; wx += 5)
        if (hash(i * 31 + wy + wx, 7) > 0.72) R(x + wx, HORIZON - 26 - h + wy, 2, 2, th.win);
  }

  // near wall / storefronts (moves 1:1 with the ground)
  const seg = 64;
  for (let i = Math.floor(camX / seg) - 1; i < (camX + W) / seg + 1; i++) {
    const x = i * seg - camX;
    const k = hash(i, 3 + level.theme);
    R(x, 40, seg, HORIZON - 40, i % 2 ? th.wall : th.wall2);
    if (level.theme === 0) {
      // stall with striped awning and goods
      R(x + 6, 62, 52, 10, th.accentA);
      for (let s = 0; s < 52; s += 8) R(x + 6 + s, 62, 4, 10, th.accentB);
      R(x + 6, 72, 52, 26, '#1d1230');
      for (let g = 0; g < 5; g++) R(x + 10 + g * 10, 88, 6, 6, ['#ff8fb0', '#8fe0b8', '#ffd84a', '#8fb6f2', '#f39ac0'][(i + g) % 5]);
      R(x + 6, 94, 52, 4, '#5a3a2a');
      // lantern string
      R(x, 50, seg, 1, '#120a20');
      const glow = Math.sin(t * 3 + i) > 0 ? '#ffb347' : '#ff8a3d';
      R(x + 14, 51, 6, 7, glow);
      R(x + 44, 51, 6, 7, glow);
    } else if (level.theme === 1) {
      // pipes, windows and a gear sign
      R(x, 46, seg, 4, '#7d8a8c');
      R(x + 20, 46, 4, 50, '#7d8a8c');
      R(x + 30, 60, 26, 18, '#123744');
      R(x + 31, 61, 24, 16, th.win);
      R(x + 42, 61, 2, 16, '#123744');
      if (k > 0.5) {
        R(x + 4, 66, 12, 12, th.accentA);
        R(x + 7, 69, 6, 6, th.wall);
      }
      // conveyor belt with toy boxes
      R(x, 92, seg, 8, '#2a2a2a');
      const off = (t * 20) % 16;
      for (let b = 0; b < seg; b += 16) R(x + b + off - 8, 92, 2, 8, '#555');
      if (k > 0.3) R(x + ((t * 20 + k * 64) % seg), 82, 10, 10, th.accentB);
    } else {
      // rooftop edges: chimneys, water towers, AC units
      R(x, 86, seg, 14, th.wall2);
      R(x, 84, seg, 2, '#3a2234');
      if (k > 0.6) {
        R(x + 18, 40, 22, 30, '#7a4a3a');
        R(x + 16, 38, 26, 4, '#5a3428');
        R(x + 20, 70, 2, 16, '#3a2234');
        R(x + 36, 70, 2, 16, '#3a2234');
      } else if (k > 0.3) {
        R(x + 10, 66, 14, 20, '#9a6a5a');
        R(x + 8, 64, 18, 3, '#6a4a3a');
      } else {
        R(x + 30, 72, 22, 14, '#a0a8b0');
        R(x + 33, 75, 16, 8, '#6e767e');
      }
      if (hash(i, 9) > 0.5) R(x + 50, 78, 2, 8, th.accentA);
    }
  }

  // ground: sidewalk + street with slanted seams for depth
  R(0, HORIZON - 8, W, 10, th.walk);
  R(0, HORIZON - 8, W, 1, '#00000033');
  R(0, HORIZON + 2, W, H - HORIZON, th.road);
  ctx.fillStyle = th.line;
  for (let i = Math.floor(camX / 40) - 2; i < (camX + W) / 40 + 2; i++) {
    const x0 = i * 40 - camX;
    for (let y = HORIZON + 2; y < H; y += 2) ctx.fillRect(Math.round(x0 - (y - HORIZON) * 0.35), y, 1, 2);
  }
  for (let y = HORIZON + 22; y < H; y += 24) R(0, y, W, 1, th.line);
}
