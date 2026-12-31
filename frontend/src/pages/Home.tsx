import { ArrowRight, ArrowUpRight, ClipboardCheck, ListPlus, ShieldCheck, Store } from "lucide-react";
import gsap from "gsap";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { GameCard } from "../components/GameCard";
import { GameModal } from "../components/GameModal";
import { Hero } from "../components/Hero";
import { useMotionPrefs } from "../context/MotionProvider";
import { useGames } from "../hooks/useGames";
import { api } from "../lib/api";
import { genreMeta } from "../lib/genres";
import { GENRES, type Game, type Meta } from "../types";

const TRUST_ITEMS = [
  "PlayStation 4 · GoldHEN stations",
  "Prices in Algerian Dinars (DZD)",
  "No account needed",
  "Touch-first ordering",
];

const STEPS = [
  {
    icon: ListPlus,
    title: "Pick your games",
    copy: "Search the library, filter by genre or price and add every title you want. Tap a cover for details.",
  },
  {
    icon: ClipboardCheck,
    title: "Review your list",
    copy: "Check the titles, total size and total price in DZD. Add your name and phone if you want an order record.",
  },
  {
    icon: Store,
    title: "Show your order code",
    copy: "Send the request and keep the code. Staff confirm the price, collect payment and prepare your games.",
  },
];

function FeaturedSkeleton() {
  return (
    <div className="plate p-3" aria-hidden="true">
      <div className="skeleton aspect-[3/4] w-full rounded-xl" />
      <div className="space-y-3 p-2 pt-4">
        <div className="skeleton h-3 w-20" />
        <div className="skeleton h-5 w-3/4" />
        <div className="skeleton h-3 w-full" />
        <div className="skeleton h-[48px] w-full rounded-xl" />
      </div>
    </div>
  );
}

