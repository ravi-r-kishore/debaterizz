import { Art } from './Art';
import { motionCover } from './artMap';

/**
 * The banner above a topic, debate or dossier. Phones get a 2:1 strip (the art crops a little);
 * wider screens show the whole picture on the black page, because every cover is drawn on black.
 * Never a thin strip with object-cover: that cut off up to 86% of the art (UX review 2026-12-05).
 */
export function CoverBanner({ category }: { category: string | null | undefined }) {
  return (
    <Art
      name={motionCover(category)}
      className="aspect-[2/1] w-full rounded-card bg-bg object-cover md:aspect-auto md:h-56 md:object-contain"
    />
  );
}
