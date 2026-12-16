interface TagsProps {
  items: string[];
  /** CSS colour used to tint the tags */
  accent: string;
}

export default function Tags({ items, accent }: TagsProps) {
  return (
    <ul className="mb-4 flex flex-wrap gap-1.5">
      {items.map((t) => (
        <li
          key={t}
          className="rounded-full border-[1.5px] border-ink px-2.5 py-0.5 text-xs font-semibold"
          style={{ background: `color-mix(in srgb, ${accent} 22%, white)` }}
        >
          {t}
        </li>
      ))}
    </ul>
  );
}
