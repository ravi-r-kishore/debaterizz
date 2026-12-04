// Puts a per-build id into the service worker's cache name, so every release starts a fresh cache
// and activate() deletes the old one (T-173).
export function stampServiceWorker(source, buildId) {
  if (!buildId || !/^[a-z0-9]+$/i.test(buildId)) throw new Error('stampServiceWorker: bad build id');
  if (!source.includes('__BUILD_ID__')) throw new Error('stampServiceWorker: placeholder missing');
  return source.replaceAll('__BUILD_ID__', buildId);
}
