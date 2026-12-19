import { createInitialState } from '../data/seedData';
import { PantryItem, TasteGuardState } from '../types/tasteguard';

const STORAGE_KEY = 'tasteguard_state_v1';
const OFFLINE_CACHE_NAME = 'tasteguard-offline-data-v1';

/**
 * Clean repository abstraction backed by localStorage.
 * Replace this implementation with an HTTP/Prisma repository client later without changing UI code.
 */
export interface TasteGuardRepository {
  loadState(): TasteGuardState;
  saveState(state: TasteGuardState): void;
  resetState(): TasteGuardState;
  cacheOfflineSnapshot(kind: 'chef-card' | 'pantry', payload: unknown): Promise<string>;
  getOfflineSnapshot<T>(kind: 'chef-card' | 'pantry'): Promise<T | null>;
}

function mergeWithDefaults(parsed: Partial<TasteGuardState>): TasteGuardState {
  const base = createInitialState();
  return {
    ...base,
    ...parsed,
    hardConstraints: { ...base.hardConstraints, ...(parsed.hardConstraints ?? {}) },
    softPreferences: { ...base.softPreferences, ...(parsed.softPreferences ?? {}) },
    rewards: { ...base.rewards, ...(parsed.rewards ?? {}) },
    notificationSettings: { ...base.notificationSettings, ...(parsed.notificationSettings ?? {}) },
    contextOverride: { ...base.contextOverride, ...(parsed.contextOverride ?? {}) },
  };
}

export const localRepository: TasteGuardRepository = {
  loadState(): TasteGuardState {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw) as Partial<TasteGuardState>;
      return mergeWithDefaults(parsed);
    } catch {
      return createInitialState();
    }
  },

  saveState(state: TasteGuardState): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota failures gracefully in restricted browser modes
    }
  },

  resetState(): TasteGuardState {
    const fresh = createInitialState();
    this.saveState(fresh);
    return fresh;
  },

  async cacheOfflineSnapshot(kind: 'chef-card' | 'pantry', payload: unknown): Promise<string> {
    const timestamp = new Date().toISOString();
    const record = { kind, savedAt: timestamp, payload };
    try {
      window.localStorage.setItem(`tasteguard_offline_${kind}`, JSON.stringify(record));
    } catch {
      // Ignore storage error
    }
    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(OFFLINE_CACHE_NAME);
        await cache.put(
          `/offline-snapshot/${kind}.json`,
          new Response(JSON.stringify(record), {
            headers: { 'Content-Type': 'application/json' },
          })
        );
      } catch {
        // Cache Storage may be unavailable in private browsing
      }
    }
    return timestamp;
  },

  async getOfflineSnapshot<T>(kind: 'chef-card' | 'pantry'): Promise<T | null> {
    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(OFFLINE_CACHE_NAME);
        const match = await cache.match(`/offline-snapshot/${kind}.json`);
        if (match) {
          return (await match.json()) as T;
        }
      } catch {
        // Fall through to localStorage
      }
    }
    try {
      const raw = window.localStorage.getItem(`tasteguard_offline_${kind}`);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  },
};

export function matchPantryKeywords(dishKeywords: string[], pantry: PantryItem[]): string[] {
  const available = pantry.filter((p) => p.stockLevel !== 'Out');
  const matched: string[] = [];
  for (const kw of dishKeywords) {
    const k = kw.toLowerCase();
    const hit = available.find((item) => item.name.toLowerCase().includes(k));
    if (hit && !matched.includes(hit.name)) {
      matched.push(hit.name);
    }
  }
  return matched;
}
