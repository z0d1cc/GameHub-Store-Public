import { Gamepad2 } from "lucide-react";
import { useState } from "react";
import { genreMeta } from "../lib/genres";

export function GameCover({
  title,
  coverUrl,
  genre,
  className = "",
  rounded = "rounded-xl",
}: {
  title: string;
  coverUrl?: string | null;
  genre?: string;
  className?: string;
  rounded?: string;
}) {
  const [failed, setFailed] = useState(false);
  const meta = genreMeta(genre ?? "");
  const showImage = Boolean(coverUrl) && !failed;

  if (showImage) {
    return (
      <div className={`relative overflow-hidden bg-ink-800 ${rounded} ${className}`}>
        <img
          src={coverUrl ?? ""}
          alt={`${title} cover`}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden bg-ink-850 p-3.5 ${rounded} ${className}`}
      style={{
        backgroundImage: `linear-gradient(155deg, ${meta.color}42 0%, rgba(16,10,31,0.97) 48%, #0a0814 100%)`,
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.12), inset 0 0 0 1px rgba(255,255,255,0.05)",
      }}
      role="img"
      aria-label={`${title} placeholder artwork`}
    >
      <span
        aria-hidden="true"
        className="absolute -right-10 -top-10 h-28 w-28 rounded-full blur-2xl"
        style={{ background: meta.color, opacity: 0.35 }}
      />
      <span
        className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-white/15 bg-black/30 shadow-inner-line"
        style={{ color: meta.color }}
      >
        <Gamepad2 className="h-4 w-4" aria-hidden="true" />
      </span>
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/50">
          {genre || "Game"}
        </p>
        <p className="mt-1 line-clamp-3 font-display text-base font-bold leading-tight text-white">
          {title}
        </p>
      </div>
    </div>
  );
}
