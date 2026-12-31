import { Filter, LayoutGrid, List, Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { GameCard } from "../components/GameCard";
import { GameModal } from "../components/GameModal";
import { useGames } from "../hooks/useGames";
import { GENRES, type Game } from "../types";

const SORTS = [
  { value: "featured", label: "Featured" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "title", label: "Title A–Z" },
  { value: "rating", label: "Top rated" },
  { value: "size", label: "Smallest size" },
];

export default function Library() {
  const [params, setParams] = useSearchParams();
  const initialGenre = params.get("genre") ?? "";
  const [genre, setGenre] = useState(initialGenre);
  const [availability, setAvailability] = useState("");
  const [sort, setSort] = useState("featured");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [showFilters, setShowFilters] = useState(false);
  const [activeGame, setActiveGame] = useState<Game | null>(null);

  useEffect(() => {
    const next = params.get("genre") ?? "";
    if (next) setGenre(next);
  }, [params]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const query = useMemo(
    () => ({
      sort,
      genre: genre || undefined,
      availability: availability || undefined,
      search: search || undefined,
      min_price: minPrice !== "" ? minPrice : undefined,
      max_price: maxPrice !== "" ? maxPrice : undefined,
    }),
    [sort, genre, availability, search, minPrice, maxPrice]
  );
  const { games, loading, error, retry } = useGames(query);

  const chooseGenre = (value: string) => {
    setGenre(value);
    const next = new URLSearchParams(params);
    if (value) next.set("genre", value);
    else next.delete("genre");
    setParams(next, { replace: true });
  };

  const clearFilters = () => {
    setSearchInput("");
    setSearch("");
    setAvailability("");
    setMinPrice("");
    setMaxPrice("");
    setSort("featured");
    chooseGenre("");
  };

  const activeFilterCount = [genre, availability, search, minPrice, maxPrice].filter(Boolean).length;

  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-8 sm:px-6 sm:pt-12 lg:px-10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-[34px] font-extrabold leading-none tracking-[-0.03em] text-white sm:text-[46px]">
            All games
          </h1>
          <p className="mt-3 text-sm text-white/60">
            {loading ? "Loading titles…" : `${games.length} ${games.length === 1 ? "title" : "titles"} on the shelf`} · prices in DZD
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-[300px]">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" aria-hidden="true" />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search titles or genres"
              className="field !h-[50px] !rounded-2xl pl-11 pr-10"
              aria-label="Search games"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-white/40 transition hover:text-white"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFilters((value) => !value)}
              className={`btn-secondary !min-h-[50px] !rounded-2xl !px-4 lg:hidden ${showFilters ? "!border-fuchsia-400/50" : ""}`}
              aria-expanded={showFilters}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Filters
              {activeFilterCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-fuchsia-500 px-1.5 text-[11px] font-bold text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>
            <div className="flex rounded-2xl border border-white/[0.09] bg-white/[0.03] p-1">
              <button
                type="button"
                onClick={() => setView("grid")}
                className={`flex h-[42px] w-[42px] items-center justify-center rounded-xl transition ${view === "grid" ? "bg-white/10 text-white" : "text-white/40 hover:text-white"}`}
                aria-label="Grid view"
                aria-pressed={view === "grid"}
              >
                <LayoutGrid className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setView("list")}
                className={`flex h-[42px] w-[42px] items-center justify-center rounded-xl transition ${view === "list" ? "bg-white/10 text-white" : "text-white/40 hover:text-white"}`}
                aria-label="List view"
                aria-pressed={view === "list"}
              >
                <List className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Filter bar */}
              <div className={`${showFilters ? "block" : "hidden"} mt-5 space-y-4 rounded-2xl border border-white/[0.08] bg-ink-850 p-4 shadow-plate lg:mt-8 lg:block lg:!border-transparent lg:!bg-transparent lg:!p-0 lg:!shadow-none`}>
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          <button type="button" onClick={() => chooseGenre("")} className={`chip shrink-0 ${genre === "" ? "chip-active" : ""}`}>
            All genres
          </button>
          {GENRES.map((item) => (
            <button key={item} type="button" onClick={() => chooseGenre(item)} className={`chip shrink-0 ${genre === item ? "chip-active" : ""}`}>
              {item}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-white/60">
            <Filter className="h-3.5 w-3.5" aria-hidden="true" /> Sort
            <select value={sort} onChange={(event) => setSort(event.target.value)} className="field-sm !h-[44px] !w-auto !rounded-xl !text-sm font-medium !normal-case !tracking-normal !text-white">
              {SORTS.map((item) => (
                <option key={item.value} value={item.value} className="bg-ink-800">
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-white/60">
            Availability
            <select value={availability} onChange={(event) => setAvailability(event.target.value)} className="field-sm !h-[44px] !w-auto !rounded-xl !text-sm font-medium !normal-case !tracking-normal !text-white">
              <option value="" className="bg-ink-800">All titles</option>
              <option value="available" className="bg-ink-800">Available</option>
              <option value="limited" className="bg-ink-800">Limited copies</option>
            </select>
          </label>

          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-white/60">
            Price (DZD)
            <input
              type="number"
              min={0}
              inputMode="numeric"
              value={minPrice}
              onChange={(event) => setMinPrice(event.target.value)}
              placeholder="Min"
              className="field-sm !h-[44px] !w-[86px] !rounded-xl"
              aria-label="Minimum price in DZD"
            />
            <span className="text-white/25">–</span>
            <input
              type="number"
              min={0}
              inputMode="numeric"
              value={maxPrice}
              onChange={(event) => setMaxPrice(event.target.value)}
              placeholder="Max"
              className="field-sm !h-[44px] !w-[86px] !rounded-xl"
              aria-label="Maximum price in DZD"
            />
          </div>

          {activeFilterCount > 0 && (
            <button type="button" onClick={clearFilters} className="text-xs font-semibold text-fuchsia-200 underline-offset-4 hover:underline">
              Clear filters ({activeFilterCount})
            </button>
          )}
        </div>
      </div>

      {/* Results */}
      <div className="mt-7 pb-4">
        {loading && games.length === 0 ? (
          <div className={view === "grid" ? "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" : "space-y-3"}>
            {Array.from({ length: 8 }, (_, index) => (
              <div key={index} className="card-surface p-3" aria-hidden="true">
                <div className="skeleton aspect-[3/4] w-full rounded-xl" />
                <div className="mt-3 space-y-2">
                  <div className="skeleton h-4 w-3/4" />
                  <div className="skeleton h-3 w-1/2" />
                  <div className="skeleton h-11 w-full rounded-2xl" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-400/25 bg-rose-500/[0.08] p-8 text-center">
            <p className="font-display text-lg font-semibold text-white">Could not load the library.</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-white/65">{error}</p>
            <button type="button" onClick={retry} className="btn-secondary mt-5">Try again</button>
          </div>
        ) : games.length === 0 ? (
          <div className="plate p-10 text-center">
            <p className="font-display text-xl font-bold text-white">No titles match these filters.</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-white/65">Try a different genre, search word or price range.</p>
            <button type="button" onClick={clearFilters} className="btn-secondary mt-5">Clear filters</button>
          </div>
        ) : view === "grid" ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {games.map((game, index) => (
              <GameCard key={game.id} game={game} index={index} onOpen={setActiveGame} />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {games.map((game, index) => (
              <GameCard key={game.id} game={game} index={index} onOpen={setActiveGame} view="list" />
            ))}
          </div>
        )}
      </div>

      <GameModal game={activeGame} onClose={() => setActiveGame(null)} />
    </div>
  );
}
