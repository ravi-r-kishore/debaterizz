# DebateRizz feasibility analysis

Date: 2 Dec 2026. Covers PRD v2.2 (`01-PRD/PRD.md`). Free-plan figures were checked against vendor pages in this session; they change, so re-check before launch. This is a planning document, not legal advice.

---

## 1. Verdict

**Feasible for a 50 to 150 user pilot at ₹0 monthly running cost, if four conditions are met.** Without them the project is still buildable, but it can't safely or reliably launch.

| # | Condition | Why it matters |
|---|---|---|
| C1 | A named Adult Operator (a parent) holds every account and takes legal responsibility | A minor can't be the legal operator of a service that holds other children's data |
| C2 | Parent sign-up can send email reliably | Supabase's built-in email sends **2 an hour** and only to your own team, so real families can't use it. Any outside email service can replace it (section 4.4). The free ones need a domain (about ₹800 to ₹1,000 a year) for good delivery, **except** a dedicated Gmail account, which needs no domain. Parent Google sign-in avoids email for registration altogether |
| C3 | The build is run as small, checkpointed tasks with human review of the security code | Claude Code is strong on screens and database code, weaker on getting access rules exactly right, and it stops when usage limits hit |
| C4 | Lawyer review of the consent flow before any launch beyond a closed pilot, and a plan for the DPDP children's rules that apply from 13 May 2027 | The free "parent is an identifiable adult" check (DigiLocker) may not be available to a student-run project |

### Scorecard

| Area | Rating | One-line reason |
|---|---|---|
| Core product (topics, dossiers, debates, scoring, XP) | **Green** | Standard web-app work on Supabase and a static site |
| Live debate page (timer, queue, chat, poll) | **Green with a test** | Fits free realtime limits by a wide margin, but needs a load test (spike S4) |
| Video | **Green, with a constraint** | Uses Google Meet links. Calls cap at 60 minutes, so debates are shortened |
| Cost at ₹0 | **Amber** | Works, but no backups, projects pause after a week of quiet, and email needs a domain or Google sign-in |
| Child safety design | **Green** | Parent-first, no private messages, queue, reports, audit log |
| Legal (DPDP) | **Amber** | Fine for a closed pilot. Parent verification at public scale is unresolved |
| Operations by students | **Amber** | Needs a steady council and a reachable adult operator |
| Building it with Claude Code | **Amber** | Feasible in about 90 small tasks, but security code needs human review, and usage limits will interrupt it (section 9) |

---

## 2. What has to be built (size check)

| Item | Count (from PRD v2.2) |
|---|---|
| Features to build in Phase 1 (rows marked BUILD) | 74 of 125 sheet rows, plus 12 added features (N1 to N12) |
| Database tables | about 28 |
| Roles | 5 account roles plus 4 per-debate roles |
| Screens | about 35 (public 10, student 12, parent 4, council 6, operator 3) |
| Server functions (Edge Functions) | 8 to 10 |
| Realtime channels | 1 per live debate |
| Automated tests needed | database permission tests, unit tests, browser tests for 8 key journeys |

Size verdict: a small-to-medium web app. It is not a technical stretch. The hard parts are **safety rules, consent, and operations**, not code volume.

---

## 3. Technical feasibility, capability by capability

