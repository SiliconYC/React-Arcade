// 96 BPM，八小节主题与八小节变奏。五声音阶与消圈提示音共用音高。
const beat = 60 / 96;
const bars = [
  // 低音、和声、每半拍的主旋律（0 为休止）
  [48, [55, 64], [67, 0, 72, 0, 0, 76, 74, 0]],
  [43, [59, 62], [0, 0, 67, 0, 69, 0, 0, 0]],
  [45, [60, 64], [64, 0, 69, 72, 0, 0, 76, 0]],
  [41, [57, 60], [74, 0, 0, 72, 0, 0, 0, 0]],
  [48, [55, 64], [0, 67, 72, 0, 76, 0, 79, 0]],
  [40, [55, 62], [0, 0, 76, 0, 74, 0, 67, 0]],
  [41, [57, 60], [69, 0, 0, 72, 0, 0, 69, 0]],
  [43, [55, 62], [67, 0, 0, 0, 0, 0, 0, 0]],
] as const;

// 离线渲染一次，播放时用音频时钟循环，避免 WebGL 忙时节拍漂移。
export async function renderMusic(): Promise<AudioBuffer> {
  const rate = 24000;
  const ctx = new OfflineAudioContext(1, 16 * 4 * beat * rate, rate);
  function note(midi: number, at: number, length: number, volume: number, type: OscillatorType = 'sine') {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(volume, at + 0.009);
    env.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(env).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + length);
  }

  for (let bar = 0; bar < 16; bar++) {
    const [root, chord, melody] = bars[bar % bars.length];
    const start = bar * 4 * beat;
    const variation = bar >= 8;
    note(root, start, 1.18, 0.064, 'triangle');
    note(root + 7, start + 2 * beat, 0.78, 0.033, 'triangle');
    for (const pitch of chord) {
      note(pitch, start + 0.5 * beat, 1.35, 0.03);
      note(pitch, start + 2.75 * beat, 0.74, 0.022);
    }
    melody.forEach((pitch, step) => {
      if (!pitch) return;
      const t = start + step * beat / 2;
      const key = variation && step < 4 ? pitch - 12 : pitch;
      note(key, t, 0.76, 0.048);
      note(key + 12, t, 0.18, 0.014, 'triangle');
      note(key, t + 0.75 * beat, 0.55, 0.011);
    });
    if (variation) {
      for (const offbeat of [1, 3]) {
        note(chord[0] + 12, start + offbeat * beat, 0.16, 0.019, 'triangle');
      }
    }
  }
  return ctx.startRendering();
}
