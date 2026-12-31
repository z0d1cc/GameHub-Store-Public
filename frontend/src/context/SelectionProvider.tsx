import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

type SelectionCtx = {
  ids: number[];
  count: number;
  has: (id: number) => boolean;
  add: (id: number) => boolean;
  remove: (id: number) => void;
  clear: () => void;
  prune: (validIds: Set<number>) => void;
};

const Ctx = createContext<SelectionCtx>({
  ids: [],
  count: 0,
  has: () => false,
  add: () => false,
  remove: () => {},
  clear: () => {},
  prune: () => {},
});

const KEY = "gamehub.selection.v1";

function readIds(): number[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is number => Number.isInteger(value) && value > 0);
  } catch {
    return [];
  }
}

export function SelectionProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<number[]>(() => readIds());

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(ids));
    } catch {
      /* ignore */
    }
  }, [ids]);

  const has = useCallback((id: number) => ids.includes(id), [ids]);

  const add = useCallback((id: number) => {
    let added = false;
    setIds((current) => {
      if (current.includes(id) || current.length >= 24) return current;
      added = true;
      return [...current, id];
    });
    return added;
  }, []);

  const remove = useCallback((id: number) => {
    setIds((current) => current.filter((value) => value !== id));
  }, []);

  const clear = useCallback(() => setIds([]), []);

  const prune = useCallback((validIds: Set<number>) => {
    setIds((current) => {
      const next = current.filter((id) => validIds.has(id));
      return next.length === current.length ? current : next;
    });
  }, []);

  const value = useMemo<SelectionCtx>(
    () => ({ ids, count: ids.length, has, add, remove, clear, prune }),
    [ids, has, add, remove, clear, prune]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSelection(): SelectionCtx {
  return useContext(Ctx);
}
