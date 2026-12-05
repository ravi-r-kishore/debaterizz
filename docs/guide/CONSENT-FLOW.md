# Consent flow: from invite to a child signing in

Everyone who uses DebateRizz as a student is under 18. India's DPDP Act 2023 says a child's personal data needs a parent's verifiable consent. This page follows a family through the code, step by step. The rules come from `docs/PRD.md` section 4 and `docs/OPERATOR-CONSOLE.md` (O-30). The legal wording is still a draft until a human completes HUMAN-TODO H-8.

## The picture

```mermaid
sequenceDiagram
    autonumber
    participant C as Council member
    participant P as Parent (browser)
    participant DB as Supabase database
    participant EF as Edge Functions
    participant O as Operator / Deputy
    participant K as Child (browser)

    C->>DB: issue_invite()  (single-use code, 14 days)
    C-->>P: gives the code (outside the app)
    P->>DB: signs in with Google or email
    P->>DB: register_parent(code, declaration)
    Note over DB: parent profile = pending
    P->>EF: create-child (name, grade, school, username, password)
    EF->>DB: create_child_records()  (child profile = pending, no email)
    P->>DB: save_consent(child, scope)  (account switch on)
    Note over DB: child profile = active
    O->>DB: pending_families() / decide_family(approve)
    Note over DB: parent profile = active
    K->>EF: child-login (username, password)
    EF->>DB: checks failures, signs in, checks child is active
    EF-->>K: session
```

## Step by step

### 1. Invite code
A council member calls `issue_invite()` (migration 16, screen `src/features/invite-code/`). The code is 10 random characters, single use, and lasts 14 days. Wrong guesses are rate-limited per user and across the whole site, and logged in `invite_attempts`, which no browser can read.

### 2. Parent account
The parent signs in with Google or with email and password (email sign-up stays off until the email sender is set up: `VITE_EMAIL_SIGNUP_ENABLED`). Signing in only creates a Supabase **auth** user. The app notices there is no `profiles` row yet (`pendingEmail` in `useViewer`) and sends them to `/signup`.

On `/signup` the parent enters the invite code and their name, and ticks the declaration "I am an adult and the parent or guardian of this child". The browser calls `register_parent(display_name, declaration_version, code)` (migration 17, browser side `src/features/register-parent/registerParent.ts`). It:
- redeems the invite code,
- creates a `profiles` row with role `parent` and status `pending`,
- stores the declaration in `parent_declarations` with a server time.

It returns a status word (`ok`, `invalid`, `locked`, `declaration_required` ...) rather than raising an error, so the wrong-guess log row is kept.

The parent's email stays in `auth.users` only. No table that a browser can read holds it.

### 3. Adding a child
The parent sends the child's display name, grade (6 to 12), school (free text, shown as "unverified"), a username and a password to the `create-child` Edge Function (`supabase/functions/_shared/createChild.ts`). It:
- takes the parent's id from the verified login token, never from the request body;
- checks the parent is registered and has fewer than 6 children;
- creates an auth user with a made-up address `<username>@children.debaterizz.invalid`. The `.invalid` domain can never receive mail, so **no child email exists anywhere**;
- calls `create_child_records` (migration 18), which creates the child's profile as `pending` and the `families` row linking parent and child, in one step. If that fails, the auth user is removed again.

The browser screen for adding a child is not built yet (see `PROGRESS.md`). The function and its tests are.

### 4. Consent
The parent gives consent per purpose. The purposes and their wording are in `src/features/consent/strings.ts`:

| Purpose | Default | What it allows |
|---|---|---|
| `account` | on (required) | The child can have an account and sign in |
| `chat` | off | Typing in debate chat |
| `leaderboard` | off | Display name on leaderboards |
| `photo` | off | Uploading a profile photo (council checks it first) |
| `email_reminders` | off | Reminder emails to the parent |
| `council` | off | The child may be appointed to the student council |

The browser calls `save_consent(child, version, scope)` (migrations 20 and 36, browser side `src/features/consent/consent.ts`). It:
- checks the caller is **this child's parent** (through `families`);
- refuses unless the scope has exactly the known purposes, all true or false, with `account` on;
- adds a row to `consents` (who, when, wording version, scope) so there is a full history, and updates `families.consent_scope`;
- switches a `pending` child to `active`.

The database reads `families.consent_scope` whenever a purpose matters: `has_chat_consent()` for chat, the leaderboard functions for leaderboards, `submit_for_review` for photos, and the council appointment for council service.

### 5. Operator check
The Operator or Deputy sees new families in the pending families queue (`pending_families`, `decide_family`, migration 22). They can approve, ask for more, flag or decline. Approving makes the parent `active`; declining suspends them. Two rules apply:
- they must be signed in with the authenticator app (`aal2`);
- no family can be approved until a Deputy exists (migration 23).

### 6. The child signs in
The child types their username into the one "Username or email" box on `/login` (no `@`, so `loginKind` in `authApi.ts` treats it as a student). The browser calls the `child-login` Edge Function (`src/features/auth/authApi.ts` to `supabase/functions/_shared/childLogin.ts`). It:
- counts failures **per typed username**, real or not, so an attacker cannot tell which usernames exist;
- after 3 failures asks for a captcha (Cloudflare Turnstile); after 6, locks for 15 minutes;
- gives the same "Wrong username or password" for an unknown user and a wrong password;
- after a correct password, **checks the child's profile is `active`**. If not (no consent yet, or consent withdrawn), it ends the new session and says "Ask your parent to finish the consent step".

## After sign-up: what a parent can do

All on `/parent` (`src/features/parent-dashboard/`, migrations 21 and 58). Each action checks the family link and writes an audit row.

| Action | Function | What happens |
|---|---|---|
| Change a consent switch | `save_consent` | New history row. Turning a purpose off takes effect at once (for example, a photo is hidden) |
| Withdraw all consent | `revoke_consent` | The child becomes `pending` and every session is ended |
| Rename the child | `set_child_display_name` | Display name changes |
| Reset the child's password | `reset-child-password` Edge Function | Only the parent can do this. The Operator cannot |
| Export the child's data | `parent_export_child` | Everything held about the child as JSON and Markdown, zipped in the browser. Other people's data is left out |
| Delete the child | `parent_delete_child` (type the word DELETE) | Login, profile and every row about the child are deleted. Approved public writing stays but loses the author link |

Parents who cannot use the dashboard can ask the Operator, who uses the data request tools (migration 64, `/operator/requests`).

## Data we keep, and for how long

- **Child:** display name, grade, age band, school (text), username, optional approved photo. No email, phone, date of birth or location.
- **Parent:** name and email (email in `auth.users` only).
- **Audit log:** ids and action names, never names or text.
- **Retention** (migration 60, all values are settings): chat deleted after 90 days; students and mentors inactive for 12 months are warned, then deleted 30 days later. Parent, council and admin accounts are not deleted by this job.

## Changing anything on this page
This is security-critical (🔒). Write the pgTAP or unit tests first, list the files in `docs/HUMAN-REVIEW.md`, and get the Operator or Deputy to review the pull request. Consent wording is legal text: never change it without the owner, and it must stay marked as a draft until H-8.
