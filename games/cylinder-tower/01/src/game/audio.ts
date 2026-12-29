import { renderMusic } from './music';

/**
 * Procedural Web Audio synthesizer for terracotta/ceramic tactile feedback.
 * Zero external audio file dependencies.
 */
export class TowerAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private master: GainNode | null = null;
  private music: GainNode | null = null;
  private playing = false;
  private hidden = false;
  private lastTick = -Infinity;
  private noiseBuffer: AudioBuffer | null = null;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.updateLevels();
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
    this.updateLevels();
  }

  public setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.updateLevels();
  }

  private updateLevels(): void {
    if (!this.ctx || !this.master || !this.music) return;
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted || this.hidden ? 0 : 1, now, 0.006);
    this.music.gain.setTargetAtTime(this.playing ? 1 : 0, now, 0.035);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (this.muted || this.hidden) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      let ctx: AudioContext;
      try {
        ctx = new AudioCtx();
      } catch {
        // 浏览器暂时无法分配音频设备时仍允许开始对局。
        return;
      }
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.connect(ctx.destination);
      this.music = ctx.createGain();
      this.music.gain.value = 0;
      this.music.connect(this.master);
      this.updateLevels();
      this.buildNoiseBuffer();
      if (typeof OfflineAudioContext !== 'undefined') {
        void renderMusic().then(buffer => {
          if (this.ctx !== ctx || !this.music) return;
          const loop = ctx.createBufferSource();
          loop.buffer = buffer;
          loop.loop = true;
          loop.connect(this.music);
          loop.start();
        }).catch(() => { /* 内存受限时保留即时音效。 */ });
      }
    }
    // iOS 从后台回来还可能处于 interrupted，下一次用户操作继续尝试恢复。
    if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.6);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || this.hidden || !this.ctx || this.ctx.state === 'closed') return null;
    return this.ctx;
  }

  private jitter(base: number, amount = 0.07): number {
    return base * (1 + (Math.random() * 2 - 1) * amount);
  }

  private strike(ctx: AudioContext, hz: number, endHz: number, volume: number, length: number, delay = 0): void {
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(hz, t);
    osc.frequency.exponentialRampToValueAtTime(endHz, t + length);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(volume, t + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(env).connect(this.master!);
    osc.start(t);
    osc.stop(t + length);
  }

  public playRotateTower(): void {
    const ctx = this.ensureContext();
    if (!ctx || ctx.currentTime - this.lastTick < 0.035) return;
    this.lastTick = ctx.currentTime;
    this.strike(ctx, this.jitter(530), 310, 0.16, 0.095);
    this.strike(ctx, this.jitter(1250), 920, 0.055, 0.045);
  }

  public playRotatePiece(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.strike(ctx, 520, 660, 0.13, 0.1);
    this.strike(ctx, 784, 790, 0.095, 0.12, 0.045);
  }

  public playHold(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.strike(ctx, 784, 660, 0.12, 0.12);
    this.strike(ctx, 523, 520, 0.11, 0.16, 0.07);
  }

  public playLock(isHardDrop: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 保留低频落地声，同时给手机扬声器一个清晰的中频撞击和短促回弹。
    this.strike(ctx, isHardDrop ? 680 : 520, 290, isHardDrop ? 0.23 : 0.14, 0.15);
    if (isHardDrop) this.strike(ctx, 930, 610, 0.088, 0.11, 0.052);

    // Terracotta resonant thud
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = isHardDrop ? this.jitter(145, 0.06) : this.jitter(185, 0.06);
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + (isHardDrop ? 0.12 : 0.08));

    gain.gain.setValueAtTime(isHardDrop ? 0.22 : 0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isHardDrop ? 0.14 : 0.09));

    osc.connect(gain);
    gain.connect(this.master!);
    osc.start(now);
    osc.stop(now + 0.15);

    // Subtle stone tap transient
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isHardDrop ? 780 : 1100, now);
      filter.Q.setValueAtTime(2.2, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(isHardDrop ? 0.16 : 0.07, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.master!);
      noise.start(now);
      noise.stop(now + 0.065);
    }
  }

  public playRingClear(combo: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Pentatonic ceramic chime scaling up with combo
    const scale = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const rootIdx = Math.min(scale.length - 3, Math.max(0, combo - 1));
    const notes = [scale[rootIdx], scale[rootIdx + 1], scale[rootIdx + 2]];

    notes.forEach((freq, i) => {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

      osc.connect(gain);
      gain.connect(this.master!);
      osc.start(t);
      osc.stop(t + 0.34);
    });

    // Shattering brick crumble noise burst
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.34);
      filter.Q.setValueAtTime(1.1, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.24, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.master!);
      noise.start(now);
      noise.stop(now + 0.38);
    }
  }

  public playVictory(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((freq, i) => {
      const t = now + i * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.15, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(gain);
      gain.connect(this.master!);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  public playDefeat(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [261.63, 220.0, 174.61];
    notes.forEach((freq, i) => {
      const t = now + i * 0.13;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, t);

      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.85, t + 0.24);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master!);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playSpecialEffect(kind: 'bomb' | 'laser' | 'prism' | 'gold'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (kind === 'bomb') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.34);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(680, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + 0.34);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master!);
      osc.start(now);
      osc.stop(now + 0.38);

      if (this.noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const nFilter = ctx.createBiquadFilter();
        nFilter.type = 'lowpass';
        nFilter.frequency.setValueAtTime(1250, now);
        nFilter.frequency.exponentialRampToValueAtTime(180, now + 0.38);
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.26, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
        noise.connect(nFilter);
        nFilter.connect(nGain);
        nGain.connect(this.master!);
        noise.start(now);
        noise.stop(now + 0.42);
      }
      return;
    }

    if (kind === 'laser') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(1850, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.32);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain);
      gain.connect(this.master!);
      osc.start(now);
      osc.stop(now + 0.35);
      return;
    }

    if (kind === 'prism') {
      const notes = [659.25, 830.61, 987.77, 1318.51];
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.045;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.13, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(gain);
        gain.connect(this.master!);
        osc.start(t);
        osc.stop(t + 0.3);
      });
      return;
    }

    // Gold chime
    const goldNotes = [1046.5, 1318.51, 1567.98, 2093.0];
    goldNotes.forEach((freq, idx) => {
      const t = now + idx * 0.04;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.master!);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.master = null;
      this.music = null;
      this.noiseBuffer = null;
      this.lastTick = -Infinity;
    }
  }
}
