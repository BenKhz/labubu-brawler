export type PlayerKind = 'human' | 'cpu';
export type CpuLevel = 'easy' | 'normal' | 'hard';
export type WeaponId = 'snowball' | 'slush' | 'flurry' | 'cone' | 'icicle' | 'drift' | 'avalanche' | 'yellow';
export type GameState = 'title' | 'lobby' | 'play' | 'paused' | 'round-over' | 'match-over';

export interface PlayerInfo {
  index: number;
  name: string;
  kind: PlayerKind;
  /** Beanie color, handy for page UI. */
  color: string;
  health: number;
  alive: boolean;
  wins: number;
}

export interface SnowedEarthEventMap {
  'snowed-ready': CustomEvent<{ events: readonly string[]; weapons: WeaponId[]; version: string }>;
  'state-change': CustomEvent<{ state: GameState; prev: GameState }>;
  'match-start': CustomEvent<{ players: PlayerInfo[]; rounds: number; seed: number | null }>;
  'round-start': CustomEvent<{ round: number; rounds: number; theme: string; wind: number; players: PlayerInfo[] }>;
  'turn-start': CustomEvent<{ player: number; name: string; kind: PlayerKind; wind: number; angle: number; power: number; weapon: WeaponId; fuel: number }>;
  /** Fired once the aim has stopped changing for ~0.3s. */
  'aim-change': CustomEvent<{ player: number; angle: number; power: number }>;
  'weapon-change': CustomEvent<{ player: number; weapon: WeaponId; name: string; ammo: number | null }>;
  fire: CustomEvent<{ player: number; name: string; weapon: WeaponId; angle: number; power: number; wind: number; ammo: number | null }>;
  /** A projectile landed (or left the field, with `miss: true`). */
  impact: CustomEvent<{ x: number; y: number; radius: number; weapon: WeaponId | 'snowlet'; player: number; hits: { player: number; damage: number }[]; miss?: boolean }>;
  'terrain-change': CustomEvent<{ kind: 'crater' | 'build'; x: number; y: number; radius: number; pixels: number }>;
  'player-hit': CustomEvent<{ player: number; name: string; damage: number; health: number; maxHealth: number; by: number | null; self: boolean; cause: 'snow' | 'fall' | 'melt' }>;
  'player-fall': CustomEvent<{ player: number; name: string; distance: number; damage: number }>;
  'player-eliminated': CustomEvent<{ player: number; name: string; by: number | null; cause: 'snow' | 'fall' | 'melt'; remaining: number }>;
  'turn-end': CustomEvent<{ player: number; name: string }>;
  'round-end': CustomEvent<{ round: number; winner: number | null; name: string | null; standings: PlayerInfo[] }>;
  'match-end': CustomEvent<{ winner: number | null; name: string | null; standings: PlayerInfo[]; rounds: number }>;
  pause: CustomEvent<{}>;
  resume: CustomEvent<{}>;
  'fullscreen-change': CustomEvent<{ fullscreen: boolean }>;
  /** Online connection status changes. */
  'net-status': CustomEvent<{ status: 'hosting' | 'connecting' | 'joined' | 'left' | 'host-left' | 'room-full' | 'match-in-progress'; code: string; host: boolean }>;
  'net-error': CustomEvent<{ code: string; message: string }>;
  'peer-join': CustomEvent<{ peer: string; count: number }>;
  'peer-leave': CustomEvent<{ peer: string; count: number }>;
  /** The online lobby changed (someone joined/left, the host changed a setting). */
  'lobby-change': CustomEvent<{ code: string; rounds: number; cpuLevel: CpuLevel; slots: LobbySlot[]; host: boolean; canStart: boolean }>;
}

export interface LobbySlot {
  kind: 'human' | 'cpu' | 'open' | 'off';
  /** A connected person sits in this slot. */
  peer: boolean;
  /** That person is you. */
  you: boolean;
}

export interface NetOptions {
  /** A Trystero joinRoom from another strategy package (MQTT, Supabase, self-hosted relay...). */
  joinRoom?: (config: any, roomId: string) => any;
  /** Extra Trystero room config, e.g. { turnConfig: [{ urls, username, credential }] }. */
  config?: Record<string, unknown>;
}

export interface CurrentPlayer {
  index: number;
  name: string;
  kind: PlayerKind;
  angle: number;
  power: number;
  weapon: WeaponId;
  ammo: number | null;
  health: number;
  fuel: number;
}

export declare class SnowedEarth extends HTMLElement {
  /** Package version, e.g. "0.3.0". */
  static readonly version: string;
  /** Start a match, skipping the title screen. */
  start(opts?: { players?: PlayerKind[]; rounds?: number; seed?: number; cpuLevel?: CpuLevel }): void;
  pause(): void;
  resume(): void;
  /** Return to the title screen. */
  reset(): void;
  /** Set the current player's aim: angle 0-180 (90 = straight up), power 5-100. */
  aim(opts: { angle?: number; power?: number }): void;
  /** Throw for the current player. Returns false outside an aiming phase. */
  fire(): boolean;
  selectWeapon(id: WeaponId): void;
  readonly state: GameState;
  readonly round: number;
  /** -10 (strong left) to 10 (strong right). */
  readonly wind: number;
  readonly players: PlayerInfo[];
  readonly currentPlayer: CurrentPlayer | null;
  muted: boolean;

  /** Host an online room; resolves to the room code to share. */
  host(code?: string): Promise<string>;
  /** Join a friend's room by code. */
  join(code: string): Promise<string>;
  leaveRoom(): Promise<void> | undefined;
  /** Host only: start the match from the lobby. False if fewer than 2 players. */
  startOnline(): boolean;
  readonly roomCode: string | null;
  readonly online: boolean;
  readonly isHost: boolean;
  /** Networking overrides; set before host()/join(). */
  netOptions?: NetOptions;

  toggleFullscreen(force?: boolean): Promise<void>;
  readonly fullscreen: boolean;

  addEventListener<K extends keyof SnowedEarthEventMap>(
    type: K,
    listener: (this: SnowedEarth, ev: SnowedEarthEventMap[K]) => any,
    options?: boolean | AddEventListenerOptions
  ): void;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void;
}

export interface Weapon { id: WeaponId; name: string; ammo: number; r: number; dmg: number; blurb: string }
export interface Team { id: string; name: string; b: string; d: string; f: string; s: string }

export declare const EVENTS: readonly (keyof SnowedEarthEventMap)[];
/** Package version, e.g. "0.3.0". */
export declare const VERSION: string;
export declare const WEAPONS: Weapon[];
export declare const TEAMS: Team[];
export declare const PHYSICS: { gravity: number; speedPerPower: number; windAccel: number; maxWind: number };
export declare function define(tag?: string): CustomElementConstructor;
/** Draw a snow critter with its feet at (x, y). Useful for promo art. */
export declare function drawCritter(ctx: CanvasRenderingContext2D, x: number, y: number, team: Team, angle?: number, pose?: { blink?: boolean; hurt?: boolean; dead?: boolean; bob?: boolean }): void;

declare global {
  interface HTMLElementTagNameMap {
    'snowed-earth': SnowedEarth;
  }
}
