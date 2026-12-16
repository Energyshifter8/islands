import type { Profile } from '@/types/portfolio';
import { btn, kicker, panel } from './styles';

interface IntroProps {
  profile: Profile;
  count: number;
  open: boolean;
  touch: boolean;
  onStart: () => void;
  onList: () => void;
}

export default function Intro({ profile, count, open, touch, onStart, onList }: IntroProps) {
  return (
    <section
      inert={!open}
      className={`${panel} fixed bottom-6 left-6 z-30 w-[min(420px,calc(100vw-48px))] transition-[opacity,translate] duration-500
        max-md:bottom-3 max-md:left-3 max-md:w-[calc(100vw-24px)] ${touch ? 'max-md:bottom-[164px]' : ''}
        ${open ? '' : 'pointer-events-none translate-y-5 opacity-0'}`}
    >
      <div className="tape" />
      <div className="px-[22px] pt-[18px] pb-5">
        <p className={kicker}>Portfolio · {count} islands</p>
        <h2 className="mt-0.5 mb-2 text-[34px] leading-[1.05] font-bold tracking-tight max-md:text-[28px]">
          {profile.name}
          <span className="block text-sea">is building something.</span>
        </h2>
        <p className="mb-4 text-[15px] leading-relaxed">
          Each island holds one project, still under construction. Take the helm, sail up to an island and watch it get built.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={btn.primary} onClick={onStart}>
            Set sail
          </button>
          <button
            type="button"
            onClick={onList}
            className="cursor-pointer p-1 text-sm underline underline-offset-[3px] opacity-80 hover:opacity-100"
          >
            Show me a plain list instead
          </button>
        </div>
      </div>
    </section>
  );
}
