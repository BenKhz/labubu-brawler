export type HeroId = 'mochi' | 'pip' | 'cocoa' | 'bramble';
export type EnemyType = 'grunt' | 'thrower' | 'hopper' | 'guard' | 'heavy' | 'boss';
export type GameState = 'title' | 'select' | 'card' | 'intro' | 'play' | 'paused' | 'clear' | 'over' | 'win';

export interface LabubuBrawlerEventMap {
  'brawler-ready': CustomEvent<{ events: readonly string[] }>;
  'state-change': CustomEvent<{ state: GameState; prev: GameState }>;
  'character-select': CustomEvent<{ character: HeroId }>;
  'game-start': CustomEvent<{ character: HeroId; name: string; lives: number }>;
  'level-start': CustomEvent<{ level: number; name: string; waves: number }>;
  'wave-start': CustomEvent<{ level: number; wave: number; enemies: number; boss: boolean }>;
  'wave-clear': CustomEvent<{ level: number; wave: number }>;
  'enemy-defeated': CustomEvent<{ type: EnemyType; points: number; score: number; remaining: number }>;
  'score-change': CustomEvent<{ score: number; delta: number }>;
  combo: CustomEvent<{ hits: number; bonus: number }>;
  'player-hit': CustomEvent<{ damage: number; health: number; maxHealth: number }>;
  'player-heal': CustomEvent<{ amount: number; health: number; maxHealth: number }>;
  'player-special': CustomEvent<{ special: string; joy: number; health: number; maxHealth: number }>;
  'item-pickup': CustomEvent<{ item: 'candy' | 'star' | 'joy' }>;
  'life-lost': CustomEvent<{ lives: number }>;
  'level-complete': CustomEvent<{ level: number; name: string; bonus: number; score: number }>;
  'game-over': CustomEvent<{ score: number; level: number; highScore: number }>;
  'game-win': CustomEvent<{ score: number; highScore: number }>;
  pause: CustomEvent<{}>;
  resume: CustomEvent<{}>;
  /** A line of pop-up story dialogue started. */
  dialogue: CustomEvent<{ speaker: string; text: string }>;
  /** A narrative title card is shown (level is null for the epilogue). */
  'story-card': CustomEvent<{ level: number | null; title: string; text: string }>;
  'boss-part-destroyed': CustomEvent<{ part: string; remaining: number }>;
  'boss-phase': CustomEvent<{ phase: number }>;
  'fullscreen-change': CustomEvent<{ fullscreen: boolean }>;
}

export declare class LabubuBrawler extends HTMLElement {
  /** Start a run, skipping the title and select screens. */
  start(opts?: { character?: HeroId | number; level?: number }): void; // level 1-4
  pause(): void;
  resume(): void;
  /** Return to the title screen. */
  reset(): void;
  readonly state: GameState;
  readonly score: number;
  readonly lives: number;
  readonly highScore: number;
  muted: boolean;
  /** Toggle fullscreen (native where supported, CSS overlay otherwise). */
  toggleFullscreen(force?: boolean): Promise<void>;
  readonly fullscreen: boolean;

  addEventListener<K extends keyof LabubuBrawlerEventMap>(
    type: K,
    listener: (this: LabubuBrawler, ev: LabubuBrawlerEventMap[K]) => any,
    options?: boolean | AddEventListenerOptions
  ): void;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void;
}

export declare const EVENTS: readonly (keyof LabubuBrawlerEventMap)[];
export declare function define(tag?: string): CustomElementConstructor;

export interface Hero { id: HeroId; name: string; m: string; s: string; blurb: string; hp: number; speed: number; jump: number; special: string; specialName: string; stats: [number, number, number] }
export interface Level { name: string; theme: number; length: number; card: string[]; mech?: boolean }
export declare const HEROES: Hero[];
export declare const LEVELS: Level[];
export declare const ENDING: string[][];
export declare const FAKE_PALETTES: Record<'grunt' | 'thrower' | 'hopper' | 'guard' | 'heavy' | 'boss', { m: string; s: string; c: string; eye: string }>;
/** Draw a monster sprite at feet position (x, y). Useful for promo art. */
export declare function drawMonster(ctx: CanvasRenderingContext2D, x: number, y: number, dir: 1 | -1, palette: { m: string; s: string; c?: string; eye?: string }, pose?: Record<string, unknown>): void;

declare global {
  interface HTMLElementTagNameMap {
    'labubu-brawler': LabubuBrawler;
  }
}
