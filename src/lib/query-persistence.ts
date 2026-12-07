import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { QueryClient } from '@tanstack/react-query';

const CACHE_KEY = 'edai.react_query.cache.v1';
const PERSISTED_ROOT_KEYS = new Set([
  'overview',
  'reports-overview',
  'courses',
  'campus',
  'leaves',
  'attendance',
  'institution',
  'settings',
  'profile',
  'people',
  'users',
  'course-docs',
  'course-issues',
  'course-quizzes',
]);

async function readCacheItem(): Promise<string | null> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.localStorage.removeItem(CACHE_KEY);
    return window.sessionStorage.getItem(CACHE_KEY);
  }
  return AsyncStorage.getItem(CACHE_KEY);
}

async function writeCacheItem(value: string): Promise<void> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.localStorage.removeItem(CACHE_KEY);
    window.sessionStorage.setItem(CACHE_KEY, value);
    return;
  }
  await AsyncStorage.setItem(CACHE_KEY, value);
}

async function removeCacheItem(): Promise<void> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.localStorage.removeItem(CACHE_KEY);
    window.sessionStorage.removeItem(CACHE_KEY);
    return;
  }
  await AsyncStorage.removeItem(CACHE_KEY);
}

interface PersistedEntry {
  queryKey: readonly unknown[];
  data: unknown;
  dataUpdatedAt: number;
}

export async function hydrateQueryCache(queryClient: QueryClient): Promise<void> {
  try {
    const raw = await readCacheItem();
    if (!raw) return;
    const entries = JSON.parse(raw) as PersistedEntry[];
    if (!Array.isArray(entries)) return;

    const maxAge = 24 * 60 * 60 * 1000;
    const now = Date.now();
    for (const entry of entries) {
      if (!Array.isArray(entry.queryKey) || entry.data === undefined) continue;
      if (now - (entry.dataUpdatedAt || 0) > maxAge) continue;
      queryClient.setQueryData(entry.queryKey, entry.data, {
        updatedAt: entry.dataUpdatedAt,
      });
    }
  } catch {
    // Ignore corrupted cache
  }
}

export function setupQueryCachePersistence(queryClient: QueryClient): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const persist = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        const queries = queryClient.getQueryCache().getAll();
        const entries: PersistedEntry[] = [];
        for (const q of queries) {
          const rootKey = Array.isArray(q.queryKey) ? String(q.queryKey[0]) : '';
          if (!PERSISTED_ROOT_KEYS.has(rootKey)) continue;
          if (q.state.status !== 'success' || q.state.data === undefined) continue;
          entries.push({
            queryKey: q.queryKey,
            data: q.state.data,
            dataUpdatedAt: q.state.dataUpdatedAt,
          });
        }
        await writeCacheItem(JSON.stringify(entries.slice(0, 60)));
      } catch {
        // Ignore storage write errors
      }
    }, 600);
  };

  const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'success') {
      persist();
    }
  });

  return () => {
    if (timer) clearTimeout(timer);
    unsubscribe();
  };
}

export async function clearPersistedQueryCache(): Promise<void> {
  try {
    await removeCacheItem();
  } catch {
    // Ignore
  }
}
