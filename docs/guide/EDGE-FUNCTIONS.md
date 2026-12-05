# Edge Functions

Edge Functions are small programs that run on Supabase's servers (in Deno, a JavaScript runtime). We use them **only** for the few jobs that need a secret the browser must never see, such as the service-role key, the captcha secret or the email password. Everything else is a database function.

## The six functions

| Function | Called by | What it does | Secrets it reads |
|---|---|---|---|
| `child-login` | Student login form | Username login with lockout and captcha; refuses a child whose parent has not consented | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `TURNSTILE_SECRET_KEY`, `ALLOWED_ORIGIN` |
| `create-child` | Parent adding a child | Makes the child's login (no email) and profile, linked to the parent | `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGIN` |
| `reset-child-password` | Parent dashboard | Sets a new password for the parent's own child | `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGIN` |
| `use-recovery-code` | Admin who lost their authenticator | Checks a one-time recovery code and removes the old authenticator so a new one can be enrolled. Never signs anyone in | `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGIN` |
| `nightly-job` | The daily GitHub Actions schedule | Runs `nightly_run()` (XP and badge catch-up, streaks) | `SCHEDULER_SECRET`, `SUPABASE_SERVICE_ROLE_KEY` |
| `send-weekly-invite` | The daily GitHub Actions schedule | Sends debate invites and role emails to parents, within daily limits. With no SMTP password it only logs | `SCHEDULER_SECRET`, `SMTP_*`, `MAIL_FROM`, `SITE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |

`SUPABASE_URL` is read by all of them. The values are set by a human as Supabase function secrets. They are never in the repository, and you will not be given them.

## How each function is split

```
supabase/functions/
  child-login/index.ts          thin Deno wrapper: reads secrets, makes Supabase clients, handles CORS
  _shared/childLogin.ts         the real logic, as a plain function that takes "deps"
  _shared/childLogin.test.ts    Vitest tests with fake deps (run by npm run check)
  _shared/cors.ts               the one place CORS headers are made, for every function
```

The logic file has **no Deno or Supabase imports**. Everything it needs from outside (look up a profile, sign in, verify a captcha) is passed in as a `deps` object. That means:

- the same code runs in Deno on Supabase and in Node in our tests;
- tests can pretend a captcha failed, or a user is not active, without any real service.

`index.ts` fills in the real `deps` and turns the result into an HTTP reply.

## Rules every function follows

- **Who is calling comes from the verified token** (`auth.getUser(jwt)`), never from the request body. A parent id in the body is ignored.
- **CORS fails closed.** Only origins listed in `ALLOWED_ORIGIN` get an allow header. Never `*`. Always use `responders` from `_shared/cors.ts` instead of writing headers by hand.
- **The same answer for "no such user" and "wrong password"**, so nobody can find out which usernames exist.
- **Never log a password or a code.** Audit rows hold ids only.
- **Scheduled functions** check the `x-scheduler-secret` header and are safe to run twice.

## Testing and deploying

- `npm run check` runs the `_shared/*.test.ts` unit tests.
- To run a function itself locally you need Deno and the Supabase CLI (`npx supabase functions serve`). This is optional; most work is in `_shared` and is covered by the unit tests.
- **Deploying is a human step** (`npx supabase functions deploy <name>` by the Operator or Deputy). Never run it yourself. Say in your pull request which function needs redeploying.
