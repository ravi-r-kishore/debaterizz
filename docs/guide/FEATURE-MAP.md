# Feature map

Every folder in `src/features/`, what it does, where it shows up, and which database functions or tables it calls. Use it to find where to make a change. Migration numbers refer to `supabase/migrations/2026010100NNNN_*.sql`.

## Public and account

| Folder | What it does | Routes | Database (main calls) | Migrations |
|---|---|---|---|---|
| `public` | Home page, About, How it works, Help, Contact, legal pages | `/`, `/about`, `/how-it-works`, `/help`, `/contact`, `/terms`, `/privacy`, `/code-of-conduct` | `public_totals`, `contact_messages` | 25 |
| `privacy-notice` | The small storage notice in the shell | (every page) | none | |
| `auth` | Log in (student, parent, mentor or council), sign up, forgot and set password | `/login`, `/signup`, `/forgot-password`, `/set-password` | `child-login` function, `profiles` | 17, 19 |
| `register-parent` | Data side of parent sign-up | used by `/signup` | `register_parent` | 17 |
| `invite-code` | Enter an invite code | `/invite` | `redeem_invite` | 16 |
| `session` | Who is signed in (`useViewer`), idle sign-out, log out everywhere | (app-wide) | `profiles` | |
| `admin-access` | Authenticator enrolment and verify, recovery code, `AdminGuard` | `/enrol-authenticator`, `/verify-authenticator` | `use-recovery-code` function | 22, 23, 71 |
| `shell` | Top bar, menus, footer, toasts, empty and error states, "coming soon" and not-found pages | (every page) | none | |
| `pwa` | Registers the service worker (offline shell) | (app-wide) | none | |
| `design` | Token gallery for developers, dev builds only | `/design` (dev only) | none | |

## Students

| Folder | What it does | Routes | Database (main calls) | Migrations |
|---|---|---|---|---|
| `dashboard` | Student home (next debate, XP, things to do) and the mentor home | `/me` | `debates` | |
| `topics` | Topic list and page, propose a motion, topic votes and polls | `/topics`, `/topics/:id`, `/topics/propose`, `/topics/mine` | `list_topics`, `topic_points`, `cast_topic_poll`, `topic_vote_counts` | 27, 33 |
| `dossier` | Dossier editor (autosave, evidence, paste), library, reader, My dossiers, submit | `/dossiers`, `/dossiers/:id`, `/dossiers/mine`, `/dossiers/:id/edit` | `dossiers`, `dossier_versions`, `review_queue_position`, `set_faculty_verified` | 28 to 31 |
| `resources` | Resource library and "share a resource" | `/resources`, `/resources/share` | `list_resources`, `resources` | 32 |
| `blog` | Public blog list and post, write a post | `/blog`, `/blog/:id`, `/blog/write` | `list_blog_posts`, `get_blog_post` | 34 |
| `feedback` | A student's own judge feedback (dossier comments come from `review/AuthorFeedback.tsx`, shown in My dossiers) | `/me/feedback` | `scores` | 52 |
| `engagement` | Badges, leaderboard, streak and exam-week freeze | `/me/badges`, `/leaderboard` | `badge_gallery`, `leaderboard`, `my_streak` | 55, 56, 72 |
| `photos` | Data side of profile photos (with parent consent). No screen uses it yet | none yet | `set_my_photo`, `get_photo_path` | 41 |
| `reports` | The report button, and the council and operator report inboxes | `/council/reports`, `/operator/reports` | `submit_report`, `reports_inbox` (reporter name for the Operator only) | 39, 59, 76 |

## Debates

| Folder | What it does | Routes | Database (main calls) | Migrations |
|---|---|---|---|---|
| `debates` | Debate list and page, sign-up, roster, Meet link, scheduling form | `/debates`, `/debates/:id`, `/council/schedule` | `list_debates`, `apply_to_debate`, `assign_role`, `schedule_debate`, `get_meet_link` | 42 to 45 |
| `roster-admin` | Council roster manager | inside the debate page | `signups` | 43 |
| `debate-room` | The live room layout: timer card, speaker strip, queue, side panel, help | inside `/debates/:id` | uses `timer`, `chat`, `poll` | 47 to 51 |
| `timer` | Shared speech timer, call clock, POI queue (Realtime) | inside the room | `timer_control`, `get_timer`, `call_clock`, `poi_request` | 47 to 49 |
| `chat` | Side panel chat and source links (Realtime) | inside the room | `chat_send`, `chat_list`, `chat_mute`, `link_add` | 50 |
| `poll` | Audience before/after poll (Realtime) | inside the room | `debate_poll_cast`, `debate_poll_summary` | 51 |
| `scoring` | Judge ballot and audience ratings | inside the debate page | `judge_submit_score`, `judge_pick_winner`, `rate_speaker` | 52, 53 |
| `results` | Results and recap | inside the debate page | `results` | 54 |

