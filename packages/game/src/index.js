import { define } from './element.js';

export { LabubuBrawler, EVENTS, define } from './element.js';
export { Game, HEROES, LEVELS } from './game.js';

// Importing the package registers <labubu-brawler>. Use `labubu-brawler/element`
// to get the class without registering anything.
if (typeof customElements !== 'undefined') define();
