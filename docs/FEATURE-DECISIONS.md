# Feature decisions: Debatrix audit sheet to DebateRizz PRD v2

Source: your Google Sheet "Debatrix Feature Audit & Portal Scoping" (125 rows), plus your answers in the PRD interview (2 Dec 2026). Every row has a final decision, a phase and a note. Rows 94-125 were read from the sheet's CSV export in condensed form, so their notes may be shorter than yours; check them against the sheet.

**Legend.** BUILD = in the portal. BUILD (CHANGED) = built, but differently from Debatrix. BUILD (SPLIT) = part in P1, part later. REPLACED = another feature does the job. LATER = planned for a later phase. NOT POSSIBLE = can't be done with the chosen design. DROP = not built.

**Phases.** P1 = Chirec pilot MVP. P2 = after the pilot works. P3 = competitions.

## Counts

| Your decision in the sheet | Rows I counted | Header in your sheet |
|---|---|---|
| Yes | 75 | 75 |
| No | 33 | 33 |
| Maybe | 17 | 17 |

| Final decision | Rows |
|---|---|
| BUILD | 74 |
| DROP | 34 |
| LATER | 13 |
| REPLACED | 2 |
| NOT POSSIBLE | 2 |

| Phase | Rows touching it |
|---|---|
| P1 | 76 |
| P2 | 12 |
| P3 | 3 |

## All 125 rows