## Parents and mentors

| Folder | What it does | Routes | Database (main calls) | Migrations |
|---|---|---|---|---|
| `parent-dashboard` | Children, consent switches, XP history, export (zip), delete, weekly invite card | `/parent` | `parent_children`, `parent_export_child`, `parent_delete_child`, `weekly_invite_on` | 58, 75 |
| `consent` | Data side of consent | used by `/parent` | `save_consent`, `revoke_consent` | 20, 36 |
| `parent-actions` | Rename a child, reset a child's password | used by `/parent` | `set_child_display_name`, `reset-child-password` function | 21 |
| `mentor-apply` | Adult mentor application | `/mentor/apply` | `apply_mentor` | 24 |

## Council

| Folder | What it does | Routes | Database (main calls) | Migrations |
|---|---|---|---|---|
| `council` | Council Today, decisions, first-login steps, handbook, practice queue, `CouncilGate` | `/council`, `/council/decisions`, `/council/start`, `/council/handbook`, `/council/practice` | `council_access`, `council_today`, `list_practice_items` | 36, 37 |
| `review` | The review queue and review card, extras (comments, fix typos, escalate) | `/queue` | `review_queue`, `review_preview`, `review_claim`, `review_decide`, `review_undo` | 26, 35, 38 |
| `council-settings` | Slow mode, XP amounts, word filter, blocked domains | `/council/settings` | `council_settings`, `council_set_setting`, `council_filter_add` | 40 |
| `insights` | Aggregate numbers only | `/insights` | `insights_read` | 68 |

## Operator and Deputy

| Folder | What it does | Routes | Database (main calls) | Migrations |
|---|---|---|---|---|
| `operator` | Operator Today, keys checklist, break-glass access log | `/operator`, `/operator/keys`, `/operator/access-log` | `operator_today`, `key_rotation_list`, `admin_access_list` | 61, 62 |
| `mentor-queue` | Approve mentors | `/operator/mentors` | `pending_mentors`, `decide_mentor` | 24 |
| `operator-accounts` | Look up, lock and remove accounts (two-adult rule) | `/operator/accounts` | `account_search`, `account_page`, `staff_pending` | 63 |
| `operator-requests` | Parents' data requests | `/operator/requests` | `request_list`, `request_access_export` | 64 |
| `operator-concerns` | Serious concerns, contact sheet, maintenance mode (`MaintenanceGate`) | `/operator/concerns` | `escalations_list`, `incident_get`, `contact_sheet` | 65 |
| `operator-hidden` | Items the council hid, takedowns | `/operator/hidden` | `hidden_review`, `takedown_confirm`, `takedown_cancel` | 66 |
| `operator-settings` | All settings within allowed ranges | `/operator/settings` | `operator_set_setting`, `operator_filter_remove` | 67, 69 |
| `operator-legal` | Draft and publish legal text (two adults) | `/operator/legal` | `legal_get` | 67 |
| `operator-seats` | Operator and Deputy seats, hand-over | `/operator/seats` | `admin_seats_list`, `add_admin_seat` | 23, 73 |

## Shared outside `src/features/`

| Path | What it does |
|---|---|
| `src/lib/wsdc/` | WSDC speech order and timer rules as pure functions, used by the room and mirrored in SQL (migration 47) |
| `src/components/ui/` | The design kit (Button, Card, Field, Dialog, Tabs, chips, badges) |
| `src/components/art/` | Generated illustrations and where each one is used |
| `src/features/forms.test.tsx` | Checks shared form rules across features (44 px fields, a label on every field, kit buttons) and the mobile header |

Routes that still show "coming soon": `/council/codes` and `/operator/council`. Any unknown path shows the not-found page.
