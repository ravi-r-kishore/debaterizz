DebateRizz is a free, student-run debating portal for Grades 6 to 12, built for teens aged 13 to 17 first. The look is neon red and gold on black: pure black pages, huge tight white headlines, neon red and gold accents, glowing light-bar art and a visible XP game layer.

## Content fundamentals

- Write peer to peer, in short lines: "Pick a side. Win the room." "You're up in 2 hours." Never school-notice language.
- Use "you" for the student and "we" for the club. Sentence case everywhere.
- One idea per block, one line of supporting copy under each headline. If a paragraph runs past three lines, cut it.
- No emoji in UI copy. Use icons, `xp` badges and the red dot for energy.
- Buttons are verbs: "Start debating", "Browse motions", "Join room", "Pre-vote".

## Visual foundations

- The site is dark only: no light theme and no theme toggle. Page ground is `bg` (pure black), cards are `surface`, nested panels are `surface-raised`, hairlines are `line`, control outlines are `border`.
- Text is `ink`; secondary text is `ink-muted`. Brand-coloured text, links and eyebrow labels use `brand-text`.
- Use one brand accent through `brand` (fill) and `on-brand` (text on it): neon red `accent-red`. `accent-gold` is the second neon, used for XP, Proposition, light bars and illustration.
- Headlines are Inter at weight 500 with tight tracking: `display-xl` and `display-lg` for hero and page titles, `h1`, `h2` below. Body is `body` and `body-lg`; buttons and chips `label`; meta `caption`.
- Put an `eyebrow` (mono, uppercase) above hero and section headlines. Use it for tags, live counters and short labels.
- Primary action is a neon-red `brand` pill with a soft `brand` glow; the second action is an outlined pill using `border`. A white pill (`dr-btn--white`) is allowed for neutral actions such as Sign up in the header.
- Hero pages open with a band of vertical light bars (red, gold and white at varying heights and opacity) fading to black under the headline. Cards sit on `surface` with a `line` hairline and `radius-lg`, no heavy shadows.
- Debate sides are `prop` (gold) and `opp` (red); they differ in lightness as well as hue, and the word Proposition or Opposition always sits beside the colour. `xp` is a gold pill for XP, streaks, levels and badges; text on it is `on-xp`.
- Cards use `radius-lg`, buttons and chips use `radius-pill`, inputs use `radius-sm`. Space with `space-4` on phones, `space-6` between cards on desktop.
- Phones first: bottom navigation, thumb-reach primary action, tap targets at least 48px.
- Focus is always visible: 3px solid `focus-ring`, 3px offset.
- Motion: tap press scale to 0.96, light bars that gently pulse, XP bar count-up, a short burst on level-up, cards lift on hover. Keep every animation under 600ms except the slow bar pulse, and switch all of them off under `prefers-reduced-motion`.

## Imagery

- Art direction is dark and glowing: light bars, equaliser strips, soft red and gold glows, and stylised 3D-toy objects (microphones, speech bubbles, podiums, trophies, gavels) lit with neon rim light on near-black grounds.
- Keep one consistent style, lighting direction and palette across every image. Generate in one session from one master prompt.
- No realistic faces of children or teens. Characters are stylised, faceless or masked. No copyrighted characters, logos or brand marks.
- Self-host images as WebP or AVIF, at most 150 KB each, with explicit width and height. Hero art is 1600 x 700 for desktop and 800 x 900 for phone.
- Keep headlines inside the calm dark part of the art.

## Iconography

- Use a single line-icon set (Lucide), 24px, 2px stroke, `currentColor`. Icons that carry meaning have a text label beside them.
