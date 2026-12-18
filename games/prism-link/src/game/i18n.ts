import { getPackMeta } from './levels';
import { CoursePackId, Locale } from './types';

export interface CopyBundle {
  coursePrefix: (id: number) => string;
  packLabel: (pack: CoursePackId) => string;
  linkedCount: (linked: number, total: number) => string;
  movesCount: (moves: number) => string;
  pause: string;
  draw: string;
  orbit: string;
  undo: string;
  hint: string;
  center: string;
  cubeSolved: string;
  nextCourse: string;
  replay: string;
  selectCube: string;
  titleScreen: string;
  pausedTitle: string;
  resume: string;
  restart: string;
  soundOn: string;
  soundOff: string;
  play: string;
  titleSubtitle: string;
  allCourses: string;
  solvedSummary: (done: number, total: number) => string;
  bestLabel: (moves: number, timeStr: string) => string;
  pairsLabel: (count: number) => string;
  facesLabel: string;
  back: string;
  viewResult: string;
  howToTip: string;
}

const EN_COPY: CopyBundle = {
  coursePrefix: (id) => `COURSE ${id}`,
  packLabel: (pack) => getPackMeta(pack).label,
  linkedCount: (linked, total) => `${linked}/${total} linked`,
  movesCount: (moves) => `${moves} ${moves === 1 ? 'move' : 'moves'}`,
  pause: 'Pause',
  draw: 'Draw',
  orbit: 'Orbit',
  undo: 'Undo',
  hint: 'Hint',
  center: 'Center',
  cubeSolved: 'Cube solved',
  nextCourse: 'Next course',
  replay: 'Replay',
  selectCube: 'Select Cube',
  titleScreen: 'Title screen',
  pausedTitle: 'Paused',
  resume: 'Resume',
  restart: 'Restart course',
  soundOn: 'Sound On',
  soundOff: 'Sound Off',
  play: 'Play',
  titleSubtitle: 'Connect matching color pairs across all 6 cube faces and around 90° edges.',
  allCourses: 'All (32)',
  solvedSummary: (done, total) => `${done} / ${total} solved`,
  bestLabel: (moves, timeStr) => `${moves} moves · ${timeStr}`,
  pairsLabel: (count) => `${count} pairs`,
  facesLabel: '6 faces',
  back: 'Back',
  viewResult: 'Result',
  howToTip: 'Drag from an endpoint into adjacent tiles to draw. Completed lines stay locked when orbiting — double-tap an endpoint to clear.',
};

const ZH_COPY: CopyBundle = {
  coursePrefix: (id) => `第 ${id} 关`,
  packLabel: (pack) => getPackMeta(pack).labelZh,
  linkedCount: (linked, total) => `已连 ${linked}/${total}`,
  movesCount: (moves) => `${moves} 步`,
  pause: '暂停',
  draw: '连线',
  orbit: '旋转',
  undo: '撤销',
  hint: '提示',
  center: '回正',
  cubeSolved: '魔方已解开',
  nextCourse: '下一关',
  replay: '重玩',
  selectCube: '选择魔方',
  titleScreen: '主界面',
  pausedTitle: '游戏暂停',
  resume: '继续游戏',
  restart: '重新开始',
  soundOn: '音效：开',
  soundOff: '音效：关',
  play: '开始游戏',
  titleSubtitle: '自由旋转六面立体魔方，跨过棱边将所有同色图标无交叉连通。',
  allCourses: '全部 (32)',
  solvedSummary: (done, total) => `已通关 ${done} / ${total}`,
  bestLabel: (moves, timeStr) => `${moves} 步 · ${timeStr}`,
  pairsLabel: (count) => `${count} 对`,
  facesLabel: '六面',
  back: '返回',
  viewResult: '查看结算',
  howToTip: '从彩色端点拖向相邻格子开始连线；已连通线条在旋转魔方时受防误触锁定，双击端点可单独清除。',
};

export function getCopy(locale: Locale): CopyBundle {
  return locale === 'zh' ? ZH_COPY : EN_COPY;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}
