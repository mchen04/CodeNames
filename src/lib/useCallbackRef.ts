import { useCallback, useRef } from "react";

/** Returns a stable function whose identity never changes but always calls the
 *  latest `fn`. Handy for event handlers passed to effects/sockets. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useCallbackRef<T extends (...args: any[]) => any>(fn: T): T {
  const ref = useRef(fn);
  ref.current = fn;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useCallback(((...args: Parameters<T>) => ref.current(...args)) as T, []);
}
