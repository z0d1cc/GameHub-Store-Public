import {
  Compass,
  Gauge,
  Ghost,
  Map,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  type LucideIcon,
} from "lucide-react";

type GenreMeta = { icon: LucideIcon; color: string; blurb: string };

const GENRE_MAP: Record<string, GenreMeta> = {
  Action: { icon: Swords, color: "#e935c1", blurb: "Fast combat and big set pieces" },
  Adventure: { icon: Compass, color: "#f59e0b", blurb: "Story-led journeys" },
  Sports: { icon: Trophy, color: "#22d3ee", blurb: "Arcade and team sports" },
  Racing: { icon: Gauge, color: "#8b5cf6", blurb: "Speed, drift and championships" },
  Fighting: { icon: Shield, color: "#fb7185", blurb: "One-on-one combat" },
  "Open World": { icon: Map, color: "#34d399", blurb: "Wide worlds to explore" },
  Horror: { icon: Ghost, color: "#a78bfa", blurb: "Tense survival nights" },
  RPG: { icon: Sparkles, color: "#facc15", blurb: "Deep role-playing epics" },
};

const FALLBACK: GenreMeta = { icon: Sparkles, color: "#d946ef", blurb: "More titles to discover" };

export function genreMeta(genre: string): GenreMeta {
  return GENRE_MAP[genre] ?? FALLBACK;
}