| Capability | Verdict | How it works | Risk and mitigation |
|---|---|---|---|
| Parent-first accounts | Feasible | Parent registers (email and password, or Google). Child accounts are created by a server function on the parent's request. | Supabase needs an email address for every user. Children get a made-up internal address that is never shown or used for mail. Login is by username and password through a server function. Test early (spike S3). |
| No child email, parent resets password | Feasible | Server function uses the admin key to set a new password after the parent confirms. | The admin key must never reach the browser. Rate-limit and log every reset. |
| Roles and permissions | Feasible | Row-level security in Postgres, with helper functions such as `is_council()` and `is_rostered(debate)`. | **Highest build risk.** One wrong rule can expose a child's data. Write the permission tests first (task T-014) and have a human read every policy. |
| Review queue (author is never the approver) | Feasible | A database rule blocks approving your own item. | Test with every role. |
| Live timer shared by all viewers | Feasible | The server stores "speech started at server time T". Every browser counts locally and corrects its clock offset. Only moderators can change state, through a function. | Don't tick every second over the network. Reconnect must restore the exact state. |
| Raise-hand and POI queue | Feasible | A table plus realtime updates. | Rate-limit requests per user. |
| Chat, links, poll | Feasible | Realtime broadcast on a private channel. Access is checked by row-level rules on the channel. | Moderation (slow mode, word filter, delete) must work in under 2 seconds. Cap message length and rate. |
| Google Meet link | Feasible, limited | The portal stores a link and shows it to rostered users only. | No Meet API is used. Meet can't show portal names in its grid and the portal can't mute people. Guests may join under any name, so the host admits only people on the roster. The 60-minute group cap is a hard wall. |
| Debates inside 60 minutes | Feasible with presets | Standard preset is 36 minutes of speaking. The call clock warns at 50 and 55 minutes. | Full-length WSDC (56 minutes of speeches) needs two linked calls. Parked to Phase 2. |
| Judge scoring, audience ratings | Feasible | Plain tables, results hidden until published. | Show an audience average only after 3 or more raters. |
| XP, badges, streaks, leaderboards | Feasible | Event table plus a nightly job. | Leaderboards show display names only, with opt-out. |
| Parent data export and deletion | Feasible | Server function collects a child's rows and returns a file, or deletes them. | Deleting must cascade correctly and be tested. Keep the audit log free of personal data. |
| Insights (analytics) | Feasible | Nightly totals table, no tracking scripts. | Hide counts under 5. |
| PWA (install to phone) | Feasible | Manifest plus a small service worker. | Don't cache private data in the service worker. |
| Sessions in "HttpOnly cookies" (PRD 10.4 item 1) | **Not feasible as written** | A static site calling Supabase from the browser keeps its session where JavaScript can read it. HttpOnly cookies need a small server in the middle. | **PRD amended.** Use a strict content security policy, sanitized content, a 1-hour access token, refresh-token rotation, and "log out everywhere". A cookie proxy on Cloudflare Pages Functions is a later option. |
| AI summaries | Not in Phase 1 | Meet's free plan gives no transcripts. | Human recaps. Revisit in Phase 2. |
| Parent age/identity check (DigiLocker) | **Uncertain** | The DPDP rules name a government-backed token as one way to verify an adult. | Getting access to DigiLocker's verification service as a private, student-run project is unconfirmed. See section 5. |

### Four technical spikes to run before building features

| Spike | Question | Pass mark |
|---|---|---|
| S1 Email | Do consent emails from the Gmail SMTP sender (and later Brevo with a domain) reach Gmail, Outlook and school inboxes, not spam, and can Supabase reach Gmail's SMTP server without Google blocking it? | 10 of 10 test mails reach the inbox on Gmail, Outlook and one school address |
| S2 Meet | On a phone and a laptop, can a rostered student open the link, join muted, and is the 55-minute warning clear? | A moderator can run a 36-minute debate and restart cleanly |
| S3 Child login | Does Supabase accept the internal child address, and does username login via a function work with lockout? | Create, log in, reset, lock out, all pass |
| S4 Realtime load | Do 70 simulated viewers plus 8 active roles stay within free realtime limits for a 60-minute debate? | Under 200 connections and under 200,000 messages in one debate |

---

## 4. Cost and free-plan fit

### 4.1 Free limits against pilot use (my estimates; assumptions in 4.4)

| Resource | Free limit | Pilot estimate | Headroom |
|---|---|---|---|
| Supabase monthly users | 50,000 | about 300 (150 students, parents, staff) | Very large |
| Supabase database | 500 MB | under 50 MB in year 1 (text only) | Large |
| Supabase file storage | 1 GB | about 5 MB if photos are resized to a small size | Large |
| Supabase egress | 5 GB a month | under 0.5 GB | Large |
| Realtime connections | 200 at once | about 70 per live debate. Limit to 2 debates at once | Fine |
| Realtime messages | 2 million a month | about 0.1 to 1.2 million (4 to 8 debates a month) | **Watch** |
| Edge Function calls | 500,000 a month | under 20,000 | Large |
| Cloudflare Pages static traffic | Unlimited | n/a | Large |
| Cloudflare Pages builds | **500 a month** | Depends on how often code is pushed | **Watch** (see below) |
| Email, Brevo free | 300 a day | A weekly invite to 150 families is about 150 | Fine |
| Email, Resend free | 100 a day, 3,000 a month | The same weekly invite fits only if sent in batches | Tight |

