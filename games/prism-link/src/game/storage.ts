import { CourseRecord, Locale } from './types';

const STORAGE_KEY = 'prism_link_save_v1';

export interface SavedProgress {
  lastCourseId: number;
  records: Record<number, CourseRecord>;
  soundEnabled: boolean;
  locale: Locale;
}

const DEFAULT_PROGRESS: SavedProgress = {
  lastCourseId: 14, // Launch straight into Course 14 · Split Prism on first visit
  records: {},
  soundEnabled: true,
  locale: 'en',
};

export function loadProgress(): SavedProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    return {
      lastCourseId: typeof parsed.lastCourseId === 'number' ? parsed.lastCourseId : 14,
      records: parsed.records && typeof parsed.records === 'object' ? parsed.records : {},
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      locale: parsed.locale === 'zh' ? 'zh' : 'en',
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
