import { define } from './element.js';

export { SnowedEarth, EVENTS, define } from './element.js';
export { Game, PHYSICS, KEYS, VERSION } from './game.js';
export { WEAPONS } from './weapons.js';
export { TEAMS, drawCritter } from './sprites.js';

// Importing the package registers <snowed-earth>. Use `snowed-earth/element`
// to get the class without registering anything.
if (typeof customElements !== 'undefined') define();
