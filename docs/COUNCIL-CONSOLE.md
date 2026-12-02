# Council console: feature list

Part of PRD v2.4 (section 2.4). Written 2 Dec 2026. **P1** = pilot, **P2** = later. Items marked **CONFIRM** are my defaults, not your answers.

## 0. What a council member is

- A **student (Grade 9 to 12)** with a council flag. It is the same account as their student account, plus a Council area. The Operator appoints them for one school year, and the term can be renewed.
- Because a council member is a child, **their parent must tick a separate "council service" consent** before the flag can be set (**CONFIRM**). The parent can withdraw it at any time, and the flag is removed at once.
- Children have no email. Council notices are therefore **in the app only** (banner and Today screen). Overdue items are pushed to the Operator by email.
- Council members control **content and debates**, never **people**. Only a parent controls a child's account (password, consent, export, deletion). Only the Operator or Deputy suspends, removes or deletes an account, or handles a data request.

### What a council member can never do
- See any parent name, email or phone, or any real name, username, or login detail of another student.
- Suspend, remove, delete or edit another user's account, or reset a password.
- Send a message to any user (there are no private messages).
- Approve their own item, or an item where they are a co-author.
- Delete anything permanently, read the audit log of other people, or change any setting not listed in section 10.
- Open the database, the Supabase dashboard, or any key.

## 1. Access and safety

| ID | Feature | Detail | P |
|---|---|---|---|
| C-01 | Council area | Appears only when the flag is set **and** an authenticator app is enrolled. Login is username, password and a 6-digit code. | P1 |
| C-02 | Recovery codes | 10 one-time codes shown once at enrolment, with a "print or save" page. A lost authenticator is reset by the Operator after checking in person or by a known contact. | P1 |
| C-03 | First-login checklist | Read the Code of Conduct and the Council Handbook, pass a 6-scenario practice quiz (not graded, can retry), accept the confidentiality pledge. Until done the area is read-only. | P1 |
| C-04 | Mode switch | A clear "Council view / Student view" toggle and a coloured top strip in council view, so nobody acts as council by accident. | P1 |
| C-05 | Step-up check | Hiding an item, muting a user, and issuing more than 5 codes ask for a fresh authenticator code. Idle timeout 60 minutes. | P1 |
| C-06 | Conflict rule | The database refuses any action on your own item or one where you are a co-author. The screen explains why in plain words. | P1 |
| C-07 | Practice queue | A "Practice" tab with 5 made-up items (one good, one needing changes, one to reject, one to escalate, one with a hidden problem). Never mixed with live items. | P1 |

## 2. Today screen

| ID | Feature | Detail | P |
|---|---|---|---|
| C-10 | Today | One card each: items waiting (with oldest age), open reports, debates this week that need a roster, codes expiring in 3 days, who is on cover. Each card has one button. | P1 |
| C-11 | My decisions | A plain list of what I decided in the last 30 days. No rankings and no leaderboard for council work (**CONFIRM**). | P1 |
| C-12 | Cover | "Away until" date on my profile. The Today screen shows who is active. If **no** member is active for 5 days, the Operator gets the weekly summary early. | P1 |
| C-13 | Navigation | Bottom bar on phones: Today, Queue, Reports, Debates, More (Content, Codes, People, Insights, Handbook). | P1 |

## 3. Review queue

| ID | Feature | Detail | P |
|---|---|---|---|
| C-20 | Queue list | Oldest first. Filters by type. Age chips: normal under 24 h, amber 24 to 48 h, red over 48 h. Search by title. | P1 |
| C-21 | Claim | "I'm reviewing this" locks the item for 30 minutes so two members don't do the same work. It releases itself. | P1 |
| C-22 | Review screen | A preview exactly as it will appear when published. Two columns on desktop, tabs on phones. A checklist per type (below). | P1 |
| C-23 | Approve | One large button. A 2-minute **Undo** returns the item to the queue. | P1 |
| C-24 | Request changes | Reason is required. Pick from canned reasons or write your own (one line). For dossiers, also add **comments on a section**. The author sees them in kind wording next to the text. | P1 |
| C-25 | Reject | For clear rule breaks only. Reason required. The author sees the reason and may submit a new version. Rejected items stay in the log. | P1 |
| C-26 | Fix typos | Council may correct spelling and formatting only. It creates a new version marked "Council edit" that the author can see and undo. It must not change meaning. | P1 |
| C-27 | Escalate | "I'm not sure" sends the item and a note to the Operator and Deputy. The item is locked until they decide. | P1 |
| C-28 | Keyboard | J and K for next or previous, A approve, R request changes, E escalate. Shown in a help dialog. | P1 |
| C-29 | Overdue | Over 5 days old and not claimed: it goes to the Operator and Deputy list with a notice. | P1 |

