'use client';

import { useState } from 'react';
import type { Sponsor } from '@/config/sponsor';
import { btn, kicker, panel } from './styles';

interface SponsorCardProps {
  sponsor: Sponsor;
  open: boolean;
  touch: boolean;
}

/** Shown when the ship sails up to a sponsor island. Loaded lazily (see Portfolio). */
export default function SponsorCard({ sponsor, open, touch }: SponsorCardProps) {
  const { primary, secondary, accent, dark } = sponsor.colors;
  const [logoOk, setLogoOk] = useState(true);
  return (
    <aside
      aria-live="polite"
      aria-label={`Sponsor: ${sponsor.name}`}
      inert={!open}
      className={`${panel} fixed top-[84px] right-5 z-10 w-[340px] transition-[translate] duration-[450ms] ease-[cubic-bezier(0.2,0.9,0.3,1.15)]
        max-md:inset-x-3 max-md:top-auto max-md:bottom-3 max-md:w-auto ${touch ? 'max-md:bottom-[164px]' : ''}
        ${open ? 'translate-x-0 translate-y-0' : 'translate-x-[calc(100%+40px)] max-md:translate-x-0 max-md:translate-y-[calc(100%+200px)]'}`}
    >
      <div
        className="h-3 border-b-2 border-ink"
        style={{ background: `linear-gradient(90deg, ${primary}, ${accent ?? secondary}, ${secondary})` }}
      />
      <div className="px-5 pt-4 pb-5 max-md:pt-3 max-md:pb-4">
        <p className={kicker}>Sponsor island</p>
        <div className="mb-2 flex items-center gap-3">
          {logoOk && (
            // eslint-disable-next-line @next/next/no-img-element -- the sponsor's own SVG, shown as is
            <img
              src={sponsor.logoSvgPath}
              alt=""
              className="h-11 w-auto max-w-[120px] shrink-0 object-contain max-md:h-9"
              onError={() => setLogoOk(false)}
            />
          )}
          <h2 className="text-[26px] leading-tight font-bold tracking-tight max-md:text-[22px]" style={{ color: dark }}>
            {sponsor.name}
          </h2>
        </div>
        <p className="mb-4 text-[15px] leading-relaxed max-md:mb-3 max-md:text-sm">{sponsor.tagline}</p>
        <a
          className={`${btn.base} text-white`}
          style={{ background: secondary }}
          href={sponsor.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          Visit website ↗
        </a>
      </div>
    </aside>
  );
}
