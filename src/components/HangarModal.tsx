import React from 'react';
import { Check, Lock, X } from 'lucide-react';
import { LIVERIES, PLANES } from '../game/catalog';
import { LiveryId, PlaneModelId, SaveProgress } from '../game/types';

interface HangarModalProps {
  progress: SaveProgress;
  onClose: () => void;
  onSelectPlane: (id: PlaneModelId) => void;
  onUnlockPlane: (id: PlaneModelId, cost: number) => void;
  onSelectLivery: (id: LiveryId) => void;
  onUnlockLivery: (id: LiveryId, cost: number) => void;
}

export const HangarModal: React.FC<HangarModalProps> = ({
  progress,
  onClose,
  onSelectPlane,
  onUnlockPlane,
  onSelectLivery,
  onUnlockLivery,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#050c17]/75">
      <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-[#0a1526] border border-white/15 p-5 sm:p-6 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              Aircraft Hangar
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
              Choose an airframe and custom paint scheme
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-telemetry text-sm font-bold text-amber-300">
              {progress.totalCoins} coins
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close hangar"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-white/8 hover:bg-white/15 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 3 Original Aircraft Models */}
        <div className="mt-5">
          <h3 className="text-xs font-semibold text-sky-200/80 mb-2.5">Aircraft Models</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {PLANES.map((plane) => {
              const unlocked = progress.unlockedPlanes.includes(plane.id);
              const selected = progress.selectedPlane === plane.id;
              const canAfford = progress.totalCoins >= plane.cost;

              return (
                <div
                  key={plane.id}
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                    selected
                      ? 'bg-[#102442] border-amber-400'
                      : 'bg-[#0d1c33] border-white/10'
                  }`}
                >
                  <div>
                    <div className="font-display font-bold text-base text-white">
                      {plane.name}
                    </div>
                    <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                      {plane.tagline}
                    </p>

                    <div className="mt-3 space-y-1.5 text-[11px] font-telemetry">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Speed</span>
                        <span className="text-slate-200">{plane.stats.speed}</span>
                      </div>
                      <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full bg-sky-400" style={{ width: `${plane.stats.speed}%` }} />
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-slate-400">Handling</span>
                        <span className="text-slate-200">{plane.stats.handling}</span>
                      </div>
                      <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full bg-amber-400" style={{ width: `${plane.stats.handling}%` }} />
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-slate-400">Stability</span>
                        <span className="text-slate-200">{plane.stats.stability}</span>
                      </div>
                      <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full bg-emerald-400" style={{ width: `${plane.stats.stability}%` }} />
                      </div>
                    </div>
                  </div>

                  {unlocked ? (
                    <button
                      type="button"
                      onClick={() => onSelectPlane(plane.id)}
                      className={`w-full min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-white/10 hover:bg-white/20 text-white'
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5" />}
                      <span>{selected ? 'Equipped' : 'Select'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onUnlockPlane(plane.id, plane.cost)}
                      className="w-full min-h-[40px] rounded-lg text-xs font-semibold font-telemetry bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Unlock ({plane.cost})</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Cosmetic Paint Liveries */}
        <div className="mt-6">
          <h3 className="text-xs font-semibold text-sky-200/80 mb-2.5">Paint Schemes</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {LIVERIES.map((liv) => {
              const unlocked = progress.unlockedLiveries.includes(liv.id);
              const selected = progress.selectedLivery === liv.id;
              const canAfford = progress.totalCoins >= liv.cost;

              return (
                <button
                  key={liv.id}
                  type="button"
                  disabled={!unlocked && !canAfford}
                  onClick={() =>
                    unlocked ? onSelectLivery(liv.id) : onUnlockLivery(liv.id, liv.cost)
                  }
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    selected
                      ? 'bg-[#102442] border-amber-400'
                      : 'bg-[#0d1c33] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="w-5 h-5 rounded-full border border-white/25 shrink-0"
                      style={{ backgroundColor: liv.swatch }}
                    />
                    {selected ? (
                      <Check className="w-3.5 h-3.5 text-amber-400" />
                    ) : !unlocked ? (
                      <span className="font-telemetry text-[11px] text-amber-300">
                        {liv.cost}c
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-2 text-xs font-semibold text-white truncate">
                    {liv.name}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
