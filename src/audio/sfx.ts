import type { SfxName } from '../types/game';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private muted = false;

  private masterVol = 0.85;
  private sfxVol = 0.9;
  private bgmVol = 0.55;
  private voiceVol = 0.85;

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.syncGains();
    return this.muted;
  }

  setVolumes(master: number, sfx: number, bgm: number, voice: number): void {
    this.masterVol = Math.max(0, Math.min(1, master));
    this.sfxVol = Math.max(0, Math.min(1, sfx));
    this.bgmVol = Math.max(0, Math.min(1, bgm));
    this.voiceVol = Math.max(0, Math.min(1, voice));
    this.syncGains();
  }

  getAudioGraph(): { ctx: AudioContext; bgmGain: GainNode } | null {
    const ctx = this.ensure();
    if (!ctx || !this.bgmGain) return null;
    return { ctx, bgmGain: this.bgmGain };
  }

  private syncGains(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.bgmGain || !this.voiceGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setValueAtTime(this.muted ? 0 : this.masterVol, now);
    this.sfxGain.gain.setValueAtTime(this.sfxVol, now);
    this.bgmGain.gain.setValueAtTime(this.bgmVol, now);
    this.voiceGain.gain.setValueAtTime(this.voiceVol, now);
  }

  private ensure(): AudioContext | null {
    if (!this.ctx && typeof window !== 'undefined') {
      const WinAC = window as Window & { webkitAudioContext?: typeof AudioContext };
      const AC = window.AudioContext || WinAC.webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.bgmGain = this.ctx.createGain();
        this.voiceGain = this.ctx.createGain();
        this.sfxGain.connect(this.masterGain);
        this.bgmGain.connect(this.masterGain);
        this.voiceGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.syncGains();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType = 'square',
    vol = 0.12,
    slide: number | null = null,
    delay = 0,
    bus: 'sfx' | 'voice' = 'sfx'
  ): void {
    if (this.muted) return;
    const c = this.ensure();
    if (!c || !this.sfxGain || !this.voiceGain) return;
    const jitter = 0.97 + Math.random() * 0.06;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq * jitter, t);
    if (slide !== null) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide * jitter), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(bus === 'voice' ? this.voiceGain : this.sfxGain);
    o.start(t);
    o.stop(t + dur);
  }

  private noise(dur: number, vol = 0.14): void {
    if (this.muted) return;
    const c = this.ensure();
    if (!c || !this.sfxGain) return;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    src.connect(g);
    g.connect(this.sfxGain);
    src.start();
  }

  play(sound: SfxName, arg = 1): void {
    switch (sound) {
      case 'jab':
        this.tone(320, 0.08, 'triangle', 0.11, 140);
        this.noise(0.05, 0.08);
        break;
      case 'heavy':
        this.tone(165, 0.17, 'sawtooth', 0.15, 62);
        this.noise(0.13, 0.17);
        break;
      case 'block':
        this.tone(620, 0.07, 'square', 0.09, 420);
        break;
      case 'locked':
        this.tone(140, 0.07, 'square', 0.06, 100);
        break;
      case 'throwProp':
        this.tone(260, 0.12, 'triangle', 0.12, 520);
        this.noise(0.08, 0.09);
        break;
      case 'clang':
        this.tone(520, 0.14, 'square', 0.14, 180);
        this.noise(0.14, 0.18);
        break;
      case 'rage':
        this.tone(95, 0.42, 'sawtooth', 0.18, 280, 0, 'voice');
        this.tone(190, 0.38, 'square', 0.1, 440, 0.06);
        break;
      case 'horn':
        this.tone(420, 0.14, 'sawtooth', 0.12, 410, 0);
        this.tone(520, 0.14, 'sawtooth', 0.11, 510, 0);
        this.tone(420, 0.22, 'sawtooth', 0.13, 410, 0.2);
        this.tone(520, 0.22, 'sawtooth', 0.12, 510, 0.2);
        break;
      case 'pickup':
        this.tone(523, 0.09, 'triangle', 0.13, null, 0);
        this.tone(659, 0.09, 'triangle', 0.13, null, 0.08);
        this.tone(784, 0.18, 'triangle', 0.14, null, 0.16);
        break;
      case 'tagSwap':
        this.tone(300, 0.14, 'sine', 0.14, 720);
        break;
      case 'megaphone':
        this.tone(580, 0.12, 'sawtooth', 0.16, 860, 0, 'voice');
        this.tone(820, 0.32, 'sawtooth', 0.18, 420, 0.1, 'voice');
        this.noise(0.28, 0.2);
        break;
      case 'paintSplash':
        this.tone(240, 0.12, 'sine', 0.15, 620);
        this.noise(0.16, 0.18);
        break;
      case 'clapper':
        this.noise(0.07, 0.25);
        this.tone(950, 0.05, 'square', 0.16, 300, 0);
        this.tone(220, 0.42, 'sawtooth', 0.15, 660, 0.14);
        break;
      case 'charisma':
        [587, 740, 880, 1175].forEach((n, i) => this.tone(n, 0.12, 'triangle', 0.12, n * 1.04, i * 0.055));
        break;
      case 'barbellSlam':
        this.tone(88, 0.48, 'sawtooth', 0.22, 34);
        this.noise(0.38, 0.26);
        break;
      case 'auditStamp':
        this.noise(0.09, 0.22);
        this.tone(150, 0.16, 'square', 0.16, 75);
        break;
      case 'vipCard':
        [440, 554, 659, 880].forEach((n, i) => this.tone(n, 0.28, 'sawtooth', 0.13, n, i * 0.08));
        this.tone(110, 0.55, 'triangle', 0.2, 55, 0.24);
        break;
      case 'bigHand':
        this.tone(110, 0.28, 'sawtooth', 0.18, 42);
        this.noise(0.22, 0.22);
        break;
      case 'song': {
        const notes = [330, 349, 415, 440, 415, 349, 330];
        notes.forEach((n, i) => this.tone(n, 0.14, 'sawtooth', 0.09, n * 0.98, i * 0.1, 'voice'));
        break;
      }
      case 'hack':
        for (let i = 0; i < 8; i++) {
          this.tone(480 + (i % 4) * 240, 0.06, 'square', 0.08, null, i * 0.05);
        }
        this.tone(160, 0.48, 'sawtooth', 0.16, 880, 0.42);
        break;
      case 'parry':
        this.tone(980, 0.09, 'triangle', 0.18, 1680);
        this.tone(1480, 0.18, 'sine', 0.14, 1980, 0.04);
        this.noise(0.05, 0.12);
        break;
      case 'clashStart':
        this.tone(360, 0.16, 'sawtooth', 0.16, 780);
        this.tone(720, 0.22, 'square', 0.12, 1120, 0.05);
        this.noise(0.12, 0.18);
        break;
      case 'clashTick':
        this.tone(arg > 0 ? 640 : 480, 0.045, 'square', 0.09, arg > 0 ? 820 : 360);
        break;
      case 'clashWin':
        [523, 659, 784, 1046].forEach((n, i) => this.tone(n, 0.14, 'sawtooth', 0.14, n * 1.05, i * 0.045));
        this.noise(0.18, 0.2);
        break;
      case 'ko':
        this.tone(140, 0.55, 'sawtooth', 0.2, 38, 0, 'voice');
        this.noise(0.45, 0.25);
        break;
      case 'round':
        this.tone(440, 0.12, 'triangle', 0.12, null, 0, 'voice');
        this.tone(660, 0.22, 'triangle', 0.14, null, 0.14, 'voice');
        break;
      case 'dash':
        this.noise(0.08, 0.09);
        this.tone(240, 0.09, 'triangle', 0.07, 460);
        break;
      case 'grab':
        this.tone(190, 0.14, 'square', 0.13, 95);
        this.noise(0.09, 0.13);
        break;
      case 'throwTech':
        this.tone(740, 0.1, 'triangle', 0.16, 1280);
        this.noise(0.08, 0.15);
        break;
      case 'guardCrush':
        this.tone(140, 0.35, 'sawtooth', 0.22, 48);
        this.noise(0.28, 0.24);
        break;
      case 'armor':
        this.tone(310, 0.12, 'square', 0.15, 220);
        this.noise(0.06, 0.12);
        break;
      case 'overhead':
        this.tone(240, 0.14, 'sawtooth', 0.14, 110);
        break;
      case 'lowHit':
        this.tone(180, 0.11, 'triangle', 0.13, 85);
        break;
      case 'counterHit':
        this.tone(540, 0.08, 'sawtooth', 0.16, 820);
        this.tone(130, 0.22, 'triangle', 0.18, 55, 0.02);
        break;
      case 'uiClick':
        this.tone(640, 0.04, 'triangle', 0.06, 780);
        break;
    }
  }
}
