import { LineOptions, LiveryId, PlaneModelId, SaveProgress } from './types';

const STORAGE_KEY = 'skypilot_3d_save_v2';
const LEGACY_STORAGE_KEY = 'skypilot_3d_save_v1';

export const DEFAULT_LINE_OPTIONS: LineOptions = {
  routeLine: 'dashed',
  approachLine: 'ils-corridor',
  trailLine: 'ribbon',
  hudLines: 'horizon',
};

export const DEFAULT_PROGRESS: SaveProgress = {
  totalCoins: 0,
  unlockedLevels: ['coral-bay'],
  unlockedPlanes: ['cetus'],
  unlockedLiveries: ['cobalt'],
  selectedPlane: 'cetus',
  selectedLivery: 'cobalt',
  selectedLevelId: 'coral-bay',
  highScores: {},
  bestGrades: {},
  settings: {
    soundEnabled: true,
    invertPitch: false,
    sensitivity: 1.0,
    showTouchControls: true,
    lineOptions: { ...DEFAULT_LINE_OPTIONS },
  },
};

export function loadProgress(): SaveProgress {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_PROGRESS);
    const parsed = JSON.parse(raw) as Partial<SaveProgress>;
    const isV2 = Boolean(window.localStorage.getItem(STORAGE_KEY));

    const parsedLines = parsed.settings?.lineOptions;
    const lineOptions: LineOptions = {
      routeLine: parsedLines?.routeLine ?? DEFAULT_LINE_OPTIONS.routeLine,
      approachLine: parsedLines?.approachLine ?? DEFAULT_LINE_OPTIONS.approachLine,
      trailLine: parsedLines?.trailLine ?? DEFAULT_LINE_OPTIONS.trailLine,
      hudLines: parsedLines?.hudLines ?? DEFAULT_LINE_OPTIONS.hudLines,
    };

    return {
      totalCoins: typeof parsed.totalCoins === 'number' ? Math.max(0, parsed.totalCoins) : 0,
      unlockedLevels:
        Array.isArray(parsed.unlockedLevels) && parsed.unlockedLevels.length > 0
          ? parsed.unlockedLevels
          : ['coral-bay'],
      unlockedPlanes:
        Array.isArray(parsed.unlockedPlanes) && parsed.unlockedPlanes.length > 0
          ? (parsed.unlockedPlanes as PlaneModelId[])
          : ['cetus'],
      unlockedLiveries:
        Array.isArray(parsed.unlockedLiveries) && parsed.unlockedLiveries.length > 0
          ? (parsed.unlockedLiveries as LiveryId[])
          : ['cobalt'],
      selectedPlane: parsed.selectedPlane ?? 'cetus',
      selectedLivery: parsed.selectedLivery ?? 'cobalt',
      selectedLevelId: parsed.selectedLevelId ?? 'coral-bay',
      highScores: parsed.highScores ?? {},
      bestGrades: parsed.bestGrades ?? {},
      settings: {
        soundEnabled: parsed.settings?.soundEnabled ?? true,
        invertPitch: parsed.settings?.invertPitch ?? false,
        sensitivity:
          typeof parsed.settings?.sensitivity === 'number'
            ? Math.min(1.6, Math.max(0.6, parsed.settings.sensitivity))
            : 1.0,
        showTouchControls: isV2 ? (parsed.settings?.showTouchControls ?? true) : true,
        lineOptions,
      },
    };
  } catch {
    return structuredClone(DEFAULT_PROGRESS);
  }
}

export function saveProgress(progress: SaveProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore quota/storage errors cleanly
  }
}
