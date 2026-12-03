import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

export const MAX_TOASTS = 4;
export const TOAST_MS = { success: 4000, info: 4000, error: 6000 };

export const ToastContext = createContext({ push: () => {}, dismiss: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function useToasts() {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());
  const nextId = useRef(1);

  const dismiss = useCallback((id) => {
    const t = timers.current.get(id);
    if (t) {
      clearTimeout(t);
      timers.current.delete(id);
    }
    setToasts((list) => list.filter((x) => x.id !== id));
  }, []);

  const push = useCallback(
    (kind, message) => {
      const id = nextId.current++;
      const k = TOAST_MS[kind] ? kind : 'info';
      setToasts((list) => {
        const next = [...list, { id, kind: k, message }];
        while (next.length > MAX_TOASTS) {
          const dropped = next.shift();
          const t = timers.current.get(dropped.id);
          if (t) {
            clearTimeout(t);
            timers.current.delete(dropped.id);
          }
        }
        return next;
      });
      timers.current.set(id, setTimeout(() => dismiss(id), TOAST_MS[k]));
      return id;
    },
    [dismiss],
  );

  useEffect(() => {
    const map = timers.current;
    return () => {
      map.forEach((t) => clearTimeout(t));
      map.clear();
    };
  }, []);

  return { toasts, push, dismiss };
}
