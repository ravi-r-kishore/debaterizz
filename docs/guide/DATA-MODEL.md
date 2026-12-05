# Data model

A map of every table, grouped by what it is for. The number in brackets is the migration that creates it: `(26)` means `supabase/migrations/20260101000026_*.sql`. Later migrations may add columns, so read the table's whole history with:

```
grep -n "public.review_items" supabase/migrations/*.sql
```

Every table has row-level security on. A table with no policy cannot be read or written by the browser at all; such tables are marked **server only** below and are reached only through database functions or Edge Functions.

## Core picture

```mermaid
erDiagram
    profiles ||--o{ families : "parent"
    profiles ||--o{ families : "child"
    families ||--o{ consents : "history"
    profiles ||--o{ motions : "submitted_by"
    motions ||--o{ dossiers : "about"
    motions ||--o{ topic_points : "for and against"
    motions ||--o{ debates : "debated in"
    debates ||--o{ debate_roles : "roster"
    debates ||--o| results : "result"
    debates ||--o{ scores : "judges"
    debates ||--o{ chat_messages : "chat"
    profiles ||--o{ review_items : "author"
    profiles ||--o{ xp_events : "earns"
```

`profiles.id` is the same id as the Supabase login (`auth.users.id`). Deleting a login deletes the profile.

## Enums (types with a fixed list of values)

| Enum | Values | Used by |
|---|---|---|
| `user_role` | student, parent, mentor, council, operator | `profiles.role` |
| `profile_status` | pending, active, suspended | `profiles.status` |
| `age_band` | junior (Grades 6 to 8), senior (9 to 12) | `profiles.band`, metrics |
| `content_status` | draft, submitted, in_review, approved, rejected, hidden | motions, dossiers, resources, blog posts |
| `debate_status` | scheduled, open, live, finished, cancelled | `debates.status` |
| `debate_side` | prop, opp | rosters, polls, scores, topic points |
| `signup_status` | requested, confirmed, waitlist, withdrawn | `signups.status` |
| `poll_phase` | before, after | audience and topic polls |
| `timer_state` | idle, running, paused, finished | `debates.timer_state` |
| `poi_status` | waiting, offered, accepted, declined, withdrawn | `poi_queue.status` |
| `report_status` | open, in_review, actioned, dismissed | `reports.status` |

## People and families

| Table | What it holds |
|---|---|
| `profiles` (10) | One row per person: role, status, display name, grade, school text, band, photo. **No email, phone or birth date** |
| `families` (10) | Links a parent to a child, with the current `consent_scope` (JSON of on/off switches) |
| `consents` (10) | Every consent save: who, when, wording version, scope. History, never edited |
| `parent_declarations` (17) | The "I am the parent or guardian" declaration, with a server time |
| `invites` (10), `invite_attempts` (16) | Invite codes, and wrong guesses (server only) |
| `child_login_failures` (19) | Failed student logins by typed username, for lockout (server only) |
| `family_reviews` (22) | The Operator's decisions on new families |
| `mentor_applications` (24) | Adult mentor applications and their recommendation and decision |
| `council_onboarding` (36), `council_terms` (61), `council_recommendations` (40) | Council first-login steps, term dates, and students recommended for the council |

## Content and the review queue

| Table | What it holds |
|---|---|
| `motions` (10, 27) | Debate motions. Approved motions are the "topics". Adds context and "why it is good" (27) |
| `topic_points` (27) | Points for and against a topic, written by the council |
| `topic_votes` (12, 33), `topic_polls` (33) | Votes for the next debate topic, and the before/after Agree-Disagree poll per topic |
| `dossiers` (10, 28, 29, 31) | Research write-ups on a motion, in Markdown. `replaces_id` points at the version it will replace |
| `dossier_versions` (29) | Saved history of each dossier. Written only by a trigger |
| `resources` (10, 32) | Links to learning resources (no file uploads) |
| `blog_posts` (10, 34) | Posts for the public blog |
| `blocked_domains` (30) | Web sites no one may link to. Council adds, only the Operator removes |
| `word_filter` (40) | Words blocked in chat. Council adds, only the Operator removes |
| `review_items` (26, 35, 38) | One row per review round: type, item id, author, state, reason, reviewer, claim, escalation |
| `review_comments` (38) | Council comments on dossier sections |
| `practice_items` (36) | Made-up items for council training. Never mixed with the real queue |

