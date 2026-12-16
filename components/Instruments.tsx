'use client';

import { useEffect, useState } from 'react';
import type { Telemetry } from '@/game/world';
import { panel } from './styles';

interface InstrumentsProps {
  /** Registers a callback the 3D world calls about 10 times a second */
  subscribe: (fn: (t: Telemetry) => void) => () => void;
}

/** Compass, speed in knots and the boost tank. */
export default function Instruments({ subscribe }: InstrumentsProps) {
  const [tel, setTel] = useState<Telemetry>({ knots: 0, bearing: 0, boost: 1 });
  useEffect(() => subscribe(setTel), [subscribe]);

  return (
    <div
      aria-hidden="true"
      className={`${panel} pointer-events-none fixed top-[76px] left-5 z-10 flex items-center gap-3 rounded-xl px-3 py-2 max-md:top-14 max-md:left-3 max-md:gap-2 max-md:px-2 max-md:py-1.5`}
    >
      <svg viewBox="-20 -20 40 40" className="size-9 max-md:size-7">
        <circle r="18" fill="#fff" stroke="var(--color-ink)" strokeWidth="2.5" />
        <text y="-9" textAnchor="middle" fontSize="8" fontWeight="700" fill="var(--color-ink)">N</text>
        <g style={{ transform: `rotate(${tel.bearing}deg)` }}>
          <path d="M0 -13 L4 0 L0 3 L-4 0 Z" fill="#e2613f" stroke="var(--color-ink)" strokeWidth="1.2" />
          <path d="M0 13 L4 0 L-4 0 Z" fill="var(--color-ink)" />
        </g>
      </svg>
      <div className="flex flex-col leading-tight">
        <span className="text-[17px] font-bold tabular-nums max-md:text-sm">
          {tel.knots.toFixed(1)} <span className="text-xs font-semibold opacity-70">kn</span>
        </span>
        <span className="text-[11px] font-semibold tabular-nums opacity-70">{String(Math.round(tel.bearing) % 360).padStart(3, '0')}°</span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-[10px] font-bold tracking-wide uppercase opacity-70">Boost</span>
        <div className="h-2 w-14 overflow-hidden rounded-full border-[1.5px] border-ink bg-white max-md:w-10">
          <div className="h-full bg-hazard" style={{ width: `${Math.round(tel.boost * 100)}%` }} />
        </div>
      </div>
    </div>
  );
}
