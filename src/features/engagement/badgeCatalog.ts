// The 12 badges (decided 2026-12-17) and the XP rules, in one place: the public "Badges and XP" page,
// the dashboard and the badge gallery all read this list. The database (badges table, migration 78)
// holds the same ids; award rules live there. Change wording here, never inside a component.
import type { ArtName } from '../../components/art/artMap';

export interface BadgeInfo {
  id: string;
  name: string;
  /** How you earn it, in one short line. */
  how: string;
  art: ArtName;
}

/** In the order a new debater usually meets them. None of them needs a win. */
export const badgeCatalog: readonly BadgeInfo[] = [
  { id: 'first-mic', name: 'First Mic', how: 'Speak in your first debate.', art: 'badge-first-mic' },
  { id: 'full-bench', name: 'Full Bench', how: 'Speak as 1st, 2nd and 3rd speaker (across any debates).', art: 'badge-full-bench' },
  { id: 'reply-ready', name: 'Reply Ready', how: 'Give a reply speech. A judge marks it on the ballot.', art: 'badge-reply-ready' },
  { id: 'streak-starter', name: 'Streak Starter', how: 'Keep a 1-week streak.', art: 'badge-streak-starter' },
  { id: 'iron-streak', name: 'Iron Streak', how: 'Keep a 4-week streak.', art: 'badge-iron-streak' },
  { id: 'researcher', name: 'Researcher', how: 'Get 1 dossier approved.', art: 'badge-researcher' },
  { id: 'archivist', name: 'Archivist', how: 'Get 5 dossiers approved.', art: 'badge-archivist' },
  { id: 'motion-maker', name: 'Motion Maker', how: 'Get a motion you proposed approved.', art: 'badge-motion-maker' },
  { id: 'fair-critic', name: 'Fair Critic', how: 'Rate 5 speakers as audience, using the star form.', art: 'badge-fair-critic' },
  { id: 'both-sides', name: 'Both Sides', how: 'Speak for Proposition in one debate and Opposition in another.', art: 'badge-both-sides' },
  { id: 'audience-favourite', name: 'Crowd Pick', how: 'The audience rates you the top speaker in a debate.', art: 'badge-audience-favourite' },
  { id: 'mentors-nod', name: "Mentor's Nod", how: 'A judge marks your speech as a standout.', art: 'badge-mentors-nod' },
];

export const badgeById = new Map(badgeCatalog.map((b) => [b.id, b]));

/** XP: points for things you do. Defaults from the council settings (they can change them). */
export const xpRules: readonly { what: string; points: number }[] = [
  { what: 'Sign up for a debate', points: 10 },
  { what: 'Speak in a debate', points: 20 },
  { what: 'Get written feedback from a judge', points: 10 },
  { what: 'Watch a debate as audience', points: 5 },
  { what: 'Get a motion approved', points: 15 },
  { what: 'Get a dossier approved', points: 25 },
];

export const xpStrings = {
  title: 'Badges and XP',
  intro: 'XP and badges are two different things. XP adds up every time you take part. Badges are milestones you unlock once.',
  xpTitle: 'XP: points for taking part',
  xpText: 'You earn XP for each of these. XP shows on your dashboard and, if your parent switches it on, on the leaderboard.',
  xpNote: 'These are the starting amounts. The student council can change them.',
  points: (n: number) => `+${n} XP`,
  streakTitle: 'Weekly streak',
  streakText:
    'Do at least one thing that earns XP every week (Monday to Sunday), like joining a debate, and your streak grows by a week. Exam week? Pause your streak from your dashboard and it stays safe.',
  badgesTitle: 'The 12 badges',
  badgesText: 'None of them needs a win, so you can start collecting from your very first debate.',
  cta: 'Create an account',
} as const;