**Checklists on the review screen**
- **Motion idea:** debatable and balanced; not about named people or a live court case; age-appropriate; not a duplicate.
- **Dossier:** both sides present; every evidence link is https and from a reasonable source; no long copied passages; no personal data; no insults; the weighing section is not empty.
- **Resource:** link opens to what the title says; level is right; no ads or sign-up walls.
- **Blog post:** no student names or photos; sources shown; neutral tone.
- **Profile photo:** only the child, face clear, plain background, nothing identifying such as a school badge or street. The author is only told "not suitable", never why in detail.
- **Debate recap:** fair to both sides; no names beyond display names; no scores unless published.

## 4. Content management (after publishing)

| ID | Feature | Detail | P |
|---|---|---|---|
| C-30 | Topics | Create and edit topic pages (another member approves, as for everyone). Categories and tags. Archive a topic. Mark a topic "Featured". | P1 |
| C-31 | Merge duplicates | Combine two topic pages and keep both sets of dossiers. Logged. | P2 |
| C-32 | Resource library | Edit titles, formats, levels and tags. Retire a resource that users report as broken. | P1 |
| C-33 | Blog | Write with the same editor as dossiers, schedule a publish date, another member approves. | P1 |
| C-34 | Blocked source domains | Add a domain with a reason. Removing one needs the Operator. | P1 |
| C-35 | Word filter | Add words. Removing one needs the Operator. | P1 |
| C-36 | Dossier library | Order of "Featured" dossiers on the Dossiers page. | P1 |

## 5. Debate management

| ID | Feature | Detail | P |
|---|---|---|---|
| C-40 | Schedule | Motion (with the student vote count beside each choice), preset, date and time in IST, number of judges, edit and cancel with a reason. | P1 |
| C-41 | Roster board | Left: people who signed up (display name, grade band, preferred side, how many debates, "beginner" tag). Right: 6 speaker slots, 1 or 2 moderators, 1 to 3 judges. Tap to assign. Drag and drop on desktop. | P1 |
| C-42 | Suggest teams | A button that proposes balanced teams (mixed grades, at least one beginner per side). The council edits and confirms. It is a suggestion only. | P1 |
| C-43 | Warnings | A person is a speaker and a judge in the same debate; a side has no beginner; a slot is empty 24 hours before. | P1 |
| C-44 | Publish roster | The system emails each assigned child's **parent** and shows the role on the child's dashboard. The council never sees an email address. | P1 |
| C-45 | Substitute | Replace a speaker who drops out, even on the day. The old and new person are told. | P1 |
| C-46 | Debate checklist | Roster full, judges set, Meet link pasted, moderator confirmed. A red item one hour before the start. | P1 |
| C-47 | After the debate | A nudge to judges for scores, a prompt to write a recap, then **Publish results**, which reveals scores and gives XP. | P1 |
| C-48 | Weekly invite | Write from a template, preview, "send me a test". Another council member must approve before it is sent to families. The council can't see the list of recipients. | P1 |

## 6. Live moderation

Available to the debate Moderator and the council member on call.

| ID | Feature | Detail | P |
|---|---|---|---|
| C-50 | Chat view | Full chat with word-filter hits marked. **Pause feed** so the moderator can read without it moving. | P1 |
| C-51 | Slow mode | On or off, with seconds (5 to 60). | P1 |
| C-52 | Delete message | One click. It disappears for everyone within 2 seconds. A copy stays in the log. | P1 |
| C-53 | Mute | Mute a user in chat **for the rest of this debate** (up to 24 hours at most). Reason required. Easy to undo. It never blocks login or the rest of the portal. | P1 |
| C-54 | Lock chat | One button locks chat for everyone. Another unlocks. | P1 |
| C-55 | Call the Operator | One button sends an urgent notice to the Operator and Deputy (app notice and email). Use for anything in the "always escalate" list. | P1 |
| C-56 | POI queue | Clear the queue, skip, and grant. | P1 |
| C-57 | Google Meet | The moderator removes anyone from the call **inside Meet** (host controls). The portal doesn't control Meet. The Help page says so. | P1 |

## 7. Reports, hide and mute

