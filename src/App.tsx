import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlightHud } from './components/FlightHud';
import { HangarModal } from './components/HangarModal';
import { PauseModal } from './components/PauseModal';
import { ResultsModal } from './components/ResultsModal';
import { SettingsModal } from './components/SettingsModal';
import { TitleOverlay } from './components/TitleOverlay';
import { TouchControls } from './components/TouchControls';
import { AudioEngine } from './game/audio';
import { LEVELS, getLevelById } from './game/catalog';
import { SkyPilotEngine } from './game/flightEngine';
import { loadProgress, saveProgress } from './game/storage';
import {
  FlightInputState,
  GamePhase,
  GameSettings,
  HudTelemetry,
  LandingResult,
  LineOptions,
  LiveryId,
  PlaneModelId,
  SaveProgress,
} from './game/types';

const INITIAL_TELEMETRY: HudTelemetry = {
  speedKts: 89,
  altitudeM: 115,
  distanceM: 1550,
  progress: 0,
  throttle: 0.72,
  airbrake: false,
  pitchDeg: 0,
  bankDeg: 0,
  headingDeg: 0,
  coinsCollected: 0,
  totalCoinsInLevel: 23,
  gatesCleared: 0,
  totalGatesInLevel: 5,
  score: 0,
  stallWarning: false,
  guidance: {
    inApproachZone: false,
    lateralOffset: 0,
    glideDeviation: 0,
    speedStatus: 'ideal',
    alignmentOk: true,
    stabilityOk: true,
    onGround: false,
  },
};

