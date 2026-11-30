/**
 * Tiny WebAudio synth for retro sound effects and a looping bassline.
 * The AudioContext is created lazily on `unlock()` (call it from a user gesture).
 */
export class Synth {
  constructor() {
    this.muted = false;
    this.ctx = null;
    this.songTimer = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.25;
      this.out.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  /** Oscillator blip with a frequency sweep from f0 to f1. */
  tone(type, f0, f1, dur, vol = 0.5, when = 0) {
    const c = this.ctx;
    if (!c || this.muted) return;
    const t = c.currentTime + when;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + dur);
  }

  /** Burst of filtered white noise. */
  noise(dur, vol = 0.5, freq = 1200) {
    const c = this.ctx;
    if (!c || this.muted) return;
    const t = c.currentTime;
    const len = Math.ceil(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    const f = c.createBiquadFilter();
    const g = c.createGain();
    src.buffer = buf;
    f.frequency.value = freq;
    g.gain.value = vol;
    src.connect(f).connect(g).connect(this.out);
    src.start(t);
  }

  /**
   * Loop a list of MIDI notes (0 = rest) as a square-wave bassline.
   * Pass `null` to stop.
   */
  song(notes, bpm = 140) {
    clearInterval(this.songTimer);
    if (!notes) return;
    let i = 0;
    const beat = 60 / bpm / 2;
    this.songTimer = setInterval(() => {
      const n = notes[i++ % notes.length];
      if (n) this.tone('square', 440 * 2 ** ((n - 69) / 12), 440 * 2 ** ((n - 69) / 12), beat * 0.9, 0.12);
    }, beat * 1000);
  }

  setMuted(m) {
    this.muted = m;
  }

  close() {
    this.song(null);
    if (this.ctx) this.ctx.close();
    this.ctx = null;
  }
}
