import { ArrowRight, Clock3, Gamepad2, ShieldCheck, Sparkles, Wallet } from "lucide-react";
import { Suspense, lazy, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useMotionPrefs } from "../context/MotionProvider";
import { useTilt } from "../hooks/useTilt";
import type { Game, Meta } from "../types";
import { GameCover } from "./GameCover";

const HeroScene = lazy(() => import("./HeroScene"));

type CoverSlot = { style: CSSProperties; floatDelay: string };

function fanSlots(count: number): CoverSlot[] {
  if (count <= 1) {
    return [{ style: { left: "50%", top: "50%", width: "42%", transform: "translate(-50%, -50%) rotateY(-8deg) translateZ(60px)" }, floatDelay: "0s" }];
  }
  if (count === 2) {
    return [
      { style: { left: "13%", top: "50%", width: "35%", transform: "translateY(-50%) rotateY(20deg) translateZ(0px)" }, floatDelay: "0.8s" },
      { style: { right: "13%", top: "50%", width: "35%", transform: "translateY(-50%) rotateY(-20deg) translateZ(40px)" }, floatDelay: "0s" },
    ];
  }
  return [
    { style: { left: "3%", top: "50%", width: "30%", transform: "translateY(-50%) rotateY(26deg) translateZ(-10px)" }, floatDelay: "1.4s" },
    { style: { right: "3%", top: "50%", width: "30%", transform: "translateY(-50%) rotateY(-26deg) translateZ(-10px)" }, floatDelay: "0.7s" },
    { style: { left: "50%", top: "50%", width: "35%", transform: "translate(-50%, -50%) translateZ(80px)" }, floatDelay: "0s" },
  ];
}

export function Hero({
  games,
  meta,
  loading,
  error,
  onRetry,
}: {
  games: Game[];
  meta: Meta | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const { lite } = useMotionPrefs();
  const stage = useTilt(6);
  const notice =
    meta?.settings.kiosk_notice ||
    "Pick your games here, show your order code at the counter, and the team prepares everything.";
  const fan = games.slice(0, 3);
  const slots = fanSlots(fan.length);

  return (
    <section className="relative overflow-hidden pt-10 sm:pt-14 lg:pt-16" aria-labelledby="hero-heading">
      <div className="mx-auto grid max-w-[1440px] items-center gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.02fr] lg:gap-10 lg:px-10">
        <div className="relative z-10">
          <h1
            id="hero-heading"
            className="font-display text-[46px] font-extrabold leading-[0.94] tracking-[-0.03em] text-white sm:text-[66px] lg:text-[80px]"
          >
            YOUR GAME.
            <span className="mt-1 block text-fuchsia-300">YOUR WORLD.</span>
          </h1>

          <p className="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] font-medium text-white/65">
            <span className="h-1.5 w-1.5 rounded-full bg-fuchsia-400" aria-hidden="true" />
            {meta?.store || "GAMEHUB Store"}
            <span className="text-white/25" aria-hidden="true">·</span>
            PlayStation 4 Lounge
          </p>

          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-white/65 sm:text-base">{notice}</p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link to="/games" className="btn-primary min-w-[200px]">
              Browse the library
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <a href="#how-it-works" className="btn-secondary">
              How it works
            </a>
          </div>

          <div className="mt-10 grid max-w-lg grid-cols-3 gap-3">
            {[
              { icon: Gamepad2, label: "Titles online", value: loading ? "…" : `${games.length || "—"}` },
              { icon: Wallet, label: "Prices in", value: "DZD" },
              { icon: Clock3, label: "Open daily", value: "Lounge" },
            ].map((stat) => {
              const Icon = stat.icon;
              return (
                <div key={stat.label} className="plate px-3.5 py-3">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-fuchsia-400/25 bg-fuchsia-500/15 text-fuchsia-200 shadow-inner-line">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <p className="mt-2.5 font-display text-lg font-extrabold tracking-[-0.02em] text-white">{stat.value}</p>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/50">{stat.label}</p>
                </div>
              );
            })}
          </div>

          {error && (
            <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
              <span>{error}</span>
              <button type="button" onClick={onRetry} className="btn-sm-accent">
                Try again
              </button>
            </div>
          )}
        </div>

        {/* 3D display stage */}
        <div className="scene relative">
          <div
            ref={stage.ref}
            {...stage.tiltProps}
            className="tilt-3d preserve-3d relative mx-auto aspect-[4/3.25] w-full max-w-[620px] sm:aspect-[4/3]"
          >
            {/* Back plate with the light core */}
            <div
              className="absolute inset-[5%] rounded-[28px] border border-white/[0.09] shadow-plate"
              style={{ backgroundImage: "linear-gradient(160deg, #1d1440 0%, #100c1f 48%, #0a0814 100%)" }}
              aria-hidden="true"
            >
              <div className="absolute inset-0 overflow-hidden rounded-[28px]">
                <div className="absolute inset-0 bg-[radial-gradient(420px_300px_at_50%_42%,rgba(217,70,239,0.34),transparent_68%),radial-gradient(360px_280px_at_12%_88%,rgba(124,58,237,0.36),transparent_64%)]" />
                {!lite ? (
                  <Suspense fallback={null}>
                    <HeroScene />
                  </Suspense>
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="relative h-36 w-36 rotate-45 rounded-[28px] border border-fuchsia-400/35 bg-gradient-to-br from-violet-600/45 to-fuchsia-500/25 shadow-glow-magenta">
                      <div className="absolute inset-3 rounded-[18px] border border-white/15" />
                    </div>
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-ink-950/85 to-transparent" />
              </div>
            </div>

            {/* Cover fan standing in 3D space */}
            <div className="preserve-3d pointer-events-none absolute inset-0">
              <div
                className="absolute left-1/2 top-[82%] h-[7%] w-[62%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] bg-black/70 blur-xl"
                aria-hidden="true"
              />
              {fan.map((game, index) => {
                const slot = slots[index];
                if (!slot) return null;
                return (
                  <div key={game.id} className="preserve-3d absolute" style={slot.style}>
                    <div className="animate-floaty" style={{ animationDelay: slot.floatDelay }}>
                      <div className="relative rounded-[16px] border border-white/15 bg-ink-900 p-[5px] shadow-lift">
                        <GameCover
                          title={game.title}
                          coverUrl={game.cover_url}
                          genre={game.genre}
                          className="aspect-[3/4] w-full"
                          rounded="rounded-[11px]"
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-[16px] bg-[linear-gradient(118deg,rgba(255,255,255,0.22)_0%,transparent_28%,transparent_70%,rgba(0,0,0,0.28)_100%)]"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/10 bg-ink-950/85 px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.04em] text-white/70">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              Staff confirmed · {lite ? "Lite mode" : "3D live"}
            </div>
          </div>

          <div className="pointer-events-none absolute right-0 top-2 z-10 hidden items-center gap-2 rounded-xl border border-fuchsia-400/30 bg-ink-850 px-3.5 py-2.5 text-xs font-semibold text-fuchsia-100 shadow-key lg:flex">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Modified PS4 ready
          </div>
        </div>
      </div>
    </section>
  );
}
