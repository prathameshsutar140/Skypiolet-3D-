import React, { useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import { FlightInputState } from '../game/types';

interface TouchControlsProps {
  throttle: number;
  invertPitch: boolean;
  onInputChange: (partial: Partial<FlightInputState>) => void;
  onThrottleDirect: (value: number) => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  throttle,
  invertPitch,
  onInputChange,
  onThrottleDirect,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const activePointerRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [gripped, setGripped] = useState(false);
  const [brakeActive, setBrakeActive] = useState(false);

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });

    const rawX = dx / maxR; // -1 left .. +1 right
    const rawY = -dy / maxR; // +1 up .. -1 down

    const applyDeadzone = (v: number) => {
      const dead = 0.08;
      if (Math.abs(v) < dead) return 0;
      return ((Math.abs(v) - dead) / (1 - dead)) * Math.sign(v);
    };

    const roll = applyDeadzone(rawX);
    let pitch = applyDeadzone(rawY);
    if (invertPitch) pitch = -pitch;

    onInputChange({ roll, pitch });
  };

  const resetStick = (pointerId?: number) => {
    if (pointerId !== undefined && activePointerRef.current !== pointerId) return;
    activePointerRef.current = null;
    setGripped(false);
    setKnob({ x: 0, y: 0 });
    onInputChange({ roll: 0, pitch: 0 });
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 pointer-events-none flex items-end justify-between p-4 sm:p-6">
      {/* Left Flight Joystick (Left / Right / Up / Down) */}
      <div className="pointer-events-auto flex flex-col items-center gap-1.5">
        <div
          ref={padRef}
          onPointerDown={(e) => {
            e.preventDefault();
            activePointerRef.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            setGripped(true);
            updateStick(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (activePointerRef.current === e.pointerId) {
              updateStick(e.clientX, e.clientY);
            }
          }}
          onPointerUp={(e) => resetStick(e.pointerId)}
          onPointerCancel={(e) => resetStick(e.pointerId)}
          role="application"
          aria-label="Flight joystick for left, right, up, and down steering"
          className={`relative w-36 h-36 sm:w-40 sm:h-40 rounded-full bg-[#091526]/82 border-2 transition-colors flex items-center justify-center touch-none cursor-grab active:cursor-grabbing ${
            gripped ? 'border-amber-400/80' : 'border-white/25'
          }`}
        >
          {/* Gimbal Crosshair Lines */}
          <div className="absolute inset-x-5 top-1/2 h-px bg-white/15 -translate-y-1/2 pointer-events-none" />
          <div className="absolute inset-y-5 left-1/2 w-px bg-white/15 -translate-x-1/2 pointer-events-none" />
          <div className="w-20 h-20 rounded-full border border-white/12 pointer-events-none" />

          {/* Directional Arrows */}
          <ChevronUp className="absolute top-1.5 w-3.5 h-3.5 text-sky-200/70 pointer-events-none" />
          <ChevronDown className="absolute bottom-1.5 w-3.5 h-3.5 text-sky-200/70 pointer-events-none" />
          <ChevronLeft className="absolute left-1.5 w-3.5 h-3.5 text-sky-200/70 pointer-events-none" />
          <ChevronRight className="absolute right-1.5 w-3.5 h-3.5 text-sky-200/70 pointer-events-none" />

          {/* Movable Stick Cap */}
          <div
            className={`absolute w-14 h-14 rounded-full border-2 shadow-lg flex items-center justify-center pointer-events-none ${
              gripped
                ? 'bg-amber-400 border-white scale-105'
                : 'bg-amber-500/95 border-amber-100'
            }`}
            style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
          >
            <div className="w-4 h-4 rounded-full bg-[#091526]/35 border border-white/40" />
          </div>
        </div>
        <span className="text-[11px] font-medium text-sky-100/80 bg-[#091526]/75 px-2.5 py-0.5 rounded-md border border-white/10">
          Drag Stick · L / R / Up / Down
        </span>
      </div>

      {/* Right Airbrake & Throttle Controls */}
      <div className="pointer-events-auto flex items-end gap-3">
        <button
          type="button"
          onPointerDown={() => {
            setBrakeActive(true);
            onInputChange({ airbrake: true });
          }}
          onPointerUp={() => {
            setBrakeActive(false);
            onInputChange({ airbrake: false });
          }}
          onPointerCancel={() => {
            setBrakeActive(false);
            onInputChange({ airbrake: false });
          }}
          className={`min-h-[56px] min-w-[78px] px-3.5 rounded-xl font-semibold text-xs border transition-colors cursor-pointer ${
            brakeActive
              ? 'bg-amber-500 text-slate-950 border-amber-300'
              : 'bg-[#091526]/85 text-white border-white/20 hover:bg-[#13253f]'
          }`}
        >
          Airbrake
        </button>

        <div className="bg-[#091526]/85 border border-white/20 rounded-xl p-3 flex flex-col items-center gap-1.5">
          <span className="text-[11px] font-telemetry text-amber-300 font-bold">
            {Math.round(throttle * 100)}%
          </span>
          <input
            type="range"
            min={15}
            max={100}
            value={Math.round(throttle * 100)}
            onChange={(e) => onThrottleDirect(Number(e.target.value) / 100)}
            aria-label="Throttle"
            className="w-24 sm:w-28 accent-amber-400 cursor-pointer"
          />
          <span className="text-[11px] text-slate-300">Throttle</span>
        </div>
      </div>
    </div>
  );
};
