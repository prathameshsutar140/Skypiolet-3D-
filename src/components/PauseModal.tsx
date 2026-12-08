import React from 'react';
import { Play, RotateCcw, Settings, Home } from 'lucide-react';

interface PauseModalProps {
  levelName: string;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onMainMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  levelName,
  onResume,
  onRestart,
  onOpenSettings,
  onMainMenu,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#050c17]/75">
      <div className="w-full max-w-sm rounded-2xl bg-[#0a1526] border border-white/15 p-6 text-slate-100 shadow-2xl">
        <div className="text-xs text-sky-300 font-medium">{levelName}</div>
        <h2 className="font-display text-2xl font-bold text-white mt-0.5">Flight Paused</h2>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full min-h-[46px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Play className="w-4 h-4" />
            <span>Resume Flight</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="w-full min-h-[44px] rounded-xl bg-white/10 hover:bg-white/18 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart Route</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full min-h-[44px] rounded-xl bg-white/10 hover:bg-white/18 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Settings className="w-4 h-4" />
            <span>Settings</span>
          </button>

          <button
            type="button"
            onClick={onMainMenu}
            className="w-full min-h-[44px] rounded-xl bg-transparent hover:bg-white/8 border border-white/15 text-slate-300 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Home className="w-4 h-4" />
            <span>Main Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
};
