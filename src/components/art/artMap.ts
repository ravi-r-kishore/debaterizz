/** Every image in public/images, with its pixel size (docs/design/README.md section 3). */
const f = (file: string, width: number, height: number) => ({ src: `/images/${file}`, width, height });

export const artFiles = {
  'hero-desktop': f('hero-desktop.webp', 2000, 849),
  'hero-mobile': f('hero-mobile.webp', 1000, 747),
  'motion-social-media': f('motion-social-media.webp', 760, 510),
  'motion-homework': f('motion-homework.webp', 760, 510),
  'motion-zoos': f('motion-zoos.webp', 760, 510),
  'motion-voting': f('motion-voting.webp', 760, 510),
  'motion-exams': f('motion-exams.webp', 760, 510),
  'motion-ai-school': f('motion-ai-school.webp', 760, 510),
  'step-pick': f('step-pick.webp', 512, 512),
  'step-prep': f('step-prep.webp', 512, 512),
  'step-level': f('step-level.webp', 512, 512),
  'badge-first-speech': f('badge-first-speech.webp', 512, 512),
  'badge-rebuttal': f('badge-rebuttal.webp', 512, 512),
  'badge-streak': f('badge-streak.webp', 512, 512),
  'cta-band': f('cta-band.webp', 1600, 679),
  share: f('share.webp', 1600, 893),
  'share-og': f('share-og.jpg', 1200, 630),
} as const;

export type ArtName = keyof typeof artFiles;
export const artNames = Object.keys(artFiles) as ArtName[];

/**
 * Used for any motion whose category matches none of the six covers. The wide desktop hero
 * (2000x849) fits a banner strip with little cropping; the 4:3 mobile hero lost most of the
 * microphone (UX review 2026-12-05).
 */
export const DEFAULT_COVER: ArtName = 'hero-desktop';

const covers: [RegExp, ArtName][] = [
  [/\bai\b|artificial|chatgpt/i, 'motion-ai-school'],
  [/exam|test|grade|marks/i, 'motion-exams'],
  [/homework|educat|school|learn|study/i, 'motion-homework'],
  [/vot|politic|government|election|law/i, 'motion-voting'],
  [/animal|zoo|wildlife|nature|environment|climate/i, 'motion-zoos'],
  [/social|media|tech|phone|internet|online|game/i, 'motion-social-media'],
];

/** Picks the closest of the six motion covers for a category. Kept here, not in the database. */
export function motionCover(category: string | null | undefined): ArtName {
  const c = category?.trim();
  if (!c) return DEFAULT_COVER;
  return covers.find(([re]) => re.test(c))?.[1] ?? DEFAULT_COVER;
}
