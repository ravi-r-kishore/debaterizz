# Files a person must read before any real child's data is added

Claude Code adds one line per security-critical file: `path: what to check`. An adult engineer ticks each line after reading it (HUMAN-TODO H-14).

- [ ] supabase/migrations/20260101000010_core_tables.sql: RLS on every table with no policies yet (default deny); no email on profiles; consent_scope defaults all off.
- [ ] supabase/migrations/20260101000011_debate_tables.sql: RLS on every table, no policies yet; no private-message table; one poll vote per user per phase; one score per judge per speaker.
- [ ] supabase/migrations/20260101000012_engagement_tables.sql: RLS on every table, no policies yet; metrics_daily has no user column; no follow/friend/message tables.
- [ ] supabase/migrations/20260101000015_audit_trigger.sql: trigger logs only council/operator actors, stores table:id only (no row data); audit_log update/delete/truncate blocked; security definer function has fixed search_path. Not yet run against a real database.