export default function Home() {
  const { games, loading, error, retry } = useGames({ sort: "featured" });
  const [activeGame, setActiveGame] = useState<Game | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const genreGridRef = useRef<HTMLDivElement>(null);
  const { lite } = useMotionPrefs();

  useEffect(() => {
    api
      .meta()
      .then(setMeta)
      .catch(() => undefined);
  }, []);

  const featured = useMemo(() => {
    const marked = games.filter((game) => game.featured && game.availability !== "unavailable");
    return (marked.length > 0 ? marked : games).slice(0, 4);
  }, [games]);

  const genreCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const game of games) counts[game.genre] = (counts[game.genre] ?? 0) + 1;
    return counts;
  }, [games]);

  useEffect(() => {
    if (lite || loading || !genreGridRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from(".genre-tile", {
        opacity: 0,
        y: 24,
        duration: 0.55,
        stagger: 0.05,
        ease: "power2.out",
        clearProps: "all",
      });
    }, genreGridRef);
    return () => ctx.revert();
  }, [lite, loading]);

  const showSkeletons = loading && games.length === 0;

  return (
    <>
      <Hero games={featured} meta={meta} loading={loading} error={error} onRetry={retry} />

      <section aria-label="Store facts" className="mt-16 border-y border-white/[0.07] bg-white/[0.015]">
        <div className="mx-auto grid max-w-[1440px] grid-cols-2 gap-x-6 gap-y-3 px-4 py-4 sm:px-6 lg:grid-cols-4 lg:px-10">
          {TRUST_ITEMS.map((item) => (
            <p key={item} className="flex items-center gap-2.5 text-[11px] font-medium uppercase tracking-[0.1em] text-white/55">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-fuchsia-400" aria-hidden="true" />
              {item}
            </p>
          ))}
        </div>
      </section>

      {/* Spotlight */}
      <section className="pt-16 sm:pt-24" aria-labelledby="spotlight-heading">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <h2 id="spotlight-heading" className="font-display text-[30px] font-extrabold leading-tight tracking-[-0.03em] text-white sm:text-[40px]">
              Handpicked for the lounge.
            </h2>
            <Link to="/games" className="group inline-flex min-h-[48px] items-center gap-2 self-start rounded-xl text-sm font-semibold text-fuchsia-200 transition hover:text-white sm:self-auto">
              View the full library
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 min-[450px]:grid-cols-2 lg:grid-cols-4">
            {showSkeletons ? (
              Array.from({ length: 4 }, (_, index) => <FeaturedSkeleton key={index} />)
            ) : featured.length > 0 ? (
              featured.map((game, index) => (
                <GameCard key={game.id} game={game} index={index} onOpen={setActiveGame} />
              ))
            ) : (
              <div className="col-span-full plate p-8 text-center">
                <p className="font-display text-lg font-semibold text-white">The shelf is empty right now.</p>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-white/60">
                  {error ?? "No titles are published yet. Ask the counter team or try again in a moment."}
                </p>
                <button type="button" onClick={retry} className="btn-secondary mt-5">
                  Refresh the library
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Genres */}
      <section className="pt-20 sm:pt-28" aria-labelledby="genres-heading">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <h2 id="genres-heading" className="font-display text-[30px] font-extrabold leading-tight tracking-[-0.03em] text-white sm:text-[40px]">
              What are you in the mood for?
            </h2>
            <p className="max-w-sm text-sm leading-relaxed text-white/60">
              Eight genres, one shelf. Tap a genre to jump straight into the matching titles.
            </p>
          </div>

          <div ref={genreGridRef} className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {GENRES.map((genre) => {
              const metaInfo = genreMeta(genre);
              const Icon = metaInfo.icon;
              const count = genreCounts[genre];
              return (
                <Link
                  key={genre}
                  to={`/games?genre=${encodeURIComponent(genre)}`}
                  className="genre-tile group relative flex min-h-[148px] flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.08] p-4 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-1 hover:border-fuchsia-400/35 hover:shadow-lift sm:p-5"
                  style={{
                    backgroundImage: "linear-gradient(180deg, #171129 0%, #100c1d 100%)",
                    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.07), 0 5px 0 #07050f, 0 22px 34px -20px rgba(0,0,0,0.9)",
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full opacity-0 blur-3xl transition-opacity duration-500 group-hover:opacity-40"
                    style={{ background: metaInfo.color }}
                  />
                  <div className="flex items-start justify-between">
                    <span
                      className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-white/10 sm:h-12 sm:w-12"
                      style={{
                        background: `linear-gradient(180deg, ${metaInfo.color}38, ${metaInfo.color}14)`,
                        color: metaInfo.color,
                        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.18), 0 4px 0 rgba(4,3,10,0.85), 0 10px 18px -10px ${metaInfo.color}99`,
                      }}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <ArrowUpRight className="h-4 w-4 text-white/30 transition duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white/90" aria-hidden="true" />
                  </div>
                  <div className="mt-5">
                    <h3 className="font-display text-[17px] font-bold leading-tight tracking-[-0.02em] text-white sm:text-lg">{genre}</h3>
                    <p className="mt-1 text-[11.5px] leading-snug text-white/55 sm:text-xs">
                      {showSkeletons ? "Loading…" : `${count ?? 0} ${count === 1 ? "title" : "titles"}`} · {metaInfo.blurb}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-28 pt-20 sm:pt-28" aria-labelledby="how-heading">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
          <div className="max-w-2xl">
            <h2 id="how-heading" className="font-display text-[30px] font-extrabold leading-tight tracking-[-0.03em] text-white sm:text-[42px]">
              From screen to sofa in three steps.
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-white/60">
              The tablet is your shortcut to the counter. No queues at a busy till and no forms to sign.
            </p>
          </div>

          <div className="mt-9 grid gap-5 md:grid-cols-3">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <article
                  key={step.title}
                  className="group relative flex flex-col rounded-2xl border border-white/[0.08] p-6 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-1 hover:border-fuchsia-400/30 hover:shadow-lift sm:p-7"
                  style={{
                    backgroundImage: "linear-gradient(180deg, #171129 0%, #100c1d 100%)",
                    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.07), 0 5px 0 #07050f, 0 24px 40px -24px rgba(0,0,0,0.95)",
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-12 w-12 items-center justify-center rounded-[12px] border border-fuchsia-400/25 bg-gradient-to-b from-fuchsia-500/30 to-fuchsia-500/10 text-fuchsia-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_4px_0_rgba(4,3,10,0.85)]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-display text-2xl font-extrabold tracking-[-0.02em] text-white/20">0{index + 1}</span>
                  </div>
                  <h3 className="mt-6 font-display text-xl font-bold tracking-[-0.02em] text-white">{step.title}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-white/60">{step.copy}</p>
                </article>
              );
            })}
          </div>

          <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-fuchsia-400/20 bg-gradient-to-b from-fuchsia-500/[0.1] to-fuchsia-500/[0.03] p-5 shadow-inner-line sm:flex-row sm:items-start sm:p-6">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-fuchsia-400/25 bg-fuchsia-500/15 text-fuchsia-200 shadow-inner-line">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-display text-[15px] font-semibold text-white">Requests first. A person confirms every order.</p>
              <p className="mt-1.5 max-w-4xl text-sm leading-relaxed text-white/60">
                This kiosk sends your list to the counter and shows an estimate from the catalogue prices.
                Staff confirm the final price, record your payment and prepare your titles. Installation on a
                modified PS4 (GoldHEN) is started by staff and checked on the console.
              </p>
            </div>
          </div>
        </div>
      </section>

      <GameModal game={activeGame} onClose={() => setActiveGame(null)} />
    </>
  );
}