See [`REVIEW-STATES.md`](REVIEW-STATES.md) for how these move.

## Debates

| Table | What it holds |
|---|---|
| `debates` (11) | One debate: motion, start time, Meet link (read only through `get_meet_link`), status, shared timer state, chat lock |
| `signups` (11) | Students asking to speak or watch, mentors asking to judge |
| `debate_roles` (11) | The roster: who is speaker, moderator, judge or watcher, side and position |
| `poi_queue` (11, 49) | Points of information and the open-floor queue |
| `chat_messages` (11), `links` (11), `chat_mutes` (39) | Side panel chat, shared source links, and mutes (24 hours at most) |
| `polls` (11), `debate_poll_batch` (51) | Audience vote before and after, and when live counts were last broadcast |
| `scores` (11, 52), `judge_picks` (52) | Judge scores per speaker (style, content, strategy) and each judge's winner |
| `ratings` (11, 53) | Audience ratings of speakers (1 to 5, no free text) |
| `results` (11, 54) | Winner and recap. `published_at` is the moment results and scores are revealed |

## Engagement

| Table | What it holds |
|---|---|
| `xp_events` (12) | Every XP award: who, what kind, how many points, when |
| `badges` (12), `user_badges` (12) | The badge list, and who earned which |
| `streak_freezes` (56), `streak_snapshots` (57) | "Exam week" freezes and nightly streak snapshots |

## Safety and moderation

| Table | What it holds |
|---|---|
| `reports` (12, 39, 59) | Reports on items, with category and status |
| `report_actions` (39), `report_notes` (39) | What the council did (hide, mute, dismiss, escalate) and private case notes |
| `takedowns` (66), `takedown_copies` (66) | Permanent removals (two adults) and a time-limited restricted copy |
| `outside_complaints` (66) | Complaints from people without an account |
| `incidents` (65), `incident_events` (65) | Restricted case files for serious concerns. Operator and Deputy only |
| `contact_entries` (65) | The emergency contact sheet (Childline, school, police) |

## Operator and Deputy

| Table | What it holds |
|---|---|
| `staff_seats` (23) | Who holds the Operator and Deputy seats |
| `staff_recovery_codes` (23), `staff_recovery_failures` (71) | Hashed recovery codes for lost authenticators, and failed tries |
| `staff_actions` (63) | Two-adult requests waiting for the second person to confirm |
| `staff_notices` (37) | In-app notices to staff (overdue reviews, escalations). No text about people |
| `staff_mail_queue` (63) | Emails waiting to be sent to staff, by template only |
| `account_locks` (63), `account_events` (63), `account_removals` (63) | Locked logins, account history, and removals waiting to be deleted |
| `operator_requests` (40) | Things the council asks the Operator to do |
| `data_requests` (64), `erasure_tombstones` (64) | Parents' access, correction and erasure requests, and a minimal proof that an erasure happened |
| `lookup_reasons` (61), `log_reviews` (61) | Why someone opened a family record, and the Deputy's monthly log check |
| `breakglass_log` (62), `key_rotations` (62), `system_heartbeats` (62) | Emergency dashboard use, key rotation checklist, and when backup and keep-alive last ran |
| `maintenance_log` (65) | When maintenance mode was turned on and off |

## Settings, legal text and housekeeping

| Table | What it holds |
|---|---|
| `settings` (10) | Every adjustable value (each PRD "CONFIRM" item), as JSON |
| `setting_catalog` (67), `council_setting_bounds` (40), `settings_history` (67) | Allowed ranges for each setting, and every change |
| `legal_documents` (67) | Privacy notice, Code of Conduct, consent text and council handbook, versioned |
| `audit_log` (12, 15) | Who did what to which "table:id". Append-only, no names or text |
| `metrics_daily` (12, 68) | Daily totals for Insights. No per-person column, small counts hidden |
| `contact_messages` (12) | Messages from the public contact form |
| `email_sends` (46), `email_unsubscribes` (46) | Which weekly emails went out, and who opted out |
| `retention_warnings` (60) | Inactive accounts warned before deletion |
| `storage_cleanup` (58) | Photo files to delete after an account is deleted |

## Things that are deliberately missing
- **No private-message, follow or friend tables.** Tests fail if one is added.
- **No child email.** Parent email lives only in `auth.users`.
- **No IP addresses, device ids or tracking events.**
