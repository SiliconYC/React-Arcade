type Sample = Pick<PointerEvent, 'pointerId' | 'clientX' | 'clientY' | 'timeStamp'>;

const COLUMN = 28;
const TAP_RADIUS = 16;
const INITIAL_WINDOW_MS = 40;

export class TowerGesture {
  public previewRows = 0;
  private turning = false;
  private canTap = true;
  private anchorX: number;
  private pivot: Sample;
  private recent: Sample[];

  constructor(private readonly start: Sample) {
    this.anchorX = start.clientX;
    this.pivot = start;
    this.recent = [start];
  }

  owns(event: Sample) {
    return event.pointerId === this.start.pointerId;
  }

  update(event: Sample, ending: boolean): number | 'rotate' | 'drop' | null {
    const x = Math.abs(event.clientX - this.start.clientX);
    const dy = event.clientY - this.start.clientY;
    const elapsed = event.timeStamp - this.start.timeStamp;
    if (Math.hypot(x, dy) >= TAP_RADIUS) this.canTap = false;

    // 下滑不锁轴。持续向下时刷新拐点，横移时从拐点累计，慢速修正也能转塔。
    if (!this.turning) {
      const width = Math.abs(event.clientX - this.pivot.clientX);
      const height = Math.abs(event.clientY - this.pivot.clientY);
      if (height >= 10 && width < height * 1.4) {
        this.pivot = event;
      } else if (width >= COLUMN && (ending || elapsed >= INITIAL_WINDOW_MS)) {
        this.turning = true;
        this.anchorX = this.pivot.clientX;
      }
    }
    // 跟手反馈无需等到甩落阈值。只预览明确的向下拖动，不干预原有的改向判断。
    this.previewRows = !ending && !this.turning && dy >= TAP_RADIUS && dy >= 1.35 * x
      ? Math.min(6, (dy - 8) / COLUMN) : 0;
    if (this.turning) {
      const steps = Math.trunc((event.clientX - this.anchorX) / COLUMN);
      this.anchorX += steps * COLUMN;
      return steps ? -steps : null;
    }

    // 保留速度窗口边界前的一个采样，兼容只有按下和抬起两次事件的快甩。
    while (this.recent.length > 1 && event.timeStamp - this.recent[1].timeStamp >= 100) {
      this.recent.shift();
    }
    if (!ending) {
      this.recent.push(event);
      return null;
    }
    if (this.canTap) return 'rotate';

    // 未满一格的横向修正也取消硬降。停住、慢拖、回拉都不应在松手时锁砖。
    for (const point of this.recent) {
      const width = Math.abs(event.clientX - point.clientX);
      if (point.clientY - event.clientY >= 10) return null;
      if (width >= 12 && width > Math.abs(event.clientY - point.clientY) * 1.2) return null;
    }
    const from = this.recent[0];
    const fall = event.clientY - from.clientY;
    const dt = event.timeStamp - from.timeStamp;
    const last = this.recent[this.recent.length - 1];
    if (event.timeStamp - last.timeStamp >= 90 && event.clientY - last.clientY < 10) return null;
    return dy >= 60 && dy >= x * 1.55 && fall >= 0.5 * dt &&
      fall >= 1.3 * Math.abs(event.clientX - from.clientX) ? 'drop' : null;
  }
}
