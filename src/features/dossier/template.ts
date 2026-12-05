// Writing prompts and sentence starters for each dossier section, fuller for juniors.
import type { SectionKey } from './model';

export type Level = 'junior' | 'senior';

export interface SectionGuide {
  prompt: string;
  starter: string;
  example: string;
}

/** Prompts, sentence starters and examples for each box (PRD 5.3). Juniors get all three; seniors get a short prompt. */
const JUNIOR: Record<SectionKey, SectionGuide> = {
  motion: {
    prompt: 'Write the motion exactly as it will be debated, then choose the side you are writing for.',
    starter: 'This house would...',
    example: 'This house would ban homework for students under 14.',
  },
  definitions: {
    prompt: 'What do the key words mean? Is there anything the debate is not about?',
    starter: 'By "homework" we mean...',
    example: 'By "homework" we mean tasks set by teachers to finish at home. We do not mean studying for exams.',
  },
  case_for: {
    prompt: 'Give 2 to 4 arguments. For each one, say your claim, your reason and an example.',
    starter: 'This matters because...',
    example:
      '**Claim:** Young students need time to rest. **Reason:** Tired students learn less. **Example:** Schools that cut homework saw better sleep.',
  },
  case_against: {
    prompt: 'What will the other side say? Give 2 to 4 of their arguments in the same way.',
    starter: 'The other side will say...',
    example: '**Claim:** Homework builds good habits. **Reason:** Practice helps memory. **Example:** Learning times tables.',
  },
  evidence: {
    prompt: 'List your sources. For each, write the title, add the https link, and say what it shows.',
    starter: 'This source shows that...',
    example: '- A news report on sleep and school work: https link, shows that tired students score lower.',
  },
  pois: {
    prompt: 'Write 3 questions you may be asked, with a short answer to each.',
    starter: 'Someone might ask me... I would answer...',
    example: '1. "Does this hurt weaker students?" We would give extra help in class instead.',
  },
  weighing: {
    prompt: 'Why does your side matter most? Compare the biggest points on both sides.',
    starter: 'Our side matters more because...',
    example: 'Health affects everything else a student does, so it outweighs the habit argument.',
  },
};

const SENIOR_PROMPTS: Record<SectionKey, string> = {
  motion: 'Motion text and the side you are writing for.',
  definitions: 'Key terms and the limits of the debate.',
  case_for: '2 to 4 arguments: claim, reason, example.',
  case_against: 'The strongest opposing arguments, built the same way.',
  evidence: 'Sources with title, https link and what each shows.',
  pois: 'Three likely POIs with short answers.',
  weighing: 'Why your side matters most.',
};

export function guideFor(level: Level, key: SectionKey): SectionGuide {
  const junior = JUNIOR[key];
  if (level === 'junior') return junior;
  return { ...junior, prompt: SENIOR_PROMPTS[key], starter: '' };
}

/** A gentle guide only; no forced minimums. */
export const WORD_GUIDE = 'Most arguments are 60 to 120 words.';
