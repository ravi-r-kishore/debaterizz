# Operator and Deputy console: feature list and procedures

Part of PRD v2.5 (section 2.5). Written 2 Dec 2026. Companion to `COUNCIL-CONSOLE.md`. **P1** = pilot, **P2** = later. Items marked **CONFIRM** are my defaults, not your answers. Anything about law (DPDP Act and Rules, POCSO) is a design assumption: the lawyer decides (HUMAN-TODO H-19). I am not a lawyer.

"Operator" below means the Operator **or the Deputy**. Both have the same powers and both are logged.

## 0. Principles
1. **Two adults, always.** The portal never depends on one person. A Deputy is named before any real family joins.
2. **Reason for every look.** Looking at a family record, or taking any action on an account, asks for a reason, and the reason is logged.
3. **Two-person rule for things that can't be undone.** Permanent deletion, permanent takedown, publishing new legal text and changing a parent's email each need a second adult (section 12).
4. **Lock before delete.** The default action is the least destructive: hide, then lock, then remove, then delete.
5. **Parents decide for their child.** The Operator never changes a child's password, consent or display name. Only the parent can. The Operator locks, removes or deletes, and tells the parent.
6. **Least data.** The console shows only what the task needs. No activity trail of what a child read or clicked exists, so none can be shown.

## 1. Day one: creating the first admin

| ID | Feature | Detail | P |
|---|---|---|---|
| O-01 | Bootstrap script | `tools/bootstrap-admin.mjs`, run once by an adult on their own computer with the live service key. It creates the Operator account, then the Deputy. It **refuses to run** if an Operator already exists. It prompts for emails, then each person sets a password and enrols an authenticator app on first login. | P1 |
| O-02 | Separate admin accounts | Operator and Deputy use an admin email that is **not** their parent account (for example `name+admin@`). A parent account never carries admin power. | P1 |
| O-03 | Deputy nag | The console shows a red banner until a Deputy exists. No new family can be approved while there is no Deputy. | P1 |
| O-04 | Recovery codes | 10 one-time codes at enrolment, printed and kept in a sealed envelope by the **other** adult (H-18). | P1 |
| O-05 | Handing over | Replace an Operator or Deputy: the remaining adult adds the new one, then removes the old one. At least two adults must remain at every step. | P1 |

## 2. Keys and the dashboard (break-glass)

Rules for the tools behind the app (Supabase, GitHub, Cloudflare, Google, email sender).
- Accounts belong to the **project**, not to a person's personal login. Credentials live in a shared password manager vault that only the Operator and Deputy open.
- Two-step login on every one of these services.
- The Supabase dashboard and the service key are for **migrations, restores and emergencies only**. Every use is written in `docs/runbooks/BREAKGLASS-LOG.md` (date, who, why, what was touched) and in the console's "Admin access log" (a form with date, reason, what changed).
- No student, council member or contributor ever has these credentials.
- Keys are rotated if anyone with access leaves, and yearly (checklist in section 9).

| ID | Feature | Detail | P |
|---|---|---|---|
| O-10 | Admin access log | A form to record each dashboard or key use, shown beside the audit log. A monthly reminder to the Operator: "Anything to record?" | P1 |
| O-11 | Key rotation checklist | A page listing each service, how to rotate, and the last rotated date. | P1 |

## 3. Operator Today screen

| ID | Feature | Detail | P |
|---|---|---|---|
| O-20 | Cards | Pending families (oldest age), escalations (urgent first), hidden by council (oldest age), open data requests (days to due date), mentor applications, reports over 48 h, council cover status. Each card has one button. | P1 |
| O-21 | Health strip | Free-plan use: database size, monthly active users, realtime messages this month, emails today, builds this month, last backup age, last keep-alive. Amber at 70%, red at 90%. | P1 |
| O-22 | Away mode | "Away until". The Deputy is told, and urgent items go to the Deputy first. | P1 |
| O-23 | Weekly summary email | Counts of everything on the Today screen plus council activity (reviewed, hides, mutes, escalations, median review time). Sent Monday morning IST. | P1 |

## 4. Families and accounts

