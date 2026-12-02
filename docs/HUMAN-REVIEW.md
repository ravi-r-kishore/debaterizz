# Files a person must read before any real child's data is added

Claude Code adds one line per security-critical file: `path: what to check`. An adult engineer ticks each line after reading it (HUMAN-TODO H-14).

- [ ] supabase/migrations/20260101000010_core_tables.sql: RLS on every table with no policies yet (default deny); no email on profiles; consent_scope defaults all off.
