import type { Project } from '@/types/portfolio';
import type { ShoreInfo } from '@/game/world';
import { hex } from '@/game/util';
import Tags from './Tags';
import { btn, kicker, panel } from './styles';

interface ProjectCardProps {
  project: Project;
  index: number;
  open: boolean;
  /** Build progress, 0..1 */
  progress: number;
  touch: boolean;
  shore: ShoreInfo;
  onAshore: () => void;
  onBoard: () => void;
}

export default function ProjectCard({ project, index, open, progress, touch, shore, onAshore, onBoard }: ProjectCardProps) {
  const accent = hex(project.accent);
  const done = progress >= 1;
  return (
    <aside
      aria-live="polite"
      inert={!open}
      className={`${panel} fixed top-[84px] right-5 z-10 w-[340px] transition-[translate] duration-[450ms] ease-[cubic-bezier(0.2,0.9,0.3,1.15)]
        max-md:inset-x-3 max-md:top-auto max-md:bottom-3 max-md:w-auto ${touch ? 'max-md:bottom-[164px]' : ''}
        ${open ? 'translate-x-0 translate-y-0' : 'translate-x-[calc(100%+40px)] max-md:translate-x-0 max-md:translate-y-[calc(100%+200px)]'}`}
    >
      <div className="tape" />
      <div className="px-5 pt-4 pb-5">
        <p className={kicker}>
          Island {String(index + 1).padStart(2, '0')} · {project.island} ·{' '}
          <span style={{ color: accent }}>{done ? 'Built' : 'Under construction'}</span>
        </p>
        <h2 className="mb-2.5 text-[26px] leading-tight font-bold tracking-tight max-md:text-[22px]">{project.title}</h2>
        {!done && (
          <div className="h-2.5 overflow-hidden rounded-full border-2 border-ink bg-white">
            <div className="h-full" style={{ width: `${Math.round(progress * 100)}%`, background: accent }} />
          </div>
        )}
        <p className="my-3 text-[15px] leading-relaxed max-md:my-2 max-md:text-sm">{project.text}</p>
        <Tags items={project.tech} accent={accent} />
        <div className="flex flex-wrap items-center gap-2">
          <a className={btn.primary} href={project.link} target="_blank" rel="noopener noreferrer">
            Open project ↗
          </a>
          <ShoreButton shore={shore} touch={touch} onAshore={onAshore} onBoard={onBoard} />
        </div>
      </div>
    </aside>
  );
}

/** Go ashore / Board: only while tied up or slow enough to tie up, never while sailing. */
function ShoreButton({ shore, touch, onAshore, onBoard }: Pick<ProjectCardProps, 'shore' | 'touch' | 'onAshore' | 'onBoard'>) {
  const key = touch ? '' : ' (E)';
  switch (shore.state) {
    case 'sailing':
      return shore.canGoAshore ? (
        <button type="button" className={btn.dark} onClick={onAshore}>
          Go ashore{key}
        </button>
      ) : (
        <span className="text-xs font-medium opacity-70">Slow down to go ashore</span>
      );
    case 'ashore':
      return (
        <button type="button" className={btn.dark} onClick={onBoard}>
          Board{key}
        </button>
      );
    case 'mooring':
    case 'disembarking':
      return <span className="text-sm font-semibold opacity-75">Crew going ashore…</span>;
    default:
      return <span className="text-sm font-semibold opacity-75">All aboard…</span>;
  }
}