Facts behind this table: Supabase's free plan has 500 MB of database space and 50,000 monthly users, pauses projects after one week of inactivity, and has no automatic backups; realtime allows 200 peak connections and 2 million messages a month. Cloudflare Pages allows 500 builds a month on the free plan and unlimited static requests. Brevo's free plan sends 300 emails a day with no time limit.

### 4.2 Things the free plan does *not* give you

| Gap | Impact | Zero-cost workaround | When to pay instead |
|---|---|---|---|
| **No automatic backups** | One mistake or Supabase incident loses everything | Weekly encrypted export held by the Adult Operator (task T-120) | When real data matters beyond the pilot (Supabase Pro is $25 a month) |
| **Pauses after 1 week quiet** | Exam breaks and holidays would take the site down | Weekly keep-alive from a free Cloudflare scheduled job | Pro removes pausing |
| **Built-in email is 2 an hour, team members only** | No family could register | Custom email service (section 4.3). A dedicated Gmail account needs no domain. Parent Google sign-in avoids email for the main flow | A domain, about ₹800 to ₹1,000 a year, for Brevo or Resend |
| **Email from a free address is often rejected or spammed** | Consent emails may never arrive | Buy a domain and authenticate it, or rely on Google sign-in | Domain is the clean fix. Check spike S1 |
| **Cloudflare 500 builds a month** | An automated builder that pushes often can use them up | Build only on merges to the main branch, not every branch. Pushes are done by a human | Never needed if pushes are batched |
| **Custom domain** | A `pages.dev` address looks less trustworthy and can't carry authenticated email | Use the free subdomain in the pilot | When opening to other schools |

**Money summary.** Running cost is ₹0 if parent Google sign-in carries registration. The realistic minimum spend to run it properly is a domain (about ₹800 to ₹1,000 a year). The 2-year review triggers for Supabase Pro are: you need backups, you can't tolerate pauses, or the database passes 400 MB.

### 4.3 Email services (Supabase's 2 an hour limit applies only to its built-in mailbox)

Supabase Auth works with any email service that supports SMTP. After you switch it on, Supabase's own default is 30 emails an hour, which you can raise in Authentication, Rate Limits.

| Service | Free allowance | Needs a domain? | Notes for DebateRizz |
|---|---|---|---|
| **Gmail account (SMTP with an app password)** | 500 recipients a day on a personal account | **No** | Mail really comes from Google, so it lands in inboxes well. Needs a dedicated account with 2-Step Verification. Sender shows the Gmail address. Meant for low-volume transactional mail, which is what we have. Google can pause an account that looks like bulk mail. Test in spike S1 |
| **Brevo** | 300 a day, no time limit, no card | Yes, for reliable delivery | Best free daily cap of the paid-style services. Free mail may carry a Brevo footer |
| Mailjet | 6,000 a month, but 200 a day | Yes | Reports of uneven delivery |
| Resend | 3,000 a month, 100 a day | Yes | Very good developer tools. The 100 a day cap is tight for a weekly invite to 150 or more families unless sent in batches |
| SMTP2GO | 1,000 a month, 200 a day | Yes (25 an hour until verified) | Fine as a backup |
| Mailgun | 100 a day | Yes | Too small for invite days |
| Postmark | 100 a month | Yes | Too small |
| SendGrid | 60-day trial only, then paid | Yes | Not free |
| Amazon SES | Free only for 12 months at best, and asks for a card | Yes | Not a permanent free tier |

**What we need.** About 200 one-time sign-up emails across the pilot, then roughly 150 to 300 a week (a weekly invite, plus a parent copy for under-13s), plus occasional password-reset and consent mails. The busiest day is invite day, at up to about 300.