const GRADE_RANK: Record<string, number> = { S: 5, A: 4, B: 3, C: 2, F: 1 };

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SkyPilotEngine | null>(null);
  const audioRef = useRef<AudioEngine | null>(null);

  const [progress, setProgress] = useState<SaveProgress>(() => loadProgress());
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const [phase, setPhase] = useState<GamePhase>('menu');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const [ready, setReady] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<HudTelemetry>(INITIAL_TELEMETRY);
  const [landingResult, setLandingResult] = useState<LandingResult | null>(null);
  const [showHangar, setShowHangar] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const isTouchDevice = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0
    );
  }, []);

  const currentLevel = useMemo(
    () => getLevelById(progress.selectedLevelId),
    [progress.selectedLevelId],
  );

  const hasNextLevel = useMemo(() => {
    const idx = LEVELS.findIndex((l) => l.id === progress.selectedLevelId);
    return idx >= 0 && idx < LEVELS.length - 1;
  }, [progress.selectedLevelId]);

  const updateProgress = useCallback((updater: (prev: SaveProgress) => SaveProgress) => {
    setProgress((prev) => {
      const next = updater(prev);
      saveProgress(next);
      return next;
    });
  }, []);

  const handleLandingComplete = useCallback(
    (rawResult: LandingResult) => {
      const cur = progressRef.current;
      const lvlIdx = LEVELS.findIndex((l) => l.id === cur.selectedLevelId);
      const nextLvl = lvlIdx >= 0 && lvlIdx < LEVELS.length - 1 ? LEVELS[lvlIdx + 1] : null;
      const prevBest = cur.highScores[cur.selectedLevelId] ?? 0;
      const isNewBest = rawResult.success && rawResult.breakdown.totalScore > prevBest;
      const unlockedNextLevel = Boolean(
        rawResult.success && nextLvl && !cur.unlockedLevels.includes(nextLvl.id),
      );

      const finalResult: LandingResult = {
        ...rawResult,
        isNewBest,
        unlockedNextLevel,
      };

      updateProgress((prev) => {
        const nextUnlockedLevels =
          unlockedNextLevel && nextLvl
            ? [...prev.unlockedLevels, nextLvl.id]
            : prev.unlockedLevels;

        const existingGrade = prev.bestGrades[prev.selectedLevelId] ?? 'F';
        const nextGrade =
          rawResult.success &&
          (GRADE_RANK[rawResult.breakdown.grade] ?? 0) >= (GRADE_RANK[existingGrade] ?? 0)
            ? rawResult.breakdown.grade
            : existingGrade;

        return {
          ...prev,
          totalCoins: prev.totalCoins + rawResult.breakdown.coinsEarned,
          unlockedLevels: nextUnlockedLevels,
          highScores: {
            ...prev.highScores,
            [prev.selectedLevelId]: Math.max(
              prev.highScores[prev.selectedLevelId] ?? 0,
              rawResult.success ? rawResult.breakdown.totalScore : 0,
            ),
          },
          bestGrades: rawResult.success
            ? { ...prev.bestGrades, [prev.selectedLevelId]: nextGrade }
            : prev.bestGrades,
        };
      });

      setLandingResult(finalResult);
      setPhase('results');
    },
    [updateProgress],
  );

  // Initialize Three.js WebGL Engine once in isolated mount container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const audio = new AudioEngine();
    audio.setEnabled(progressRef.current.settings.soundEnabled);
    audioRef.current = audio;

    const engine = new SkyPilotEngine(mount, audio, {
      onReady: () => setReady(true),
      onError: (msg) => setWebglError(msg),
      onTelemetry: (t) => setTelemetry(t),
      onPhaseRequestPause: () => {
        setPhase((cur) => {
          if (cur === 'playing') {
            engine.setPhase('paused');
            return 'paused';
          }
          return cur;
        });
      },
      onLandingComplete: handleLandingComplete,
    });

    engine.updateSettings(progressRef.current.settings);
    engine.loadScenario(
      progressRef.current.selectedLevelId,
      progressRef.current.selectedPlane,
      progressRef.current.selectedLivery,
      'menu',
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      audio.dispose();
      engineRef.current = null;
      audioRef.current = null;
    };
  }, [handleLandingComplete]);

  // Actions
  const handleStartFlight = useCallback(() => {
    audioRef.current?.playClick();
    setLandingResult(null);
    setShowHangar(false);
    setShowSettings(false);
    const p = progressRef.current;
    engineRef.current?.loadScenario(p.selectedLevelId, p.selectedPlane, p.selectedLivery, 'playing');
    engineRef.current?.setPhase('playing');
    setPhase('playing');
  }, []);

  const handlePause = useCallback(() => {
    audioRef.current?.playClick();
    engineRef.current?.setPhase('paused');
    setPhase('paused');
  }, []);

  const handleResume = useCallback(() => {
    audioRef.current?.playClick();
    engineRef.current?.setPhase('playing');
    setPhase('playing');
  }, []);

  const handleRetry = useCallback(() => {
    audioRef.current?.playClick();
    setLandingResult(null);
    const p = progressRef.current;
    engineRef.current?.loadScenario(p.selectedLevelId, p.selectedPlane, p.selectedLivery, 'playing');
    engineRef.current?.setPhase('playing');
    setPhase('playing');
  }, []);

  const handleMainMenu = useCallback(() => {
    audioRef.current?.playClick();
    setLandingResult(null);
    setShowHangar(false);
    setShowSettings(false);
    const p = progressRef.current;
    engineRef.current?.loadScenario(p.selectedLevelId, p.selectedPlane, p.selectedLivery, 'menu');
    engineRef.current?.setPhase('menu');
    setPhase('menu');
  }, []);

  const handleSelectLevel = useCallback(
    (levelId: string) => {
      audioRef.current?.playClick();
      updateProgress((prev) => ({ ...prev, selectedLevelId: levelId }));
      const p = progressRef.current;
      engineRef.current?.loadScenario(levelId, p.selectedPlane, p.selectedLivery, 'menu');
    },
    [updateProgress],
  );

  const handleUnlockLevel = useCallback(
    (levelId: string, cost: number) => {
      audioRef.current?.playClick();
      updateProgress((prev) => {
        if (prev.totalCoins < cost || prev.unlockedLevels.includes(levelId)) return prev;
        return {
          ...prev,
          totalCoins: prev.totalCoins - cost,
          unlockedLevels: [...prev.unlockedLevels, levelId],
          selectedLevelId: levelId,
        };
      });
      const p = progressRef.current;
      engineRef.current?.loadScenario(levelId, p.selectedPlane, p.selectedLivery, 'menu');
    },
    [updateProgress],
  );

  const handleNextLevel = useCallback(() => {
    const idx = LEVELS.findIndex((l) => l.id === progressRef.current.selectedLevelId);
    if (idx < 0 || idx >= LEVELS.length - 1) return;
    const nextLvl = LEVELS[idx + 1];
    audioRef.current?.playClick();
    setLandingResult(null);
    updateProgress((prev) => ({ ...prev, selectedLevelId: nextLvl.id }));
    const p = progressRef.current;
    engineRef.current?.loadScenario(nextLvl.id, p.selectedPlane, p.selectedLivery, 'playing');
    engineRef.current?.setPhase('playing');
    setPhase('playing');
  }, [updateProgress]);

  const handleSelectPlane = useCallback(
    (planeId: PlaneModelId) => {
      audioRef.current?.playClick();
      updateProgress((prev) => ({ ...prev, selectedPlane: planeId }));
      engineRef.current?.rebuildAircraft(planeId, progressRef.current.selectedLivery);
    },
    [updateProgress],
  );

  const handleUnlockPlane = useCallback(
    (planeId: PlaneModelId, cost: number) => {
      audioRef.current?.playClick();
      updateProgress((prev) => {
        if (prev.totalCoins < cost || prev.unlockedPlanes.includes(planeId)) return prev;
        return {
          ...prev,
          totalCoins: prev.totalCoins - cost,
          unlockedPlanes: [...prev.unlockedPlanes, planeId],
          selectedPlane: planeId,
        };
      });
      engineRef.current?.rebuildAircraft(planeId, progressRef.current.selectedLivery);
    },
    [updateProgress],
  );

  const handleSelectLivery = useCallback(
    (liveryId: LiveryId) => {
      audioRef.current?.playClick();
      updateProgress((prev) => ({ ...prev, selectedLivery: liveryId }));
      engineRef.current?.rebuildAircraft(progressRef.current.selectedPlane, liveryId);
    },
    [updateProgress],
  );

  const handleUnlockLivery = useCallback(
    (liveryId: LiveryId, cost: number) => {
      audioRef.current?.playClick();
      updateProgress((prev) => {
        if (prev.totalCoins < cost || prev.unlockedLiveries.includes(liveryId)) return prev;
        return {
          ...prev,
          totalCoins: prev.totalCoins - cost,
          unlockedLiveries: [...prev.unlockedLiveries, liveryId],
          selectedLivery: liveryId,
        };
      });
      engineRef.current?.rebuildAircraft(progressRef.current.selectedPlane, liveryId);
    },
    [updateProgress],
  );

  const handleUpdateSettings = useCallback(
    (nextSettings: GameSettings) => {
      updateProgress((prev) => ({ ...prev, settings: nextSettings }));
      engineRef.current?.updateSettings(nextSettings);
    },
    [updateProgress],
  );

  const handleUpdateLineOptions = useCallback(
    (nextLines: LineOptions) => {
      const nextSettings: GameSettings = {
        ...progressRef.current.settings,
        lineOptions: nextLines,
      };
      handleUpdateSettings(nextSettings);
    },
    [handleUpdateSettings],
  );

  const handleToggleSound = useCallback(() => {
    const next = {
      ...progressRef.current.settings,
      soundEnabled: !progressRef.current.settings.soundEnabled,
    };
    handleUpdateSettings(next);
  }, [handleUpdateSettings]);

  const handleTouchInput = useCallback((partial: Partial<FlightInputState>) => {
    engineRef.current?.setTouchInput(partial);
  }, []);

  const handleThrottleDirect = useCallback((val: number) => {
    engineRef.current?.setThrottleDirect(val);
  }, []);

  // Enter / Space starts flight from Title Screen when modals are closed
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        phaseRef.current === 'menu' &&
        !showHangar &&
        !showSettings &&
        (e.code === 'Enter' || e.code === 'Space')
      ) {
        e.preventDefault();
        handleStartFlight();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleStartFlight, showHangar, showSettings]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#081322]">
      {/* Isolated WebGL Mount Container */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0" />

      {/* Initial Loading Screen */}
      {!ready && !webglError && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#081322] text-white p-6">
          <div className="font-display text-3xl font-extrabold tracking-tight">
            SkyPilot <span className="text-amber-400">3D</span>
          </div>
          <p className="mt-2 text-sm text-sky-200/80">Preparing flight deck and coastal airspace…</p>
          <div className="mt-5 w-48 h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full w-2/3 bg-amber-400 rounded-full" />
          </div>
        </div>
      )}

      {/* WebGL Error Fallback */}
      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#081322] p-6">
          <div className="max-w-md rounded-2xl bg-[#0d1c33] border border-white/15 p-6 text-center text-slate-100">
            <h2 className="font-display text-xl font-bold text-white">3D Graphics Unavailable</h2>
            <p className="mt-2 text-sm text-slate-300">{webglError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      )}

      {/* Main Menu Overlay */}
      {ready && phase === 'menu' && (
        <TitleOverlay
          progress={progress}
          onStartFlight={handleStartFlight}
          onSelectLevel={handleSelectLevel}
          onUnlockLevel={handleUnlockLevel}
          onOpenHangar={() => {
            audioRef.current?.playClick();
            setShowHangar(true);
          }}
          onOpenSettings={() => {
            audioRef.current?.playClick();
            setShowSettings(true);
          }}
          onToggleSound={handleToggleSound}
        />
      )}

      {/* Active Flight HUD */}
      {ready && phase === 'playing' && (
        <>
          <FlightHud
            telemetry={telemetry}
            levelName={currentLevel.name}
            soundEnabled={progress.settings.soundEnabled}
            lineOptions={progress.settings.lineOptions}
            onUpdateLineOptions={handleUpdateLineOptions}
            onPause={handlePause}
            onToggleSound={handleToggleSound}
          />
          {(isTouchDevice || progress.settings.showTouchControls) && (
            <TouchControls
              throttle={telemetry.throttle}
              invertPitch={progress.settings.invertPitch}
              onInputChange={handleTouchInput}
              onThrottleDirect={handleThrottleDirect}
            />
          )}
        </>
      )}

      {/* Pause Modal */}
      {phase === 'paused' && (
        <PauseModal
          levelName={currentLevel.name}
          onResume={handleResume}
          onRestart={handleRetry}
          onOpenSettings={() => {
            audioRef.current?.playClick();
            setShowSettings(true);
          }}
          onMainMenu={handleMainMenu}
        />
      )}

      {/* Results & Landing Evaluation Modal */}
      {phase === 'results' && landingResult && (
        <ResultsModal
          result={landingResult}
          hasNextLevel={hasNextLevel}
          onRetry={handleRetry}
          onNextLevel={handleNextLevel}
          onOpenHangar={() => {
            audioRef.current?.playClick();
            setShowHangar(true);
          }}
          onMainMenu={handleMainMenu}
        />
      )}

      {/* Hangar & Paint Customization Modal */}
      {showHangar && (
        <HangarModal
          progress={progress}
          onClose={() => {
            audioRef.current?.playClick();
            setShowHangar(false);
          }}
          onSelectPlane={handleSelectPlane}
          onUnlockPlane={handleUnlockPlane}
          onSelectLivery={handleSelectLivery}
          onUnlockLivery={handleUnlockLivery}
        />
      )}

      {/* Settings Modal */}
      {showSettings && (
        <SettingsModal
          settings={progress.settings}
          onUpdate={handleUpdateSettings}
          onClose={() => {
            audioRef.current?.playClick();
            setShowSettings(false);
          }}
        />
      )}
    </div>
  );
}
