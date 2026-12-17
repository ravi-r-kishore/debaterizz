# DebateRizz neon redesign

Decided 2026-12-04 by Kashvi (with Ravi). This folder is the design authority for the look of the app. Where it disagrees with `docs/PRD.md` section 12, **this folder wins** (see the amendment at the top of PRD section 12). Everything else in section 12 still holds: mobile first, 44 px touch targets (48 px on primary buttons), visible focus ring, never colour alone, reduced motion, the six functional animations, plain friendly copy.

Design source (private, owner only):
- Screens, 16 artboards: https://claude.ai/artifact/QmNk814D2DUKi5sHqNokTR
- Design system: https://claude.ai/artifact/A7QVC2DFC91nX7idnkuyFS
- `tokens.json` and `design-system-README.md` in this folder are exports of the design system.

## 1. Decisions

| Topic | Decision |
|---|---|
| Audience | Teens 13 to 17, Gen Alpha. The app serves Grades 5 to 12 (widened 2026-12-17). |
| Look | Follow neon.com: pure black page, one big light-bar motif, pill buttons, small uppercase eyebrow above headlines, muted grey body text. |
| Theme | **Dark only.** No light theme and no theme toggle. Remove the toggle and the light token set. |
| Colours | Neon red and neon gold only. No blue, no green, no purple. |
| Sides | Proposition = gold, Opposition = red. Each also carries its word and its shape (square for Prop, circle for Opp). The old Prop blue, Opp orange and XP amber are gone. |
| XP, success | Gold. Danger and Opposition: red. |
| Glow | Soft glow only, as in the Screens canvas. Do not make it stronger. |
| Art | Stylised glossy 3D-toy renders on near-black, rim-lit in red and gold. Made with Nano Banana from the prompts in the 2026-12-17 redesign; one picture per page so pages do not repeat. Since 2026-12-17 the art may show stylised teen and adult characters (no real people). No text in images. |
| Relaxed from the old PRD | Glow, gradient backgrounds and illustrative images are allowed. No stock photos, still. Alt text for decorative art is `alt=""`. A dark overlay behind text on images is not required. |
| Kept from the old PRD | Solid cards, 3 surface steps, one sans font family for text, breakpoints 640, 768, 1024, 1280, cap on type size, no text under 12 px, no gradient text. |

## 2. Tokens (final)

Authority for names and use notes is `tokens.json`. Contrast was measured (WCAG ratio).

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--bg` | `#000000` | page | |
| `--surface` | `#0c0d0f` | cards | |
| `--surface-raised` | `#18191b` | inputs, raised and hover | |
| `--line` | `#2a2b30` | decorative dividers only | 1.5 on bg (decorative) |
| `--border` | `#6b6e76` | outlines of inputs and secondary buttons | 4.1 on bg |
| `--ink` | `#ffffff` | text | 21 on bg |
| `--ink-muted` | `#94979e` | secondary text | 7.2 on bg, 6.6 on surface, 6.0 on raised |
| `--accent-red` / `--brand` | `#ff3355` | primary button, Opposition, danger | 5.9 on bg |
| `--on-accent-red` | `#000000` | text on red | 5.9 |
| `--brand-text` | `#ff5c70` | red text and links on dark | 7.0 on bg, 6.5 on surface |
| `--accent-gold` | `#ffc21a` | Proposition, XP, badges, success | 13.0 on bg |
| `--on-accent-gold` | `#000000` | text on gold | 13.0 |
| `--focus-ring` | `#ffffff` | 2 px focus ring | 21 |

Type: Inter for everything (weights 400, 500, 600, 700). Eyebrows use JetBrains Mono 500 uppercase with 1 px tracking, **if** it fits the font budget (self-host, Latin subset, under 25 KB); otherwise Inter uppercase with the same tracking. Scale: display 56/58 (500, -2.2 px), 40/44, h1 32/38, h2 24/30 (600), stat 32/34 (700), body 16/24, label 15/20 (600), caption 13/18. Hero headline 60/62 on desktop, 38/40 on phones.
Spacing 4, 8, 12, 16, 24, 32, 48, 64. Radii 8, 14, 22, pill.

