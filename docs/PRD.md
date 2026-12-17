# PRD v2: DebateRizz, a student-run WSDC debating portal

| | |
|---|---|
| **Version** | 2.5, 2 Dec 2026: Operator and Deputy console (`OPERATOR-CONSOLE.md`). 2.4 added the council console (`COUNCIL-CONSOLE.md`) and the dossier writing experience (5.3). 2.3 added feasibility amendments (email, sessions). 2.2 added analytics (section 13.1). 2.1 added the UX guidelines in section 12 (2.0 replaced the Debatrix baseline, kept as `PRD-v1-debatrix-baseline.md`) |
| **Owner** | Kashvi Singh, Grade 8, Chirec International School, Hyderabad |
| **Adult Operator** | A parent of the owner (named in section 2). Legal contact and final admin. |
| **Status** | Ready for review. Items marked **CONFIRM** are my defaults, not your answers (see section 17). |
| **Sources** | Your feature sheet (125 rows), your 18 interview answers, `02-Research/` (Debatrix, Teen Debater analysis), `benchmarks/` (Debatabase, ProCon, NSDA, ESU, Kialo, Parlay). |

> **How to use this file.** Section 0 is the one-page summary. Sections 1 to 16 are the requirements. Section 17 lists what to check. `02-Research/FEATURE-DECISIONS.md` traces every one of your 125 sheet rows to a decision. `01-PRD/DECISIONS.md` logs every answer you gave.

---

## 0. One-page summary

**What it is.** A free, login-only web portal where Chirec students (Grades 6 to 12) take part in weekly, pre-arranged WSDC-style debates. Debates run on Google Meet. The portal does everything around the call: sign-up with parent consent, topics and research dossiers, scheduling and roles, a debate timer, a hand-raise (POI) queue, audience poll and chat, judge scores, XP and badges, and a moderation queue.

**Who runs it.** Students run it, seniors mentor, and volunteer teachers judge. School involvement is not assumed. One parent is the Adult Operator, because a minor can't be the legal operator of a service that holds other children's data.

**Key decisions.**

| Area | Decision |
|---|---|
| Name | DebateRizz |
| Video | Link to Google Meet. No video built into the portal. |
| Format | WSDC, shortened to fit Meet's 60-minute limit on personal accounts. |
| Result | Judges decide. The audience votes and rates. |
| Seats | Students sign up, and the Admin Council picks teams. |
| Accounts | Parent first. Children have no email of their own. |
| Money | No ads and no payments in Phase 1. |
| Hosting | Supabase (free) plus Cloudflare Pages (free), reviewed after 2 years. |
| Pilot size | 50 to 150 users from the Chirec debate club. |
| Approvals | One council member approves, and never their own item. |

**Phases.** P0 governance, P1 pilot MVP, P2 growth (AI recaps if free, web push, school chapters, weekly league), P3 tournaments. AI coach and the inter-school ladder are parked.

---

## 1. Goals, principles and non-goals

### 1.1 Goal
Solve the short school debate period: students prepare asynchronously (topics, dossiers, votes), then meet for one structured weekly debate with feedback from judges and the audience.

### 1.2 Principles (apply to every feature)
1. **Student-led, mentor-guided.** Students propose, edit and run things. Adults keep the legal and safety duties.
2. **Child safety first.** Every student is under 18. Collect the minimum, never track, never allow private messages.
3. **Zero cost for the first 2 years.** No card, no ads, no paid APIs (section 11).
4. **Approval before publishing.** Anything a user writes waits in `PENDING_REVIEW` until a council member approves it.
5. **Teachers have 10 minutes a week.** Teacher tools are one-click.

### 1.3 Non-goals (Phase 1)
Built-in video, 1-on-1 debates, private messages, following other users, payments, ads, donations, AI features, tournaments, school classroom tools (class codes, rubrics for teachers, LMS or Google Classroom links), live captions.

### 1.4 Success measures for the pilot (proposed; edit)
| Measure | Target by end of the first term |
|---|---|
| Students with an approved parent consent | 50 or more |
| Debates held | 1 per week for 8 weeks |
| Speakers who received judge feedback | 100% |
| Items in review queue answered within 48 hours | 90% |
| Students returning for a second debate (as speaker or watcher) | 60% |
| Safety incidents unresolved after 24 hours | 0 |

---

## 2. People and roles

### 2.1 Roles

| Role | Who | Can do |
|---|---|---|
| **Student** | Grades 6 to 12. Two bands: Junior (6-8), Senior (9-12). | Browse topics and dossiers, vote on next topic, propose motions and dossiers, sign up for debates, watch debates, chat and poll while watching, rate speakers, see own scores, earn XP and badges. |
| **Parent** | Parent or guardian of one or more students. | Create the family account, approve and revoke consent (including consent for council service), add children, reset a child's password, set photo consent, export or delete the child's data. **Only the parent controls a child's account.** |
| **Adult Mentor** | A volunteer teacher or other vetted adult. | Judge or moderate assigned debates, give written feedback, mark items "Faculty Verified". Sees only the debates they are assigned. No private messages. |
| **Council Member** | A student editor (typically Grades 9-12), appointed by the Operator for a school year with the parent's consent. | Approve, change or reject queue items, schedule debates, assign roles, issue invite codes, moderate chat, **hide** an item and **mute** a user in chat (24 hours at most, both reviewed by the Operator). Cannot see parent or contact details, and cannot suspend, remove or delete any account. Full list in `COUNCIL-CONSOLE.md`. |
| **Adult Operator** | One parent of the owner. | Everything a council member can do, plus parent contact details, mentor approval, **suspensions, removals**, data requests, takedowns, backups and the audit log. Requires two-step login. |
| **Deputy Operator** | A second named adult (parent or teacher). | The same powers as the Operator, used when the Operator is away. Every action is logged. Named in Phase 0. |
| **Debate roles** (per debate) | Assigned by the council | Speaker (6, split into Proposition 1-3 and Opposition 1-3), Moderator (1 or 2: chair and optional timekeeper), Judge (1 to 3), Watcher (any registered student). |

### 2.2 Operator rule
The Adult Operator is a **parent of the owner** for the pilot. Before opening to other schools (Phase 2) the portal moves to a registered non-profit or trust, or another named adult entity. A lawyer reviews the consent flow before any public launch. I am not a lawyer; this is a design, not legal advice.

### 2.3 Permissions matrix (Phase 1)

| Action | Student | Parent | Mentor | Council | Operator |
|---|:-:|:-:|:-:|:-:|:-:|
| See public pages | Y | Y | Y | Y | Y |
| See topics, dossiers, debates | Y | Y | Y | Y | Y |
| Propose motion or dossier | Y | | Y | Y | Y |
| Approve queue items | | | Y (mark verified) | Y | Y |
| Approve own item | | | | N | N |
| Schedule a debate, assign roles | | | | Y | Y |
| Issue invite codes | | | | Y | Y |
| See parent email or phone | | Own | | N | Y |
| Approve a mentor account | | | | Recommend | Y |
| Hide a published item | | | | Y (reviewed) | Y |
| Mute a user in chat (24 hours at most) | | | | Y (reviewed) | Y |
| Suspend, remove or delete an account | | | | | Y |
| Reset a child's password, change consent | | Own child | | | |
| Appoint or remove a council member | | Consent | | | Y |
| Read audit log, run data requests | | | | | Y |