| # | Area | Feature on Debatrix | Your call | Final | Phase | Note |
|---|---|---|---|---|---|---|
| 1 | Menu | Navigation menu with icons | Yes | BUILD | P1 |  |
| 2 | Menu | Floating quick-action button | No | DROP | - |  |
| 3 | Menu | Top menu bar (Live Rooms, 1-on-1, Topics, Blog, About, Sign in/up) | Yes | BUILD (CHANGED) | P1 | Menu is Debates, Topics, Blog, About, Sign in/up. No 1-on-1. Debates are pre-assigned with moderator(s) and participants. |
| 4 | Menu | Bottom page links | Yes | BUILD | P1 |  |
| 5 | App | Faster loading and basic offline viewing | Yes | BUILD (SPLIT) | P1 + P2 | P1: installable PWA shell and offline fallback page. P2: offline reading of saved dossiers. |
| 6 | Notifications | Browser alerts for debates | Yes | LATER | P2 | P1 uses the weekly email invite. Web push is opt-in and covered by parent consent. |
| 7 | Access | Browse debates, topics, highlights, blog without signing in | Yes | BUILD (CHANGED) | P1 | Conflicts with rows 9 and 46. Public = About, How it works, Blog, Contact, legal pages. Debates, topics and highlights need login. CONFIRM. |
| 8 | Homepage | Welcome banner introducing moderated panel debates | Yes | BUILD | P1 | Original copy about WSDC school debates. |
| 9 | Homepage | Main buttons (Sign up / Browse rooms) | Yes | BUILD (CHANGED) | P1 | Rooms can be browsed only after signing in. |
| 10 | Homepage | AI-written debate highlights showcase | Maybe | LATER | P2 | P1 shows human-written debate recaps instead. |
| 11 | Homepage | Trending topics from daily news | Maybe | BUILD (CHANGED) | P1 | Admin-curated topics and dossiers; no news feed. |
| 12 | Homepage | Who it's for section | Yes | BUILD (CHANGED) | P1 | Students (Grades 6-12) and adult mentors only. |
| 13 | Homepage | Key features overview | Yes | BUILD (CHANGED) | P1 | Rewritten for this portal; no AI summary or in-portal mute claims. |
| 14 | Account | Sign up and log in with email and password | Yes | BUILD (CHANGED) | P1 | Parent-first. Students log in with a username and password set up by the parent. |
| 15 | Account | One-click Google sign-in | Maybe | LATER | P2 | Parents and adult mentors only, never students. |
| 16 | Account | Account type: Student, Professional, School | Yes | BUILD (CHANGED) | P1 | Roles: Student, Parent, Adult Mentor. No Professional or College. |
| 17 | Account | Authenticator-app 2FA | No | DROP | - | Not for students. Recommended for Adult Operator and council accounts (open item). |
| 18 | Account | Stay logged in across visits | Maybe | BUILD (CHANGED) | P1 | Opt-in "remember me", 7 days maximum. |
| 19 | Account | Email codes to confirm account or reset password | Yes | BUILD | P1 | Needs a free email service. |
| 20 | Account | Temporary lock after wrong passwords | Yes | BUILD (CHANGED) | P1 | CAPTCHA after 3 wrong attempts (Cloudflare Turnstile or Google reCAPTCHA; decide in build). |
| 21 | Debates | Browse ongoing and upcoming rooms | Yes | BUILD | P1 | Logged-in users only. |
| 22 | Debates | Public or private invite-only rooms | Yes | BUILD (CHANGED) | P1 | Private, invite-only. Registered watchers can join but cannot speak. |
| 23 | Debates | Up to 8 active speakers per room | Yes | BUILD (CHANGED) | P1 | 6 speakers + up to 2 moderators active. Judges and watchers join muted. |
| 24 | Debates | Moderator role | Yes | BUILD | P1 | One or more moderators, pre-assigned. |
| 25 | Debates | Hand-raise button | Yes | BUILD (CHANGED) | P1 | Used as POI request and open-floor queue (proposal). |
| 26 | Debates | Speaking timer | Yes | BUILD | P1 | WSDC presets with protected time. |
| 27 | Debates | Moderator mutes or unmutes speakers | Yes | REPLACED | P1 | Done with Meet's own host controls. |
| 28 | Debates | Watch-only mode | Yes | BUILD | P1 | Registered watchers join Meet muted. |
| 29 | Debates | Live text chat | Yes | BUILD | P1 | Portal side panel. Moderator can view and block. |
| 30 | Debates | Share source links and notes in room | Yes | BUILD | P1 | Moderator can view and block. https links only. |
| 31 | Debates | Live Agree vs Disagree audience poll | Yes | BUILD | P1 | Before and after the debate (proposal). |
| 32 | Debates | Live captions | No | DROP | - |  |
| 33 | Debates | Rate speakers 1-5 after debate | Yes | BUILD (CHANGED) | P1 | Audience ratings shown as aggregates only. Judges score separately. |
| 34 | Debates | Automatic AI summary after debate | Maybe | LATER | P2 | P1 uses a human-written recap. |
| 35 | Debates | Automatic AI highlights from transcript | Maybe | LATER | P2 | Meet free personal accounts give no transcript. |
| 36 | Debates | Daily scheduled room with auto email invites | Maybe | BUILD (CHANGED) | P1 | Weekly, scheduled by admins. Admins choose date and time each week. |
| 37 | 1-on-1 | Turn-based 1-on-1 written debates | No | DROP | - |  |
| 38 | 1-on-1 | Publicly visible, non-editable arguments | Maybe | DROP | - | Only applied to 1-on-1. |
| 39 | 1-on-1 | Challenge expires after 48 hours | No | DROP | - |  |
| 40 | 1-on-1 | Email alerts for challenges and turns | No | DROP | - |  |
| 41 | 1-on-1 | Audience voting decides 1-on-1 winner | Yes | BUILD (CHANGED) | P1 | Watchers vote on the normal debate. Judges decide the official result. |
| 42 | 1-on-1 | Paid membership for 1-on-1 | No | DROP | - |  |
| 43 | Topics | 80+ topics in 20+ categories | Yes | BUILD (CHANGED) | P1 | Admin-uploaded. Students vote on which topic they want next. |
| 44 | Topics | Ready-made key points for both sides | Yes | BUILD | P1 | Good to have; included as For/Against topic pages. |
| 45 | Topics | AI creates topics daily | No | DROP | - | Admins upload topics. |
| 46 | Topics | Topics open without login | No | BUILD (AS STATED) | P1 | Login and parent consent required. |
| 47 | Rewards | XP points | Yes | BUILD | P1 |  |
| 48 | Rewards | Profile badges incl. Champion | Yes | BUILD | P1 | Weekly Champion badge in P1. Tournament Champion in P3. |
| 49 | Rewards | Daily debate streak | Maybe | BUILD (CHANGED) | P1 | Weekly streak with no-guilt wording. |
| 50 | Rewards | Public leaderboards with names, XP, badges | Yes | BUILD (CHANGED) | P1 | Display name only, never a full real name. No photos. |
| 51 | Rewards | Weekly debate league | Maybe | LATER | P2 | P1 has a "This week" leaderboard tab. |
| 52 | Profile | Profile with name, username, photo, school, bio | Yes | BUILD (CHANGED) | P1 | Display name, avatar or approved photo, grade, self-declared school, bio. |
| 53 | Social | Follow and unfollow | No | DROP | - |  |
| 54 | Social | Private messaging | No | DROP | - | No private messages anywhere. |
| 55 | Social | Unread message alerts | No | DROP | - |  |
| 56 | Social | Paid membership for follow/DM | No | DROP | - |  |
| 57 | Schools | Verified school accounts | Maybe | LATER | P2 | Mechanism: adult mentor with school email, plus council and operator approval. |
| 58 | Schools | Admin dashboard for student invite links or codes | Yes | BUILD (CHANGED) | P1 | Council issues single-use invite codes. |
| 59 | Schools | Private school leaderboard | Yes | LATER | P2 | Needs more than one school chapter. |
| 60 | Schools | Admins create rooms, assign topics, moderate | Yes | BUILD (CHANGED) | P1 | Admin Council schedules debates; no school role. |
| 61 | Tournaments | Create and run tournaments | Maybe | LATER | P3 |  |
| 62 | Tournaments | Player limits, dates, brackets, results | Yes | LATER | P3 |  |
| 63 | Blog | Debate blog with tips and explainers | Yes | BUILD | P1 | Written by council, through the review queue. Public. |
| 64 | Blog | AI blog posts every day | No | DROP | - |  |
| 65 | About | About page with mission and key numbers | Yes | BUILD (CHANGED) | P1 | Numbers rewritten for this portal. |
| 66 | Contact | Contact Us page | Yes | BUILD | P1 | Also covers content removal and data requests. |
| 67 | Legal | Terms and Privacy with opt-out | Yes | BUILD | P1 | DPDP privacy notice. Parent consent text. |
| 68 | Homepage | Welcome banner with rotating text | Yes | BUILD | P1 | Respects reduced-motion setting. |
| 69 | Homepage | Brand logo and slogan | Yes | BUILD | P1 |  |
| 70 | Homepage | Preview cards for live rooms | Maybe | BUILD | P1 |  |
| 71 | Homepage | How It Works visual cards | Yes | BUILD | P1 |  |
| 72 | Homepage | User-type cards (MUN, professionals) | No | DROP | - |  |
| 73 | Homepage | Platform numbers banner | No | DROP | - |  |
| 74 | Menu | Slide-out mobile menu | Yes | BUILD | P1 |  |
| 75 | Menu | Sticky top bar highlights current page | Yes | BUILD | P1 |  |
| 76 | Menu | Donate link and page | No | DROP | - |  |
| 77 | Design | Matching button styles with hover | Yes | BUILD | P1 |  |
| 78 | Design | Pop-up messages and banners | Yes | BUILD | P1 |  |
| 79 | Design | Loading spinners and placeholders | Yes | BUILD | P1 |  |
| 80 | Design | Confirmation pop-ups for permanent actions | Yes | BUILD | P1 |  |
| 81 | Design | Friendly empty-state graphics | Yes | BUILD | P1 |  |
| 82 | Account | Stay signed in on page refresh | Yes | BUILD | P1 | Normal session behaviour. |
| 83 | Account | Show/hide password eye icon | Yes | BUILD | P1 |  |
| 84 | Account | Instant error messages on forms | Yes | BUILD | P1 |  |
| 85 | Account | Easy account-type buttons | No | DROP | - |  |
| 86 | Account | Forgot Password with email code | Yes | BUILD (CHANGED) | P1 | For students the parent resets the password. |
| 87 | Account | QR + 6-digit code for extra security | No | DROP | - |  |
| 88 | Debates | Search and filters for rooms | Yes | BUILD (CHANGED) | P1 | Filters: Upcoming, Live, Past. Search by topic. |
| 89 | Debates | Create Room pop-up | No | REPLACED | P1 | Admin "Schedule debate" form instead. |
| 90 | Debates | Copy and share pop-up for invite links | No | DROP | - | Links only shown to rostered people. |
| 91 | Debates | Speaker grid highlights who is speaking | Yes | NOT POSSIBLE | - | Needs our own video. Meet shows its own grid. |
| 92 | Debates | Mic status icons per speaker | Yes | NOT POSSIBLE | - | Same reason. |
| 93 | Debates | Countdown timer visible to everyone | Yes | BUILD | P1 |  |
| 94 | Debates | Ordered raised-hand queue | Yes | BUILD (CHANGED) | P1 | POI requests and open floor. |
| 95 | Debates | Real-time Agree/Disagree poll bar | Yes | BUILD | P1 |  |
| 96 | Debates | Hideable side panel for chat, links, captions | Maybe | BUILD (CHANGED) | P1 | No captions. |
| 97 | Debates | Post-debate speaker rating pop-up | Yes | BUILD | P1 |  |
| 98 | Debates | Post-debate AI summary box | Maybe | LATER | P2 |  |
| 99 | 1-on-1 | 1-on-1 challenge form | No | DROP | - |  |
| 100 | 1-on-1 | Turn-by-turn 1-on-1 thread | Maybe | DROP | - |  |
| 101 | 1-on-1 | 48-hour reply countdown badge | No | DROP | - |  |
| 102 | 1-on-1 | 1-on-1 audience vote buttons | Maybe | DROP | - | Voting happens on the normal debate (row 41). |
| 103 | Payments | Paid upgrade pop-up with payment QR | No | DROP | - |  |
| 104 | Payments | Payment reference entry and status | No | DROP | - |  |
| 105 | Payments | Payment terms checkbox | No | DROP | - |  |
| 106 | Topics | Topic category tabs | Yes | BUILD | P1 |  |
| 107 | Topics | Topic search box | Yes | BUILD | P1 |  |
| 108 | Topics | Expandable topic cards with For/Against points | Yes | BUILD | P1 |  |
| 109 | Topics | Start Debate button on topic cards | No | DROP | - |  |
| 110 | Rewards | XP progress bar and rank on dashboard | Yes | BUILD | P1 |  |
| 111 | Rewards | Daily streak flame icon | Yes | BUILD (CHANGED) | P1 | Weekly streak (matches row 49). |
| 112 | Rewards | Badge gallery with locked/earned badges | Yes | BUILD | P1 |  |
| 113 | Rewards | Leaderboard tabs (Global, Weekly, School) | Yes | BUILD (SPLIT) | P1 + P2 | Global and Weekly in P1. School tab in P2. |
| 114 | Profile | Profile photo upload and bio counter | Yes | BUILD (CHANGED) | P1 | Needs a separate parent consent tick. Moderator approves each photo. |
| 115 | Social | Clickable follower/following lists | No | DROP | - |  |
| 116 | Social | Follow button on profile cards | No | DROP | - |  |
| 117 | Social | Private chat sidebar with unread counts | No | DROP | - |  |
| 118 | Schools | Bulk student invite links with copy button | No | DROP | - | Codes are issued one at a time (see row 58). |
| 119 | Schools | Verified checkmark for schools | Yes | LATER | P2 | Same mechanism as row 57. |
| 120 | Tournaments | Bracket chart and round-robin table | No | DROP | - |  |
| 121 | Tournaments | Tournament status labels | Yes | LATER | P3 |  |
| 122 | Blog | Blog preview cards with date and reading time | Yes | BUILD | P1 |  |
| 123 | Blog | "Join the Debate" button on blog posts | No | DROP | - |  |
| 124 | Contact | Contact form with topic dropdown | Yes | BUILD | P1 |  |
| 125 | Legal | Clickable table of contents and Last Updated date | Yes | BUILD | P1 |  |

