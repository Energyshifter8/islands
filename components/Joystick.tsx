'use client';

import { useRef, type PointerEvent } from 'react';
import type { TouchInput } from '@/game/util';

const RADIUS = 42;

// Touch joystick. Writes a direction into `joy` ({ x, z }), which the 3D world reads every frame.
/** Up = full ahead, sideways = steer. */
export default function Joystick({ joy }: { joy: TouchInput }) {
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);

  function move(e: PointerEvent) {
    const base = baseRef.current, knob = knobRef.current;
    if (!base || !knob) return;
    const r = base.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > RADIUS) { dx *= RADIUS / d; dy *= RADIUS / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    joy.x = dx / RADIUS;
    joy.z = dy / RADIUS;
  }
  function end(e: PointerEvent) {
    if (e.pointerId !== pointer.current) return;
    pointer.current = null;
    joy.x = joy.z = 0;
    if (knobRef.current) knobRef.current.style.transform = '';
  }

  return (
    <div
      ref={baseRef}
      aria-hidden="true"
      className="fixed bottom-7 left-6 z-30 size-[120px] touch-none rounded-full border-2 border-ink bg-paper/35 max-md:bottom-5 max-md:left-5"
      onPointerDown={(e) => {
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={(e) => e.pointerId === pointer.current && move(e)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div
        ref={knobRef}
        className="pointer-events-none absolute top-1/2 left-1/2 -mt-[25px] -ml-[25px] size-[50px] rounded-full border-2 border-ink bg-hazard shadow-hard-sm"
      />
    </div>
  );
}