"Operator" in this table includes the Deputy.

### 2.4 Council console
The council's screens and tools are listed in full in **`COUNCIL-CONSOLE.md`** (feature IDs C-01 to C-104). In short:
- A council member is a student with a flag. Their parent signs a separate council consent, and they use an authenticator app.
- They run the review queue, content, debates, invite codes and live chat moderation. They can **hide** and **mute**, and both go to the Operator for review.
- They **escalate** (never handle alone) anything about a child's safety, personal data, bullying, adult contact, self-harm or anything unlawful.
- They never see contact details and never act on accounts. There are no private messages, so a council member can't contact a child.
- Council notices are in the app, because children have no email. Overdue items go by email to the Operator and Deputy.

### 2.5 Operator and Deputy console
Full list and procedures in **`OPERATOR-CONSOLE.md`** (feature IDs O-01 to O-102). In short:
- The Operator and Deputy are two named adults with separate admin accounts, authenticator-app login and the same powers. The first admin is created by a one-time script, and no family can be approved without a Deputy.
- They handle pending families, account locks and removals, mentor approvals, council appointments, data requests, takedowns, serious concerns, breach response, settings, legal text and the audit log.
- Only a parent changes a child's password, consent or name. The Operator can lock, remove or delete, and tells the parent.
- Deleting an account, removing an account, a permanent takedown, new legal text and changing a parent's email each need a **second adult** to confirm.
- The Supabase dashboard and keys are for migrations, restores and emergencies, and every use is recorded.

---

## 3. The debate: format, timing, roles

### 3.1 Format
WSDC: two teams of three. Proposition speakers 1-3 and Opposition speakers 1-3 give a substantive speech each. Each team then gives a reply speech (by its speaker 1 or 2; Opposition replies first). Points of Information (POIs) are allowed during substantive speeches except in the protected time at the start and end. No POIs in replies.

### 3.2 Timing presets
Meet on a personal account ends group calls at 60 minutes. You chose "about 60 minutes", so the standard preset is a shortened WSDC.

| Preset | Substantive speech | Reply speech | Speaking time | Fits a Meet call? |
|---|---|---|---|---|
| **Standard (default)** | 5 min | 3 min | 36 min | Yes, with about 20 minutes for setup, judging and results |
| Short | 4 min | 2 min | 28 min | Yes, about 30 minutes spare |
| Full WSDC (Phase 2) | 8 min | 4 min | 56 min | Needs two linked Meet calls |

Protected time (**CONFIRM**): the first and last minute of a speech for 5-minute speeches, 30 seconds for shorter ones. The admin can change it per debate.

### 3.3 Seats and the Meet call
- Active roles: up to **8**: 6 speakers and up to 2 moderators. Judges and watchers join Meet with mic and camera off.
- Meet allows 100 people on a free personal account. Plan for 60 watchers at most in the pilot.
- **Call clock.** The moderator starts a "Call clock" when the Meet call begins. The portal warns at 50 and 55 minutes, because Meet ends the call at 60.

### 3.4 A debate, step by step
1. **Schedule.** A council member opens "Schedule debate": motion (from approved topics), preset, date and time (IST), number of judges.
2. **Sign-up.** Students apply as speakers (with a preferred side) or as watchers. Mentors apply as judges.
3. **Assign.** The council picks teams, mixing grades and including some beginners. Roles are sent by email and shown on the debate page.
4. **Before.** The weekly email invite goes out. A pre-debate poll (Agree/Disagree) opens.
5. **Meet.** The moderator creates the Meet call (host controls on, "Quick access" off, admit only rostered people) and pastes the link. The portal shows the link only to people on the roster.
6. **During.** The portal page shows the timer for the current speech, protected-time marks, the speaker order, the POI/hand-raise queue, and a side panel with chat, source links and the poll. Mute, remove and admit are done in Meet.
7. **After.** Judges submit scores and written feedback. Watchers vote and rate. The chair or a council member writes a short recap. The post-debate poll shows how the room moved.
8. **Publish.** Results and the recap go through the review queue, then show on the debate page. XP and badges are awarded.

### 3.5 Hand-raise queue (**CONFIRM**)
WSDC has no free "raise hand". The portal uses the queue for two things: a **POI request** (a member of the other team asks the speaker; the speaker accepts or declines with a tap) and an **open-floor queue** for questions after the speeches.

