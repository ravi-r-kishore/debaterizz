# DebateRizz (app)

A free, student-run WSDC debating portal. This folder is the code repository. Claude Code builds it from `docs/BUILD-PLAN.md`, following `docs/PRD.md`.

## The files that matter

| File | What it is |
|---|---|
| `CLAUDE.md` | Rules Claude Code reads every session |
| `docs/guide/` | **Developer guide.** How the code works: setup, roles, review states, consent, data model, testing. Start at `docs/guide/README.md` |
| `CONTRIBUTING.md` | How to take a task, branch, test and open a pull request |
| `docs/PRD.md` | What to build (requirements, design, safety rules) |
| `docs/COUNCIL-CONSOLE.md` | What council members can see and do, and what they can never do |
| `docs/OPERATOR-CONSOLE.md` | What the Operator and Deputy do, and the two-person rules |
| `docs/BUILD-PLAN.md` | 88 small tasks in order, each with a "done when" |
| `PROGRESS.md` | Tick-list of tasks. The only record of status |
| `HUMAN-TODO.md` | Steps only a person can do (accounts, keys, legal text) |
| `docs/FEASIBILITY.md` | Why this design, the limits, the risks |
| `tools/autobuild.mjs` | Keeps the build going and resumes after a usage limit resets |

## First-time setup (once)

1. **Install:** Node 22 LTS, Git, and Claude Code (https://code.claude.com). Sign in to Claude Code with your **claude.ai plan** (not an API key: an API key bills per use and has no usage reset to wait for).
2. **Make it a git repository:** in this folder run `git init`, then `git add -A` and `git commit -m "start"`. (Don't push yet.)
3. **Docker Desktop** is needed for the local database (HUMAN-TODO H-4). If it isn't possible, tell Claude Code to use the development Supabase project instead.
4. **Watch the first tasks.** Open a terminal here, run `claude`, and type:
   `Follow CLAUDE.md and do the next open task in PROGRESS.md.`
   Do T-001 to T-003 this way so you see how it works and can correct course early.
5. **Do the human steps** in `HUMAN-TODO.md` as they come up. Early ones: H-10 (name the operator), H-3 (Supabase accounts), H-5 (email sender).

## Run the build unattended (and resume after limits)

```
node tools/autobuild.mjs
```

What it does: runs Claude Code on up to 3 tasks, commits, and repeats until no open task is left. **When a usage limit is hit, it reads the "resets at…" time from the message, sleeps until then, and carries on.** If it can't read the time, it retries every 30 minutes. Weekly limits work the same way: it keeps sleeping and retrying.

| Situation | What happens |
|---|---|
| 5-hour limit reached | Waits until the reset time, then continues from the next unticked task |
| Weekly limit reached | Same, with a longer wait |
| Session cut off mid-task | Next run first checks `git status`, finishes or reverts the half-done work, then continues |
| Task keeps failing | Claude marks it `[!] BLOCKED-AGENT` with notes and moves on |
| Needs a human step | Marked `BLOCKED-HUMAN` or "live step pending", build continues elsewhere |
| Nothing changes for 3 rounds | Script stops with a message (read `PROGRESS.md` notes) |
| 5 failures in a row | Script stops (read `tools/logs/claude-output.log`) |
| All tasks ticked | Script stops: "All tasks complete" |

Stop it any time with **Ctrl+C**. Start it again later: it picks up from `PROGRESS.md`. Nothing is lost.

**Keep the computer awake.** The script asks Windows or macOS to stay awake while it runs. Also: plug in the charger, don't close the laptop lid, and in Windows set Settings, System, Power, "Screen and sleep" to Never while plugged in. If the computer sleeps or the terminal closes, the script stops and you just run it again. Its Windows keep-awake step is untested, so check the first night.

**Check on it:** `PROGRESS.md` (ticks), `git log --oneline`, and `tools/logs/autobuild.log`.

### Other ways to resume
- **Interactive session** (`claude`): Claude Code can wait and continue by itself after a reset, but only while that session stays open, only up to 3 times in a row, and not for weekly limits that are more than 24 hours away.
- **Cloud scheduled task** (optional, later): once the code is on GitHub, a scheduled cloud task can run the same prompt (`Follow CLAUDE.md and do the next open task in PROGRESS.md`) every few hours with your computer off. Ask Claude to set it up when you want it.

## Safety limits in the unattended run
`tools/autobuild-settings.json` lets Claude Code edit files and run npm, git commits, tests, and the local database. It **cannot** push to GitHub, deploy, link to or change the live Supabase project, run curl or wget, read `.env` files, or delete folders recursively. Real keys and accounts are always set by a person.

## Usage on your plan
The build uses your Claude plan's usage, shared with anyone else on the account (including Kashvi's and Ravi's other chats). If you want to keep room for other work, run the script in the evening or at weekends.

## Before real families
Don't add any real child's data until: HUMAN-TODO H-8, H-9, H-14 and H-17 are done, `docs/HUMAN-REVIEW.md` is fully ticked, and a lawyer has reviewed the consent flow if you go beyond a closed invite-only pilot.
