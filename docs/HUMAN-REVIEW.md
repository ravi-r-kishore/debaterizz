# Files a person must read before any real child's data is added

Claude Code adds one line per security-critical file: `path: what to check`. An adult engineer ticks each line after reading it (HUMAN-TODO H-14).

- [ ] supabase/migrations/20260101000010_core_tables.sql: RLS on every table with no policies yet (default deny); no email on profiles; consent_scope defaults all off.
- [ ] supabase/migrations/20260101000011_debate_tables.sql: RLS on every table, no policies yet; no private-message table; one poll vote per user per phase; one score per judge per speaker.
- [ ] supabase/migrations/20260101000012_engagement_tables.sql: RLS on every table, no policies yet; metrics_daily has no user column; no follow/friend/message tables.
- [ ] supabase/migrations/20260101000013_rls.sql: every policy and column grant against PRD 2.3; helpers are security definer with empty search_path; no one approves own item; meet_link only via get_meet_link; scores hidden until published; chat needs parent consent; council cannot read families/consents; profiles visible only to self, own parent, council/operator and people sharing a debate roster.
- [ ] supabase/tests/rls.test.sql: assertions match intended access for each role (151 TAP checks in the db:test run).
- [ ] supabase/migrations/20260101000016_invites.sql: issue_invite is council-only; 10-char codes from a 32-letter set via gen_random_bytes; redeem_invite is single-use with expiry; 5 wrong guesses per user or 100 site-wide per 15 minutes lock it; invite_attempts has no client access. redeem needs a profile row (used_by FK), so T-020 must create it first.
- [ ] supabase/tests/invites.test.sql: reuse, expiry, brute-force lockout, role limits.
- [ ] supabase/migrations/20260101000017_parent_registration.sql: register_parent is security definer with empty search_path; refuses anon and existing non-parent roles; declaration stored only after a valid invite; parent_declarations is read-own only with no client writes. A failed code leaves a pending parent profile with no declaration.
- [ ] supabase/tests/parent_registration.test.sql: wrong/used code, repeat, role limits, declaration privacy.
- [ ] supabase/migrations/20260101000018_create_child_records.sql: executable by service_role only; refuses a parent without a stored declaration; child profile is pending; no email column anywhere.
- [ ] supabase/functions/_shared/createChild.ts: caller id only from the verified token (body ids ignored); input limits; child cap; auth user removed if profile insert fails; internal address uses a .invalid domain.
- [ ] supabase/functions/create-child/index.ts: service-role key read only from function env; JWT verified with auth.getUser; CORS origin from ALLOWED_ORIGIN; not yet run.
- [ ] supabase/tests/create_child.test.sql: clients cannot call the function; service role can.
- [ ] supabase/migrations/20260101000019_child_login_failures.sql: failure log has no client access; functions service_role only; stores username text and time only (no IP); counts the last 15 minutes.
- [ ] supabase/functions/_shared/childLogin.ts: 3 failures need the captcha, 6 lock for 15 minutes; failures counted per typed username so unknown and real users look identical; same error text for both.
- [ ] supabase/functions/child-login/index.ts: captcha fails closed without a secret; secrets only from function env; not yet run.
- [ ] supabase/tests/child_login.test.sql: log is service-role only; counts per username; old failures expire.
- [ ] supabase/migrations/20260101000015_audit_trigger.sql: trigger logs only council/operator actors, stores table:id only (no row data); audit_log update/delete/truncate blocked; security definer function has fixed search_path. Not yet run against a real database.
- [ ] supabase/migrations/20260101000020_consent.sql: save_consent and revoke_consent work only for the child's own parent (checked on the family link); scope must be exactly the five boolean purposes; account switch off is refused; save keeps history and activates a pending child; revoke deactivates and ends all sessions. Known gap: an older grant lets a parent update families.consent_scope directly (rls.test.sql relies on it), which skips the consents history. Consider removing that grant.
- [ ] supabase/tests/consent.test.sql: wrong parent, child and anon refused; activation, history, revoke, re-consent. Written but not run (Docker unavailable).
- [ ] supabase/functions/_shared/childLogin.ts and child-login/index.ts: after a correct password the profile must be active, otherwise the new session is ended and no session is returned.
- [ ] supabase/migrations/20260101000021_parent_actions.sql: every parent action checks the family link (parent_owns_child) and writes an audit row with ids only; service-only helpers (parent_owns_child, record_parent_action, end_child_sessions) are closed to client roles; record_parent_action allows only the reset action; save_consent and revoke_consent are redefined here with the same rules plus audit.
- [ ] supabase/tests/parent_actions.test.sql: other parent, child and anon refused; audit rows present; helpers closed to clients. Written but not run (Docker unavailable).
- [ ] supabase/functions/_shared/resetChildPassword.ts and reset-child-password/index.ts: caller id only from the verified token; ownership checked before any change; password never returned or logged; child sessions ended; not yet served.
- [ ] supabase/migrations/20260101000022_family_queue.sql: pending_families and decide_family need operator role AND aal2; family_reviews has no client privileges; decline, ask more and flag need a note; approve activates the parent, decline suspends; every decision audited. The Deputy rule is NOT here yet (T-026a must add it before real approvals).
- [ ] supabase/tests/family_queue.test.sql: anon, parent, student, mentor, council and operator-without-authenticator refused. Written but not run (Docker unavailable).
- [ ] src/features/admin-access/adminAccess.ts: browser guard only; the database is the real check.
