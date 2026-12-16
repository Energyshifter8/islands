export default function Loader({ visible }: { visible: boolean }) {
  return (
    <div
      role="status"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center gap-3.5 bg-sky font-semibold transition-opacity duration-600
        ${visible ? '' : 'pointer-events-none opacity-0'}`}
    >
      <div className="flex h-[70px] flex-col-reverse items-center gap-[3px]">
        <span className="block h-[18px] w-[46px] animate-drop rounded border-2 border-ink bg-hazard" />
        <span className="block h-[18px] w-9 animate-drop rounded border-2 border-ink bg-paper [animation-delay:0.25s]" />
        <span className="block h-[18px] w-[26px] animate-drop rounded border-2 border-ink bg-[#e2613f] [animation-delay:0.5s]" />
      </div>
      <p>{visible ? 'Laying foundations…' : ''}</p>
    </div>
  );
}
