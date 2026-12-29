import type { LevelDefinition } from './types';

const STORAGE_KEY = 'cylinder_tower_progress_v1';

export interface PlayerProgress {
  highestUnlockedStage: number; // 0-based index into CAMPAIGN_LEVELS
  bestScores: Record<string, number>;
  clearedLevelIds: string[];
  seenSpecialTutorials: string[]; // special brick kinds already introduced to user
  muted: boolean;
  customLevels: LevelDefinition[];
}

const DEFAULT_PROGRESS: PlayerProgress = {
  highestUnlockedStage: 0,
  bestScores: {},
  clearedLevelIds: [],
  seenSpecialTutorials: [],
  muted: false,
  customLevels: [],
};

export function loadProgress(): PlayerProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return {
      highestUnlockedStage:
        typeof parsed.highestUnlockedStage === 'number' && parsed.highestUnlockedStage >= 0
          ? parsed.highestUnlockedStage
          : 0,
      bestScores:
        parsed.bestScores && typeof parsed.bestScores === 'object' ? parsed.bestScores : {},
      clearedLevelIds: Array.isArray(parsed.clearedLevelIds) ? parsed.clearedLevelIds : [],
      seenSpecialTutorials: Array.isArray(parsed.seenSpecialTutorials)
        ? parsed.seenSpecialTutorials
        : [],
      muted: Boolean(parsed.muted),
      customLevels: Array.isArray(parsed.customLevels) ? parsed.customLevels : [],
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors in sandboxed iframes
  }
}
