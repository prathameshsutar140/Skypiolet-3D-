import React, { useState } from 'react';
import { GitCommitHorizontal, Pause, Volume2, VolumeX } from 'lucide-react';
import {
  ApproachLineStyle,
  HudLineStyle,
  HudTelemetry,
  LineOptions,
  RouteLineStyle,
  TrailLineStyle,
} from '../game/types';

interface FlightHudProps {
  telemetry: HudTelemetry;
  levelName: string;
  soundEnabled: boolean;
  lineOptions: LineOptions;
  onUpdateLineOptions: (next: LineOptions) => void;
  onPause: () => void;
  onToggleSound: () => void;
}

const ROUTE_OPTIONS: { id: RouteLineStyle; label: string }[] = [
  { id: 'dashed', label: 'Dashed' },
  { id: 'solid', label: 'Ribbon' },
  { id: 'beacons', label: 'Chevrons' },
  { id: 'off', label: 'Off' },
];

const APPROACH_OPTIONS: { id: ApproachLineStyle; label: string }[] = [
  { id: 'ils-corridor', label: 'ILS Tunnel' },
  { id: 'centerline', label: 'Centerline' },
  { id: 'off', label: 'Off' },
];

const TRAIL_OPTIONS: { id: TrailLineStyle; label: string }[] = [
  { id: 'ribbon', label: 'Ribbon' },
  { id: 'contrail', label: 'Vapor' },
  { id: 'aerobatic', label: 'Dual Smoke' },
  { id: 'off', label: 'Off' },
];

const HUD_LINE_OPTIONS: { id: HudLineStyle; label: string }[] = [
  { id: 'horizon', label: 'Horizon' },
  { id: 'minimal', label: 'Clean' },
];

