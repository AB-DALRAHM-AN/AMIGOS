import type { SoundEngine } from './sfx';

// Egyptian Hijaz Maqam scale frequencies (D Hijaz: D, Eb, F#, G, A, Bb, C, D)
const HIJAZ_SCALE = [146.83, 155.56, 185.0, 196.0, 220.0, 233.08, 261.63, 293.66];
const MELODY_PATTERN = [0, 2, 3, 4, 3, 2, 1, 0, 4, 5, 4, 3, 2, 3, 1, 0];
const BASS_PATTERN = [0, 0, 4, 0, 1, 1, 4, 0];

export class AdaptiveMusicEngine {
  private timerId: number | null = null;
  private step = 0;
  private intense = false;
  private active = false;

  constructor(private readonly sfx: SoundEngine) {}

  setIntensity(intense: boolean): void {
    this.intense = intense;
  }

  start(): void {
    if (this.active) return;
    this.active = true;
    this.scheduleNext();
  }

  stop(): void {
    this.active = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  private scheduleNext(): void {
    if (!this.active) return;
    const stepMs = this.intense ? 155 : 195;
    this.tick();
    this.timerId = window.setTimeout(() => this.scheduleNext(), stepMs);
  }

  private tick(): void {
    if (this.sfx.isMuted()) return;
    const graph = this.sfx.getAudioGraph();
    if (!graph) return;
    const { ctx, bgmGain } = graph;
    const t = ctx.currentTime;

    const bassIdx = BASS_PATTERN[this.step % BASS_PATTERN.length];
    const bassFreq = HIJAZ_SCALE[bassIdx] * 0.5;
    this.playNote(ctx, bgmGain, bassFreq, 0.14, 'triangle', 0.14, t);

    // Darbuka-style rhythmic accent on off-beats
    if (this.step % 2 === 0 || (this.intense && this.step % 4 === 3)) {
      const percFreq = this.step % 4 === 0 ? 110 : 320;
      this.playNote(ctx, bgmGain, percFreq, 0.055, 'sine', this.intense ? 0.12 : 0.08, t);
    }

    // Hijaz oud/synth melody
    if (this.step % 2 === 0 || this.intense) {
      const melIdx = MELODY_PATTERN[this.step % MELODY_PATTERN.length];
      const melFreq = HIJAZ_SCALE[melIdx] * (this.intense ? 2 : 1);
      this.playNote(ctx, bgmGain, melFreq, 0.15, 'sawtooth', this.intense ? 0.055 : 0.038, t);
    }

    this.step++;
  }

  private playNote(
    ctx: AudioContext,
    dest: GainNode,
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    t: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(t);
    osc.stop(t + dur);
  }
}
