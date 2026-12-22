'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { World } from '@/game/world';
import type { TouchInput } from '@/game/util';
import type { ShoreInfo, Telemetry } from '@/game/world';
import dynamic from 'next/dynamic';
import { profile, projects as projectData } from '@/data/portfolio';
import { sponsors as sponsorData } from '@/config/sponsor';
import { layoutWorld } from '@/game/layout';
import Hud from './Hud';
import Intro from './Intro';
import ProjectCard from './ProjectCard';
import ListView from './ListView';
import Joystick from './Joystick';
import Loader from './Loader';
import Instruments from './Instruments';
import { btn, panel } from './styles';

// Sponsor card: its code loads the first time the ship sails up to a sponsor island.
const SponsorCard = dynamic(() => import('./SponsorCard'));

// Where every island goes (deterministic, from the ids; sizes in config/world.ts).
const layout = layoutWorld(projectData, sponsorData, profile.home);
const { projects, islets, sponsors, home } = layout;

const STORE = 'energyshifter-built';

function loadBuilt(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(STORE) || '[]')); } catch { return new Set(); }
}
function saveBuilt(set: ReadonlySet<string>) {
  try { localStorage.setItem(STORE, JSON.stringify([...set])); } catch { /* private mode */ }
}

export default function Portfolio() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);
  const signRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const worldRef = useRef<World | null>(null);
  const touchInput = useRef<TouchInput>({ x: 0, z: 0, boost: false });
  const telemetryListener = useRef<((t: Telemetry) => void) | null>(null);
  const subscribeTelemetry = useCallback((fn: (t: Telemetry) => void) => {
    telemetryListener.current = fn;
    return () => { telemetryListener.current = null; };
  }, []);

  const [active, setActive] = useState(-1);
  const [shown, setShown] = useState(0); // card keeps its content while sliding out
  const [progress, setProgress] = useState(0);
  const [built, setBuilt] = useState<ReadonlySet<string>>(() => new Set());
  const [listOpen, setListOpen] = useState(false);
  const [introOpen, setIntroOpen] = useState(true);
  const [loading, setLoading] = useState(true);
  const [touch, setTouch] = useState(false);
  const [shore, setShore] = useState<ShoreInfo>({ state: 'sailing', canGoAshore: false });
  const [nearSponsor, setNearSponsor] = useState(-1);
  const [sponsorShown, setSponsorShown] = useState(-1); // keeps the card mounted while it slides out

  const jumpTo = useCallback((i: number) => {
    worldRef.current?.jumpTo(i);
    setListOpen(false);
    setIntroOpen(false);
  }, []);
  const jumpToSponsor = useCallback((i: number) => {
    worldRef.current?.jumpToSponsor(i);
    setListOpen(false);
    setIntroOpen(false);
  }, []);

  // Start the 3D world once, in the browser only.
  useEffect(() => {
    setTouch(window.matchMedia('(pointer: coarse)').matches);
    const saved = loadBuilt();
    setBuilt(saved);

    let cancelled = false;
    import('@/game/world').then(({ createWorld }) => {
      const canvas = canvasRef.current, minimapCanvas = minimapRef.current;
      if (cancelled || !canvas || !minimapCanvas) return;
      worldRef.current = createWorld({
        canvas,
        minimapCanvas,
        signEls: signRefs.current,
        projects,
        islets,
        sponsors,
        home,
        touch: touchInput.current,
        built: saved,
        onActive: (i: number) => {
          setActive(i);
          if (i >= 0) setShown(i);
        },
        onProgress: setProgress,
        onBuilt: (id: string) =>
          setBuilt((prev) => {
            const next = new Set(prev).add(id);
            saveBuilt(next);
            return next;
          }),
        onFirstMove: () => setIntroOpen(false),
        onJumpRequest: jumpTo,
        onSponsorJumpRequest: jumpToSponsor,
        onSponsor: (i: number) => {
          setNearSponsor(i);
          if (i >= 0) setSponsorShown(i);
        },
        onTelemetry: (tel: Telemetry) => telemetryListener.current?.(tel),
        onReady: () => setTimeout(() => setLoading(false), 300),
        onShore: setShore,
      });
    });
    return () => {
      cancelled = true;
      worldRef.current?.destroy();
      worldRef.current = null;
    };
  }, [jumpTo, jumpToSponsor]);

  useEffect(() => {
    worldRef.current?.setPaused(listOpen);
  }, [listOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setListOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const builtCount = projects.filter((p) => built.has(p.id)).length;

  return (
    <>
      <canvas ref={canvasRef} aria-hidden="true" className="fixed inset-0 block size-full touch-none" />

      {/* Name signs that float over each island (positioned by the 3D world every frame) */}
      <div className="pointer-events-none fixed inset-0 z-[5]">
        {projects.map((p, i) => (
          <button
            key={p.id}
            ref={(el) => { signRefs.current[i] = el; }}
            type="button"
            tabIndex={-1}
            onClick={() => jumpTo(i)}
            className="invisible pointer-events-auto absolute top-0 left-0 flex cursor-pointer items-center gap-[7px] whitespace-nowrap rounded-[9px] border-2 border-ink bg-paper px-[11px] py-[5px] text-sm font-semibold shadow-hard-sm
              after:absolute after:top-full after:left-1/2 after:-ml-px after:h-2.5 after:w-0.5 after:bg-ink after:content-['']"
          >
            <span
              className={`size-3 shrink-0 border-[1.5px] border-ink ${built.has(p.id) ? 'rounded-full bg-done' : 'tape-dot rounded-[3px]'}`}
            />
            <span className="flex flex-col items-start leading-tight">
              <span className="text-[10px] font-bold tracking-[0.06em] uppercase opacity-60">{p.island}</span>
              {p.title}
            </span>
          </button>
        ))}
      </div>

      <Hud
        profile={profile}
        builtCount={builtCount}
        total={projects.length}
        onOpenList={() => setListOpen(true)}
        onNext={() => worldRef.current && jumpTo(worldRef.current.nextIndex())}
      />

      <Intro
        profile={profile}
        count={projects.length}
        open={introOpen}
        touch={touch}
        onStart={() => setIntroOpen(false)}
        onList={() => { setIntroOpen(false); setListOpen(true); }}
      />

      <ProjectCard
        project={projects[shown]}
        index={shown}
        open={active >= 0}
        progress={progress}
        touch={touch}
        shore={shore}
        onAshore={() => worldRef.current?.goAshore()}
        onBoard={() => worldRef.current?.board()}
      />

      <div
        style={{ background: 'color-mix(in srgb, var(--color-shallow) 55%, var(--color-paper))' }}
        className={`${panel} fixed right-5 bottom-5 z-10 flex flex-col items-center gap-0.5 px-2 pt-2 pb-1.5
          max-md:top-16 max-md:right-3 max-md:bottom-auto max-md:p-[5px]`}
      >
        <canvas ref={minimapRef} aria-label="Map: click an island to sail there" className="block size-40 max-md:size-28" />
        <span className="text-[11px] font-semibold opacity-75 max-md:hidden">Map · click to jump</span>
        <div className="mt-1 flex w-full flex-col gap-1 max-md:mt-0.5">
          <button type="button" className={mapBtn} onClick={() => jumpTo(home)}>
            <span aria-hidden="true">⌂</span> My island
          </button>
          {sponsors.length > 0 && (
            <button type="button" className={mapBtn} onClick={() => jumpToSponsor(0)}>
              <span aria-hidden="true" style={{ color: sponsors[0].sponsor.colors.primary }}>★</span> Sponsor
            </button>
          )}
        </div>
      </div>

      {sponsorShown >= 0 && (
        <SponsorCard sponsor={sponsors[sponsorShown].sponsor} open={nearSponsor >= 0} touch={touch} />
      )}

      {!touch && (
        <p
          className={`fixed bottom-[18px] left-1/2 z-[5] -translate-x-1/2 whitespace-nowrap rounded-full border-[1.5px] border-ink bg-paper/85 px-3 py-1.5 text-[13px] font-medium transition-opacity duration-400 max-md:hidden
            ${introOpen ? 'opacity-0' : ''}`}
        >
          <Kbd>W</Kbd><Kbd>S</Kbd> throttle · <Kbd>A</Kbd><Kbd>D</Kbd> steer · <Kbd>Space</Kbd> boost · <Kbd>E</Kbd> ashore · <Kbd>N</Kbd> next island
        </p>
      )}

      <Instruments subscribe={subscribeTelemetry} />

      {touch && <Joystick joy={touchInput.current} />}
      {touch && (
        <button
          type="button"
          aria-label="Boost"
          className={`${btn.primary} fixed right-5 bottom-10 z-30 size-[72px] justify-center !rounded-full !p-0 text-[15px] select-none`}
          onPointerDown={() => { touchInput.current.boost = true; }}
          onPointerUp={() => { touchInput.current.boost = false; }}
          onPointerCancel={() => { touchInput.current.boost = false; }}
          onPointerLeave={() => { touchInput.current.boost = false; }}
        >
          Boost
        </button>
      )}

      <ListView
        open={listOpen}
        profile={profile}
        projects={projects}
        built={built}
        onClose={() => setListOpen(false)}
        onJump={jumpTo}
      />

      <Loader visible={loading} />
    </>
  );
}

const mapBtn =
  'flex w-full cursor-pointer items-center justify-center gap-1 rounded-full border-[1.5px] border-ink bg-paper px-2 py-[3px] text-xs font-semibold ' +
  'shadow-hard-xs hover:bg-white active:translate-y-px focus-visible:outline-2 focus-visible:outline-hazard max-md:px-1 max-md:text-[11px]';

function Kbd({ children }: { children: string }) {
  return (
    <kbd className="mr-0.5 inline-block min-w-[18px] rounded border-[1.5px] border-ink bg-white px-1 text-center text-[11px] font-bold">
      {children}
    </kbd>
  );
}
