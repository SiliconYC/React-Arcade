// Procedural Web Audio synthesizer for tactile puzzle sound feedback

class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  // Warm pentatonic frequencies (C5, D5, E5, G5, A5, C6, D6, E6, G6)
  private readonly scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    gainPeak: number,
    type: OscillatorType = 'sine',
    delay = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /** Soft marimba pluck rising with path length */
  public playStep(pathLength: number): void {
    const idx = Math.min(Math.max(0, pathLength - 1), this.scale.length - 1);
    const freq = this.scale[idx];
    this.playTone(freq, 0.14, 0.13, 'triangle', 0);
    this.playTone(freq * 2, 0.07, 0.035, 'sine', 0);
  }

  /** Gentle muted tap when backtracking */
  public playBacktrack(pathLength: number): void {
    const idx = Math.min(Math.max(0, pathLength - 1), this.scale.length - 1);
    const freq = this.scale[idx] * 0.85;
    this.playTone(freq, 0.09, 0.07, 'sine', 0);
  }

  /** Tactile pickup click when touching a node */
  public playPickup(): void {
    this.playTone(392.0, 0.09, 0.09, 'triangle', 0);
  }

  /** Warm harmonic chord when a color pair connects */
  public playLink(): void {
    this.playTone(523.25, 0.28, 0.12, 'triangle', 0);
    this.playTone(659.25, 0.3, 0.11, 'triangle', 0.055);
    this.playTone(783.99, 0.36, 0.11, 'sine', 0.11);
  }

  /** Celebratory arpeggio when the entire cube is solved */
  public playSolved(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((n, i) => {
      this.playTone(n, 0.48, 0.12, 'triangle', i * 0.075);
      this.playTone(n * 1.5, 0.32, 0.035, 'sine', i * 0.075 + 0.02);
    });
  }

  /** Soft UI click for undo / hint / mode toggle */
  public playClick(): void {
    this.playTone(440, 0.06, 0.06, 'sine', 0);
  }
}

export const soundEngine = new SoundEngine();
