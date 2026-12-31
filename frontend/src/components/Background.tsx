export function Background() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-ink-950">
      {/* Volumetric stage lighting */}
      <div className="absolute inset-0 bg-[radial-gradient(1100px_640px_at_14%_-10%,rgba(124,58,237,0.36),transparent_62%),radial-gradient(900px_620px_at_94%_14%,rgba(217,70,239,0.22),transparent_60%),radial-gradient(900px_560px_at_52%_112%,rgba(91,124,255,0.16),transparent_64%)]" />

      {/* Two soft spot beams falling on the stage */}
      <div
        className="absolute -top-40 left-[16%] h-[720px] w-[380px] origin-top -rotate-[18deg] opacity-50 blur-[2px]"
        style={{
          background:
            "conic-gradient(from 180deg at 50% 0%, transparent 0deg, rgba(168,85,247,0.16) 12deg, rgba(217,70,239,0.08) 20deg, transparent 26deg)",
          maskImage: "linear-gradient(to bottom, black, transparent 92%)",
          WebkitMaskImage: "linear-gradient(to bottom, black, transparent 92%)",
        }}
      />
      <div
        className="absolute -top-40 right-[12%] h-[680px] w-[340px] origin-top rotate-[16deg] opacity-45 blur-[2px]"
        style={{
          background:
            "conic-gradient(from 180deg at 50% 0%, transparent 0deg, rgba(91,124,255,0.15) 12deg, rgba(217,70,239,0.07) 20deg, transparent 26deg)",
          maskImage: "linear-gradient(to bottom, black, transparent 92%)",
          WebkitMaskImage: "linear-gradient(to bottom, black, transparent 92%)",
        }}
      />

      {/* Stage floor glow */}
      <div className="absolute inset-x-0 bottom-0 h-[420px] bg-[radial-gradient(60%_70%_at_50%_100%,rgba(124,58,237,0.18),transparent_70%)]" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink-950 to-transparent" />
    </div>
  );
}
