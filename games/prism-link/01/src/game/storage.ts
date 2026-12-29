import { CourseRecord } from './types';

// Layouts changed. Leave v1 intact for rollback, inherit only preferences.
const STORAGE_KEY = 'prism_link_save_v2';

export interface SavedProgress {
  lastCourseId: number;
  records: Record<number, CourseRecord>;
  soundEnabled: boolean;
}

const DEFAULT_PROGRESS: SavedProgress = {
  lastCourseId: 1,
  records: {},
  soundEnabled: true,
};

export function loadProgress(): SavedProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const legacy = JSON.parse(window.localStorage.getItem('prism_link_save_v1') || '{}');
      return { ...DEFAULT_PROGRESS, soundEnabled: legacy?.soundEnabled !== false };
    }
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    const id = parsed.lastCourseId ?? 1;
    return {
      lastCourseId: Number.isInteger(id) && id >= 1 && id <= 32 ? id : 1,
      records: parsed.records && typeof parsed.records === 'object' ? parsed.records : {},
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(progress: SavedProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore quota or storage unavailability
  }
}

export function recordCourseSolve(
  progress: SavedProgress,
  courseId: number,
  moves: number,
  timeSec: number,
): SavedProgress {
  const prev = progress.records[courseId];
  const updated: CourseRecord = {
    bestMoves: prev ? Math.min(prev.bestMoves, moves) : moves,
    bestTimeSec: prev ? Math.min(prev.bestTimeSec, timeSec) : timeSec,
    solvedCount: (prev?.solvedCount ?? 0) + 1,
  };
  const next: SavedProgress = {
    ...progress,
    lastCourseId: courseId,
    records: {
      ...progress.records,
      [courseId]: updated,
    },
  };
  saveProgress(next);
  return next;
}