| ID | Feature | Detail | P |
|---|---|---|---|
| O-30 | Pending families | Each new family: declaration time, parent email, child display name and grade, school text. Actions: **Approve**, **Ask for more** (sends a template email to the parent), **Flag**, **Decline** (reason). This is the Phase 1 spot-check in PRD 4.2. | P1 |
| O-31 | Lookup | Search by display name, family number or parent email. A reason is required for every lookup, and it is logged. Results show only what the task needs. | P1 |
| O-32 | Account page | Status, grade band, roles, consent records (version and time), photo status, last log-in date, open reports, past actions. No chat history and no activity trail. | P1 |
| O-33 | **Lock** | Stops a child or mentor from logging in. Reason required. Optional end date. The parent (or mentor) is emailed the same day with a template that says what was done and how to reply. Reversible. | P1 |
| O-34 | Unlock | Reason required. Logged. The parent is told. | P1 |
| O-35 | Remove from a debate | Take someone off a roster or the live page, with a reason. Council can't do this. | P1 |
| O-36 | Remove account | Ends the account, hides its content, keeps data for 30 days (**CONFIRM**) so the parent can appeal, then deletes it. The parent is told. A second adult confirms. | P1 |
| O-37 | Delete now | Immediate permanent deletion, only when the **parent** asked (section 5) or the lawyer requires it. A second adult confirms. | P1 |
| O-38 | Appeals | A parent replies to the template email or uses the Contact form. The Operator records the outcome in the account page. | P1 |
| O-39 | Parent can't log in | Cases: forgot password (normal email reset); lost access to the registered email. The second needs **two** checks (the Operator knows the person, or the school debate coordinator confirms them, plus a code sent to the old email if possible), a second adult's approval, and a notice to the **old** email. Logged. | P1 |
| O-40 | Mentors | Review an application: institutional email verified, a school website or letter check, Code of Conduct accepted. Approve, decline or remove. A mentor sees only assigned debates. | P1 |
| O-41 | Council | Appoint a student (the parent's council consent must be saved, authenticator enrolled, term dates set), remove at any time, see terms ending soon. | P1 |

## 5. Parent rights and data requests

Parents do most of this themselves from their dashboard (T-090): view, export and delete a child's data, change consent. The Operator handles requests the dashboard can't, and keeps the record.

| ID | Feature | Detail | P |
|---|---|---|---|
| O-50 | Request log | One row per request: number, type (access, correction, erasure, withdraw consent, complaint), received, how identity was checked, due date, status, handled by. | P1 |
| O-51 | Intake | The Contact page (with a "Privacy request" choice), a published email address, and the dashboard. All land in the log. | P1 |
| O-52 | Identity check | A request is accepted only from the registered parent email, or after the O-39 checks. The Operator never sends data to an address that isn't on the account. | P1 |
| O-53 | Access | The dashboard export (zip of JSON and Markdown). For a parent who can't use the dashboard, the Operator sends the same file to the registered email. | P1 |
| O-54 | Correction | Display name and grade are changed by the parent. For anything else the Operator edits with a reason, and the parent is told. | P1 |
| O-55 | Withdraw consent | The parent switches off the purposes. If "account" consent is withdrawn, the account locks at once and deletion follows in 30 days unless the parent restores it. | P1 |
| O-56 | Erasure | The system removes the profile, family link, logins and chat; anonymises authored dossiers and recaps under "Former member" (or deletes them if the parent asks); keeps only a **minimal record** (hashed id, consent versions, dates, request number) as proof of consent and deletion (**CONFIRM** with the lawyer). Data in backups ages out within the backup cycle (30 days) and the parent is told so. | P1 |
| O-57 | Targets | Acknowledge within 2 days. Complete within 30 days (**CONFIRM** with the lawyer against the Rules). | P1 |
| O-58 | Complaints | A named Grievance contact on the Privacy page. Complaints are logged like other requests. | P1 |

## 6. Reports, hidden items and takedowns

| ID | Feature | Detail | P |
|---|---|---|---|
| O-60 | Hidden by council | A list of everything the council hid or muted. For each: **Confirm** (leave hidden, or take down), **Restore**, or **Escalate**. Reminder at 7 days. | P1 |
| O-61 | Takedown | Permanently removes an item from view. The text is kept in a restricted log for 90 days (**CONFIRM**) in case of a dispute, then deleted. A second adult confirms. | P1 |
| O-62 | Outside complaints | The Contact page has "Report a problem with content" for anyone, including people without accounts. It lands in the escalations list. | P1 |
| O-63 | Reports over 48 h | Anything the council hasn't closed is shown for the Operator to pick up. | P1 |
| O-64 | Pattern flag | A user hidden or muted 3 times in 30 days is shown for review. | P2 |

## 7. Serious concerns (incident procedure)

Anything on the council's "always escalate" list lands in **Escalations** with its level. Levels are set by the Operator on opening.

| Level | Examples | Target response |
|---|---|---|
| 1 Conduct | Rudeness, rule breaking, spam | 48 hours. Warn, hide, lock. |
| 2 Safety concern | Bullying, personal data posted, an uncomfortable contact, a worrying message | Same day. |
| 3 Urgent | Self-harm, abuse, threats, an adult trying to contact a child, anything criminal | Immediately. Notify the Deputy too. |

**Steps for level 2 and 3**
1. **Preserve.** The item is hidden and a copy goes to a restricted **Incident record** that only the Operator and Deputy can open.
2. **Don't investigate with the child.** Nobody from the council contacts the child. The portal has no private messages, and the Operator doesn't start one.
3. **Tell the parent** (and the school's named safeguarding contact if there is one, H-18) by phone or email. Don't rely on the portal alone.
4. **Get help.** Childline 1098 is on the Help page. For a threat to a child, or an offence, contact the police or the district child protection services. Under India's POCSO Act, anyone who knows of a sexual offence against a child has a duty to report it (**CONFIRM** with the lawyer).
5. **Record.** Each step, time and person goes in the incident record. It is kept for the period the lawyer sets.
6. **Review.** After a level 3, the Operator and Deputy write a short note: what happened, what changed.

| ID | Feature | Detail | P |
|---|---|---|---|
| O-70 | Escalations list | Urgent first, with level, age and who is on it. | P1 |
| O-71 | Incident record | A restricted case file: copy of the content, timeline, who was told, outcome. Not visible to the council. | P1 |
| O-72 | Contact sheet | A page with Childline 1098, the school's safeguarding contact, local police number, the lawyer. Edited by the Operator. | P1 |
| O-73 | Urgent button alerts | The council's "Call the Operator" sends an in-app notice and an email to both the Operator and Deputy. | P1 |

## 8. If personal data leaks (breach procedure)

A short runbook on one page (`docs/runbooks/DATA-BREACH.md`), kept in the console:
1. **Contain.** Lock the affected feature or the whole site (a maintenance switch), rotate the keys (O-11), and sign out everyone.
2. **Assess.** What data, how many families, since when. Check the audit log and the Supabase logs.
3. **Tell.** The affected parents promptly, and the Data Protection Board of India within the time the Rules set (the Rules ask for a prompt notice and a detailed report within 72 hours: **CONFIRM** with the lawyer). Use the prepared templates in the runbook.
4. **Fix and record.** Write what happened and what changed in the incident record.

| ID | Feature | Detail | P |
|---|---|---|---|
| O-75 | Maintenance switch | One button that puts every page into a "back soon" state and ends all sessions. | P1 |
| O-76 | Breach templates | Notice to parents, a note for the Board, and a checklist. | P1 |

## 9. Settings and legal text

| ID | Feature | Detail | P |
|---|---|---|---|
| O-80 | Settings editor | Every row of the `settings` table with its allowed range, who changed it last, and a history. Includes retention (chat 90 days, inactive 12 months), XP bounds, rate limits, council limits, and the maintenance switch. | P1 |
| O-81 | Legal documents | Privacy notice, Code of Conduct, parent consent text, and council handbook are **versioned**, with a diff view. Publishing a new version needs the Operator **and** the Deputy. | P1 |
| O-82 | Re-consent | If the consent text changes in a way that matters, families are flagged and the parent sees a one-page "Please review" at next login. Children's accounts stay usable under the old consent for 14 days (**CONFIRM**), then lock until the parent agrees. | P1 |
| O-83 | Removals from filters | Removing a blocked domain or a filtered word is done here (the council can only add). | P1 |

## 10. Audit log

| ID | Feature | Detail | P |
|---|---|---|---|
| O-90 | Viewer | Filter by actor, action, target, date. Search. Export to CSV. The log can't be edited or deleted. | P1 |
| O-91 | Lookup reasons | Shows who looked at which family record, and the reason given. | P1 |
| O-92 | Retention | Kept for at least 12 months (**CONFIRM** with the lawyer). It holds ids, not names or contact details. | P1 |
| O-93 | Monthly review | The Deputy ticks "I reviewed the log" once a month. The tick is logged. | P1 |

## 11. Backups and uptime

| ID | Feature | Detail | P |
|---|---|---|---|
| O-100 | Backup status | The backup script (HUMAN-TODO H-9) writes a heartbeat. The console shows the last backup date and turns red after 8 days. | P1 |
| O-101 | Keep-alive status | The weekly ping time. A warning if the Supabase project is close to pausing after a week of silence. | P1 |
| O-102 | Restore runbook | A tested document: which backup, how to restore to a new project, what to tell parents. Practised once before launch. | P1 |

## 12. Two-person rules

| Action | Who starts | Who confirms |
|---|---|---|
| Delete an account now (O-37) | Operator or Deputy | The other adult |
| Remove an account (O-36) | Operator or Deputy | The other adult |
| Permanent takedown (O-61) | Operator or Deputy | The other adult |
| Publish new legal text (O-81) | Operator or Deputy | The other adult |
| Change a parent's email (O-39) | Operator or Deputy | The other adult |
| Add or remove an Operator or Deputy (O-05) | Either | The other adult |
| Lock an account (O-33) | Operator or Deputy | Not needed, reviewed weekly |

If one adult is away, the confirming adult must still be a different person. There is no "approve my own".

## 13. Cover and response times

| Situation | Who is contacted | Time |
|---|---|---|
| Level 3 concern | Operator and Deputy together | Immediately |
| Level 2 concern | Operator, then Deputy after 4 hours | Same day |
| Data request | Operator | Acknowledge in 2 days, finish in 30 |
| Queue overdue 5 days | Operator and Deputy | Next day |
| Neither adult reachable for 24 hours with an urgent item | The school's named safeguarding contact (told only that an urgent matter needs an adult, with no child data) | Same day |

## 14. Not in Phase 1
- A public status page, automatic alerts to the school, and a parent-facing appeals form (use the Contact page).
- A legal-hold feature and a full e-discovery export.

## 15. Things to confirm
1. Lawyer (H-19): data-request deadlines, what proof of consent may be kept after erasure, POCSO reporting steps, breach notification route and timing.
2. Retention figures in this document: 30 days for removed accounts, 90 days for takedown copies, 12 months for the audit log.
3. The school's named safeguarding contact, and whether the school agrees to act as the third contact.
4. Whether a parent gets an email for **every** lock (default yes).
