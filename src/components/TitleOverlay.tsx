import React from 'react';
import { Lock, Plane, Settings, Sliders, Volume2, VolumeX } from 'lucide-react';
import { LEVELS, getLiveryById, getPlaneById } from '../game/catalog';
import { SaveProgress } from '../game/types';

interface TitleOverlayProps {
  progress: SaveProgress;
  onStartFlight: () => void;
  onSelectLevel: (levelId: string) => void;
  onUnlockLevel: (levelId: string, cost: number) => void;
  onOpenHangar: () => void;
  onOpenSettings: () => void;
  onToggleSound: () => void;
}

const LEVEL_UNLOCK_COSTS: Record<string, number> = {
  'coral-bay': 0,
  'emerald-atoll': 80,
  'caldera-peak': 150,
};

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  progress,
  onStartFlight,
  onSelectLevel,
  onUnlockLevel,
  onOpenHangar,
  onOpenSettings,
  onToggleSound,
}) => {
  const selectedPlane = getPlaneById(progress.selectedPlane);
  const selectedLivery = getLiveryById(progress.selectedLivery);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-5 sm:p-8 lg:p-10">
      {/* Subtle scrim on left/bottom for contrast without hiding the 3D aircraft */}
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-gradient-to-r from-[#06101e]/78 via-[#06101e]/30 to-transparent pointer-events-none"
      />

      {/* Top Row: Brand Lockup & Coin / Sound Cluster */}
      <div className="relative z-10 flex items-start justify-between gap-4">
        <div className="pointer-events-auto">
          <div className="flex items-center gap-3">
            <svg
              width="44"
              height="44"
              viewBox="0 0 44 44"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="44" height="44" rx="11" fill="#0B1728" stroke="#38BDF8" strokeOpacity="0.35" />
              <path
                d="M22 8L25.5 18.5L36 22L25.5 24.5L23.5 33.5L27 36V38L22 36.5L17 38V36L20.5 33.5L18.5 24.5L8 22L18.5 18.5L22 8Z"
                fill="#F59E0B"
              />
              <circle cx="22" cy="21" r="2.2" fill="#0B1728" />
            </svg>
            <div>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-none">
                SkyPilot <span className="text-amber-400">3D</span>
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-sky-100/80 font-medium">
                Island Flight &amp; Precision Landing
              </p>
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2.5">
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0b1728]/90 border border-white/15 text-sm font-semibold text-amber-300 font-telemetry">
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="10" cy="10" r="8" fill="#F59E0B" />
              <circle cx="10" cy="10" r="5" stroke="#FEF3C7" strokeWidth="1.5" />
            </svg>
            <span>{progress.totalCoins}</span>
          </div>
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={progress.settings.soundEnabled ? 'Mute sound' : 'Enable sound'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#0b1728]/90 border border-white/15 text-slate-100 hover:bg-[#13253f] transition-colors cursor-pointer"
          >
            {progress.settings.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open settings"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#0b1728]/90 border border-white/15 text-slate-100 hover:bg-[#13253f] transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Content Anchored Left (Keeping Center & Right Clear for 3D Aircraft Showcase) */}
      <div className="relative z-10 max-w-md w-full my-auto py-4 flex flex-col gap-5 pointer-events-auto">
        {/* Route Selection */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-sky-200/80 font-medium">
            <span>Select Flight Route</span>
            <span className="font-telemetry text-slate-300">
              {selectedPlane.name} · {selectedLivery.name}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            {LEVELS.map((lvl) => {
              const unlocked = progress.unlockedLevels.includes(lvl.id);
              const selected = progress.selectedLevelId === lvl.id;
              const best = progress.highScores[lvl.id];
              const grade = progress.bestGrades[lvl.id];
              const unlockCost = LEVEL_UNLOCK_COSTS[lvl.id] ?? 100;

              return (
                <div
                  key={lvl.id}
                  className={`rounded-xl border transition-colors ${
                    selected
                      ? 'bg-[#0d1f38]/95 border-amber-400/80'
                      : 'bg-[#091526]/86 border-white/12 hover:border-white/25'
                  }`}
                >
                  {unlocked ? (
                    <button
                      type="button"
                      onClick={() => onSelectLevel(lvl.id)}
                      className="w-full text-left px-4 py-3 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-semibold text-white">
                          <span className="truncate">{lvl.index + 1}. {lvl.name}</span>
                        </div>
                        <div className="mt-0.5 text-xs text-slate-300/85 truncate">
                          {lvl.difficulty} · {lvl.subtitle}
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-telemetry">
                        {best ? (
                          <>
                            <div className="text-xs font-bold text-amber-300">Rank {grade}</div>
                            <div className="text-[11px] text-slate-300">{best} pts</div>
                          </>
                        ) : (
                          <span className="text-xs text-sky-300">Ready</span>
                        )}
                      </div>
                    </button>
                  ) : (
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-300">
                          <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{lvl.index + 1}. {lvl.name}</span>
                        </div>
                        <div className="mt-0.5 text-xs text-slate-400 truncate">
                          Land previous route or unlock early
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={progress.totalCoins < unlockCost}
                        onClick={() => onUnlockLevel(lvl.id, unlockCost)}
                        className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold font-telemetry bg-amber-500/20 text-amber-300 border border-amber-400/40 hover:bg-amber-500/30 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                      >
                        Unlock {unlockCost}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Primary CTA + Hangar Button */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onStartFlight}
            className="flex-1 min-w-[180px] min-h-[48px] px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 active:translate-y-px text-slate-950 font-display font-bold text-base tracking-tight flex items-center justify-center gap-2.5 shadow-lg transition-all cursor-pointer"
          >
            <Plane className="w-5 h-5" />
            <span>Take Flight</span>
          </button>

          <button
            type="button"
            onClick={onOpenHangar}
            className="min-h-[48px] px-4 py-3 rounded-xl bg-[#0b1728]/92 hover:bg-[#132642] border border-white/15 text-slate-100 font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Sliders className="w-4 h-4 text-sky-300" />
            <span>Hangar</span>
          </button>
        </div>
      </div>

      {/* Single Flat Control-Hint Line */}
      <div className="relative z-10 flex items-center justify-between gap-4 text-xs text-slate-200/80 font-medium">
        <p className="truncate">
          WASD / Arrows Steer · Q / E Throttle · Space Airbrake · Esc Pause
        </p>
      </div>
    </div>
  );
};
