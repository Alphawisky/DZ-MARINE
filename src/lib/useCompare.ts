import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'dzmarine-compare';
export const MAX_COMPARE = 3;
const EVENT_NAME = 'dzmarine:compare-change';

function readStored(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is string => typeof v === 'string').slice(0, MAX_COMPARE);
  } catch {
    return [];
  }
}

/**
 * Compare selection shared by ListingCard and CompareTray.
 * Ids persist in localStorage (max 3) and stay in sync across
 * hook instances through a window event + the storage event.
 */
export function useCompare() {
  const [ids, setIds] = useState<string[]>(() => readStored());

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) setIds(readStored());
    };
    const onCustom = () => setIds(readStored());
    window.addEventListener('storage', onStorage);
    window.addEventListener(EVENT_NAME, onCustom);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(EVENT_NAME, onCustom);
    };
  }, []);

  const persist = useCallback((next: string[]) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage unavailable (private mode, quota): keep in-memory state only.
    }
    setIds(next);
    window.dispatchEvent(new Event(EVENT_NAME));
  }, []);

  const toggle = useCallback(
    (id: string) => {
      const current = readStored();
      if (current.includes(id)) {
        persist(current.filter((v) => v !== id));
      } else if (current.length < MAX_COMPARE) {
        persist([...current, id]);
      }
    },
    [persist]
  );

  const remove = useCallback(
    (id: string) => {
      persist(readStored().filter((v) => v !== id));
    },
    [persist]
  );

  const clear = useCallback(() => persist([]), [persist]);

  return {
    ids,
    count: ids.length,
    isFull: ids.length >= MAX_COMPARE,
    isCompared: (id: string) => ids.includes(id),
    toggle,
    remove,
    clear,
  };
}
