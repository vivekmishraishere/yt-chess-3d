// Procedural ambient soundscapes, one per arena. Pure Web Audio synthesis.
import type { ArenaId } from '../arenas/types';

export interface Ambience { start(fade: number): void; stop(fade: number): void }

class Builder {
  readonly out: GainNode;
  private nodes: AudioScheduledSourceNode[] = [];
  private timers: number[] = [];
  private stopped = false;
  private ksCache = new Map<number, AudioBuffer>();

  constructor(readonly ctx: AudioContext, bus: AudioNode, private reverb: AudioNode, private noiseBuf: AudioBuffer) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(bus);
  }

  private send(node: AudioNode, amount: number) {
    if (amount <= 0) return;
    const g = this.ctx.createGain();
    g.gain.value = amount;
    node.connect(g);
    g.connect(this.reverb);
  }

  /** Looping filtered noise with optional slow modulation of gain and filter frequency. */
  noiseBed(type: BiquadFilterType, freq: number, q: number, gain: number, mod?: { rate: number; gainDepth?: number; freqDepth?: number }, reverb = 0) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(this.out);
    this.send(g, reverb);
    if (mod) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = mod.rate;
      if (mod.gainDepth) { const lg = ctx.createGain(); lg.gain.value = gain * mod.gainDepth; lfo.connect(lg); lg.connect(g.gain); }
      if (mod.freqDepth) { const lf = ctx.createGain(); lf.gain.value = mod.freqDepth; lfo.connect(lf); lf.connect(f.frequency); }
      lfo.start();
      this.nodes.push(lfo);
    }
    src.start(0, Math.random() * 1.5);
    this.nodes.push(src);
    return { filter: f, gain: g };
  }

  /** Sustained detuned oscillators through a low-pass, with breathing LFO. */
  drone(freqs: number[], type: OscillatorType, gain: number, cutoff: number, lfoRate = 0.07, reverb = 0.4) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.value = gain;
    f.connect(g); g.connect(this.out);
    this.send(g, reverb);
    for (const fr of freqs) {
      for (const det of [-6, 6]) {
        const o = ctx.createOscillator();
        o.type = type; o.frequency.value = fr; o.detune.value = det;
        o.connect(f);
        o.start();
        this.nodes.push(o);
      }
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = lfoRate;
    const lg = ctx.createGain();
    lg.gain.value = cutoff * 0.4;
    lfo.connect(lg); lg.connect(f.frequency);
    lfo.start();
    this.nodes.push(lfo);
  }

  /** Repeating random event. */
  every(minS: number, maxS: number, fn: () => void, initial = true) {
    const loop = () => {
      if (this.stopped) return;
      try { fn(); } catch { /* ignore */ }
      this.timers.push(window.setTimeout(loop, (minS + Math.random() * (maxS - minS)) * 1000));
    };
    this.timers.push(window.setTimeout(loop, (initial ? Math.random() * maxS : minS) * 1000));
  }

  private envGain(peak: number, attack: number, decay: number, reverb = 0.4) {
    const ctx = this.ctx, t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(this.out);
    this.send(g, reverb);
    return g;
  }

  tone(type: OscillatorType, f0: number, f1: number, peak: number, attack: number, decay: number, reverb = 0.4) {
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + attack + decay);
    o.connect(this.envGain(peak, attack, decay, reverb));
    o.start(t);
    o.stop(t + attack + decay + 0.1);
  }

  burst(type: BiquadFilterType, freq: number, q: number, peak: number, attack: number, decay: number, reverb = 0.2, freqEnd?: number) {
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + attack + decay);
    src.connect(f);
    f.connect(this.envGain(peak, attack, decay, reverb));
    src.start(t, Math.random());
    src.stop(t + attack + decay + 0.1);
  }

  /** Karplus–Strong plucked string. */
  pluck(freq: number, peak: number, decaySeconds = 2.5, brightness = 0.5, reverb = 0.5) {
    const ctx = this.ctx;
    const key = Math.round(freq * 10) + brightness;
    let buf = this.ksCache.get(key);
    if (!buf) {
      const len = Math.floor(ctx.sampleRate * decaySeconds);
      buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      const period = Math.max(2, Math.round(ctx.sampleRate / freq));
      const ring = new Float32Array(period);
      for (let i = 0; i < period; i++) ring[i] = Math.random() * 2 - 1;
      const damp = 0.5 + brightness * 0.004;
      for (let i = 0; i < len; i++) {
        const k = i % period, n = (i + 1) % period;
        const v = ring[k];
        d[i] = v;
        ring[k] = (v + ring[n]) * damp * 0.996;
      }
      this.ksCache.set(key, buf);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = peak;
    src.connect(g); g.connect(this.out);
    this.send(g, reverb);
    src.start();
  }

  /** Bell with inharmonic partials. */
  bell(freq: number, peak: number, decay = 4, reverb = 0.7) {
    for (const [ratio, amp] of [[1, 1], [2.0, 0.5], [2.76, 0.35], [5.4, 0.2], [8.93, 0.08]] as const) {
      this.tone('sine', freq * ratio, freq * ratio, peak * amp, 0.004, decay / Math.sqrt(ratio), reverb);
    }
  }

  start(fade: number) {
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(0, t);
    this.out.gain.linearRampToValueAtTime(1, t + fade);
  }

  stop(fade: number) {
    this.stopped = true;
    for (const id of this.timers) clearTimeout(id);
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0, t + fade);
    window.setTimeout(() => {
      for (const n of this.nodes) { try { n.stop(); } catch { /* already stopped */ } }
      this.out.disconnect();
    }, (fade + 0.2) * 1000);
  }
}