**Recommendation.** For the pilot: parent Google sign-in as the default (no email needed), and **a dedicated Gmail account as the email sender** for everything else, with the weekly invite sent in two batches. When the pilot works and a domain is bought, move the same Supabase setting to **Brevo** with the domain verified (SPF and DKIM), which removes the Gmail daily cap. The app stores only "send this email" requests, so changing the provider later is a settings change, not a rebuild.

### 4.4 Assumptions behind the realtime estimate

About 70 people connected per debate (60 watchers plus 8 active plus judges). Each broadcast counts once per recipient. Chat of 300 messages a debate gives about 21,000 deliveries. Add queue events, poll updates and timer changes (batched, never per second) for about 28,000 per debate. Four to eight debates a month gives about 0.1 to 0.25 million. A heavy-chat case of 2,000 messages a debate gives about 140,000 deliveries, so eight debates is about 1.1 million, still under 2 million. **Rules that keep it safe:** no per-second timer messages, presence tracking off, chat rate limit per user, poll counts batched every 5 seconds, and a hard limit of 2 live debates at once. Spike S4 measures it.

---

## 5. Legal and compliance feasibility (DPDP Act 2023 and Rules 2025)

| Requirement | How the design meets it | Residual risk |
|---|---|---|
| Verifiable parental consent before processing a child's data | Parent registers first, gives purpose-by-purpose consent, child account stays locked until consent is saved | The rules require checking that the person consenting is an identifiable adult. Pilot method (email, declaration, operator spot-check) is **weaker** than the rules describe |
| No tracking, behavioural monitoring or targeted ads for children | No ads, no third-party analytics, aggregate-only Insights, no per-child event trails | Low |
| Data minimisation | Display name, grade, school text, username, optional photo. No child email, phone, birth date or location | Low |
| Children's data rules in force | Apply from **13 May 2027**. Built to them from day one | Medium for any launch after that date |
| Operator of record | A parent of the owner for the pilot | Moves to a registered non-profit or trust before Phase 2 |
| Exemption for schools | Applies to educational institutions, so the portal **can't use it** | A formal partnership with Chirec would change this, but you said school involvement isn't expected |
| Rights: access, correction, erasure | Parent dashboard export and delete, plus operator data-request tool | Needs tested runbook |
| Where data is stored | Supabase project in Mumbai (`ap-south-1`) when created, so data stays in India | Confirm the region option when creating the project |
| Penalties | Up to ₹200 crore under the Act | Don't launch publicly without legal review |

**The hard legal question.** After 13 May 2027, "parent clicked a link in an email" will likely not be enough. DigiLocker-based verification may need the operator to be a registered entity. Options, in order of cost:

