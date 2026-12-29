import { useCallback, useEffect, useState } from 'preact/hooks';
import { SinkApiClient } from '@src/services/sink-api';
import { useAppState } from '@src/state/store';
import type { SinkLink } from '@src/types/sink';
import { DEFAULT_LINK_LIMIT } from '@src/constant';

export const useLinks = (count = DEFAULT_LINK_LIMIT) => {
  const { activeInstance, activeLinks, setLinksForInstance } = useAppState();
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [listComplete, setListComplete] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const queryLinks = useCallback(
    async (limit = count, nextCursor?: string, append = false) => {
      if (!activeInstance) {
        return null;
      }
      setIsRefreshing(true);
      setError(null);
      try {
        const client = new SinkApiClient(activeInstance);
        const res = await client.listLinks({
          limit,
          cursor: nextCursor,
          status: 'all',
          sort: 'newest',
        });
        const merged = append
          ? mergeUniqueLinks(activeLinks, res.links)
          : res.links;
        await setLinksForInstance(activeInstance.id, merged);
        setCursor(res.cursor);
        setListComplete(res.listComplete);
        return res;
      } catch (err) {
        setError(err);
        throw err;
      } finally {
        setIsRefreshing(false);
        setIsLoading(false);
      }
    },
    [activeInstance, activeLinks, count, setLinksForInstance]
  );

  useEffect(() => {
    if (!activeInstance) return;
    setIsLoading(activeLinks.length === 0);
    queryLinks(count).catch(() => {
      // Error surfaced via `error` state
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeInstance?.id, activeInstance?.url, activeInstance?.token, count]);

  return {
    links: activeInstance ? activeLinks : undefined,
    isLoading,
    isRefreshing,
    cursor,
    listComplete,
    error,
    queryLinks,
    setLinks: (links: SinkLink[] | undefined) => {
      if (activeInstance && links) {
        setLinksForInstance(activeInstance.id, links);
      }
    },
  };
};

export function mergeUniqueLinks(
  existing: SinkLink[],
  incoming: SinkLink[]
): SinkLink[] {
  const map = new Map<string, SinkLink>();
  for (const item of existing) map.set(item.slug, item);
  for (const item of incoming) {
    const prev = map.get(item.slug);
    if (prev) {
      const stableId =
        prev.id && prev.id !== prev.slug ? prev.id : item.id || prev.id;
      map.set(item.slug, {
        ...prev,
        ...item,
        id: stableId,
        createdAt: prev.createdAt || item.createdAt,
      });
    } else {
      map.set(item.slug, item);
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
  );
}
