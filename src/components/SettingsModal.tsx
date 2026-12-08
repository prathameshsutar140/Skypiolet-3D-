import React from 'react';
import { X } from 'lucide-react';
import {
  ApproachLineStyle,
  GameSettings,
  HudLineStyle,
  RouteLineStyle,
  TrailLineStyle,
} from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdate: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onUpdate,
  onClose,
}) => {
  const { lineOptions } = settings;

  const setLine = <K extends keyof typeof lineOptions>(key: K, val: (typeof lineOptions)[K]) => {
    onUpdate({
      ...settings,
      lineOptions: {
        ...lineOptions,
        [key]: val,
      },
    });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#050c17]/75">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0a1526] border border-white/15 p-6 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <h2 className="font-display text-xl font-bold text-white">Flight Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-white/8 hover:bg-white/15 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {/* Sound Toggle */}
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-semibold text-white">Engine &amp; Flight Audio</div>
              <div className="text-xs text-slate-400">Procedural propeller &amp; cockpit cues</div>
            </div>
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) => onUpdate({ ...settings, soundEnabled: e.target.checked })}
              className="w-5 h-5 accent-amber-400 cursor-pointer"
            />
          </label>

          {/* Invert Pitch */}
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-semibold text-white">Invert Pitch Control</div>
              <div className="text-xs text-slate-400">Pull down to climb like an aircraft yoke</div>
            </div>
            <input
              type="checkbox"
              checked={settings.invertPitch}
              onChange={(e) => onUpdate({ ...settings, invertPitch: e.target.checked })}
              className="w-5 h-5 accent-amber-400 cursor-pointer"
            />
          </label>

          {/* On-screen Flight Joystick */}
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-semibold text-white">On-Screen Flight Joystick</div>
              <div className="text-xs text-slate-400">Steer left, right, up &amp; down with stick</div>
            </div>
            <input
              type="checkbox"
              checked={settings.showTouchControls}
              onChange={(e) => onUpdate({ ...settings, showTouchControls: e.target.checked })}
              className="w-5 h-5 accent-amber-400 cursor-pointer"
            />
          </label>

          {/* Control Sensitivity */}
          <div>
            <div className="flex items-center justify-between text-sm mb-1.5">
              <span className="font-semibold text-white">Control Sensitivity</span>
              <span className="font-telemetry text-amber-300">
                {Math.round(settings.sensitivity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={60}
              max={160}
              value={Math.round(settings.sensitivity * 100)}
              onChange={(e) =>
                onUpdate({ ...settings, sensitivity: Number(e.target.value) / 100 })
              }
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          {/* Flight Line Options */}
          <div className="pt-3 border-t border-white/10 space-y-3">
            <div className="text-xs font-semibold text-sky-200/85">Visual &amp; Guidance Line Options</div>

            <div>
              <div className="text-xs text-slate-300 mb-1">Route Guide Line</div>
              <div className="grid grid-cols-4 gap-1 bg-white/5 p-1 rounded-lg">
                {(
                  [
                    ['dashed', 'Dashed'],
                    ['solid', 'Ribbon'],
                    ['beacons', 'Chevrons'],
                    ['off', 'Off'],
                  ] as [RouteLineStyle, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLine('routeLine', id)}
                    className={`py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                      lineOptions.routeLine === id
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-300 mb-1">Landing Approach Line</div>
              <div className="grid grid-cols-3 gap-1 bg-white/5 p-1 rounded-lg">
                {(
                  [
                    ['ils-corridor', 'ILS Tunnel'],
                    ['centerline', 'Centerline'],
                    ['off', 'Off'],
                  ] as [ApproachLineStyle, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLine('approachLine', id)}
                    className={`py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                      lineOptions.approachLine === id
                        ? 'bg-emerald-400 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-300 mb-1">Wingtip Trail Line</div>
              <div className="grid grid-cols-4 gap-1 bg-white/5 p-1 rounded-lg">
                {(
                  [
                    ['ribbon', 'Ribbon'],
                    ['contrail', 'Vapor'],
                    ['aerobatic', 'Dual Smoke'],
                    ['off', 'Off'],
                  ] as [TrailLineStyle, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLine('trailLine', id)}
                    className={`py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                      lineOptions.trailLine === id
                        ? 'bg-amber-400 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-300 mb-1">HUD Horizon Lines</div>
              <div className="grid grid-cols-2 gap-1 bg-white/5 p-1 rounded-lg">
                {(
                  [
                    ['horizon', 'Horizon & Pitch Ladder'],
                    ['minimal', 'Clean View'],
                  ] as [HudLineStyle, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLine('hudLines', id)}
                    className={`py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                      lineOptions.hudLines === id
                        ? 'bg-white text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm cursor-pointer transition-colors"
        >
          Done
        </button>
      </div>
    </div>
  );
};
