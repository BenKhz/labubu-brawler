import { hash } from '@labubu-brawler/engine';

export const W = 320;
export const H = 180;
export const LANE_TOP = 116;
export const LANE_BOTTOM = 172;
const HORIZON = 108;

/**
 * Stage data. `waves[].at` is the camera x where the screen locks; enemies
 * in `spawn` enter from the sides. `crates` are breakable mystery boxes.
 * `card` is the title-card exposition; `script` holds pop-up dialogue keyed by
 * moment (start, wave1..n, boss, bossHalf, clear, win). Speakers: HERO is
 * replaced with the chosen hero's name.
 */
export const LEVELS = [
  {
    name: 'NIGHT MARKET',
    theme: 0,
    length: 1500,
    music: [45, 0, 45, 57, 0, 45, 55, 0, 43, 0, 43, 55, 0, 43, 52, 0],
    crates: [380, 860, 1240],
    card: [
      'LAST YEAR A STRANGE PANIC SWEPT THE INTERNET.',
      'SOME FOLKS DECIDED THE FUZZY, GRINNING MONSTERS WERE DEMONS IN DISGUISE. PAZUZU IN PLUSH FORM, THEY SAID.',
      'IT WAS NONSENSE. BUT SOMEBODY WAS GETTING RICH OFF THE FEAR, AND CROOKED-TOOTHED FAKES NOW FLOOD THE NIGHT MARKET.',
      'ONE LITTLE MONSTER HAS HAD ENOUGH.',
    ],
    script: {
      start: [
        ['NARRATOR', "LAST YEAR A STRANGE PANIC SPREAD: SOME FOLKS SWORE THE FUZZY MONSTERS WERE DEMONS."],
        ['NARRATOR', 'IT WAS NONSENSE. BUT SOMEBODY WAS GETTING RICH OFF THE FEAR...'],
        ['HERO', "EVERYONE'S RUNNING FROM ME. DO I REALLY LOOK LIKE A DEMON?"],
      ],
      wave2: [
        ['FAKE', 'BEHOLD THE CURSED ONE! BUY A BLESSED KNOCKOFF INSTEAD!'],
        ['HERO', 'BLESSED? YOUR TEETH ARE ON SIDEWAYS.'],
      ],
      wave4: [
        ['FAKE', "THE BOSS SAYS YOU'RE PAZUZU'S COUSIN!"],
        ['HERO', "I DON'T EVEN HAVE WINGS. JUST VERY GOOD EARS."],
      ],
      clear: [['HERO', 'THESE FAKES CAME FROM SOMEWHERE. FOLLOW THE CROOKED TEETH!']],
    },
    waves: [
      { at: 160, spawn: ['grunt', 'grunt', 'grunt'] },
      { at: 540, spawn: ['grunt', 'thrower', 'grunt', 'hopper'] },
      { at: 900, spawn: ['hopper', 'grunt', 'thrower', 'grunt', 'hopper'] },
      { at: 1180, spawn: ['heavy', 'grunt', 'thrower', 'grunt'] },
    ],
  },
  {
    name: 'TOY FACTORY',
    theme: 1,
    length: 1700,
    music: [50, 0, 50, 62, 50, 0, 53, 55, 48, 0, 48, 60, 48, 0, 51, 53],
    crates: [300, 720, 1120, 1500],
    card: [
      'THE FAKES ALL CARRY THE SAME STAMP: A TOY FACTORY ON THE EDGE OF TOWN.',
      'INSIDE, THE CONVEYOR BELTS RUN DAY AND NIGHT. ONE LINE MAKES KNOCKOFFS. THE OTHER PRINTS SCARY HEADLINES.',
      'THE FAKES ARE MADE HERE. SO ARE THE RUMORS.',
    ],
    script: {
      start: [['HERO', 'POSTERS EVERYWHERE: FUZZY MEANS FIENDISH. WHO PRINTS THIS STUFF?']],
      wave1: [
        ['FAKE', "SHIELDS UP! DON'T LOOK DIRECTLY AT THE DEMON GRIN!"],
        ['HERO', "IT'S A SMILE. YOU SHOULD TRY ONE SOMETIME."],
      ],
      wave3: [
        ['FAKE', 'EVERY SCARY HEADLINE SELLS TEN MORE FAKES!'],
        ['HERO', 'SO THE WHOLE PANIC IS A SALES PITCH. GOT IT.'],
      ],
      wave4: [['HERO', 'TIME TO SHUT THIS RUMOR MILL DOWN!']],
      clear: [['HERO', 'THE ORDERS ALL COME FROM ONE PLACE. THAT TOWER ON THE ROOF.']],
    },
    waves: [
      { at: 140, spawn: ['guard', 'grunt', 'thrower'] },
      { at: 500, spawn: ['heavy', 'hopper', 'guard', 'grunt'] },
      { at: 860, spawn: ['grunt', 'guard', 'thrower', 'hopper', 'grunt', 'thrower'] },
      { at: 1380, spawn: ['heavy', 'guard', 'heavy', 'hopper', 'thrower'] },
    ],
  },
  {
    name: 'ROOFTOP SHOWDOWN',
    theme: 2,
    length: 1400,
    music: [40, 40, 52, 40, 43, 0, 47, 45, 40, 40, 52, 40, 38, 0, 50, 47],
    crates: [320, 760],
    card: [
      'EVERY ORDER IN THE FACTORY CAME FROM ONE MAN: THE COUNTERFEITER.',
      'TONIGHT HE PLANS HIS BIGGEST BROADCAST YET FROM A TOWER ABOVE THE CITY.',
      'IF THE CITY BELIEVES HIM, THE REAL MONSTERS WILL BE CHASED OUT FOR GOOD. TIME TO CLIMB.',
    ],
    script: {
      start: [
        ['COUNTERFEITER', 'CITIZENS! THE FUZZY ONE IS A DEMON! STAY INSIDE AND BUY MY FAKES!'],
        ['HERO', 'NOT SATAN. NOT SCARED. COMING UP.'],
      ],
      wave2: [['HERO', 'THAT BROADCAST TOWER IS WHERE ALL THE LIES COME FROM.']],
      boss: [
        ['COUNTERFEITER', "YOU CAN'T FIGHT A GOOD RUMOR, LITTLE DEMON!"],
        ['HERO', "I'M NOT A DEMON. I'M A WARRIOR. AND I'M HAVING FUN."],
      ],
      bossHalf: [['COUNTERFEITER', "STOP SMILING! IT'S RUINING THE BRAND!"]],
      clear: [
        ['COUNTERFEITER', "YOU THINK THAT WAS THE WHOLE SHOW? EVERY RUMOR NEEDS PROOF..."],
        ['COUNTERFEITER', 'SO I BUILT ONE. MEET YOUR DEMON!'],
      ],
    },
    waves: [
      { at: 160, spawn: ['guard', 'heavy', 'thrower', 'hopper', 'grunt'] },
      { at: 560, spawn: ['hopper', 'hopper', 'guard', 'heavy', 'thrower', 'grunt'] },
      { at: 1080, spawn: ['boss', 'grunt', 'thrower', 'hopper', 'guard'], boss: true },
    ],
  },
  {
    name: 'THE RUMOR ENGINE',
    theme: 3,
    length: W,
    mech: true,
    music: [38, 0, 38, 41, 38, 0, 44, 43, 38, 0, 38, 41, 46, 45, 44, 43],
    crates: [],
    waves: [],
    card: [
      'THE COUNTERFEITER HAD ONE LAST TRICK: A GIANT HORNED MACHINE BUILT TO LOOK EXACTLY LIKE THE DEMON IN HIS RUMORS.',
      'MEGAPHONE HORNS. CARDBOARD WINGS. A BROADCAST CORE THAT NEVER STOPS LYING.',
      'BREAK ITS CLAWS WHEN THEY SLAM DOWN. SHOOT ITS HORNS WITH JOY SPARKS. THEN HIT THE CORE WITH EVERYTHING YOU HAVE.',
    ],
    script: {
      start: [
        ['COUNTERFEITER', "BEHOLD! THE DEMON THEY ALL FEARED! LOOKS REAL ENOUGH, DOESN'T IT?"],
        ['HERO', "IT'S A COSTUME WITH A MEGAPHONE. LET'S TAKE IT APART."],
      ],
      phase2: [
        ['COUNTERFEITER', "NO NO NO! THE CORE IS EXPOSED! STOP SMILING AT IT!"],
        ['HERO', 'NOW, EVERYTHING I HAVE!'],
      ],
    },
  },
];

