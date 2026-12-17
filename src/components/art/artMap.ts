/** Every image in public/images, with its pixel size (docs/design/README.md section 3). */
const f = (file: string, width: number, height: number) => ({ src: `/images/${file}`, width, height });

export const artFiles = {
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
  share: f('share.webp', 1600, 893),
  // Redesign art, 2026-12-17 (Kashvi's feedback): one picture per page so pages stop repeating.
  'home-hero': f('home-hero.webp', 1600, 900),
  'home-hero-mobile': f('home-hero-mobile.webp', 1000, 750),
  'come-band': f('come-band.webp', 2000, 857),
  'who-student': f('who-student.webp', 512, 512),
  'who-parent': f('who-parent.webp', 512, 512),
  'who-mentor': f('who-mentor.webp', 512, 512),
  'safe-shield': f('safe-shield.webp', 512, 512),
  'home-closing': f('home-closing.webp', 800, 800),
  'signup-student': f('signup-student.webp', 800, 1000),
  'signup-parent': f('signup-parent.webp', 800, 1000),
  'login-desk': f('login-desk.webp', 800, 1000),
  'dashboard-header': f('dashboard-header.webp', 2000, 857),
  'empty-folder': f('empty-folder.webp', 512, 512),
  'badge-first-mic': f('badge-first-mic.webp', 384, 384),
  'badge-full-bench': f('badge-full-bench.webp', 384, 384),
  'badge-reply-ready': f('badge-reply-ready.webp', 384, 384),
  'badge-streak-starter': f('badge-streak-starter.webp', 384, 384),
  'badge-iron-streak': f('badge-iron-streak.webp', 384, 384),
  'badge-researcher': f('badge-researcher.webp', 384, 384),
  'badge-archivist': f('badge-archivist.webp', 384, 384),
  'badge-motion-maker': f('badge-motion-maker.webp', 384, 384),
  'badge-fair-critic': f('badge-fair-critic.webp', 384, 384),
  'badge-both-sides': f('badge-both-sides.webp', 384, 384),
  'badge-audience-favourite': f('badge-audience-favourite.webp', 384, 384),
  'badge-mentors-nod': f('badge-mentors-nod.webp', 384, 384),
  'share-og': f('share-og.jpg', 1200, 630),
} as const;

export type ArtName = keyof typeof artFiles;
export const artNames = Object.keys(artFiles) as ArtName[];

/**
 * Used for any motion whose category matches none of the six covers: the spotlit microphone from
 * the 2026-12-17 home hero (16:9), which keeps the mic in frame when cropped to a banner.
 */
export const DEFAULT_COVER: ArtName = 'home-hero';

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
