# Data requests from parents (DRAFT, not legal advice)

**Status: DRAFT.** Deadlines, what proof of consent may be kept after erasure, and wording are CONFIRM items for the lawyer (H-19). Source: `docs/OPERATOR-CONSOLE.md` section 5.

Parents do most of this themselves from their dashboard: view, export and delete their child's data, and change consent. This runbook is for requests the dashboard can't handle. Only the Operator (or Deputy) handles them. Council members never do.

## Types
Access, correction, erasure, withdraw consent, complaint.

## Steps
1. [ ] **Log it.** One row in the request log: number, type, date received, due date. Requests arrive from the Contact page ("Privacy request"), the published email address, or the dashboard.
2. [ ] **Acknowledge within 2 days.** Reply to the registered parent email.
3. [ ] **Check identity.** Accept only from the registered parent email. If the parent has lost that email, use the "Parent can't log in" checks (O-39): two checks, a second adult's approval, and a notice to the old email. Never send data to an address that isn't on the account. Record how identity was checked.
4. [ ] **Do the request** (below).
5. [ ] **Finish within 30 days.** Tell the parent in writing what was done.
6. [ ] **Close the log row** with the outcome and who handled it.

## By type
- **Access:** use the dashboard export (zip of JSON and Markdown). If the parent can't use the dashboard, send the same file to the registered email only.
- **Correction:** the parent changes display name and grade. For anything else, the Operator edits with a reason and tells the parent.
- **Withdraw consent:** the parent switches off purposes. If "account" consent is withdrawn the account locks at once and deletion follows in 30 days unless the parent restores it.
- **Erasure:** removes the profile, family link, logins and chat. Authored dossiers and recaps become "Former member" (or are deleted if the parent asks). Only a minimal record stays: hashed id, consent versions, dates, request number. **Delete now needs a second adult.** Tell the parent that backups age out within 30 days.
- **Complaint:** log it like any request and answer through the Grievance contact named on the Privacy page.

## Rules
- Every lookup of a family record needs a reason, and is logged.
- Don't put names or contact details in the log's free text. Use the request number.
- If the request mentions harm to a child, switch to `INCIDENT.md`.