### 3.6 Results and scoring
| Source | What it does | Who sees it |
|---|---|---|
| **Judges** | Score each speaker on style, content, strategy (**CONFIRM**: 1-5 per criterion mapped to WSDC's 40/40/20 weighting), pick the winning team, write feedback. | Speakers see their own scores and feedback. The council sees all. |
| **Audience vote** | Agree/Disagree before and after. | Everyone sees the shift as percentages. |
| **Audience ratings** | 1-5 for arguments, delivery, persuasiveness. | Shown only as an average once 3 or more people rated. No free-text comments. |

The official result is the judges' result. The audience result feeds the audience badge and leaderboard.

---

## 4. Accounts, consent and child safety

### 4.1 Legal frame (for the team, not legal advice)
- India's DPDP Act and Rules: anyone under 18 is a child. Verifiable parental consent is required before processing a child's data. No tracking, behavioural monitoring or targeted ads aimed at children. The children's-data duties apply from **13 May 2027**; we build to them from day one.
- The exemption for schools applies to educational institutions, so this portal can't use it.
- Rule 10 requires checking that the consenting person is an identifiable adult, either through an already verified parent user or through details or a government-backed token such as DigiLocker.

### 4.2 Sign-up flow (parent first)
1. **Invite.** A council member issues a single-use invite code to a family (one code per child).
2. **Parent account.** The parent registers with **Google sign-in (default, no email needed from us)** or with email and password (verified by link, needs the email sender in section 10). The parent ticks the declaration "I am an adult and the parent or guardian of this child", and reads the privacy notice.
3. **Child account.** The parent adds the child: display name (or alias), grade, school (typed, shown as "unverified"), and a username and password. **No child email is stored.**
4. **Consent.** The parent gives consent for each purpose separately: account, chat in debates, appearing on leaderboards, profile photo (default off), email reminders. Each consent is saved with a time, wording version and parent ID.
5. **Activation.** The child account is locked until consent is saved. The Adult Operator can see a queue of pending families.
6. **Check (Phase 1).** Email verification, the stored declaration and an Operator spot-check of the family. **Before 13 May 2027 or before opening beyond the pilot** (whichever comes first), add a DigiLocker-based adult and age check. SMS one-time codes are not used because they cost money.

### 4.3 Student identity display
- Public name = display name or alias chosen with the parent. A full real name is never shown to other users.
- **Profile photos are allowed**, only with a separate parent consent tick, and each photo is approved by a council member before it shows. Without consent the child has a built-in avatar. Photos never appear on leaderboards or in chat.
- School and grade are self-declared and labelled "unverified" until Phase 2.

### 4.4 Adult Mentors
Sign up with a school or institutional email, verify the email, and apply for the role. The council recommends and the Adult Operator approves. Mentors see only their assigned debates, cannot send private messages, and agree to the Code of Conduct. Google sign-in for mentors is a Phase 2 option.

### 4.5 Safeguards
| Safeguard | Rule |
|---|---|
| No private messages | None between any users. Ever. |
| Moderated chat | Moderators see all chat. Block, mute-for-the-debate and delete are one click. Slow mode and a word filter are on. |
| Source links | https only, shown as link chips, blocked list kept by the council. |
| Report button | On every user-generated item. Goes to the council and the Operator. |
| Serious concern | The Operator decides on escalation. The Help page lists Childline 1098. |
| Data minimisation | Child: display name, grade, school (text), username, optional photo. Parent: name, email. No phone, no date of birth, no location. |
| No tracking | No ad networks, no behavioural analytics, no profiling. Aggregate counts only. |
| Retention (**CONFIRM**) | Chat deleted after 90 days. Accounts inactive 12 months are deleted after a warning. Parents can export or delete at any time. |
| Admin accounts | Operator and council accounts use an authenticator app (my addition; your sheet said no 2FA for ordinary users). |
| Login protection | Lock after repeated wrong passwords, and CAPTCHA after 3 wrong attempts. |

---

## 5. Content: topics, dossiers, resources, blog

### 5.1 Topic pages
Each approved motion has a page with: context; **points for** and **points against**, each with counterpoints and a source; an "open all" button; a one-minute **poll** (Agree/Disagree); category tabs and a search box. Topics are uploaded by the council (no AI-generated topics). Quiz and discussion questions are parked.

### 5.2 Voting for the next debate
Students vote on which approved topic they want to debate next. The council uses the vote when scheduling.

### 5.3 Dossier builder (writing and sharing)
**Decision:** no file uploads in Phase 1 (Word, PDF or Google Docs files). Students write in a guided builder or paste from a document they already have. This keeps storage free, makes review quick and safe, and keeps content searchable. A PDF attachment is a Phase 2 option (item 20 in section 17).

**Who can write.** Any student or mentor. A council member can write one too, and another member approves it.

**Starting.** "Write a dossier" appears on every approved topic page, on the dashboard ("Things for you to do") and in the Dossiers library. The motion is already filled in. Students can also start a blank dossier for a motion that has not been approved yet, and it goes with the motion through the queue.

**The builder** (one page on a desktop with an outline on the left; one step at a time on a phone):
1. **Motion and side.** Motion text, "I am writing for: Proposition / Opposition / Both", and level (Junior or Senior).
2. **Definitions.** What the key words mean and any limits of the debate.
3. **Case for.** 2 to 4 arguments. Each has a claim, a reason and an example.
4. **Case against.** The same structure.
5. **Evidence.** A list of sources: title, an https link, a one-line "what it shows", and a type chip (news, study, official, other).
6. **Likely POIs.** 3 questions you may be asked, with short answers.
7. **Weighing.** Why your side matters most.
8. **Preview and submit.**

**Make it easy for beginners (Grades 6 to 8).** The Junior template has a prompt and a sentence starter under every box ("This matters because..."). A short example sits behind a "See an example" button. Senior templates show fewer prompts. Both show a progress bar and a gentle word guide ("most arguments are 60 to 120 words"), with no forced minimums.

**The editor.** A simple toolbar: bold, italic, bullet list, numbered list, link. Students never see Markdown symbols. It is stored as Markdown and cleaned before display, so a pasted script or odd formatting does nothing. Keyboard use and screen readers work. Limits: 4,000 words and 20 evidence links in total.

**Paste from a document.** Pasting from Google Docs or Word keeps headings, lists, bold and links, and drops everything else. Pasted images are removed with a one-line message. A "Paste a whole document" box splits a pasted document into sections by its headings and asks the student to check each one.

**Evidence rules.** The link must be https and not on the blocked list. The portal doesn't visit the link or fetch previews (privacy and safety), so the student types the title. Links show as chips with the domain name. A broken link can be reported by any reader.

**Never lose work.**
- Drafts save automatically every few seconds to the server, and also to the browser as a backup. A small "Saved" note shows the time.
- Drafts are private to the author.
- If the connection drops, the page keeps the text and saves when the connection returns.
- A student can have up to 10 drafts.

**Submit.** A checklist appears: motion set, at least one argument on each side if "Both", at least 2 evidence links, no personal data, Code of Conduct tick. Then "Send for review". The student sees a clear status in **My dossiers**: Draft, In review (with the position in the queue), Changes requested, Approved, Rejected.

**Feedback.** When changes are requested, the reviewer's reason and any **comments on a section** show next to that section. The student edits and sends again. Nothing is lost between versions.

**After approval.**
- The dossier is published with the author's display name.
- Editing a published dossier creates a new version that goes through review. The old version stays visible until the new one is approved.
- The author and council can see the version history. A council "Fix typos" edit is marked and can be undone by the author.
- A mentor can add the **Faculty Verified** badge.

**Using a dossier.** Print or Save as PDF from the dossier page (a clean print layout, no menus). "Use as a starting point" copies a dossier into a new draft for the student's own case. Each dossier lists the motion, level, side and date, and appears in the Dossiers library with filters.

**Later (Phase 2).** Co-authors on a draft (up to 3 named students), offline reading of saved dossiers, PDF attachments.

**Other items use short forms.**
- **Motion idea:** motion text, one line on why it is good, category. About 30 seconds.
- **Resource:** title, https link, format, level, topic, one-line description. No file upload.
- **Profile photo:** the only file upload in Phase 1, with the rules in 4.3.

### 5.4 Review queue (`PENDING_REVIEW`)
| Item | Who can submit | Who approves | Result |
|---|---|---|---|
| Motion idea | Any student or mentor | One council member (not the author) | Becomes a topic page shell |
| Dossier | Any student or mentor | One council member (not the author) | Published, optional "Faculty Verified" badge by a mentor |
| Resource | Any student or mentor | One council member | Added to the library |
| Blog post | Council or approved contributors | One council member | Published on the public blog |
| Profile photo | Student (with parent consent) | One council member | Shown on the profile |
| Debate recap | Chair or council member | One council member | Published on the debate page |

States: `DRAFT` (private to the author) to `PENDING_REVIEW`, then `APPROVED`, `CHANGES_REQUESTED` or `REJECTED`. The author sees the reason and, for dossiers, section comments. A reviewer can also escalate an item to the Operator. Every action is written to the audit log. Review screens, checklists and rules are in `COUNCIL-CONSOLE.md` section 3.

### 5.5 Resource library
A searchable table with filters: format (guide, dossier, template), level (Junior, Senior), topic. Paged on the server. No ad scripts, nothing hidden in iframes.

### 5.6 Blog (public)
Debate tips and news explainers written by the council and approved. No student names or photos on public pages.

---

## 6. Engagement

| Feature | Rule |
|---|---|
| **XP** | Points for signing up to debate, speaking, judging feedback received, watching, proposing an approved motion or dossier. Values are set by the council in a settings table. |
| **Badges** | Gallery with earned and locked badges. Amended 2026-12-17 (DECISIONS R9): 12 badges that need no win (see `badgeCatalog.ts`); Weekly Champion retired. Tournament Champion in Phase 3. |
| **Weekly streak** | Counts weeks with at least one debate activity. The flame icon stays. **CONFIRM**: no loss messaging, and a one-tap "exam week" freeze, so it doesn't pressure kids. |
| **Leaderboards** | Tabs: Global and This week (Phase 1), School (Phase 2). Rows show display name, XP and badges. No photos. **CONFIRM**: a parent can opt a child out. |
| **Social** | No following, no followers, no private messages, no unread alerts. |

---

## 7. Public and logged-in pages

**Public (no login):** Home, About, How it works, Blog, Contact, Terms, Privacy, Help, Login, Sign up. **CONFIRM**: your sheet row 7 says debates, topics and highlights can be browsed without signing in, but rows 9 and 46 say login and parent consent are a must. I followed rows 9 and 46.

**Logged in:** Dashboard (XP, rank, streak, next debate), Debates (search, filters Upcoming/Live/Past, preview cards), Debate page, Topics (tabs, search, topic page), Dossiers, Resources, Leaderboards, Profile, Parent area (parents only), Council area, Operator area.

**Home page:** welcome banner with rotating text (respects reduced motion), logo and slogan, How it works cards, who it's for (students and mentors), preview cards of upcoming debates (login shows details), About numbers.

**UI polish (from your sheet):** slide-out mobile menu, sticky top bar with current page highlighted, hover button styles, toasts, loading spinners, confirm pop-ups before permanent actions, friendly empty states, show/hide password eye, instant form errors, clickable table of contents and "Last updated" on legal pages, contact form with topic dropdown.

---

## 8. Notifications
| Channel | Phase | Notes |
|---|---|---|
| Weekly email invite and role assignment | P1 | Sent by the council. Parent copied for children under 13 (**CONFIRM**). |
| Email for consent, verify, reset | P1 | Free email service with a custom sender. |
| Web push (browser alerts) | P2 | Opt-in, parent-approved. |
| In-portal banner for new debate | P1 | |

---

## 9. Phases

| Phase | Scope | Exit check |
|---|---|---|
| **P0 Governance** (before build) | Name the Adult Operator. Write Code of Conduct, privacy notice, consent text. Form the council. Pick the email service. Lawyer review of the consent flow. | Signed-off documents |
| **P1 Pilot MVP** | Sections 4 to 8: accounts and consent, invite codes, roles, review queue, topics and dossiers, topic votes, resource library, debate scheduling and roster, WSDC timer and call clock, POI queue, side panel (chat, links, poll), judge scoring, audience rating, recap, XP, badges, weekly streak, Global and This-week leaderboards, public pages, contact, legal pages, report button, audit log, aggregate Insights page, PWA shell, keep-alive and backups | Section 14 acceptance tests pass. Two dry-run debates with the council. |
| **P2 Growth** | AI recaps if a free tool allows, web push, offline reading of dossiers, weekly league, School tab and verified school chapters, Google sign-in for adults, full-length WSDC with two linked calls, DigiLocker (if not done earlier) | Pilot metrics met |
| **P3 Competition** | Tournaments (knockout or round-robin, player limits, dates, results, status labels, Champion badge). No bracket chart. | |
| **Parked** | AI rebuttal coach, inter-school competition ladder, quiz and discussion questions, argument map | Revisit after P2 |
| **Dropped** | Classroom mode, LMS and Google Classroom, 1-on-1 debates, DMs, follows, payments, donations, ads, captions | |

---

## 10. Architecture (recommended for the first 2 years)

| Layer | Choice | Why |
|---|---|---|
| Website | React + Vite, hosted on Cloudflare Pages (free subdomain) | Free, no card, fast static hosting |
| App back end | **Supabase** free plan: Postgres, Auth, Realtime, Edge Functions | One free service for login, data, live updates and roles |
| Email | Custom SMTP. Pilot: a dedicated Gmail account (500 a day, no domain needed). After a domain is bought: Brevo free (300 a day) | Supabase's built-in email sends only 2 an hour and only to team members. Reliable delivery needs a domain (about ₹800 to ₹1,000 a year) or parents use Google sign-in instead. See `02-Research/FEASIBILITY.md` |
| Video | Google Meet link | Free on personal accounts, capped at 60 minutes, so the timing presets fit inside it |
| Captcha | Cloudflare Turnstile (or reCAPTCHA) | CONFIRM |
| Backups | Scheduled encrypted export, stored with the Adult Operator | Free plan has none |
| Keep-alive | Weekly scheduled query | Free projects pause after 7 quiet days |
| Source code | Public GitHub repo, no secrets | Student contributors |

This **replaces the AWS plan in your brief**. AWS needs an adult's card after a 6-month Free plan, and real-time chat isn't free there. Keep the data layer plain SQL so a move to AWS or a paid Supabase plan is possible later.

### 10.1 Free-plan limits to watch
| Limit | Value | Pilot fit | Trigger to act |
|---|---|---|---|
| Database | 500 MB | Fine | 400 MB |
| Realtime connections | 200 | One debate with 60 watchers is fine | 150 at once |
| Realtime messages | 2 million a month | Fine | 1.5 million |
| Monthly users | 50,000 | Fine | n/a |
| Idle pause | 7 days | Keep-alive job | A missed run |

### 10.2 Data model (outline)
`profiles(id, role, display_name, grade, school_text, band, photo_url, photo_approved, created_at)`
`families(parent_id, child_id, consent_version, consent_scope jsonb, consented_at, revoked_at)`
`invites(code, issued_by, used_by, used_at)`
`motions(id, text, category, status, submitted_by, approved_by)` · `dossiers(id, motion_id, body_md, status, author_id, approved_by, faculty_verified_by)`
`resources(id, title, format, level, tags, status)` · `blog_posts(...)`
`debates(id, motion_id, preset, starts_at, meet_link, status, chair_id)` · `debate_roles(debate_id, user_id, role, side, position)`
`signups(debate_id, user_id, preferred_side, status)`
`polls(debate_id, phase, user_id, vote)` · `ratings(debate_id, speaker_id, rater_id, score)`
`scores(debate_id, judge_id, speaker_id, style, content, strategy, feedback)` · `results(debate_id, winner_side, recap_md)`
`chat_messages(debate_id, user_id, text, blocked, at)` · `links(debate_id, user_id, title, url, blocked)` · `poi_queue(debate_id, from_id, to_id, status)`
`xp_events(user_id, kind, points, at)` · `badges(...)` · `user_badges(...)` · `topic_votes(...)`
`reports(item_type, item_id, reporter_id, status)` · `audit_log(actor, action, target, at)` · `metrics_daily(date, metric, band, value)`
`account_actions(id, target_id, kind, reason, actor_id, confirmed_by, at)` (kind: lock, unlock, remove, delete) · `data_requests(id, family_id, kind, received_at, verified_how, due_at, status, handled_by)` · `incidents(id, level, opened_by, summary, restricted_body, closed_at)` · `admin_access_log(at, who, service, reason, what_changed)` · `legal_documents(kind, version, body_md, published_at, approved_by, second_approver)` · `heartbeats(kind, at)` (backup, keep-alive) · `consent_tombstones(hashed_id, consent_versions, deleted_at, request_id)`
`dossier_versions(dossier_id, version, body_json, edited_by, kind, at)` (kind: author, council_edit) · `review_comments(item_type, item_id, version, section, author_id, text, resolved)` · `moderation_actions(id, item_type, item_id, kind, actor_id, reason, expires_at, reviewed_by, reviewed_at, status)` (kind: hide, mute, lock_chat) · `case_notes(report_id, author_id, text)` · `council_terms(user_id, starts_on, ends_on, parent_consent_at, appointed_by)` · `escalations(item_type, item_id, raised_by, note, decided_by, decided_at)`
**Row-level security** on every table. Students read only approved content, their own scores and their own family data. Council can't read `families` contact fields.

### 10.3 Realtime
One channel per debate carries timer state, the hand/POI queue, poll counts and chat. The timer stores a server start time, and each browser counts locally.

### 10.4 Security (mandatory)
1. A static site using Supabase keeps its session where page scripts can read it, so true HttpOnly cookies aren't possible without a server in the middle. Protect it instead with a strict content security policy (no inline scripts), sanitized rendering of all user text, a 1-hour access token, refresh-token rotation and a "log out everywhere" button. A cookie proxy (Cloudflare Pages Functions) is a Phase 2 option. (Amended after the feasibility review.)
2. CSP, frame-ancestors, Referrer-Policy and Permissions-Policy headers on Cloudflare Pages.
3. Sanitize all rendered Markdown and chat (DOMPurify).
4. Role checks in the database, not just the interface. Test that a student gets a denial on every admin action.
5. Rate limits on sign-up, login, chat, reports and contact.
6. Validate source links: https only, block internal addresses.
7. No API keys in client code. Secrets in the host's secret store.
8. Audit log for every admin action.

---

## 11. Cost and money
- Phase 1 has **no ads, no payments and no donations**. Any future funding needs a decision by the parents, the mentors and the council, and a privacy review.
- Domain: free subdomain in Phase 1 (your v1 PRD named `debaterizz.com`). Buy a domain only if the pilot succeeds.
- Spending guard: no paid plan is turned on without the Adult Operator's approval. Every service is set to "stop", not "bill", when a limit is reached.

---

## 12. Design and UX guidelines

> **Amended 2026-12-04: neon dark redesign.** `docs/design/README.md` is now the authority for colour, theme, imagery and glow. It replaces: the light theme as default and the theme toggle (12.1, 12.3: the app is dark only); the colour tables in 12.3 (brand is red, Proposition is gold, Opposition is red, XP and success are gold; no blue, orange, indigo or green); and the rules "no glow", "gradients only as a soft hero background" and "illustrated tiles, not stock photos" (a soft glow, hero and card images and generated 3D illustrations are allowed; stock photos and gradient text are still not). Everything else in this section still holds. The older text below is kept as history. Where it disagrees with the amendment, follow the amendment.

Source: the reverse-engineering analysis (REA) of Debatrix (`02-Research/ANALYSIS.md`, its colour and animation inventories, and the captured CSS and manifest), the Teen Debater analysis, and the six benchmark sites. Each item below says what was taken, changed or left out, and why. Hex values are my proposals for the brand (Debatrix and Teen Debater brand colours are not reused). The designer can change them if the contrast checks in 12.3 still pass.

### 12.1 What the research found, and what we do with it

| Source | Observed | Decision |
|---|---|---|
| Debatrix | Dark-only theme, navy surfaces in three steps, red brand, Inter font, glass cards, glow shadows | Keep the idea of three surface steps and a single font. Use our own colours. Light theme is the default (12.3). Use solid cards, not blur, so cheap phones stay smooth. |
| Debatrix | 16 animations (ticker, orbs, shimmer, word rotation, live pulse, fade/slide, spinner) | Keep 6 functional ones (12.7). Drop the ticker, orbs, float, gradient shift and shimmer: they are decoration, and moving text is hard to read. |
| Debatrix | Breakpoints 640, 768, 1024, 1280. Rounded corners 8 to 24 px, pill buttons. Type scale from 0.75 rem to 4.5 rem, one 9 px label. | Keep the breakpoints and radii. Cap the scale at 3 rem on desktop. No text under 12 px. |
| Debatrix (problems) | Nav wraps near 800 px. Real `h1` hidden (sr-only) and hero text sometimes blank. No reduced-motion rule. No light theme. Small muted text with weak contrast. One landing image with no alt. About 400 KB of JavaScript and 110 KB of CSS. Google Fonts, Google Analytics and AdSense loaded. | Each is a rule in this section or in section 13: collapse nav at 1024, visible `h1`, reduced motion, light and dark, contrast checked, alt text, size budget, self-hosted font, no trackers. |
| Debatrix PWA manifest | Standalone display, portrait lock, 192 and 512 maskable icons, theme colour | Keep standalone and the two maskable icons. Do not lock orientation (the debate page is useful on a landscape tablet). Use our own colours. |
| Teen Debater | Six font families, yellow nav bar, particle hero, stat counters, testimonials with names, site not responsive, 25 of about 70 images with no alt | Keep stat counters (sheet: "About numbers"). Avoid more than one font, particles, and public student names or faces. Mobile-first. Alt text everywhere. |
| Debatabase | White page, one blue accent, theme cards, breadcrumb, context text, "Open all points", For and Against points that open and close, 12 items per page, alt text on all images | Use for the topic page (12.6). |
| ProCon | Light editorial look, category pills, large photo cards, heavy ads | Keep category pills. Use illustrated tiles, not stock photos. No ads. |
| NSDA | Tag-chip filters, data table, mega-menu | Keep chip filters and the table for the resource library. Mega-menu is too big for us. |
| Kialo | Friendly light UI, one purple/blue accent, large type, rotating headline words | Keep the light, friendly feel and the rotating word (sheet asks for it, 12.7). Argument tree is parked. |
| Parlay | Two-door entry (Students / Teachers), navy headings, avatar circles, tinted cards per role | Use a three-door entry for us (12.6, Home). Tint cards by role. |

### 12.2 Principles
1. **Friendly, not babyish.** Works for an 11-year-old and a 17-year-old. Clear words, bold shapes, no cartoon mascots.
2. **Mobile first.** Design at 375 px wide, then enlarge. Most students will use phones.
3. **The debate page is the hero.** Everything on it serves the next 5 minutes of the call.
4. **One idea per screen on small phones.** Use tabs, not long scrolls, for chat, links and poll.
5. **No pressure.** No red flashing numbers, no "you lost your streak", no countdown to buy anything.
6. **Never rely on colour alone.** Every colour meaning also has a word or an icon.
7. **Small and fast.** See the budget in 12.9.

### 12.3 Colour

Light theme is the default (school hours, bright rooms, and the benchmark sites for learning are light). Dark theme is a user toggle and is also the default **inside the live debate page** (a dark page is easier next to a video call). Respect the device setting on first visit.

**Brand and meaning**

| Token | Light | Dark | Use |
|---|---|---|---|
| `--brand` | `#4F46E5` (indigo) | `#A5B4FC` | Buttons, links, focus ring |
| `--on-brand` | `#FFFFFF` | `#0B1020` | Text on brand buttons |
| `--prop` | `#1D4ED8` (blue) | `#93C5FD` | Proposition side |
| `--opp` | `#C2410C` (orange) | `#FDBA74` | Opposition side |
| `--success` | `#15803D` | `#4ADE80` | Approved, saved |
| `--warning` | `#F59E0B` | `#FBBF24` | Pending, 5 minutes left on the call clock |
| `--danger` | `#B91C1C` | `#FCA5A5` | Rejected, delete, call about to end |
| `--xp` | `#F59E0B` (amber) | `#FBBF24` | XP, badges, streak flame |

Proposition blue and Opposition orange are the safest pair for colour-blind users. Each side also carries the words "Proposition" or "Opposition" and a different icon shape (square for Prop, circle for Opp).

**Neutrals**

| Token | Light | Dark |
|---|---|---|
| `--bg` page | `#F8FAFC` | `#0B1020` |
| `--surface` card | `#FFFFFF` | `#121A30` |
| `--surface-2` raised or hover | `#F1F5F9` | `#1A2442` |
| `--border` | `#E2E8F0` | `#26325A` |
| `--text` | `#0F172A` | `#E2E8F0` |
| `--text-muted` | `#475569` | `#94A3B8` |

**Contrast, measured** (WCAG 2.1 AA needs 4.5 for normal text and 3 for large text and icons):

| Pair | Ratio |
|---|---|
| Light: text on page / white on brand button / muted on page | 17.1 / 6.3 / 7.2 |
| Light: white on Prop / Opp / success / danger | 6.7 / 5.2 / 5.0 / 6.5 |
| Light: dark text on amber | 8.3 |
| Dark: text / muted on page / muted on card | 15.4 / 7.4 / 6.7 |
| Dark: brand link / Prop text / Opp text on card | 8.7 / 9.6 / 10.2 |
| Dark: success / danger text on card | 9.9 / 9.1 |

All pass. The designer must re-run this check for any new colour. The border colours are decorative and are not used as the only cue.

Rules: no gradient text. Gradients only as a soft hero background. No more than one brand colour per screen region. Use `--xp` amber for rewards only, so it keeps its meaning.

### 12.4 Typography

| Item | Rule |
|---|---|
| Family | **Inter** only (variable). Self-hosted from our own domain, not loaded from Google Fonts (no third-party call from a children's site). |
| Weights | 400, 500, 600, 700. Debatrix loads six weights, which is heavier than needed. |
| Fallback | `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`, with `font-display: swap`. |
| Body | 16 px minimum (1 rem), line height 1.5, line length 45 to 75 characters. 18 px for dossiers and blog posts. |
| Small text | 14 px for captions and meta. Nothing below 12 px. Debatrix has a 9 px label, which we avoid. |
| Scale (mobile / desktop) | h1 32 / 48 px, h2 24 / 32, h3 20 / 24, h4 18 / 20. Hero uses `clamp()`. Never above 3 rem. |
| Timer and scores | Inter with tabular numbers (`font-variant-numeric: tabular-nums`) so digits don't jump. Timer 48 px on phones, 72 px on desktop. |
| Case | Sentence case for headings and buttons. No all-caps paragraphs. |
| Language | `lang="en-IN"`. (Teen Debater sends a Chinese language header on English pages.) Leave room for later Hindi or Telugu: no fixed-width buttons and no text inside images. |

A serif for long reading (blog, dossiers) is optional in Phase 2. Never more than two families in total (Teen Debater uses six).

### 12.5 Layout, space, shape

| Item | Rule |
|---|---|
| Grid | 4 px base. Spacing steps 4, 8, 12, 16, 24, 32, 48, 64. |
| Breakpoints | 640, 768, 1024, 1280 px (Debatrix and Tailwind). Mobile first with `min-width`. |
| Content width | 1120 px maximum for pages, 720 px for reading text. |
| Radius | 8 px inputs and chips, 12 px cards, 16 px panels and modals, full pill for buttons and tags. |
| Elevation | Border plus a very light shadow on cards. No coloured glows. One stronger shadow for modals and toasts. |
| Touch targets | At least 44 by 44 px, 8 px apart. |
| Top bar | Sticky, logo left, up to 5 links, account menu right. **Under 1024 px it becomes a slide-out menu** (Debatrix wraps near 800 px). Current page is highlighted. |
| Bottom bar (phones) | Logged-in students get 4 tabs: Home, Debates, Topics, Me. Council members get a fifth: Queue. |
| Footer | Terms, Privacy, Contact, Code of Conduct, "Last updated" date, report-a-problem link. |
| Icons | One outline icon set (for example Lucide), 20 or 24 px, always with a label or `aria-label`. |

### 12.6 Page patterns

**Home (public).** Visible `h1` (not hidden), a one-line promise, and three doors, one for each kind of visitor: "I'm a parent: create a family account", "I have an invite code", "Log in". Below: rotating-word line, How it works in 3 cards, who it's for, preview cards for upcoming debates (details after login), About numbers with a count-up when they scroll into view. No student names, faces or testimonials with names.

**Debates list.** Filter chips (Upcoming, Live, Past), search box, cards showing motion, date and time in IST, preset, seats left, and a status chip. Live debates show a pulsing dot plus the word "Live".

**Debate page (the hero).**
| Area | Phone (375 px) | Desktop (1024 px and up) |
|---|---|---|
| Top | Motion, status chip, "Open Meet" button | Same, plus roster strip |
| Timer card | Large timer, speech name, side colour, protected-time marker, call clock | Left column, sticky |
| Speaker strip | Six numbered slots in Prop/Opp order, current speaker highlighted | Left column |
| Queue | POI and open-floor queue with Accept / Decline for the speaker | Left column |
| Side panel | Tabs: Chat, Links, Poll. Bottom sheet that opens to half height | Right column, always visible |
| After | Scores, feedback, vote shift bar | Same |
The portal never tries to show video. "Open Meet" opens the call in a new tab or the Meet app. A banner reminds watchers to join muted with their camera off.

**Topic page.** Follows Debatabase's structure: breadcrumb, motion title, date, context, "Open all points" button, then **Points for** and **Points against** (two columns on desktop, two tabs on phones), each point collapsible with its counterpoint and a source chip. Poll bar at the top. Category pills and search above the topic list, 12 per page.

**Resource library.** Chip filters (format, level, topic) over a sortable table (cards on phones). Paged on the server. Filters work with the keyboard.

**Dashboard.** Next debate card first, then XP and streak, then "Things for you to do" (sign up, write a dossier, vote on a topic). No unread-count badges.

**Council queue.** One card per item with Approve and Request changes as two large buttons, a one-line reason box, and a preview. Items are ordered oldest first. A teacher can clear the queue in one sitting on a phone.

**Parent area.** Plain language, one page per child, consent switches each with a one-line explanation, and a clear "Delete my child's data" action with a confirmation step.

**Forms.** Labels above fields (never placeholder-only), instant errors in words, show/hide password eye, one primary button per screen, loading spinner on submit, and a confirm pop-up before anything permanent.

**Empty and error states.** Friendly sentence plus the next action ("No debates this week yet. Vote on a topic."). Error pages explain what happened and how to go back. Never show a stack trace.

### 12.7 Motion

| Use | Animation | Time |
|---|---|---|
| Page and card entry | Fade in plus 8 px slide up (Debatrix `fadeIn`, `slideUp`, `heroFadeUp`) | 200 to 300 ms |
| Hover and press | Colour and shadow change | 150 ms |
| Live status | Slow pulse on the dot (Debatrix `livePulse`) | 2 s loop |
| Loading | Spinner (Debatrix `spin`) | 1 s loop |
| Stat numbers | Count up once when visible (Debatrix `counterLand`) | 600 ms |
| Rotating headline word | Out and in (Debatrix `wordOut`, `wordIn`) | 400 ms, every 3 s |
| Toasts | Slide in, stay 4 s, slide out | 200 ms |

Dropped: marquee ticker, orb drift, float, gradient shift, CTA shimmer, line draw, ping.

**Reduced motion is mandatory** (Debatrix has none). Under `prefers-reduced-motion: reduce` all of the above turn into instant changes, the word rotation stops on the first word, and counters show the final number. Nothing flashes more than 3 times a second. The timer never animates its digits.

### 12.8 Accessibility
- WCAG 2.1 AA for all text, icons and focus rings (3 to 1 minimum).
- Visible focus ring: 2 px `--brand` plus 2 px offset, on every interactive element.
- Full keyboard use of the debate page. Suggested keys: Space to start or pause the timer (moderator only), P to request a POI. Shown in a "Keyboard help" dialog.
- Real HTML: one `h1` per page, ordered headings, landmarks (`header`, `nav`, `main`, `footer`), buttons are buttons, links are links.
- Alt text on every image. Decorative images have empty alt. A page check fails if an image has none.
- Timer changes are announced politely to screen readers every minute and at 30 and 10 seconds, not every second (`aria-live="polite"`).
- New chat messages do not steal focus. Moderators can pause the chat feed.
- Forms: `autocomplete` values, error text tied to the field with `aria-describedby`.
- Zoom to 200% without loss of content. Text can be resized.
- Subtitles are not available in Phase 1 (Meet captions can be turned on by the viewer).

### 12.9 Performance budget (design side)
- First load: JavaScript under 256 KB compressed (all route chunks together under 400 KB), CSS under 40 KB compressed (Debatrix ships about 400 KB of JavaScript and 110 KB of CSS).
- Split code by route. The debate page loads its realtime code only on that page.
- Fonts: Inter variable subset (Latin), one file under 100 KB, preloaded.
- Images: WebP or SVG, `width` and `height` set, lazy-loaded below the fold. No stock photo heroes.
- No third-party scripts or fonts: no analytics, no ad scripts, no social buttons.
- Tailwind compiled at build time (never a CDN script like Teen Debater's Tailwind Play CDN), with unused CSS removed.

### 12.10 Brand, logo and PWA
- Name: **DebateRizz**. The logo is a simple wordmark plus a symbol (two overlapping speech bubbles in `--prop` and `--opp`). To be drawn in the design step. It must work in one colour and at 32 px.
- Do not use the Debatrix or Teen Debater logo, red-on-navy look, yellow nav bar, text or images.
- Web app manifest: name and short name "DebateRizz", `display: standalone`, `orientation: any`, `theme_color` = `--brand`, `background_color` = `--bg`, icons 192 and 512 px (also maskable).
- Slogan, tone of voice and the Code of Conduct wording are decided with the council in Phase 0.
- Voice: short sentences, second person, plain words. Never shame ("You missed your streak"). Say "Welcome back" instead.

### 12.11 Build rules for the front end
1. Tailwind with the tokens above as CSS variables (`--bg`, `--brand`, ...) so dark mode is a class swap.
2. Accessible building blocks (for example Radix UI or similar) for dialogs, menus, tabs and tooltips. Do not hand-roll them.
3. One component for each pattern in 12.6: `DebateCard`, `TimerCard`, `SpeakerStrip`, `QueueItem`, `PollBar`, `BadgeTile`, `LeaderboardRow`, `ReviewCard`, `ConsentSwitch`, `Toast`, `EmptyState`.
4. A visual test page (Storybook or a plain `/design` route in dev) showing every component in light, dark, 375 px and 1024 px.
5. Automated checks in the build: contrast, missing alt, heading order and bundle size.
6. Keep the tokens in one file so a student contributor can change the palette in one place.

---

## 13. Non-functional requirements
| Area | Target |
|---|---|
| Speed | Largest content paint under 2.5 s on 4G. First script under 256 KB compressed. |
| Accessibility | WCAG 2.1 AA. Keyboard-usable debate page. |
| Availability | Free plan; planned downtime announced on the home banner. |
| Privacy | Privacy notice in plain language, consent records, export and delete, cookie banner that declines non-essential cookies by default. |
| Observability and analytics | Error log, uptime check, and an aggregate-only Insights page (section 13.1). No third-party analytics. |

### 13.1 Analytics and Insights

**What is built in, and what is not.** Neither Supabase nor Cloudflare Pages gives a ready-made product-analytics screen for this portal. Supabase **Reports** show server health: sign-ups, auth errors, API traffic, database, realtime and function use. Cloudflare Web Analytics is free and does not fingerprint visitors, but it works by adding a JavaScript snippet to the page. So the key numbers come from our own database, and the two built-in tools are used for health checks only.

**Rules (child safety)**
1. Aggregate counts only. No per-student event trail, no clicks, no time-on-page, no session recording, no fingerprinting, and no IP addresses kept for analytics. DPDP bars tracking and behavioural monitoring of children.
2. No third-party analytics or ad pixels: no Google Analytics, Clarity, or similar.
3. A count smaller than 5 is shown as "fewer than 5", so a single child can't be picked out.
4. Insights show numbers, not names. Council members see the same aggregate page. Only the Operator can look up an individual, and only to handle a report or a data request, which is written to the audit log.
5. The privacy notice lists what is counted and why.
6. Cloudflare Web Analytics is **off** in Phase 1. If you turn it on later, add the snippet to public pages only (not to the logged-in app), and tell parents in the privacy notice (**CONFIRM**).

**Insights page (council and Operator).** Built from SQL views over the tables in section 10.2. A weekly summary email goes to the Operator.

| Group | Key metrics (weekly, with a term total) | Why |
|---|---|---|
| Sign-up funnel | Invite codes issued, used, expired. Parents registered, email verified, children added, consent saved, first login | Finds where families drop out |
| Consent health | Consents active, revoked, pending more than 7 days, by purpose (photo, leaderboard, chat) | Legal duty and trust |
| Reach | Registered students by band (Junior 6-8, Senior 9-12), active students in the last 30 days (took part in a debate, vote, dossier or rating) | Success measure: 50 or more consented students |
| Debates | Held per week, seats filled out of seats offered, speakers and watchers per debate, no-shows, debates that hit the 55-minute call warning | Success measure: 1 debate a week for 8 weeks |
| Return rate | Students who joined a second debate, as speaker or watcher | Success measure: 60% |
| Feedback | Speakers with judge feedback, average judges per debate, poll shift (before to after), audience rating average | Success measure: 100% feedback |
| Content | Motions proposed, approved, rejected. Dossiers and resources added. Topic votes cast | Student ownership |
| Review queue | Items waiting, oldest item age, median time to decision, share answered within 48 hours | Success measure: 90% within 48 hours |
| Safety | Reports opened and closed, median time to close, chat messages blocked, unresolved reports older than 24 hours | Success measure: 0 unresolved after 24 hours |
| Engagement | XP awarded, badges earned, weekly streak holders (count only) | Checks that rewards don't dominate |
| Platform health (Supabase Reports and uptime check) | API and auth error rates, database size against 500 MB, peak realtime connections against 200, keep-alive job ran | Free-plan limits (section 10.1) |
| Speed and accessibility | Lighthouse run each month on 5 key pages: speed, accessibility, page weight | Done by a script, no visitor tracking needed |

**Data model addition.** `metrics_daily(date, metric, band, value)` is filled once a night by a scheduled job from the source tables, and holds only totals. The Insights page reads this table, so it never queries raw student rows.

---

## 14. Acceptance criteria (samples)
- A child account can't log in until the parent's consent is saved.
- A council member can't approve their own submission, and can't see any parent email or phone number.
- A student can't read another student's scores.
- A debate link is returned only to rostered users.
- Chat messages blocked by a moderator disappear from watchers within 2 seconds.
- Judges' scores are hidden from speakers until the council publishes the result.
- Audience ratings display only once 3 raters have voted.
- The call clock warns at 50 and 55 minutes.
- A wrong password 3 times shows a CAPTCHA, and 6 times locks the account for 15 minutes (**CONFIRM** numbers).
- No page loads an ad or analytics script that tracks users.
- A parent can export and delete a child's data from their dashboard.
- Lighthouse accessibility score 90 or more, and no horizontal scroll at 375 px.
- Every text and icon colour pair meets WCAG 2.1 AA in light and dark (checked in the build).
- With reduced motion on, no animation plays and counters show final numbers.
- No page loads a third-party font, script or tracker. The font is served from our domain.
- The top bar collapses to a slide-out menu below 1024 px and never wraps onto two lines.
- The Insights page shows no names, hides any count under 5, and loads from `metrics_daily` only.
- No analytics, advertising or tracking script loads on any page (checked by a build test).
- First-load JavaScript is under 256 KB and CSS under 40 KB (compressed).
- A council member can hide an item and mute a user for up to 24 hours. They get a denial (checked in the database) on suspending, removing, deleting or resetting any account, and on reading any parent contact detail.
- Every hide and mute appears in the Operator's review list. A council member can't act on their own item.
- A council flag is refused unless the parent's council consent is saved.
- A dossier draft survives closing the browser and a lost connection. A student can write, save, submit and see the status without leaving the page flow, using only a keyboard.
- Pasting a Word or Google Docs passage keeps headings, lists, bold and links and removes scripts, images and other styling.
- An approved dossier that is edited stays unchanged for readers until the new version is approved.
- The Operator bootstrap script refuses to run if an Operator already exists, and no family can be approved while no Deputy exists.
- Deleting or removing an account, a permanent takedown, new legal text and a change of a parent's email each fail unless a second, different adult confirms.
- Looking up a family record without a reason is refused, and the reason appears in the audit log.
- Only a parent can change a child's password or consent. The Operator and Deputy are denied (tested).
- After an erasure request, the child's profile, family link and chat are gone and only the minimal consent record remains.

---

## 15. Risks
| Risk | Mitigation |
|---|---|
| Meet identity: names in Meet may not match portal aliases | Guests can type a name, so the moderator asks attendees to join with their portal display name and admits only rostered people. Google's own account-age rules apply to hosts, so hosts should be adult mentors, the Operator or older students. |
| Link sharing | Quick access off. Admit each person. Link shown only to roster. |
| Moderation burden on student council | One-click tools, slow mode, word filter, 48-hour target, Operator backstop |
| Free tier pause or limit | Keep-alive job, usage alerts, 2-year review |
| Legal change or weak consent method | Lawyer review. DigiLocker step before 13 May 2027. |
| Streak and leaderboard pressure | Weekly streak, opt-out, no loss messages |
| Parent verification is only email in Phase 1 | Operator spot-check, small pilot, DigiLocker next |

---

## 16. Instructions for the build (for Claude or student developers)
1. Read section 0 and section 17 first. Items marked CONFIRM are proposals.
2. Build phase by phase. Finish P0 documents before code.
3. TypeScript strict. One feature per module. Shared types.
4. `.env.example` only. No secrets in the repo.
5. Dev mode with mock email so `npm run dev` works offline.
6. For each feature: database and security rules, then API, then UI, then tests, then check acceptance criteria.
7. Keep `PROGRESS.md` (done, next, blocked) and `DECISIONS.md`.
8. Never ship a feature that sends real email without a council approval gate.

---

## 17. Things for you to check (my defaults, not your answers)

1. **Public pages.** Sheet row 7 conflicts with rows 9 and 46. I made debates and topics login-only.
2. **Adult Operator 2-step login** for Operator and council accounts. Your sheet said no 2FA for ordinary users.
3. **Leaderboard opt-out** by parents.
4. **Weekly streak** with no loss messages and an "exam week" freeze.
5. **Hand-raise = POI request and open-floor queue.**
6. **Timing presets and protected time** (section 3.2).
7. **Judge scoring** scale (1-5 mapped to style/content/strategy 40/40/20).
8. **Poll only** from the "quiz, poll, discussion questions" option. Quiz and discussion questions are parked.
9. **Parked or dropped** items: AI coach, inter-school ladder, classroom mode, LMS.
10. **Consent method in Phase 1** is email, declaration and Operator spot-check, not SMS OTP (I earlier said mobile OTP; SMS isn't free). DigiLocker before 13 May 2027.
11. **CAPTCHA:** Turnstile or reCAPTCHA.
12. **Hosting:** Supabase plus Cloudflare Pages replaces AWS. Check that Supabase offers an India region and that hosting abroad suits the DPDP rules.
13. **Retention periods** (90 days chat, 12 months inactive).
14. **Free subdomain** instead of `debaterizz.com` in Phase 1.
15. **Sheet rows 94-125** were read from a condensed export. Check their notes against your sheet.
16. **A lawyer** reviews the consent flow before any public launch.
17. **Brand colours (indigo, blue/orange sides, amber rewards), Inter font, light-by-default theme with dark in the debate page, and the logo idea** in section 12 are my proposals. Debatrix's red-on-navy and Teen Debater's yellow are deliberately not used.
18. **Analytics:** none of the third-party tools are used. Insights come from our own database, counts under 5 are hidden, and Cloudflare Web Analytics stays off (section 13.1). Check the list of key metrics.
19. **Feasibility conditions** (`02-Research/FEASIBILITY.md`): name the Adult Operator and a deputy; decide on a domain (about ₹800 to ₹1,000 a year) or Google-only parent sign-in; closed invite-only pilot until the lawyer picks the route for the 13 May 2027 parent-verification rules; run spikes S1 to S4 before building features.
20. **Council and dossier decisions** (v2.4): the parent signs a separate council-service consent; hide and mute are the council's only powers over content and people, both reviewed by the Operator; a parent is emailed when an item of their child's is hidden (default yes) but not for a short chat mute; no file uploads for dossiers in Phase 1 (PDF attachment is a Phase 2 option, at most 2 MB each, checked by a council member); no council leaderboard. Check `COUNCIL-CONSOLE.md` section 14.
21. **Operator and Deputy decisions** (v2.5): two-person rule list; retention figures (30 days for removed accounts, 90 days for takedown copies, 12 months for the audit log); data-request deadlines; a school safeguarding contact as the third contact for urgent cases; POCSO and breach-notification steps. All need the lawyer (H-19). Check `OPERATOR-CONSOLE.md` section 15.
