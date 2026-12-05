// Code splitting helper for App.tsx: each page's code is downloaded only when its route is first opened,
// which keeps the first load small (PRD 12.9, checked by the bundle budget in npm run guards).
import { lazy, type ComponentType } from 'react';

/** Loads one named page component from a feature module only when its route is first opened. */
export function lazyPage<M extends Record<string, unknown>, K extends keyof M>(
  load: () => Promise<M>,
  name: K,
) {
  return lazy(async () => ({ default: (await load())[name] as ComponentType }));
}
