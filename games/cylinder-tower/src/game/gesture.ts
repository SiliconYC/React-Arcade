type Sample = Pick<PointerEvent, 'pointerId' | 'clientX' | 'clientY' | 'timeStamp'>;

const COLUMN = 28;
const TAP_RADIUS = 16;
const DROP_DISTANCE = 56;
const INITIAL_WINDOW_MS = 40;

export class TowerGesture {
  private axis: 'horizontal' | 'vertical' | null = null;
  private canTap = true;
  private anchorX: number;

  constructor(private readonly start: Sample) {
    this.anchorX = start.clientX;
  }

  owns(event: Sample) {
    return event.pointerId === this.start.pointerId;
  }

  // 横向每跨一格立即反馈。起手的几帧可能只是拇指划弧，先保留位移再决定是否转塔。
  update(event: Sample, ending: boolean): number | 'rotate' | 'drop' | null {
    const x = Math.abs(event.clientX - this.start.clientX);
    const dy = event.clientY - this.start.clientY;
    const y = Math.abs(dy);
    const elapsed = event.timeStamp - this.start.timeStamp;
    if (Math.hypot(x, y) >= TAP_RADIUS) this.canTap = false;

    if (!this.axis) {
      if (y >= TAP_RADIUS && y >= x * 1.2) {
        this.axis = 'vertical';
      } else if (x >= COLUMN && x >= y * 1.6 && (ending || elapsed >= INITIAL_WINDOW_MS)) {
        this.axis = 'horizontal';
      }
    }

    if (this.axis === 'horizontal') {
      const steps = Math.trunc((event.clientX - this.anchorX) / COLUMN);
      this.anchorX += steps * COLUMN;
      return steps ? -steps : null;
    }

    if (!ending) return null;
    // 抬手也采样，覆盖快速甩动只有 down / up 的情况。斜向不明确时避免不可撤销的瞬降。
    const quickFlick = dy >= 40 && elapsed <= 160 && dy >= x * 1.5;
    if (this.axis === 'vertical' && dy >= x && (dy >= DROP_DISTANCE || quickFlick)) {
      return 'drop';
    }
    return this.canTap ? 'rotate' : null;
  }
}
