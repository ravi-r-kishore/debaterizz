# Glossary

**Debating words**
- **WSDC**: World Schools Debating Championships format. Teams of three, with a Proposition (prop) and an Opposition (opp).
- **Motion**: the statement being debated, for example "This House would ban homework".
- **Prop / Opp**: the side for the motion and the side against.
- **Ballot**: a judge's scoring sheet for a debate.
- **Recap**: a short written summary of a debate.
- **Dossier**: a student's page of research notes on a topic. A mentor can mark it as verified.
- **Roster**: who is speaking, in which role, in one debate.
- **Protected time**: the first and last minute of a speech when points of information are not allowed.

**People**
- **Student / child**: a user in Grades 6 to 12. Has a username and no email.
- **Parent**: holds the email, gives consent, and controls the child's account, data export and deletion.
- **Mentor**: an adult from a school or club, verified, who sees only assigned debates.
- **Council**: students (Grade 9 to 12) who review content. They control content, never people.
- **Operator**: the adult who runs the portal. **Deputy**: the second adult. Together they apply the two-person rules.
- **Contributor**: a student who helps build the portal.

**Safety and rules**
- **Always escalate list**: things a council member must pass to the Operator, never handle alone (self-harm, abuse, threats, an adult contacting a child, anything criminal).
- **Hide / mute**: council powers. Hide takes an item out of view; mute stops a person posting for a while. Both are reviewed by the Operator.
- **Takedown**: permanent removal from view, by the Operator or Deputy with a second adult.
- **Lock**: stops an account from logging in. Reversible, with a reason.
- **Two-person rule**: some actions need a second, different adult to confirm.
- **Incident record**: a restricted case file for a serious concern.
- **Break-glass**: using the Supabase dashboard or the service key in an emergency, always written in the break-glass log.
- **Level 1, 2, 3**: how serious a concern is (conduct, safety concern, urgent).
- **POCSO**: India's law on sexual offences against children. It carries a duty to report.
- **DPDP Act 2023**: India's Digital Personal Data Protection Act. Children's data needs a parent's consent.
- **Grievance contact**: the named person on the Privacy page who receives complaints.
- **Data request**: a parent asking to see, correct or delete their child's data, or to withdraw consent.

**Technical words**
- **RLS (row-level security)**: database rules that decide which rows a person can read or change. Default deny.
- **pgTAP**: the test tool for database rules (`npm run db:test`).
- **Service-role key**: a Supabase key that bypasses RLS. Never in the browser, never in the repo.
- **Edge Function**: a small server function on Supabase that holds secrets safely.
- **Seed data**: fake people and debates for development.
- **Guards**: automatic checks in `npm run check` that fail the build on unsafe things.
- **CONFIRM**: a PRD item still waiting for an owner or lawyer decision. In code it is a **setting** with a default.
- **H-1 to H-15 (and later)**: human steps in `HUMAN-TODO.md` that an AI tool cannot do.
- **Keep-alive**: a weekly ping that stops the free Supabase project from pausing.
- **Migration**: one numbered SQL file in `supabase/migrations/` that changes the database. They run in order and are never edited once merged.
- **Policy**: one RLS rule on a table, for example "you can read your own rows".
- **Security definer function**: a database function that runs with its owner's rights, so it can make a change the caller could not make directly. It must check the caller itself. Called from the browser with `rpc(...)`.
- **RPC**: "remote procedure call". In this project, calling a database function from the browser: `getSupabase().rpc('name', {...})`.
- **auth.uid()**: the id of the signed-in person, read from their login token inside the database. It cannot be faked by the browser.
- **aal2**: "authenticator assurance level 2". The person typed a code from an authenticator app in this session. Council and operator tools need it.
- **Anon key / service-role key**: the anon key is public and goes in the browser; RLS limits it. The service-role key skips RLS and lives only in Edge Function secrets.
- **Realtime channel**: a live connection that pushes changes to every browser in a debate (timer, chat, poll, POI queue). Only the database sends on our channels.
- **Review round**: one row in `review_items` each time an item is sent for review. See `docs/guide/REVIEW-STATES.md`.
- **Seat**: the Operator or Deputy position, recorded in `staff_seats`.