export const FlightHud: React.FC<FlightHudProps> = ({
  telemetry,
  levelName,
  soundEnabled,
  lineOptions,
  onUpdateLineOptions,
  onPause,
  onToggleSound,
}) => {
  const [linesOpen, setLinesOpen] = useState(false);
  const { guidance } = telemetry;

  const lateralPct = Math.max(-1, Math.min(1, guidance.lateralOffset / 55)) * 46;
  const glidePct = Math.max(-1, Math.min(1, guidance.glideDeviation / 30)) * 44;

  // Pitch ladder shift (px) & roll rotation (deg)
  const pitchOffsetPx = Math.max(-42, Math.min(42, telemetry.pitchDeg * 1.35));

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
      {/* Optional Center Artificial Horizon & Pitch Ladder Lines */}
      {lineOptions.hudLines === 'horizon' && !guidance.onGround && (
        <div
          aria-hidden="true"
          className="fixed inset-0 flex items-center justify-center pointer-events-none"
        >
          <svg
            width="240"
            height="160"
            viewBox="-120 -80 240 160"
            className="opacity-55"
          >
            {/* Fixed center aircraft datum */}
            <path
              d="M -18 0 L -6 0 L -2 5 L 2 5 L 6 0 L 18 0"
              stroke="#fbbf24"
              strokeWidth="2"
              fill="none"
              strokeLinecap="round"
            />
            {/* Rotating & pitching horizon + pitch ladder */}
            <g transform={`rotate(${telemetry.bankDeg}) translate(0, ${pitchOffsetPx})`}>
              {/* Artificial horizon line */}
              <line x1="-88" y1="0" x2="-26" y2="0" stroke="#7dd3fc" strokeWidth="1.5" strokeDasharray="6 4" />
              <line x1="26" y1="0" x2="88" y2="0" stroke="#7dd3fc" strokeWidth="1.5" strokeDasharray="6 4" />
              {/* +10 deg climb line */}
              <path d="M -38 -22 L -20 -22 L -20 -17" stroke="#bae6fd" strokeWidth="1.3" fill="none" />
              <path d="M 38 -22 L 20 -22 L 20 -17" stroke="#bae6fd" strokeWidth="1.3" fill="none" />
              {/* -10 deg dive line */}
              <path d="M -38 22 L -20 22 L -20 17" stroke="#bae6fd" strokeWidth="1.3" strokeDasharray="3 3" fill="none" />
              <path d="M 38 22 L 20 22 L 20 17" stroke="#bae6fd" strokeWidth="1.3" strokeDasharray="3 3" fill="none" />
            </g>
          </svg>
        </div>
      )}

      {/* Top HUD Row */}
      <div className="relative flex items-start justify-between gap-3">
        {/* Top-Left: Airspeed, Altitude & Throttle */}
        <div className="bg-[#091526]/82 border border-white/15 rounded-xl px-3.5 py-2.5 flex items-center gap-4 sm:gap-5">
          <div>
            <div className="text-[11px] text-sky-200/75 font-medium">Speed</div>
            <div className="font-telemetry text-lg sm:text-xl font-bold text-white leading-tight">
              {telemetry.speedKts} <span className="text-xs font-normal text-slate-300">kts</span>
            </div>
          </div>

          <div className="w-px h-8 bg-white/15" />

          <div>
            <div className="text-[11px] text-sky-200/75 font-medium">Altitude</div>
            <div className="font-telemetry text-lg sm:text-xl font-bold text-white leading-tight">
              {telemetry.altitudeM} <span className="text-xs font-normal text-slate-300">m</span>
            </div>
          </div>

          <div className="w-px h-8 bg-white/15 hidden sm:block" />

          <div className="hidden sm:block min-w-[74px]">
            <div className="flex items-center justify-between text-[11px] text-sky-200/75 font-medium">
              <span>Throttle</span>
              <span className="font-telemetry text-amber-300">
                {Math.round(telemetry.throttle * 100)}%
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-transform duration-75"
                style={{ width: `${Math.round(telemetry.throttle * 100)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Top-Center: Flight Progress, Distance & Collectibles */}
        <div className="bg-[#091526]/82 border border-white/15 rounded-xl px-3.5 py-2.5 hidden md:flex flex-col gap-1.5 min-w-[290px]">
          <div className="flex items-center justify-between gap-4 text-xs">
            <span className="font-semibold text-white truncate max-w-[140px]">{levelName}</span>
            <span className="font-telemetry text-sky-200">
              {telemetry.distanceM} m to RWY 01
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-sky-400"
              style={{ width: `${Math.round(telemetry.progress * 100)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-telemetry text-slate-300">
            <span className="text-amber-300">
              Coins {telemetry.coinsCollected}/{telemetry.totalCoinsInLevel}
            </span>
            <span className="text-sky-300">
              Gates {telemetry.gatesCleared}/{telemetry.totalGatesInLevel}
            </span>
            <span className="text-white font-semibold">{telemetry.score} pts</span>
          </div>
        </div>

        {/* Top-Right: Line Options, Sound & Pause */}
        <div className="relative flex items-center gap-2 pointer-events-auto">
          <div className="md:hidden bg-[#091526]/82 border border-white/15 rounded-xl px-3 py-2 font-telemetry text-xs text-white flex items-center gap-2.5">
            <span className="text-amber-300">{telemetry.coinsCollected}c</span>
            <span>{telemetry.distanceM}m</span>
          </div>

          <button
            type="button"
            onClick={() => setLinesOpen((v) => !v)}
            aria-label="Flight line options"
            className={`min-h-[40px] px-3 flex items-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              linesOpen
                ? 'bg-amber-500 text-slate-950 border-amber-300'
                : 'bg-[#091526]/86 border-white/15 text-slate-100 hover:bg-[#13253f]'
            }`}
          >
            <GitCommitHorizontal className="w-4 h-4" />
            <span className="hidden sm:inline">Lines</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#091526]/86 border border-white/15 text-slate-100 hover:bg-[#13253f] transition-colors cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>
          <button
            type="button"
            onClick={onPause}
            aria-label="Pause game"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#091526]/86 border border-white/15 text-slate-100 hover:bg-[#13253f] transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>

          {/* Compact Live Line Options Popover */}
          {linesOpen && (
            <div className="absolute right-0 top-12 w-72 rounded-xl bg-[#0a1526]/96 border border-white/20 p-3.5 shadow-2xl text-slate-100 space-y-3 z-30">
              <div className="flex items-center justify-between text-xs font-semibold text-white">
                <span>Flight Line Options</span>
                <button
                  type="button"
                  onClick={() => setLinesOpen(false)}
                  className="text-sky-300 hover:text-white text-[11px] cursor-pointer"
                >
                  Done
                </button>
              </div>

              <div>
                <div className="text-[11px] text-slate-400 mb-1">Route Guide Line</div>
                <div className="grid grid-cols-4 gap-1 bg-white/5 p-1 rounded-lg">
                  {ROUTE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateLineOptions({ ...lineOptions, routeLine: opt.id })}
                      className={`py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        lineOptions.routeLine === opt.id
                          ? 'bg-sky-500 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-400 mb-1">Landing Approach Line</div>
                <div className="grid grid-cols-3 gap-1 bg-white/5 p-1 rounded-lg">
                  {APPROACH_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateLineOptions({ ...lineOptions, approachLine: opt.id })}
                      className={`py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        lineOptions.approachLine === opt.id
                          ? 'bg-emerald-400 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-400 mb-1">Wingtip Trail Line</div>
                <div className="grid grid-cols-4 gap-1 bg-white/5 p-1 rounded-lg">
                  {TRAIL_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateLineOptions({ ...lineOptions, trailLine: opt.id })}
                      className={`py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        lineOptions.trailLine === opt.id
                          ? 'bg-amber-400 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-400 mb-1">HUD Horizon Lines</div>
                <div className="grid grid-cols-2 gap-1 bg-white/5 p-1 rounded-lg">
                  {HUD_LINE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateLineOptions({ ...lineOptions, hudLines: opt.id })}
                      className={`py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        lineOptions.hudLines === opt.id
                          ? 'bg-white text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Warning Banners (Stall or Airbrake) */}
      <div className="flex flex-col items-center gap-2 my-auto">
        {telemetry.stallWarning && (
          <div className="px-4 py-1.5 rounded-lg bg-red-600/90 border border-red-300/40 text-white text-xs font-bold font-telemetry tracking-wide">
            LOW AIRSPEED — INCREASE THROTTLE
          </div>
        )}
        {telemetry.airbrake && !guidance.onGround && (
          <div className="px-3 py-1 rounded-lg bg-amber-500/85 text-slate-950 text-xs font-bold font-telemetry">
            AIRBRAKE ACTIVE
          </div>
        )}
      </div>

      {/* Bottom Landing Approach Guidance (Centered clear of Joystick & Throttle) */}
      <div className="flex justify-center mb-36 sm:mb-2">
        {guidance.inApproachZone && !guidance.onGround && (
          <div className="bg-[#091526]/86 border border-sky-400/35 rounded-xl px-4 py-3 w-full max-w-sm sm:max-w-md flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-sky-200">Runway 01 Approach Guidance</span>
              <span
                className={`font-telemetry font-bold ${
                  guidance.speedStatus === 'ideal'
                    ? 'text-emerald-400'
                    : guidance.speedStatus === 'fast'
                      ? 'text-amber-300'
                      : 'text-red-400'
                }`}
              >
                {guidance.speedStatus === 'ideal'
                  ? 'Speed Ideal'
                  : guidance.speedStatus === 'fast'
                    ? 'Too Fast'
                    : 'Too Slow'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 items-center">
              <div>
                <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                  <span>Alignment</span>
                  <span className={`font-telemetry ${guidance.alignmentOk ? 'text-emerald-400' : 'text-amber-300'}`}>
                    {Math.abs(guidance.lateralOffset) < 3
                      ? 'Center'
                      : `${Math.abs(guidance.lateralOffset).toFixed(0)}m ${guidance.lateralOffset < 0 ? 'L' : 'R'}`}
                  </span>
                </div>
                <div className="relative h-2.5 rounded-full bg-white/12 overflow-hidden">
                  <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-white/40 -translate-x-1/2" />
                  <div
                    className={`absolute top-0.5 bottom-0.5 w-3 rounded-full -translate-x-1/2 ${
                      guidance.alignmentOk ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                    style={{ left: `${50 - lateralPct}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                  <span>Glide Slope</span>
                  <span className="font-telemetry text-sky-200">
                    {Math.abs(guidance.glideDeviation) < 5
                      ? 'On Path'
                      : guidance.glideDeviation > 0
                        ? 'High'
                        : 'Low'}
                  </span>
                </div>
                <div className="relative h-2.5 rounded-full bg-white/12 overflow-hidden">
                  <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-white/40 -translate-x-1/2" />
                  <div
                    className={`absolute top-0.5 bottom-0.5 w-3 rounded-full -translate-x-1/2 ${
                      Math.abs(guidance.glideDeviation) < 6 ? 'bg-emerald-400' : 'bg-sky-400'
                    }`}
                    style={{ left: `${50 + glidePct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span>
                Wings:{' '}
                <strong className={guidance.stabilityOk ? 'text-emerald-400' : 'text-amber-300'}>
                  {guidance.stabilityOk ? 'Level' : `${Math.abs(telemetry.bankDeg)}° Bank`}
                </strong>
              </span>
              <span className="text-sky-200">Follow ILS lines &amp; flare gently</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