const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export function buildAmbience(id: ArenaId, ctx: AudioContext, bus: AudioNode, reverb: AudioNode, noise: AudioBuffer): Ambience {
  const b = new Builder(ctx, bus, reverb, noise);
  switch (id) {
    case 'esports': {
      // Crowd murmur, synth pad, occasional cheer swells and a soft pulse.
      b.noiseBed('bandpass', 700, 0.6, 0.22, { rate: 0.13, gainDepth: 0.35, freqDepth: 200 }, 0.3);
      b.noiseBed('bandpass', 1600, 1.2, 0.06, { rate: 0.31, gainDepth: 0.5 }, 0.2);
      b.drone([midi(38), midi(45), midi(50)], 'sawtooth', 0.025, 500, 0.05, 0.5);
      b.every(9, 18, () => b.burst('bandpass', 900, 0.7, 0.18, 1.2, 2.2, 0.5, 1500));
      b.every(2.2, 2.2, () => b.tone('sine', 55, 45, 0.08, 0.01, 0.4, 0.1), false);
      break;
    }
    case 'traditional': {
      b.noiseBed('lowpass', 260, 0.5, 0.12, { rate: 0.05, gainDepth: 0.2 }, 0.1);
      b.every(0.05, 0.4, () => b.burst('highpass', 2500 + Math.random() * 3000, 1.5, 0.05 + Math.random() * 0.08, 0.001, 0.02 + Math.random() * 0.05, 0.1));
      b.every(1, 1, () => b.tone('triangle', 2400, 2300, 0.015, 0.001, 0.03, 0.2), false);
      b.every(14, 26, () => b.burst('lowpass', 600, 0.6, 0.08, 0.4, 1.4, 0.3, 200));
      break;
    }
    case 'japan': {
      const scale = [62, 63, 67, 69, 70, 74, 75, 79]; // In scale on D
      b.noiseBed('bandpass', 500, 0.5, 0.12, { rate: 0.06, gainDepth: 0.5, freqDepth: 260 }, 0.3);
      b.every(2.5, 6, () => {
        b.pluck(midi(pick(scale)), 0.22, 3, 0.6, 0.6);
        if (Math.random() < 0.35) setTimeout(() => b.pluck(midi(pick(scale)), 0.15, 3, 0.6, 0.6), 220);
      });
      b.every(20, 40, () => b.bell(midi(43), 0.12, 7, 0.9));
      b.every(6, 14, () => b.tone('sine', 3200, 4200, 0.02, 0.05, 0.15, 0.3)); // distant bird
      break;
    }
    case 'india': {
      // Tanpura cycle Pa–Sa–Sa–Sa on C#, plus warm wind and temple bells.
      const sa = midi(49), pa = midi(44);
      let step = 0;
      b.every(0.85, 0.85, () => {
        const f = step % 4 === 0 ? pa : step % 4 === 3 ? sa / 2 : sa;
        b.pluck(f, 0.2, 4, 0.2, 0.6);
        b.pluck(f * 2, 0.06, 3, 0.2, 0.6);
        step++;
      }, false);
      b.noiseBed('bandpass', 420, 0.4, 0.08, { rate: 0.05, gainDepth: 0.5, freqDepth: 150 }, 0.2);
      b.every(10, 22, () => b.bell(midi(pick([73, 76, 80])), 0.07, 3.5, 0.7));
      break;
    }
    case 'usa': {
      b.noiseBed('lowpass', 180, 0.6, 0.2, { rate: 0.04, gainDepth: 0.3 }, 0.1);
      b.noiseBed('bandpass', 900, 0.8, 0.04, { rate: 0.09, gainDepth: 0.7 }, 0.3);
      b.every(5, 11, () => b.burst('bandpass', 300, 0.8, 0.09, 1.0, 2.0, 0.3, 700)); // passing car
      b.every(18, 35, () => { b.tone('sine', 620, 880, 0.03, 1.2, 1.6, 0.8); }); // distant siren
      b.every(25, 50, () => b.tone('sawtooth', 98, 96, 0.03, 0.3, 2.5, 0.8)); // harbour horn
      break;
    }
    case 'egypt': {
      const hijaz = [62, 63, 66, 67, 69, 70, 72, 74];
      b.noiseBed('bandpass', 380, 0.5, 0.2, { rate: 0.08, gainDepth: 0.7, freqDepth: 220 }, 0.3);
      b.noiseBed('highpass', 4000, 0.5, 0.025, { rate: 0.21, gainDepth: 0.8 }, 0.1);
      b.drone([midi(38)], 'triangle', 0.03, 300, 0.03, 0.5);
      b.every(3, 7, () => b.pluck(midi(pick(hijaz)), 0.16, 2.5, 0.4, 0.6));
      break;
    }
    case 'royal': {
      b.noiseBed('lowpass', 300, 0.5, 0.08, { rate: 0.04, gainDepth: 0.2 }, 0.6);
      b.every(0.08, 0.6, () => b.burst('highpass', 3000, 1.2, 0.025, 0.001, 0.03, 0.2));
      const chords = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
      let ci = 0;
      b.every(9, 9, () => {
        for (const n of chords[ci % chords.length]) b.tone('sine', midi(n), midi(n), 0.025, 2.5, 5, 0.9);
        ci++;
      });
      b.every(4, 9, () => b.pluck(midi(pick([72, 74, 76, 79, 81, 84])), 0.1, 2.5, 0.8, 0.8)); // harp
      break;
    }
    case 'shadow': {
      b.drone([55, 82.4, 110 * 0.98], 'sine', 0.06, 260, 0.06, 0.6);
      b.noiseBed('bandpass', 260, 4, 0.06, { rate: 0.11, gainDepth: 0.4, freqDepth: 120 }, 0.6); // portal hum
      b.every(2, 6, () => { const f = 1200 + Math.random() * 1400; b.tone('sine', f, f * 0.55, 0.06, 0.002, 0.12, 0.9); }); // drip
      b.every(16, 30, () => b.tone('sine', 50, 32, 0.25, 0.05, 2.5, 0.7)); // deep boom
      b.every(8, 15, () => b.burst('bandpass', 1800, 6, 0.05, 1.5, 2, 0.8, 600)); // whisper sweep
      break;
    }
  }
  return b;
}
