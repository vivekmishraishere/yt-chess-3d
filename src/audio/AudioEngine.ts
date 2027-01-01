// Web Audio engine: synthesised SFX (no samples) + per-arena procedural ambience.
import type { ArenaId } from '../arenas/types';
import { buildAmbience, type Ambience } from './ambience';

export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private ambientBus!: GainNode;
  private reverb!: ConvolverNode;
  private reverbSend!: GainNode;
  private noiseBuf!: AudioBuffer;
  private ambience: Ambience | null = null;
  private pendingArena: ArenaId | null = null;
  private volume = 0.8;
  private ambientVolume = 0.5;
  private muted = false;

  /** Must be called from a user gesture (iOS/Chrome autoplay policy). */
  unlock() {
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      this.ctx = ctx;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 6;
      const out = ctx.createGain();
      out.gain.value = 0.85; // headroom so impacts don't clip
      comp.connect(out);
      out.connect(ctx.destination);
      this.master = ctx.createGain();
      this.master.connect(comp);
      this.sfxBus = ctx.createGain();
      this.sfxBus.connect(this.master);
      this.ambientBus = ctx.createGain();
      this.ambientBus.connect(this.master);
      this.reverb = ctx.createConvolver();
      this.reverb.buffer = this.impulse(2.6, 2.8);
      this.reverbSend = ctx.createGain();
      this.reverbSend.gain.value = 0.35;
      this.reverbSend.connect(this.reverb);
      this.reverb.connect(this.master);
      this.noiseBuf = this.makeNoise(2);
      this.applyVolumes();
      if (this.pendingArena) { const a = this.pendingArena; this.pendingArena = null; this.setArena(a); }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /** Tap the master mix as a MediaStream (used by the QA recorder to capture game audio). */
  captureStream(): MediaStream | null {
    if (!this.ctx) return null;
    const dest = this.ctx.createMediaStreamDestination();
    this.master.connect(dest);
    return dest.stream;
  }

  setVolume(v: number) { this.volume = v; this.applyVolumes(); }
  setAmbientVolume(v: number) { this.ambientVolume = v; this.applyVolumes(); }
  setMuted(m: boolean) { this.muted = m; this.applyVolumes(); }

  private applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, t, 0.05);
    this.ambientBus.gain.setTargetAtTime(this.ambientVolume * 0.6, t, 0.2);
  }

  setArena(id: ArenaId) {
    if (!this.ctx) { this.pendingArena = id; return; }
    const old = this.ambience;
    old?.stop(1.2);
    this.ambience = buildAmbience(id, this.ctx, this.ambientBus, this.reverbSend, this.noiseBuf);
    this.ambience.start(2);
  }

  stopAmbience() { this.ambience?.stop(0.8); this.ambience = null; }

  /** Duck the ambience (e.g. during cinematics). */
  duck(amount: number, seconds = 0.3) {
    if (!this.ctx) return;
    this.ambientBus.gain.setTargetAtTime(this.ambientVolume * 0.6 * (1 - amount), this.ctx.currentTime, seconds / 3);
  }

  // ------------------------------------------------------------------ helpers
  private makeNoise(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  private impulse(seconds: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return b;
  }

  private env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  private osc(type: OscillatorType, f0: number, f1: number, t: number, dur: number, peak: number, attack = 0.005, send = 0): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = ctx.createGain();
    this.env(g, t, peak, attack, dur);
    o.connect(g);
    g.connect(this.sfxBus);
    if (send) { const s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(this.reverbSend); }
    o.start(t);
    o.stop(t + attack + dur + 0.05);
  }

  private noise(t: number, dur: number, peak: number, filter: BiquadFilterType, freq: number, q = 1, freqEnd?: number, send = 0) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    this.env(g, t, peak, 0.004, dur);
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    if (send) { const s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(this.reverbSend); }
    src.start(t, Math.random());
    src.stop(t + dur + 0.1);
  }

  private get now() { return this.ctx ? this.ctx.currentTime : 0; }
  private get ok() { return !!this.ctx && !this.muted; }

  // --------------------------------------------------------------------- SFX
  /** Wooden "tock" of a piece being set down. */
  move() {
    if (!this.ok) return;
    const t = this.now;
    this.osc('sine', 210, 120, t, 0.12, 0.5);
    this.osc('triangle', 520, 380, t, 0.05, 0.18);
    this.noise(t, 0.04, 0.25, 'bandpass', 2400, 2);
  }

  select() {
    if (!this.ok) return;
    const t = this.now;
    this.osc('sine', 880, 1100, t, 0.06, 0.08);
  }

  illegal() {
    if (!this.ok) return;
    const t = this.now;
    this.osc('square', 140, 110, t, 0.12, 0.06);
  }

  /** Whoosh as the attacker leaps. */
  whoosh(duration = 0.6) {
    if (!this.ok) return;
    const t = this.now;
    this.noise(t, duration, 0.35, 'bandpass', 300, 1.2, 2400, 0.3);
  }

  /** Crunching impact for captures; `slow` deepens it for slow motion. */
  impact(heavy = false, slow = false) {
    if (!this.ok) return;
    const t = this.now;
    const k = slow ? 0.6 : 1;
    this.osc('sine', 120 * k, 38 * k, t, heavy ? 1.1 : 0.7, 0.9, 0.003, 0.4);
    this.osc('triangle', 300 * k, 90 * k, t, 0.25, 0.35);
    this.noise(t, 0.5, 0.6, 'lowpass', 3200 * k, 0.8, 300, 0.5);
    this.noise(t + 0.02, 0.18, 0.45, 'highpass', 3500, 0.7, undefined, 0.3);
    // glassy shards
    for (let i = 0; i < 6; i++) {
      const f = (1800 + Math.random() * 3200) * k;
      this.osc('sine', f, f * 0.98, t + 0.04 + Math.random() * 0.25, 0.25 + Math.random() * 0.3, 0.05, 0.002, 0.6);
    }
  }

  check() {
    if (!this.ok) return;
    const t = this.now;
    for (const [f, d] of [[880, 0], [1318.5, 0.11]] as const) {
      this.osc('sine', f, f, t + d, 0.9, 0.22, 0.005, 0.5);
      this.osc('sine', f * 2.76, f * 2.76, t + d, 0.4, 0.05, 0.005, 0.5);
    }
  }

  checkmate() {
    if (!this.ok) return;
    const t = this.now;
    this.osc('sine', 90, 30, t, 2.2, 0.9, 0.005, 0.6);
    this.noise(t, 1.6, 0.4, 'lowpass', 1600, 0.7, 120, 0.8);
    // Minor chord swell
    for (const [f, d] of [[220, 0.2], [261.6, 0.32], [329.6, 0.44], [440, 0.6]] as const) {
      this.osc('sawtooth', f, f, t + d, 2.6, 0.06, 0.4, 0.9);
      this.osc('sine', f / 2, f / 2, t + d, 2.8, 0.1, 0.5, 0.6);
    }
  }

  promote() {
    if (!this.ok) return;
    const t = this.now;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => this.osc('triangle', f, f, t + i * 0.07, 0.5, 0.14, 0.004, 0.6));
  }

  castle() {
    if (!this.ok) return;
    this.move();
    setTimeout(() => this.move(), 140);
  }

  uiClick() {
    if (!this.ok) return;
    const t = this.now;
    this.osc('sine', 660, 760, t, 0.05, 0.08);
  }

  clockLow() {
    if (!this.ok) return;
    const t = this.now;
    this.osc('square', 1400, 1400, t, 0.03, 0.05);
  }

  gameStart() {
    if (!this.ok) return;
    const t = this.now;
    [392, 523.25, 659.25].forEach((f, i) => this.osc('triangle', f, f, t + i * 0.09, 0.7, 0.12, 0.01, 0.6));
  }

  draw() {
    if (!this.ok) return;
    const t = this.now;
    [523.25, 392, 523.25].forEach((f, i) => this.osc('sine', f, f, t + i * 0.16, 0.6, 0.12, 0.01, 0.6));
  }

  victory() {
    if (!this.ok) return;
    const t = this.now;
    [[523.25, 0], [659.25, 0.14], [783.99, 0.28], [1046.5, 0.46]].forEach(([f, d]) => {
      this.osc('triangle', f, f, t + d, 1.4, 0.13, 0.01, 0.7);
      this.osc('sine', f * 2, f * 2, t + d, 0.9, 0.04, 0.01, 0.7);
    });
  }
}

export const audio = new AudioEngine();
