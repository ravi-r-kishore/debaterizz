// One generated illustration from the art map. Decorative images get empty alt text.
import { artFiles, type ArtName } from './artMap';

/**
 * Decorative art (docs/design/README.md section 3). Always alt="" because the art carries no
 * information; the text beside it does. Lazy unless `priority` (the home hero only).
 */
export function Art({
  name,
  priority = false,
  className,
}: {
  name: ArtName;
  priority?: boolean;
  className?: string;
}) {
  const a = artFiles[name];
  return (
    <img
      src={a.src}
      width={a.width}
      height={a.height}
      alt=""
      decoding="async"
      loading={priority ? undefined : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      className={className}
    />
  );
}
