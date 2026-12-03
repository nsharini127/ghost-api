import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';

function pickDefault(list) {
  if (!list.length) return null;
  return (list.find((e) => e.slug === 'users') || list[0]).slug;
}

// status: 'idle' | 'loading' | 'ready' | 'error'
export function useEndpoints({ enabled }) {
  const [endpoints, setEndpoints] = useState([]);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);
  const [selectedSlug, setSelectedSlug] = useState(null);

  const listRef = useRef(endpoints);
  const selectedRef = useRef(selectedSlug);
  const loadId = useRef(0);

  const commit = useCallback((list, selected) => {
    listRef.current = list;
    selectedRef.current = selected;
    setEndpoints(list);
    setSelectedSlug(selected);
  }, []);

  const reload = useCallback(async () => {
    const id = ++loadId.current;
    setStatus('loading');
    setError(null);
    try {
      const list = await api.listEndpoints();
      if (id !== loadId.current) return;
      const keep = list.some((e) => e.slug === selectedRef.current);
      commit(list, keep ? selectedRef.current : pickDefault(list));
      setStatus('ready');
    } catch (err) {
      if (id !== loadId.current) return;
      setError(err);
      setStatus('error');
    }
  }, [commit]);

  // Load once the backend is alive. Later alive transitions (after a missed
  // health check) only reload when the list never loaded successfully.
  const loadedOnce = useRef(false);
  useEffect(() => {
    if (!enabled) return;
    if (loadedOnce.current && status === 'ready') return;
    loadedOnce.current = true;
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  const select = useCallback((slug) => {
    selectedRef.current = slug;
    setSelectedSlug(slug);
  }, []);

  const add = useCallback(
    (endpoint) => {
      const rest = listRef.current.filter((e) => e.slug !== endpoint.slug);
      commit([endpoint, ...rest], endpoint.slug);
      setStatus('ready');
    },
    [commit],
  );

  const update = useCallback(
    (endpoint) => {
      commit(
        listRef.current.map((e) => (e.slug === endpoint.slug ? endpoint : e)),
        selectedRef.current,
      );
    },
    [commit],
  );

  // Calls the API; throws on failure and leaves the list untouched.
  const remove = useCallback(
    async (slug) => {
      await api.deleteEndpoint(slug);
      const remaining = listRef.current.filter((e) => e.slug !== slug);
      const selected =
        selectedRef.current === slug || !remaining.some((e) => e.slug === selectedRef.current)
          ? pickDefault(remaining)
          : selectedRef.current;
      commit(remaining, selected);
    },
    [commit],
  );

  return { endpoints, status, error, selectedSlug, select, reload, add, update, remove };
}
