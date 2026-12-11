import { useSyncExternalStore } from 'react';

export interface Store<T> {
  get: () => T;
  set: (p: Partial<T> | ((s: T) => Partial<T>)) => void;
  subscribe: (f: () => void) => () => void;
}

export function createStore<T extends object>(init: T): Store<T> {
  let state = init;
  const subs = new Set<() => void>();
  return {
    get: () => state,
    set: (p) => {
      const n = typeof p === 'function' ? (p as (s: T) => Partial<T>)(state) : p;
      state = { ...state, ...n };
      subs.forEach((f) => f());
    },
    subscribe: (f) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
  };
}

export function useStore<T extends object>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get);
}
