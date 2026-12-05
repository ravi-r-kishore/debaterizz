# Roles and permissions: how the code enforces them

**What** each role may do is decided in `docs/PRD.md` section 2.3 (the permissions matrix), `docs/COUNCIL-CONSOLE.md` and `docs/OPERATOR-CONSOLE.md`. This page explains **how the code makes those rules true**, so you know where to look and what you must never weaken.

## The one rule to remember

> The browser is not trusted. Every rule is checked again in the database.

Anyone can open the browser's developer tools and call Supabase with their own session. So a React check (hiding a button, a route guard) is there to be **friendly**: it stops people seeing a page that would only fail. The database (row-level security and `security definer` functions) is what keeps people **safe**.

## The roles

Stored in `profiles.role` (enum `user_role`, migration 10):

| Role | Who | Notes in code |
|---|---|---|
| `student` | A child, Grades 6 to 12 | No email. Signs in with a username through `child-login`. `profiles.band` is `junior` (6 to 8) or `senior` (9 to 12) |
| `parent` | Holds the email, gives consent | Linked to each child by a row in `families` |
| `mentor` | A vetted adult volunteer | Sees only debates they are rostered on (`is_rostered`) |
| `council` | A student editor | Content powers only. Needs the parent's `council` consent purpose and an authenticator app |
| `operator` | The Operator **and** the Deputy | Both have role `operator`. The `staff_seats` table says which seat each holds |

There is also a **visitor** in the browser (`ShellRole` in `src/features/shell/nav.ts`): someone not signed in. Visitors have no database role beyond `anon`, which can call only a few public functions (home page totals, the public blog, the contact form, legal text).

Per-debate roles (speaker, moderator, judge, watcher) are separate. They live in `debate_roles`, not in `profiles`.

## Account status

`profiles.status` (enum `profile_status`):

- `pending`: the account exists but is not switched on. A new child stays `pending` until the parent saves consent. A new parent stays `pending` until the Operator approves the family.
- `active`: normal use.
- `suspended`: stopped.

**A role only counts when the account is active.** `my_role()` returns nothing for a pending or suspended account, so every `is_*()` helper returns `false` for them. (Migration 23 fixed a real bug here: the helpers used to return `NULL`, and `if not NULL` does not stop a plpgsql function.)

## Layer 1: the database

### Helper functions (migrations 13, 22, 23, 36)

Policies and functions call these instead of repeating the logic. All are `security definer` with `search_path = ''`, so they can read `profiles` without looping through RLS and cannot be tricked by a look-alike table.

| Helper | True when |
|---|---|
| `my_role()` | Returns the caller's role, only if their account is active |
| `me_active()` | The caller's account is active |
| `is_student()`, `is_parent()`, `is_mentor()`, `is_operator()` | The caller has that role |
| `is_council()` | Role is `council` **or** `operator` (the Operator can do everything the council can) |
| `is_adult()` | Parent, mentor or operator |
| `is_parent_of(child)` | The caller is a parent linked to that child in `families` |
| `is_rostered(debate)` | The caller has any role in that debate |
| `shares_debate(other)` | The caller and the other person are on a roster together |
| `has_chat_consent()` | A student whose parent turned the `chat` purpose on |
| `is_admin_mfa()` | `is_council()` and signed in with the authenticator app (JWT `aal` is `aal2`) |
| `is_operator_mfa()` | `is_operator()` and `aal2` |
| `is_seat_mfa()` | `is_operator_mfa()` and holds an Operator or Deputy seat in `staff_seats` |
| `council_can_view()` | `is_admin_mfa()` and active. Opens the council area read-only |
| `council_can_act()` | `council_can_view()` and the four first-login steps are done (the Operator is exempt) |

**aal2** means "authenticator assurance level 2": the person typed a code from an authenticator app in this session, not just a password. Supabase puts it in the session token. All council and operator tools need it.

### Row-level security (RLS)

Every table has `enable row level security`. With RLS on and no policy, **nobody can read or write the table**. Then each migration adds exactly the access that is needed:

1. **Table and column grants** decide which columns a signed-in user can touch at all. Some sensitive columns, such as `debates.meet_link` and `profiles.photo_url`, are not granted, so the only way to read them is a function.
2. **Policies** decide which rows. For example, `review_items_read` lets you read a queue row if you are its author or on the council.

### Server functions (RPC)

Anything that changes state in an important way is a single function, called from the browser with `getSupabase().rpc('name', {...})`. The function:

1. checks who is calling (`auth.uid()` and the helpers above),
2. checks the input,
3. makes the change,
4. writes an `audit_log` row (ids only, never names or text).

Examples: `submit_for_review`, `review_decide`, `save_consent`, `decide_family`, `report_hide`, `account_lock`. See [`DATABASE.md`](DATABASE.md) for the pattern.

### The two-adult rule

Some Operator actions (delete or remove an account, a permanent takedown, publishing new legal text) are split in two: `staff_request` records the request, and a **different** seat holder must call `staff_confirm`. Nothing happens until then (migrations 63, 64, 66, 67).

### Rules that are easy to break by accident

- **Nobody decides their own item.** `review_decide` refuses if the reviewer is the author, council and operator included.
- **The council never acts on people.** It can hide content and mute chat for at most 24 hours. It cannot suspend, remove, delete, reset passwords or see parent contact details. No function gives it those powers.
- **Parent contact details stay in `auth.users`**, which no client role can read.
- **No private messages.** There is no table for them, and a test checks that none is added.

## Layer 2: the browser

These only decide what to **show**. The database still checks every request.

| Where | What it does |
|---|---|
| `src/features/session/viewer.ts` (`useViewer`) | Works out who is signed in. Reads the role from the `profiles` row, never from `user_metadata` (a user can edit that) |
| `src/app/RequireSignIn.tsx` | Layout route around every signed-in page. Visitors see "Log in to see this" and the page never loads |
| `src/app/RequireRole.tsx` | Layout route around role-only pages (`/parent`, council pages, `/operator/*`). Other roles see a short message |
| `src/features/admin-access/pages.tsx` (`AdminGuard`) | Around the council and operator areas. Sends an admin who is not yet `aal2` to enrol or verify the authenticator, then back |
| `src/features/council/pages.tsx` (`CouncilGate`) | Asks the database for `council_can_view` and `council_can_act`, and shows the area read-only until onboarding is done |
| `src/features/shell/nav.ts` | Which links each role sees in the menu |

The route tree in `src/app/App.tsx` shows how these wrap each other.

## Adding something that needs a permission

1. Decide the rule in words first. Check it against PRD 2.3 and the console documents.
2. Write the pgTAP test first (`supabase/tests/`): one check that the right person **can**, and one for each person who **cannot** (anon, student, parent, mentor, council, operator, a pending account).
3. Write the migration: a policy, or a `security definer` function that calls the helpers.
4. Add the file to `docs/HUMAN-REVIEW.md`.
5. Only then add the screen, with a guard for friendliness.
