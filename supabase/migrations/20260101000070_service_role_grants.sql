-- Give the server-side role (service_role) table access.
--
-- Why: this project was created with "automatically grant access to new tables" OFF. The local Docker
-- database grants service_role access by default, so every test passed locally, but on the hosted
-- project service_role had no privileges at all on any public table. The first-admin script
-- (tools/bootstrap-admin.mjs) and the Edge Functions (child-login, create-child, reset-child-password,
-- nightly-job, send-weekly-invite) all connect as service_role and would fail with "permission denied".
--
-- Safety: service_role already bypasses Row Level Security and its key is never sent to a browser
-- (see docs/runbooks/deploy.md, step 4). This grants nothing to anon or authenticated. Their access
-- stays exactly as the earlier migrations set it, and RLS stays on for every table.
--
-- Safe to run twice.

grant usage on schema public to service_role;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Tables and sequences created by later migrations get the same grant automatically.
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