| ID | Feature | Detail | P |
|---|---|---|---|
| C-60 | Reports inbox | Everything flagged with the report button, newest and oldest sorted by age. Each shows the item, what rule it may break, the reporter's display name (never shown to the person reported), and a status: New, Looking, Hidden, Dismissed, Escalated, Closed. | P1 |
| C-61 | Dismiss | Reason required. Report closed. | P1 |
| C-62 | **Hide** | Soft hide of a published item. It disappears for everyone except its author and staff, who see "Under review". Reversible. Reason required. | P1 |
| C-63 | **Mute** | Chat mute as in C-53, for a debate or up to 24 hours, from the report screen. Reason required. | P1 |
| C-64 | Escalate | Sends the report to the Operator and Deputy. **Required** for any of: a worry about a child's safety or wellbeing; personal data such as a phone number, address or photo; bullying or repeated targeting; an adult asking to contact a child; self-harm, abuse or threats; anything unlawful. The council never handles these alone and never contacts the child. | P1 |
| C-65 | Review of council actions | Every hide and mute appears in the Operator's "Hidden by council" list. The Operator confirms (and may take down permanently), or restores. If no decision in 7 days the hide stays and a reminder goes out. Council can undo their **own** hide within 24 hours unless it was escalated. | P1 |
| C-66 | Case notes | Short private notes on a report, visible to council and Operator. A warning says: no names, no personal data. | P1 |
| C-67 | Reporter thank-you | The reporter sees "The council has looked at your report". No outcome is shared. | P1 |
| C-68 | Pattern flag | If the same user is hidden or muted 3 times in 30 days, the Operator is told. | P2 |

## 8. Invite codes

| ID | Feature | Detail | P |
|---|---|---|---|
| C-70 | Issue codes | Single use, 10 characters, expire in 14 days. Make up to 20 at once with a label such as "Grade 7 class". Max 50 active codes. | P1 |
| C-71 | Code list | Status: unused, used, expired. Revoke an unused code. A used code shows "Family 123", with no name or email. | P1 |
| C-72 | Share sheet | A printable slip with the code and sign-up link, and a one-line instruction for parents. | P1 |
| C-73 | Not available | Pending families, consent records and anything about a particular family belong to the Operator. | P1 |

## 9. People view (limited)

| ID | Feature | Detail | P |
|---|---|---|---|
| C-80 | Student directory | Display name, grade band, debates taken part in, roles history, badges. No real name, username, parent, photo (unless approved and public) or contact details. | P1 |
| C-81 | Recommend | Recommend a mentor to the Operator, or a student for the council. The Operator decides, and a parent consent tick is needed for a student. | P1 |
| C-82 | Ask the Operator | A short form to request an account action (suspend, remove, data request). The council can't carry it out. | P1 |

## 10. Settings the council may change

| Setting | Council can | Limit | Operator told |
|---|---|---|---|
| Chat slow mode default | Change | 5 to 60 seconds | Weekly summary |
| Word filter | Add words | Removal needs Operator | Weekly summary |
| Blocked source domains | Add domains | Removal needs Operator | Weekly summary |
| XP values | Change | Within a minimum and maximum set by the Operator | Immediately |
| Protected speech time | Change per debate | Inside the preset ranges | No |
| Categories and tags | Add, rename | None | No |
| Everything else (retention, consent text, email sender, roles) | Cannot | | |

## 11. Insights (read only)

| ID | Feature | Detail | P |
|---|---|---|---|
| C-90 | Insights | The aggregate page from PRD 13.1: queue age, participation, debate size, and recurring topics. No names, counts under 5 hidden, no lookup of any person. | P1 |

## 12. Accountability and hand-over

| ID | Feature | Detail | P |
|---|---|---|---|
| C-100 | My log | Each member sees their own actions. The Operator sees everyone's. Every action is written to the audit log, and the log can't be edited. | P1 |
| C-101 | Weekly summary | An email to the Operator: items reviewed, median time, hides, mutes, escalations, codes issued, items overdue. | P1 |
| C-102 | Council Handbook | A page in the app: how to review, examples of approve, change and reject, the "always escalate" list, the Code of Conduct, who to ask. | P1 |
| C-103 | Year-end hand-over | The Operator removes the flag in one click. Everything the student wrote stays under their display name. A short note lists open items they held. | P1 |
| C-104 | Term tracking | The Operator sees each council member's start date and consent status. A reminder comes 14 days before the term ends. | P2 |

## 13. Who does what (summary)

| Action | Council | Operator or Deputy | Parent |
|---|:-:|:-:|:-:|
| Approve, change, reject content | Y | Y | |
| Hide a published item | Y (reviewed) | Y | |
| Mute in chat (24 h at most) | Y (reviewed) | Y | |
| Dismiss or escalate a report | Y | Y | |
| Schedule debates, assign roles | Y | Y | |
| Issue invite codes | Y | Y | |
| See parent contact details | | Y | Own |
| Suspend, remove or delete an account | | Y | |
| Data requests and takedowns | | Y | Y (own child) |
| Reset child's password, change consent | | | Y |
| Export or delete child's data | | Y (on request) | Y |
| Appoint or remove a council member | | Y | Consent |
| Approve a mentor | Recommend | Y | |
| Read the whole audit log | | Y | |

## 14. Things to confirm
1. A council member's parent signs a separate "council service" consent.
2. Whether a parent is emailed when their child is **muted** or has an item **hidden**. My default: yes for a hide, no for a short chat mute. The Operator decides case by case on a suspension.
3. No council leaderboard or XP for council work.
4. Which settings in section 10 the council may change.
