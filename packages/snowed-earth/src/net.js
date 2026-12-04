import { joinRoom } from 'trystero';

/**
 * Online play over WebRTC, with Trystero doing peer discovery through public
 * Nostr relays. No game server: once peers find each other, all traffic is
 * browser to browser.
 *
 * Model: the host owns the lobby and is the authority on how each turn ends.
 *  - The host picks a seed and sends `start`; every peer builds the same match.
 *  - Whoever controls the current critter sends a live `aim` preview and then
 *    the `shot`. Every peer simulates the throw locally (it's deterministic).
 *  - When the dust settles the host sends a `sync` snapshot (terrain, health,
 *    positions, RNG state). Guests apply it before the next turn, so any tiny
 *    floating-point drift between browsers can never snowball.
 *  - The host runs the CPU critters, and takes over anyone who disconnects.
 */
const APP_ID = 'labubuisnotsatan/snowed-earth/v3'; // bump when the protocol or weapons change
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const makeCode = () => Array.from({ length: 4 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
export const normalizeCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

export class Net {
  /**
   * @param options.joinRoom  swap in another Trystero strategy (e.g. from
   *                          '@trystero-p2p/mqtt' or a self-hosted relay) or a test double
   * @param options.config    extra Trystero room config (turnConfig, rtcConfig, relayConfig...)
   */
  constructor(game, emit, options = {}) {
    this.options = options;
    this.game = game;
    this.emit = emit;
    this.isHost = false;
    this.queues = { shot: new Map(), sync: new Map(), advance: new Map() };
    this.lastAim = 0;
    this.lastAimKey = '';
    this.owners = [];
  }

  /* ----------------------------- connect -------------------------------- */

  async host(code) {
    code = normalizeCode(code) || makeCode();
    this.isHost = true;
    const g = this.game;
    this.lobby = {
      code,
      rounds: g.rounds,
      cpuLevel: g.cpuLevel,
      slots: [{ kind: 'human', peer: 'self', you: true }, { kind: 'open' }, { kind: 'off' }, { kind: 'off' }],
    };
    await this._join(code);
    g.menu = 6;
    g.setState('lobby');
    this.emit('net-status', { status: 'hosting', code, host: true });
    this.broadcastLobby();
    return code;
  }

  async join(code) {
    code = normalizeCode(code);
    if (!code) throw new Error('Room code required');
    this.isHost = false;
    this.lobby = { code, rounds: 3, cpuLevel: 'normal', waiting: true, slots: [{ kind: 'human', peer: true }, { kind: 'open' }, { kind: 'off' }, { kind: 'off' }] };
    await this._join(code);
    this.game.setState('lobby');
    this.emit('net-status', { status: 'connecting', code, host: false });
    return code;
  }

  async _join(code) {
    const join = this.options.joinRoom || joinRoom;
    const config = { appId: APP_ID, password: 'snowed-earth-' + code, identity: 'none', maxUsers: 4, ...this.options.config };
    const room = (this.room = join(config, 'room-' + code));
    this.action = room.makeAction('m');
    this.action.onMessage((data, ctx) => this._recv(data, ctx.peerId));
    room.onPeerJoin(({ peerId }) => this._peerJoin(peerId));
    room.onPeerLeave(({ peerId }) => this._peerLeave(peerId));
    room.onError((e) => this.emit('net-error', { code: e.code, message: e.message || String(e.code) }));
    this.game.net = this;
    this.self = await room.getSelf();
  }

  /** Leave the room and return to the title screen. */
  async leave(reason = 'left') {
    const room = this.room;
    this.room = null;
    if (this.game.net === this) this.game.net = null;
    this.game.toTitle();
    this.emit('net-status', { status: reason, code: this.lobby?.code, host: this.isHost });
    try {
      await room?.leave();
    } catch {}
  }

  peerCount() {
    return this.room ? Object.keys(this.room.getPeers()).length : 0;
  }

  send(msg, target) {
    if (!this.room) return;
    this.action.send(msg, target ? { target } : undefined).catch(() => {});
  }

  /* ----------------------------- lobby ---------------------------------- */

  canStart() {
    return this.lobby.slots.filter((s) => (s.kind === 'human' && s.peer) || s.kind === 'cpu').length >= 2;
  }

  broadcastLobby() {
    const L = this.lobby;
    const view = (peer) => ({
      t: 'lobby',
      code: L.code,
      rounds: L.rounds,
      cpuLevel: L.cpuLevel,
      slots: L.slots.map((s) => ({ kind: s.kind, peer: !!s.peer, you: s.peer === peer })),
    });
    if (this.room) for (const peer of Object.keys(this.room.getPeers())) this.send(view(peer), peer);
    this.emit('lobby-change', { ...view('self'), host: true, canStart: this.canStart() });
  }

  startMatch() {
    if (!this.isHost || !this.canStart()) return false;
    const L = this.lobby;
    const active = L.slots.filter((s) => (s.kind === 'human' && s.peer) || s.kind === 'cpu');
    const msg = {
      t: 'start',
      seed: (Math.random() * 2 ** 31) | 0,
      rounds: L.rounds,
      cpuLevel: L.cpuLevel,
      players: active.map((s) => (s.kind === 'cpu' ? 'cpu' : 'human')),
      owners: active.map((s) => (s.kind === 'cpu' ? null : s.peer === 'self' ? this.self.peerId : s.peer)),
    };
    this.send(msg);
    this._start(msg);
    return true;
  }

  _start(m) {
    this.owners = m.owners.slice();
    for (const q of Object.values(this.queues)) q.clear();
    const me = this.self.peerId;
    const controls = m.players.map((kind, i) => (m.owners[i] === me ? 'local' : kind === 'cpu' && this.isHost ? 'ai' : 'remote'));
    this.game.newMatch({ players: m.players, rounds: m.rounds, seed: m.seed, cpuLevel: m.cpuLevel, controls });
  }

  /** Host: after a match, everyone goes back to the lobby for a rematch. */
  backToLobby() {
    const g = this.game;
    g.world.clear();
    g.players = [];
    g.menu = 6;
    g.setState('lobby');
    this.broadcastLobby();
  }

  /* ----------------------------- in-match messages ---------------------- */

  /** Live aim preview, throttled to ~12 messages a second and only on change. */
  aim(turn, p) {
    const now = performance.now();
    const key = [turn, Math.round(p.x * 2), Math.round(p.y), Math.round(p.angle), Math.round(p.power), p.weapon, Math.round(p.fuel ?? 0), p.jumping ? 1 : 0].join();
    if (key === this.lastAimKey || now - this.lastAim < 80) return;
    this.lastAim = now;
    this.lastAimKey = key;
    this.send({ t: 'aim', turn, player: p.index, x: p.x, y: p.y, angle: p.angle, power: p.power, weapon: p.weapon, fuel: Math.round(p.fuel ?? 0), air: p.jumping ? 1 : 0 });
  }

  shot(m) {
    this.send({ t: 'shot', ...m });
  }

  sync(snap) {
    this.send({ t: 'sync', ...snap });
  }

  advance(round, rng) {
    this.send({ t: 'advance', round, rng });
  }

  /** Pop a queued message for `key` (turn or round number). */
  take(kind, key) {
    const q = this.queues[kind];
    const v = q.get(key);
    if (v) q.delete(key);
    for (const k of q.keys()) if (k < key) q.delete(k);
    return v;
  }

  /* ----------------------------- receiving ------------------------------ */

  _peerJoin(peer) {
    this.emit('peer-join', { peer, count: this.peerCount() + 1 });
    if (!this.isHost) return;
    const g = this.game;
    if (g.state !== 'lobby') return this.send({ t: 'busy' }, peer);
    const slot = this.lobby.slots.find((s) => s.kind === 'open' && !s.peer);
    if (!slot) return this.send({ t: 'full' }, peer);
    slot.kind = 'human';
    slot.peer = peer;
    this.game.sfx('turn');
    this.broadcastLobby();
  }

  _peerLeave(peer) {
    this.emit('peer-leave', { peer, count: this.peerCount() + 1 });
    if (!this.isHost) {
      if (peer === this.hostPeer) this.leave('host-left');
      return;
    }
    const slot = this.lobby.slots.find((s) => s.peer === peer);
    if (slot) {
      slot.peer = undefined;
      slot.kind = 'open';
    }
    const i = this.owners.indexOf(peer);
    if (i >= 0 && this.game.state !== 'lobby') {
      this.owners[i] = null;
      this.game.takeOver(i, 'ai');
      this.send({ t: 'takeover', player: i });
    }
    if (this.game.state === 'lobby') this.broadcastLobby();
  }

  _recv(m, peer) {
    if (!m || typeof m !== 'object') return;
    const g = this.game;
    const fromHost = !this.isHost && (peer === this.hostPeer || m.t === 'lobby');
    switch (m.t) {
      case 'lobby':
        if (this.isHost) return;
        this.hostPeer = peer;
        this.lobby = { code: m.code, rounds: m.rounds, cpuLevel: m.cpuLevel, slots: m.slots };
        if (g.state !== 'lobby') {
          g.world.clear();
          g.players = [];
          g.setState('lobby');
        }
        if (!this.joined) {
          this.joined = true;
          this.emit('net-status', { status: 'joined', code: m.code, host: false });
        }
        this.emit('lobby-change', { code: m.code, rounds: m.rounds, cpuLevel: m.cpuLevel, slots: m.slots, host: false, canStart: false });
        break;
      case 'start':
        if (fromHost) this._start(m);
        break;
      case 'aim':
        g.remoteAimUpdate(m);
        break;
      case 'shot':
        this.queues.shot.set(m.turn, m);
        break;
      case 'sync':
        if (fromHost) this.queues.sync.set(m.turn, m);
        break;
      case 'advance':
        if (fromHost) this.queues.advance.set(m.round, m);
        break;
      case 'takeover':
        if (fromHost) g.takeOver(m.player, 'remote');
        break;
      case 'busy':
      case 'full':
        if (!this.isHost) {
          this.emit('net-error', { code: m.t === 'busy' ? 'match-in-progress' : 'room-full', message: m.t === 'busy' ? 'That room is already playing.' : 'That room is full.' });
          this.leave(m.t === 'busy' ? 'match-in-progress' : 'room-full');
        }
        break;
    }
  }
}
