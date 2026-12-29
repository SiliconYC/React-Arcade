import music from '../../../../docs/games/plush-isle/01/art/flight.mp3';
import buttons from '../../../../docs/games/plush-isle/01/art/buttons.mp3';
import type { Cue } from './game/flight';

// 从同一条原始音效中切出单颗绣片、连消、星砂闪响，变速时仍保留自然的尾音。
type Effect = Cue | 'page' | 'click';
const cuts: Record<Effect, [number, number, number, number]> = {
  click:  [.01, .16, 1.12, .44],
  page:   [1.89, .22, .94, .45],
  pick:   [.01, .13, 1.46, .36],
  swap:   [1.89, .2, 1.17, .5],
  return: [3.36, .41, .72, .53],
  pop:    [3.34, .67, 1.58, .92],
  unhook: [.01, .09, 1.65, .3],
  pour:   [8, 1.25, 1.35, .48],
  rewind: [6.13, .53, .85, .62],
  hint:   [6.14, .52, 1.25, .54],
  flying: [7.94, 3.8, 1.25, 1],
  wheel: [.01, .16, .78, .64],
  secondWheel: [.01, .16, 1.42, .72],
  open: [3.34, .6, 1.21, .66],
  fold: [1.89, .19, .72, .7],
  charm: [6.13, .51, 1.43, .61],
  chain: [7.98, .72, 1.63, .71],
  dock: [1.89, .4, .63, .67],
};

class Soundscape {
  private ctx?: AudioContext;
  private bus?: GainNode;
  private backing?: GainNode;
  private effects?: AudioBuffer;
  private loading?: Promise<void>;
  private quiet = false;
  private muted = false;

  // iOS 要求第一次 resume 同步发生在用户手势中。声音不可用时照样可以完成救援。
  wake() {
    if (this.muted || !window.AudioContext) return;
    if (!this.ctx) {
      const ctx = this.ctx = new AudioContext();
      this.bus = ctx.createGain();
      this.bus.connect(ctx.destination);
      this.backing = ctx.createGain();
      this.backing.gain.value = .01;
      this.backing.connect(this.bus);
      const decode = async (url: string) => {
        const data = await (await fetch(url)).arrayBuffer();
        return ctx.decodeAudioData(data);
      };
      this.loading = decode(buttons).then(buffer => { this.effects = buffer; }).catch(() => {});
      void decode(music).then(buffer => {
        const song = ctx.createBufferSource();
        song.buffer = buffer;
        song.loop = true;
        song.loopEnd = Math.min(40, buffer.duration);
        song.connect(this.backing!);
        song.start();
        this.volume();
      }).catch(() => {});
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
  }

  private volume() {
    if (!this.ctx) return;
    this.bus!.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, .028);
    this.backing!.gain.setTargetAtTime(this.quiet ? .085 : .26, this.ctx.currentTime, .19);
  }
  pause(paused: boolean) {
    this.quiet = paused;
    this.volume();
  }
  mute(muted: boolean) {
    this.muted = muted;
    this.volume();
  }
  hide() {
    if (this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {});
  }

  play = (name: Effect) => {
    const ctx = this.ctx;
    if (!ctx || this.muted || document.hidden) return;
    if (!this.effects) {
      const now = performance.now();
      void this.loading?.then(() => {
        if (this.effects && performance.now() - now < 300) this.play(name);
      });
      return;
    }
    const [offset, duration, rate, volume] = cuts[name];
    const source = ctx.createBufferSource();
    source.buffer = this.effects;
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    const t = ctx.currentTime, end = t + duration / rate;
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(volume, t + .009);
    gain.gain.setValueAtTime(volume, end - Math.min(.28, duration / rate * .4));
    gain.gain.linearRampToValueAtTime(0, end);
    source.connect(gain).connect(this.bus!);
    source.start(t, offset, duration);
    source.stop(end + .01);
  };
}
export const sound = new Soundscape();