/** Resolution pages shown after the final boss (one title card per page). */
export const ENDING = [
  [
    'THE RUMOR ENGINE SHUDDERED, SPARKED, AND FELL SILENT. FOR THE FIRST TIME IN A YEAR, THE BROADCAST WENT QUIET.',
    "OUT OF THE WRECKAGE CRAWLED THE COUNTERFEITER, HAT CRUMPLED, MONOCLE CRACKED. 'IT WAS NEVER ABOUT DEMONS,' HE MUMBLED. 'FEAR JUST SELLS.'",
  ],
  [
    'THE NEXT NIGHT THE MARKET LANTERNS CAME BACK ON. KIDS LINED UP TO MEET THE REAL MONSTERS, TOOTHY GRINS AND ALL.',
    'NOT A DEMON. NOT PAZUZU. NOT SATAN.',
    'JUST A MIGHTY LITTLE WARRIOR WHO WON WITH JOY.',
  ],
];

/** Gentle loop for the resolution and victory screens. */
export const ENDING_SONG = [60, 0, 64, 0, 67, 0, 72, 0, 65, 0, 69, 0, 72, 0, 77, 0, 67, 0, 71, 0, 74, 0, 79, 0, 72, 0, 67, 0, 64, 0, 60, 0];

/** Short shouts for enemies and heroes (speech bubbles). */
export const TAUNTS = ['DEMON!', "IT'S PAZUZU!", 'CURSED FLUFF!', 'SPOOKY TEETH!', 'BUY FAKES!', 'BEGONE, FIEND!'];
export const QUIPS = ['NOT SATAN!', 'JUST FUZZY!', 'TOO MIGHTY!', 'SMILE MORE!', 'NOT A DEMON!'];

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
  {
    // broadcast tower at midnight
    sky: ['#12030a', '#220612', '#36091a', '#4a0d22'],
    far: '#1c0710',
    win: '#ff3355',
    wall: '#2a1420',
    wall2: '#22101a',
    walk: '#5a4450',
    road: '#3e2e38',
    line: '#4c3a46',
    accentA: '#ff3355',
    accentB: '#e8c94a',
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
  } else if (level.theme === 3) {
    R(60, 18, 16, 16, '#c0203a');
    R(58, 20, 20, 12, '#c0203a');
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
    } else if (level.theme === 3) {
      R(x, 86, seg, 14, th.wall2);
      R(x + 28, 30, 4, 56, '#3a2a34');
      for (let a = 34; a < 84; a += 10) R(x + 22, a, 16, 1, '#3a2a34');
      if (Math.sin(t * 4 + i) > 0) R(x + 28, 28, 4, 3, th.accentA);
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
