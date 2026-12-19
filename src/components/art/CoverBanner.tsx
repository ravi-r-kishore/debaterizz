import { Art } from './Art';
import { motionCover } from './artMap';

/**
 * The banner above a topic, debate or dossier. Phones show the whole picture at its own 3:2 shape.
 * Wider screens use the full width at a fixed height with the whole picture centred; the art's edges are
 * the same near-black as bg-surface, so the sides blend in (crop QA 2026-12-19: it used to be a small
 * left-aligned thumbnail). Never a thin strip with object-cover: that cut off up to 86% of the art.
 */
export function CoverBanner({ category }: { category: string | null | undefined }) {
  return (
    <Art
      name={motionCover(category)}
      className="aspect-[3/2] w-full rounded-card bg-surface object-cover md:aspect-auto md:h-56 md:object-contain"
    />
  );
}
