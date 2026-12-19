import type { Profile } from '@/types/portfolio';
import { btn } from './styles';

interface HudProps {
  profile: Profile;
  builtCount: number;
  total: number;
  onOpenList: () => void;
  onNext: () => void;
}

export default function Hud({ profile, builtCount, total, onOpenList, onNext }: HudProps) {
  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-3 p-4 px-5 max-md:p-3">
      <div className="pointer-events-auto flex flex-col [text-shadow:0_1px_0_rgba(255,255,255,0.6)]">
        <h1 className="text-2xl font-bold tracking-tight max-md:text-xl">{profile.name}</h1>
        <p className="text-[13px] font-medium opacity-80 max-md:hidden">{profile.tagline}</p>
      </div>
      <nav className="pointer-events-auto flex flex-wrap items-center justify-end gap-2" aria-label="Main">
        <span className="rounded-full bg-ink px-3 py-1.5 text-[13px] font-semibold text-hazard max-md:hidden">
          {builtCount} / {total} built
        </span>
        <button type="button" className={btn.primary} onClick={onNext} aria-label="Sail to the next island">
          Next<span className="max-md:hidden">&nbsp;island</span> →
        </button>
        <button type="button" className={btn.light} onClick={onOpenList}>
          List<span className="max-md:hidden">&nbsp;view</span>
        </button>
        <a className={btn.dark} href={profile.github} target="_blank" rel="noopener noreferrer">
          GitHub ↗
        </a>
      </nav>
    </header>
  );
}
