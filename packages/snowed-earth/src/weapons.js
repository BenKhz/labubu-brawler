/**
 * Weapons. `ammo` is per round (Infinity = unlimited). `r` is the blast radius
 * in pixels, `dmg` the damage at the center of the blast.
 */
export const WEAPONS = [
  { id: 'snowball', name: 'SNOWBALL', ammo: Infinity, r: 9, dmg: 36, size: 2, color: '#ffffff', blurb: 'RELIABLE. ENDLESS.' },
  { id: 'slush', name: 'SLUSH BOMB', ammo: 3, r: 17, dmg: 52, size: 3, color: '#bfe6ff', blurb: 'BIG HEAVY BLAST' },
  { id: 'flurry', name: 'FLURRY', ammo: 2, r: 8, dmg: 26, size: 2, color: '#e8f6ff', spread: 3, blurb: 'THREE AT ONCE' },
  { id: 'cone', name: 'SNOW CONE', ammo: 2, r: 7, dmg: 22, size: 3, color: '#ffd6ec', split: 5, blurb: 'BURSTS AT THE TOP' },
  { id: 'icicle', name: 'ICICLE', ammo: 2, r: 8, dmg: 30, size: 1, color: '#cfeaff', dig: 34, blurb: 'DRILLS THEN POPS' },
  { id: 'drift', name: 'SNOW DRIFT', ammo: 2, r: 15, dmg: 0, size: 3, color: '#ffffff', build: true, blurb: 'BUILDS A SNOW WALL' },
  { id: 'avalanche', name: 'AVALANCHE', ammo: 2, r: 16, dmg: 48, size: 2, color: '#e8f6ff', roll: 46, blurb: 'ROLLS, GROWS, THEN BOOM' },
  { id: 'yellow', name: 'YELLOW SNOW', ammo: 2, r: 6, dmg: 12, size: 2, color: '#f2d94a', stain: 18, blurb: "DON'T EAT IT. IT BURNS." },
];

/** Sub-munition spawned by the snow cone. */
export const SNOWLET = { id: 'snowlet', name: 'SNOWLET', r: 7, dmg: 22, size: 2, color: '#ffd6ec' };

export const weaponById = (id) => WEAPONS.find((w) => w.id === id);
