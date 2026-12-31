import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import type { Game } from "../types";

export function useGames(query?: Record<string, string | number | boolean | undefined>) {
  const key = JSON.stringify(query ?? {});
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = JSON.parse(key) as Record<string, string | number | boolean | undefined>;
      const data = await api.games.list(params);
      setGames(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [key]);

  useEffect(() => {
    void load();
  }, [load]);

  return { games, loading, error, retry: load };
}
