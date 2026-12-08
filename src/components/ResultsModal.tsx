import React from 'react';
import { ArrowRight, Home, RotateCcw, Sliders } from 'lucide-react';
import { LandingResult } from '../game/types';

interface ResultsModalProps {
  result: LandingResult;
  hasNextLevel: boolean;
  onRetry: () => void;
  onNextLevel: () => void;
  onOpenHangar: () => void;
  onMainMenu: () => void;
}

export const ResultsModal: React.FC<ResultsModalProps> = ({
  result,
  hasNextLevel,
  onRetry,
  onNextLevel,
  onOpenHangar,
  onMainMenu,
}) => {
  const { breakdown } = result;
  const gradeColor =
    breakdown.grade === 'S'
      ? 'text-amber-300 border-amber-400 bg-amber-500/15'
      : breakdown.grade === 'A'
        ? 'text-emerald-300 border-emerald-400 bg-emerald-500/15'
        : breakdown.grade === 'B'
          ? 'text-sky-300 border-sky-400 bg-sky-500/15'
          : breakdown.grade === 'C'
            ? 'text-slate-200 border-slate-400 bg-slate-500/15'
            : 'text-red-300 border-red-400 bg-red-500/15';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#050c17]/75">
      <div className="w-full max-w-lg rounded-2xl bg-[#0a1526] border border-white/15 p-6 text-slate-100 shadow-2xl">
        {/* Header with Grade */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-sky-300">
              {result.success ? 'Flight Complete' : 'Flight Ended'}
              {result.isNewBest ? ' · New Best Score' : ''}
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white mt-0.5">
              {result.headline}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-300">{result.summary}</p>
          </div>
          <div
            className={`shrink-0 w-14 h-14 rounded-xl border-2 flex flex-col items-center justify-center font-display font-extrabold text-2xl ${gradeColor}`}
          >
            {breakdown.grade}
          </div>
        </div>

        {/* Touchdown Telemetry Row */}
        <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-xl bg-[#0e1e36] border border-white/10 py-2.5 px-2">
            <div className="text-[11px] text-slate-400">Speed</div>
            <div className="font-telemetry text-sm font-bold text-white mt-0.5">
              {result.touchdownSpeedKts} kts
            </div>
          </div>
          <div className="rounded-xl bg-[#0e1e36] border border-white/10 py-2.5 px-2">
            <div className="text-[11px] text-slate-400">Centerline</div>
            <div className="font-telemetry text-sm font-bold text-white mt-0.5">
              {result.centerlineOffsetM} m
            </div>
          </div>
          <div className="rounded-xl bg-[#0e1e36] border border-white/10 py-2.5 px-2">
            <div className="text-[11px] text-slate-400">Sink Rate</div>
            <div className="font-telemetry text-sm font-bold text-white mt-0.5">
              {result.sinkRateMs} m/s
            </div>
          </div>
        </div>

        {/* Landing Evaluation Breakdown */}
        <div className="mt-4 rounded-xl bg-[#0d1a2e] border border-white/10 p-4 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-300">Runway Alignment</span>
            <span className="font-telemetry font-semibold text-white">
              {breakdown.alignmentScore} / 250
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-300">Approach Speed</span>
            <span className="font-telemetry font-semibold text-white">
              {breakdown.speedScore} / 250
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-300">Wing Stability &amp; Flare</span>
            <span className="font-telemetry font-semibold text-white">
              {breakdown.stabilityScore} / 250
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-300">Touchdown Zone</span>
            <span className="font-telemetry font-semibold text-white">
              {breakdown.touchdownScore} / 250
            </span>
          </div>
          <div className="pt-2 border-t border-white/10 flex justify-between text-sky-300">
            <span>Coins &amp; Gates Bonus</span>
            <span className="font-telemetry font-semibold">
              +{breakdown.coinsBonus + breakdown.gatesBonus}
            </span>
          </div>
          <div className="pt-2 border-t border-white/10 flex justify-between items-baseline">
            <span className="text-sm font-bold text-white">Total Score</span>
            <div className="text-right">
              <span className="font-telemetry text-lg font-extrabold text-amber-300">
                {breakdown.totalScore}
              </span>
              <span className="ml-2 font-telemetry text-xs text-amber-200">
                (+{breakdown.coinsEarned} coins)
              </span>
            </div>
          </div>
        </div>

        {result.unlockedNextLevel && (
          <div className="mt-3 px-3.5 py-2 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-xs font-semibold text-emerald-300 text-center">
            New flight route unlocked!
          </div>
        )}

        {/* Actions */}
        <div className="mt-5 flex flex-wrap gap-2.5">
          {result.success && hasNextLevel ? (
            <button
              type="button"
              onClick={onNextLevel}
              className="flex-1 min-w-[150px] min-h-[46px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <span>Next Route</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : null}

          <button
            type="button"
            onClick={onRetry}
            className={`flex-1 min-w-[130px] min-h-[46px] rounded-xl font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors ${
              result.success && hasNextLevel
                ? 'bg-white/10 hover:bg-white/18 text-white'
                : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>Retry</span>
          </button>

          <button
            type="button"
            onClick={onOpenHangar}
            className="min-h-[46px] px-4 rounded-xl bg-white/10 hover:bg-white/18 text-white font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Sliders className="w-4 h-4 text-sky-300" />
            <span>Hangar</span>
          </button>

          <button
            type="button"
            onClick={onMainMenu}
            aria-label="Main menu"
            className="min-h-[46px] px-3.5 rounded-xl bg-transparent hover:bg-white/8 border border-white/15 text-slate-300 font-semibold text-sm flex items-center justify-center cursor-pointer transition-colors"
          >
            <Home className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