Glow recipe (softened 2026-12-17 after Kashvi's review said the neon "hurts my eyes"): `box-shadow: 0 0 16px color-mix(in srgb, var(--brand) 25%, transparent)` on the primary button, a 6 px red glow at 70% on the live dot and the eyebrow square, and `--glow-text` (24 px, 40%) only on the big rotating word in the home "Come and..." band. Keep red fills to one primary action per screen; secondary actions are black with a grey outline and white text.

## 3. Image inventory

The first set is in `docs/design/assets/`; the 2026-12-17 art lives only in `public/images/` (sources: the project's redesign-images folder). WebP, each under 150 KB, with explicit `width` and `height` on every `<img>`.

| File | Size px | Used on |
|---|---|---|
| `home-hero.webp` | 1600 x 900 | Home hero from 768 px up (spotlit gold mic, `object-position: 68% center`). Also the default motion cover. |
| `home-hero-mobile.webp` | 1000 x 750 | Home hero on phones (the same mic, cropped 4:3). |
| `hero-mobile.webp` | 1000 x 747 | Old hero. Kept only until the new login art lands. |
| `come-band.webp` | 2000 x 857 | Background of the home "Come and..." band (three debaters on the right, 60% opacity). |
| `motion-social-media.webp` | 760 x 510 | Motion cover for "social media". Also the header image on the debate room and topic pages for that motion. |
| `motion-homework.webp` | 760 x 510 | Motion cover, homework. |
| `motion-zoos.webp` | 760 x 510 | Motion cover, zoos. |
| `motion-voting.webp` | 760 x 510 | Motion cover, voting. |
| `motion-exams.webp` | 760 x 510 | Motion cover, exams. |
| `motion-ai-school.webp` | 760 x 510 | Motion cover, AI in schoolwork. |
| `step-pick.webp`, `step-prep.webp`, `step-level.webp` | 512 x 512 | Home "How it works", steps 01 to 03. |
| `who-student.webp`, `who-parent.webp`, `who-mentor.webp` | 512 x 512 | Home "Who it is for" cards. |
| `safe-shield.webp` | 512 x 512 | Home "Safe by design" heading. |
| `home-closing.webp` | 800 x 800 | Home closing card, beside the text. |
| `signup-student.webp`, `signup-parent.webp` | 800 x 1000 | Sign-up: student path and parent path. |
| `login-desk.webp` | 800 x 1000 | Login art panel. |
| `dashboard-header.webp` | 2000 x 857 | Dashboard header strip. |
| `empty-folder.webp` | 512 x 512 | Empty states (mic mascot in a folder). |
| `badge-<id>.webp` (12) | 384 x 384 | One per badge in `src/features/engagement/badgeCatalog.ts`. Shown in a circle; locked badges use a CSS greyscale filter, not separate art. |
| `share.webp` | 1600 x 893 | Spare 16:9 art. |
| `share-og.jpg` | 1200 x 630 | `og:image` and `twitter:image`. JPEG on purpose, because link previews in chat apps often skip WebP. Keep under 300 KB. |

Rules:
- Self-host everything. No hot-linking.
- Decorative art uses `alt=""`. Debate cards keep the motion title as the link text.
- Hero image: `fetchpriority="high"`, not lazy. All other images `loading="lazy"` and `decoding="async"`.
- Motion covers show at 16:10 on cards (`object-fit: cover`, `object-position: center 45%`) and 3:2 on page headers.
- Real user-submitted motions will not have their own art. Use the closest of the six covers by category, and `home-hero.webp` as the default. Keep the choice in a small map, not in the database, for now (see section 6).

## 4. Screens (Claude Design canvas)

Each has a desktop (1280) and a mobile (390) artboard. All sample text is placeholder.

| Artboard | App route |
|---|---|
| Home | `/` |
| Debates | `/debates` |
| Debate room | `/debates/:id` (the live call layout and timer stay as built in T-137; this artboard sets the look of the page header, side panels, pre-vote and room details) |
| Topic dossier | `/topics/:id`, `/dossiers/:id` |
| Dashboard | `/me` |
| Login | `/login` |
| Sign up with parent consent | `/signup` (steps: your details, parent approval, start debating; what we collect, what we never do, waiting-for-parent state) |
| Review queue | `/council` (one card per item, Approve, Request edits, Reject, filter chips, quick check list, Faculty verified) |

**Look, not flow.** The screens set colour, shape, type and imagery only. Where a screen and the built app disagree, the app wins:

- **Home** shows one "Start debating" button. The app keeps the three doors from T-133 (parent registers, invite code, log in).
- **Sign up** shows a child sending a parent's email. The built flow is parent first (family account, parent creates the child account, consent before activation, lockout). Restyle it; do not change it.
- **Login** is one "Username or email" box (no tabs, owner decision 2026-12-05): an `@` means an adult email sign-in, anything else is a student username. It keeps the visible Forgot password link.
- **Review queue** keeps the council permissions and the PENDING_REVIEW rules as built.

Navigation: desktop top bar with Debates, Topics, Dashboard (plus Review for council), Log in, Sign up. Phones: sticky bottom tab bar (Home, Debates, Topics, Me; Review replaces Home for council).

## 5. What the rebuild must not break

- Tests for consent, safety, RLS and the 3-then-6 login lockout do not change.
- Contrast: re-run `src/styles/contrast.ts` for every pair in section 2 (and any new one).
- First-load JavaScript budget is unchanged. Images are not JavaScript, but keep total page weight under the budget in PRD 12.9 on a phone: the hero is about 28 KB on phones and 38 KB on desktop.
- Keep one `h1` per page, skip link, focus ring, `lang="en-IN"`.

## 6. Open points for a human

1. JetBrains Mono for eyebrows or Inter uppercase (font budget).
2. Art for new motions: pick the cover map rule in section 3, or make a few more covers.
3. Sample motions, names and numbers in the screens are placeholders, not real data.
4. Whether the Dashboard needs its own hero image (not in this round).
5. Sign up: the design shows a child-initiated parent request, the app is parent first. Decide whether the child-first screen is ever wanted (it would need a new consent design under DPDP); until then the app flow stays.
