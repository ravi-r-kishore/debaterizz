import { lazy, type ComponentType } from 'react';

/** Loads one named page component from a feature module only when its route is first opened. */
export function lazyPage<M extends Record<string, unknown>, K extends keyof M>(
  load: () => Promise<M>,
  name: K,
) {
  return lazy(async () => ({ default: (await load())[name] as ComponentType }));
}
