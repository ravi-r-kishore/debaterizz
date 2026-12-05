# Review states: how motions, dossiers and other content go live

Everything a student or mentor writes for others to read goes through **one review queue** before anyone else sees it. This page follows an item from draft to published, and shows which function moves it at each step. The rules come from `docs/PRD.md` 5.4 and `docs/COUNCIL-CONSOLE.md` section 3.

## The six item types

| Type (`item_type`) | Content table | Who sends it in | What "approved" does |
|---|---|---|---|
| `motion` | `motions` | Student, mentor, council | Becomes a topic page (`/topics/:id`) |
| `dossier` | `dossiers` | Student, mentor, council | Published in the library (`/dossiers/:id`) |
| `resource` | `resources` | Student, mentor, council | Added to the resource library |
| `blog_post` | `blog_posts` | Council or approved writers | Published on the public blog, `published_at` set |
| `photo` | `profiles` (the person's own row) | A student whose parent turned photos on | `profiles.photo_approved = true` |
| `recap` | `results` (keyed by debate) | The debate's chair or a council member | `results.published_at` set, which reveals scores |

## Two kinds of state

There are two separate state fields. Knowing which is which saves a lot of confusion.

1. **The content's own status**: `status` on `motions`, `dossiers`, `resources` and `blog_posts` (enum `content_status`: `draft`, `submitted`, `in_review`, `approved`, `rejected`, `hidden`). This is what readers' queries filter on: only `approved` shows to other people.
2. **The review round**: one row in `review_items` per time the item is sent in. Its `state` is `pending_review`, `approved`, `changes_requested` or `rejected`. Old rounds stay as history, and a unique index allows **only one open round per item**.

Photos and recaps have no `status` column. For them, `photo_approved` and `published_at` play that part.

`in_review` exists in the enum but nothing sets it today. "Being looked at" is shown with a **claim** on the review round instead (see below).

## The life of an item

```mermaid
stateDiagram-v2
    [*] --> draft: author saves
    draft --> submitted: submit_for_review()
    submitted --> approved: review_decide(approve)
    submitted --> draft: review_decide(request_changes)
    submitted --> rejected: review_decide(reject)
    approved --> submitted: review_undo() within 2 minutes
    approved --> hidden: report_hide() or 2 reports (auto-hide)
    hidden --> approved: report_restore() / hidden_review(restore)
    rejected --> submitted: author edits and sends again
    draft --> submitted: author edits and sends again
```

Step by step:

1. **Draft.** The author writes. Drafts are private to the author (and readable by the council). Dossiers autosave, and `dossier_versions` keeps history (migration 29).
   A new motion is the exception: `proposeMotion` in `src/features/topics/topics.ts` inserts the motion and sends it in straight away, so a motion is never a visible draft.
2. **Submit.** The author calls `submit_for_review(type, id)` (browser: `submitForReview` in `src/features/review/review.ts`). The function:
   - reads the author **from the content row**, never from what the browser says, and refuses if it is not the caller;
   - refuses if the item is already approved, hidden or waiting;
   - for a photo, refuses unless the parent turned the `photo` purpose on;
   - opens a `review_items` row in `pending_review` and sets the content to `submitted`;
   - writes `review_submit` to `audit_log`.
   The author can see their place in line with `review_queue_position(item)`.
3. **Claim (optional).** A council member opening an item calls `review_claim`, a 30-minute "I'm reviewing this" lock that lapses by itself. Others see it is taken, and `review_decide` refuses while someone else holds a live claim. `review_release` lets it go early.
4. **Decide.** A council member calls `review_decide(item, decision, reason)`:
   - `approve`: the content becomes `approved` (with `approved_by`), or the photo or recap is published.
   - `request_changes`: the content goes back to `draft` so the author can edit and send it again. A reason is required.
   - `reject`: the content becomes `rejected`. A reason is required.
   - Nobody may decide their own item, council and operator included.
   - Reasons are at most 500 characters (`MAX_REASON` in `review.ts` matches the database).
5. **Undo.** The person who approved can take it back within **2 minutes** with `review_undo`. The round goes back to `pending_review`.
6. **Escalate.** "I'm not sure" (`review_escalate`, migration 38) locks the item against the council until the Operator or Deputy decides. Escalated items show on the Operator's Today screen.

## Extras for dossiers

- **Section comments** (`review_comment_add`): the council comments on parts of a dossier. The author reads them on `/me/feedback` through `my_dossier_feedback`, without the reviewer's name.
- **Fix typos** (`review_fix_typos`): a council member may make a very small edit, saved as a new version marked as a council edit. The author can take it back with `dossier_undo_council_edit`. Size limits stop it from rewriting the author's argument.
- **Editing a published dossier** makes a new draft with `replaces_id` pointing at the live one. The old one stays live until the new one is approved, then steps aside (status `hidden`). If the new one is rejected, the old one is untouched (migration 31).
- **Faculty Verified**: after approval, a mentor or council member who is not the author can call `set_faculty_verified` (migration 28). Nobody can write that column directly. The toggle is on the dossier page (`FacultyVerifyToggle`).

## After publishing: reports and hiding

Anyone signed in can report a published item they did not write (`submit_report`, migration 59). Then:

- **Two different reporters** hide it automatically until the council looks (setting `reports.autohide_after`, default 2).
- The council can **hide** (`report_hide`, status becomes `hidden`) and the same member can restore it within 24 hours. Every council hide goes to the Operator's review list (`hidden_review`).
- A **takedown** is permanent and needs two adults (`takedown_request` then `takedown_confirm` by the other seat holder, migration 66).

## Where it lives in the code

| Part | File |
|---|---|
| Queue table, submit and decide | `supabase/migrations/20260101000026_review_queue.sql` |
| Queue page functions: list, preview, claim, undo | `supabase/migrations/20260101000035_review_queue_page.sql` |
| Comments, typo fixes, escalation | `supabase/migrations/20260101000038_review_extras.sql` |
| Reports, hide, mute | `supabase/migrations/20260101000039_reports_moderation.sql`, `..._059_report_button.sql` |
| Browser calls | `src/features/review/review.ts`, `queue.ts`, `extras.ts` |
| Queue screen | `src/features/review/QueuePage.tsx`, `QueueView.tsx`, `ReviewCard.tsx` |
| Author's view of feedback | `src/features/review/AuthorFeedback.tsx`, `src/features/feedback/` |
| Tests | `supabase/tests/review_queue*.test.sql`, `review_extras.test.sql`, `src/features/review/*.test.tsx` |

## If you add a seventh item type
Every function above has an `if p_type = ...` branch per type. You must add a branch to `submit_for_review`, `review_decide`, `review_undo`, `review_title` and `review_preview`, extend the `item_type` check, add the type to `ReviewItemType` in `review.ts`, and write pgTAP tests for each one. This is security-critical work (🔒).
