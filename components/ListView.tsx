'use client';

import { useEffect, useRef } from 'react';
import type { Profile, Project } from '@/types/portfolio';
import { hex } from '@/game/util';
import Tags from './Tags';
import { btn, kicker } from './styles';

// Plain, accessible list of every project, for people who can't or don't want to use 3D.
interface ListViewProps {
  open: boolean;
  profile: Profile;
  projects: Project[];
  built: ReadonlySet<string>;
  onClose: () => void;
  onJump: (index: number) => void;
}

export default function ListView({ open, profile, projects, built, onClose, onJump }: ListViewProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);

  return (
    <section
      aria-label="Project list"
      hidden={!open}
      className="fixed inset-0 z-40 overflow-y-auto bg-paper/95"
    >
      <div className="mx-auto max-w-[760px] px-5 pt-8 pb-16">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-4xl font-bold tracking-tight">{profile.name}</h2>
            <p className="mt-1 opacity-80">{profile.tagline}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a className={btn.dark} href={profile.github} target="_blank" rel="noopener noreferrer">
              GitHub ↗
            </a>
            <button ref={closeRef} type="button" className={btn.light} onClick={onClose}>
              Back to the islands
            </button>
          </div>
        </div>
        <ol className="grid gap-4">
          {projects.map((p, i) => {
            const accent = hex(p.accent);
            return (
              <li
                key={p.id}
                className="rounded-2xl border-2 border-l-[10px] border-ink bg-white px-5 py-[18px] shadow-hard-md"
                style={{ borderLeftColor: accent }}
              >
                <p className={kicker}>
                  Island {String(i + 1).padStart(2, '0')} · {p.island}
                  {built.has(p.id) && ' · Built'}
                </p>
                <h3 className="mb-1.5 text-[22px] font-semibold">{p.title}</h3>
                <p className="mb-3 leading-relaxed">{p.text}</p>
                <Tags items={p.tech} accent={accent} />
                <div className="flex flex-wrap gap-2">
                  <a className={btn.primary} href={p.link} target="_blank" rel="noopener noreferrer">
                    Open project ↗
                  </a>
                  <button type="button" className={btn.light} onClick={() => onJump(i)}>
                    Sail there
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