## Features added by the interview (not on the Debatrix sheet)

| ID | Feature | Phase | Why |
|---|---|---|---|
| N1 | Parent dashboard and consent records | P1 | Parent-first accounts for child safety (DPDP Act). |
| N2 | Review queue (`PENDING_REVIEW`) for motions, dossiers, resources, blog posts and photos | P1 | Your brief and Q10: anyone proposes, one council member approves. |
| N3 | Judge scoring and written feedback | P1 | Q6 and Q14: judges plus audience decide results. |
| N4 | Human-written debate recap | P1 | Stands in for AI summaries until P2. |
| N5 | Topic voting for the next debate | P1 | Row 43 note. |
| N6 | Per-topic poll | P1 | Q13. |
| N7 | Resource library with filters | P1 | Q13. |
| N8 | Adult Mentor verification flow | P1 | Volunteer teachers as judges. |
| N9 | Call clock for Meet's 60-minute limit | P1 | Q3: the portal warns before the call ends. |
| N10 | Report button, audit log, data export and deletion | P1 | Child safety and DPDP rights. |
| N11 | Weekly keep-alive and encrypted backups | P1 | Free-tier hosting needs both. |
| N12 | Aggregate Insights page (no third-party analytics) | P1 | Pilot success measures and free-tier limits need numbers. DPDP bars tracking children. |
| N13 | Council console: hide and mute only, escalation, reviewed by Operator; parent controls child accounts | P1 | Owner answer 2 Dec 2026: only a parent controls a child's account; council may mute and hide; suspensions, removals and data requests stay with Operator and Deputy. Spec in `COUNCIL-CONSOLE.md`. |
| N14 | Guided dossier builder with drafts, versions and print; no file upload in Phase 1 | P1 | Friendly authoring without storage or moderation cost. PDF attachment is a Phase 2 option. |
| N15 | Operator and Deputy console: two named adults, two-person rule for irreversible actions, data-request log, incident procedure, bootstrap script | P1 | Owner agreed 2 Dec 2026. Spec in `OPERATOR-CONSOLE.md`. Legal points need the lawyer (H-19). |
