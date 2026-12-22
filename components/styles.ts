// Shared Tailwind class strings, so every button and panel looks the same.

const btnBase =
  'inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-ink px-[15px] py-2 ' +
  'text-sm font-semibold no-underline shadow-hard-sm transition-[translate,box-shadow] duration-75 ' +
  'hover:-translate-y-px hover:shadow-hard-md active:translate-y-0.5 active:shadow-hard-xs ' +
  'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-hazard ' +
  'max-md:px-3 max-md:py-[7px] max-md:text-[13px]';

export const btn = {
  /** shape only: add your own colours */
  base: btnBase,
  light: `${btnBase} bg-paper text-ink`,
  dark: `${btnBase} bg-ink text-paper`,
  primary: `${btnBase} bg-hazard text-ink`,
};

export const panel = 'overflow-hidden rounded-2xl border-2 border-ink bg-paper shadow-hard';

export const kicker = 'mb-1 text-xs font-semibold uppercase tracking-[0.08em] opacity-70';