1. **Stay a closed, invite-only pilot** with parents known to the council, and review before the date.
2. **Form or join a registered non-profit or trust** to be the operator (some cost and paperwork).
3. **Partner with a school** (for example Chirec's debate programme) so the school is the institution.

None of these blocks building. They decide whether the portal can grow past the pilot. A lawyer should choose between them.

---

## 6. Operational feasibility (people)

| Duty | Who | Effort | Risk |
|---|---|---|---|
| Final admin, legal contact, backups, data requests | Adult Operator (a parent) | 1 to 2 hours a week plus emergencies | Single point of failure. Name a deputy adult and keep credentials in a shared password manager |
| Approve queue items within 48 hours | Council (3 or more seniors) | About 3 to 5 hours a week in total | Burnout around exams. Rota with a backup approver |
| Chair debates, paste Meet link, run timer | Moderators | During each debate | Two trained per debate |
| Judge | Volunteer teachers or mentors | 1 hour a debate | Not guaranteed (you said so). Seniors can judge with a mentor present at first |
| Weekly topic and invite | Council | 30 minutes a week | Low |
| Safety reports | Council plus Operator | As they come | A named adult must see anything serious within 24 hours |

**Adoption risks.** The club may be smaller or less keen than 50 to 150. The school may want to be told before a student platform collecting children's details uses its name. Recommended: ask the debate coordinator for a short written OK, and don't use the school's name or logo without permission.

**Kashvi's own load.** Product owner and council member, not the engineer or operator. Keeping those roles with adults and seniors is part of what makes this feasible.

---

## 7. Schedule

Dates depend on how much Claude Code usage is available, so this is by work, not by date.

| Track | Work | Notes |
|---|---|---|
| Governance (P0) | Name operator, write Code of Conduct, privacy notice, consent text, form council, get school OK, lawyer review | **Likely the real critical path.** Starts now, in parallel with building |
| Build M0 to M3 | Repo, database, accounts, consent, shell and public pages | About 27 tasks |
| Build M4 to M7 | Content, review queue, debates, live page, judging | About 25 tasks |
| Build M8 to M12 | Engagement, parent tools, Insights, hardening, operations | About 19 tasks |
| Pilot | Two dry-run debates, then weekly debates | Success measures in PRD section 1.4 |

Planning assumption: a task sized for one working session, two to four finished per usage window, and one or two windows a day on the family plan. That gives about 3 to 6 weeks of building. Treat it as a guess until the first five tasks show your real rate. The plan's usage is shared with other uses of the account.

---

## 8. Risk register (top items)

| # | Risk | Likelihood | Impact | Mitigation | Owner |
|---|---|---|---|---|---|
| R1 | Access rule mistake exposes a child's data | Medium | Severe | Tests first, human review before any real data, no real data in development | Ravi |
| R2 | Consent emails land in spam or are rejected | Medium (High if a free provider is used without a domain) | High | Gmail SMTP sender, parent Google sign-in, later a domain with Brevo; spike S1 | Operator |
| R3 | Parent identity check not strong enough after 13 May 2027 | High for public launch | High | Closed pilot, then entity or partner (section 5) | Operator and lawyer |
| R4 | Free project pauses, or data lost with no backup | Medium | High | Keep-alive plus weekly encrypted export, restore test | Operator |
| R5 | Meet's 60-minute wall cuts a debate off | Medium | Medium | Shortened presets, call clock, restart guidance | Moderators |
| R6 | Guests in Meet impersonate or disrupt | Medium | High | Admit only the roster, quick access off, moderators trained, report button | Moderators |
| R7 | Council backlog on the review queue | Medium | Medium | 48-hour target, rota, one-click tools, Operator backstop | Council |
| R8 | Cloudflare monthly builds used up | Low to medium | Low | Humans push in batches, deploy from main only | Builder |
| R9 | Realtime message quota exceeded by chat | Low | Medium | Rate limits, no timer ticks, load test S4 | Builder |
| R10 | Claude Code stops mid-task at a usage limit | **Certain** | Low if handled | Checkpointed tasks, git commits, resume script (section 9) | Builder |
| R11 | Claude Code builds something unsafe or wrong in security code | Medium | High | Permission tests, deny rules, human review gates, no secrets in reach | Ravi |
| R12 | Key adult unavailable (illness, travel) | Medium | High | Named deputy, shared password manager, written runbooks | Operator |
| R13 | Low adoption | Medium | Medium | Warm launch with the club, weekly cadence, short debates | Kashvi |
| R14 | Vendor changes free terms | Medium over 2 years | Medium | Plain SQL, static site, export script, 2-year review | Operator |
| R15 | Children upload or write something harmful | Medium | High | Queue, moderated chat, photos approved first, report button | Council |

---

## 9. Feasibility of building it with Claude Code

### 9.1 What Claude Code does well here, and what needs a human

| Work | Fit | Human check |
|---|---|---|
| Screens, forms, tokens, design pages | Strong | Look at it on a phone |
| Database migrations, seed data, queries | Strong | Review the schema once |
| Row-level security rules | **Medium** | Read every policy. Run the permission tests |
| Consent and child-account flow | Medium | Review end to end before any real child is added |
| Realtime timer, queue, chat | Medium | Run the 70-client test (S4) and a live dry run |
| Email and Meet behaviour | Can't verify | Test with real inboxes and phones (S1, S2) |
| Accounts, keys, domains, legal texts | **Can't do** | Humans only. Listed in `HUMAN-TODO.md` |

### 9.2 Why usage limits are survivable

Claude Code's plan limits work in a 5-hour window plus a weekly cap. Its built-in "continue automatically at the reset" only works **in an open interactive session**; it doesn't work in non-interactive runs, stops after three automatic continuations, doesn't start when the reset is more than 24 hours away (a weekly limit), and needs the computer awake. So the build can't rely on that alone.

The pack therefore uses four layers:

1. **Durable state.** Every task is small, ends with passing checks and a git commit, and is ticked in `PROGRESS.md`. A new session can always pick up the next unticked task. Nothing is lost when a session is cut off.
2. **Resume script** (`tools/autobuild.mjs`). Runs Claude Code task by task, reads the "resets at …" time from a limit message, sleeps until then, and carries on. It also works across the weekly reset because it just keeps sleeping and retrying. It needs your computer to stay on and awake.
3. **Interactive auto-continue** as a bonus if you build in an open terminal.
4. **Cloud option.** Once the code is on GitHub, a scheduled cloud task can run the same "do the next task" prompt on a timer, with no need for your computer. This is optional and can be set up later.

### 9.3 Rules that keep an unattended builder safe
- It works only in the `04-App` folder, on a local database, with fake data.
- It can't push to GitHub, deploy, touch the live Supabase project, read `.env` files or run network downloads. Those are human steps.
- Paid services are forbidden. Any task that needs an account or key stops and marks itself `BLOCKED-HUMAN`, then moves on to the next unblocked task.
- Every task ends with `npm run check`, and a task isn't ticked until it passes.

---

## 10. Go and no-go criteria

**Start building now (go):** C1 named in writing, spikes S3 and S4 passed, Supabase and Cloudflare accounts created by the operator.

**Allow the first real family (go):** S1 and S2 passed, permission tests green, a human has read the access rules and consent code, privacy notice and consent text approved, backups restore tested.

**Stop and re-plan (no-go) if:** the operator can't be named; email can't be made reliable; the lawyer says the consent method is insufficient for a closed pilot; or the free plan's terms change so that the pilot no longer fits.

---

## 11. If the scope has to shrink (cut in this order)

1. Weekly streak, badges gallery, leaderboards (keep XP)
2. Resource library and blog
3. Per-topic polls and topic voting
4. Profile photos
5. Audience ratings (keep the judges' scores)
6. PWA install
7. Insights page (keep Supabase's own Reports)

The smallest useful product: parent-first accounts, topics, scheduling and roster, Meet link, timer with POI queue, judge scores and feedback, review queue, report button.

---

## 12. Decisions needed from you (before or during the build)

| # | Decision | Recommended |
|---|---|---|
| D1 | Buy a domain (about ₹800 to ₹1,000 a year)? | Not needed to start: Google sign-in plus a dedicated Gmail sender. Buy one when you move to Brevo or open beyond the pilot |
| D2 | Parent sign-in: Google only, or Google plus email and password? | Google plus email, with email turned on once the domain is ready |
| D3 | Who is the deputy adult operator? | A second adult family member |
| D4 | Closed pilot until the legal route is chosen? | Yes |
| D5 | Ask the school for a short OK? | Yes |
| D6 | Let the resume script run on your laptop, or use the cloud scheduled task later? | Laptop first |
| D7 | Confirm the items marked CONFIRM in PRD section 17 | Go through them once |

---

## Sources

- Supabase pricing and plan limits: https://supabase.com/pricing
- Supabase Auth email limits and custom email service: https://supabase.com/docs/guides/auth/auth-smtp
- Supabase Reports (built-in monitoring): https://supabase.com/docs/guides/observability/reports
- Cloudflare Pages limits: https://developers.cloudflare.com/pages/platform/limits
- Cloudflare Web Analytics on Pages: https://developers.cloudflare.com/pages/how-to/web-analytics
- Brevo free plan limits: https://help.brevo.com/hc/en-us/articles/208580669
- Email free tiers compared (Resend, Brevo, Mailgun): https://cli.nylas.com/guides/email-api-free-tiers-compared
- Google Meet free-account limits: https://koalendar.com/blog/google-meet-pricing-plans
- Claude Code usage-limit wait and auto-continue: https://code.claude.com/docs/en/interactive-mode#wait-for-a-usage-limit-to-reset
- Claude Code permission rules: https://code.claude.com/docs/en/permissions
- Claude Code command-line flags: https://code.claude.com/docs/en/cli-reference
