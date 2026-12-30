# Test protocol: access matrix and logs (AAP-60)

**Foreign reads and changes: 0** (local database, all migrations of the
commit below). Three problems were found, none of which gives anyone a foreign
row: see [Failures](#failures).

**Leaks in the logs of the live project: 0** (Supabase and Render, reviewed by a
team member on 2026-12-30 after Integration checks). The log criterion is met.

Requirements: NFR1, NFR2, NFR3. The matrix is Section 5 of
[security/roles.md](../../security/roles.md).

## Run

| | |
|---|---|
| Date and time (UTC+5) | 2026-12-29, 21:16 to 21:24; live logs: 2026-12-30, run from 18:42 to 18:49 |
| Commit | `c1c6d082772246ebea6d23e5078d536eaaa07e05`: `main` at `139ca18` plus the new test file |
| Branch | `AAP-60-access-check` |
| Tester | automated run; the live logs: team member, by hand |
| Task | AAP-60 |
| Build of the app | not used |
| Device | none |
| Browser (specialist web) | not used |
| Backend | local Supabase from an empty database (CLI 3.5.0, Postgres 17, Realtime 2.181.0); the AI lawyer service of this commit on the same computer, with a stub instead of Gemini. For the logs: the live Supabase project and `aap-ai-lawyer` on Render |
| CI or Integration checks run | Integration checks, input `all`, on `main` at `139ca18`: [52762161655](https://github.com/240956-hash/anonymous-assistance-platform/actions/runs/52762161655) and [52763052627](https://github.com/240956-hash/anonymous-assistance-platform/actions/runs/52763052627), both success |

## Test data

| What | Value |
|---|---|
| Roles | anon; user A; user B; specialist A (lawyer); specialist B (psychologist); a switched-off specialist (lawyer); admin. Also "new session": signed in anonymously but not registered (roles.md, rule 4) |
| Accounts | `@example.com` addresses and anonymous accounts, only in the local database |
| Requests | a1: user A, specialist A. a2: the same, closed. a3: user A, no specialist. b1: user B, specialist B. c1: user B, closed, assigned to the switched-off specialist |
| Texts | «Made-up request a1» and similar; unique markers for the log search |

## Results

| Scenario ID | Steps | Expected result | Actual result | Result | Evidence |
|---|---|---|---|---|---|
| NFR2-N1, N3, N5 | Every table, operation and role on foreign rows | 366 cells refuse | All 366 refuse | **pass** | Matrix below, `role_matrix.test.sql` ¹ ² |
| NFR2-P1 | Cells that the matrix allows, and own rows | Work | 18 admin cells and the own rows of users and specialists work | **pass** | pgTAP |
| NFR2-N4 | User B has roles in their own metadata | No new rights | No new rights | **pass** | pgTAP, section 9 of the file |
| FR6-N2, FR6-N4 | Another active lawyer; a switched-off lawyer | Nothing of specialist A | 0 rows, nothing changed | **pass** | pgTAP |
| FR5-N3 | A closed request is opened again | Rejected | Error 22023 | **pass** | pgTAP |
| NFR2-N2, N6 | The other roles listen to every event of `requests` and `messages` while users write (matrix row 14) | No events | User B, specialist B, switched-off and admin: no events. **No session: events without data** | **fail** | Failure 1 |
| Row 15 | User B sends a forged message event on the channel of A | It does not appear as a message | It did not appear | **pass** | Local script |
| Row 18 | `POST /admin/specialists` as every role | Only the admin | 201 for the admin, 403 for the five other signed-in roles, 401 without a session | **pass** | Local run |
| NFR3-N1 | Markers in requests, messages, phrases and questions, then a search of the local logs | Not found | Not found after valid requests, locally and in the live logs | **pass** | Sections "Local logs" and "Logs of the live project" |
| NFR3-N2 | Texts that are too long, broken bodies, wrong types | The error and the log do not repeat the text | The error never does. **The Postgres log does in two cases** | **fail** | Failure 2 |
| NFR1-N1 | Logs and URLs are searched for the email, phone and position of a user | 0 findings | 0 findings, locally and in the live logs: no email of an app user, no phone numbers, no coordinates. IP addresses: see "Remarks" | **pass** | Sections "Local logs" and "Logs of the live project" |

## Access matrix

Rows that are **not** the role's own: not their account, not their request and
not a request assigned to them. For `safe_points`, `guides` and `resources`,
SELECT means unpublished rows; every signed-in session may read published ones.
"deny": error 42501, or 0 foreign rows read or changed. "allow": the role has
this right by roles.md, and it works.

¹ checked in `admin_data.test.sql`, ² in `admins_read_own.test.sql`, the rest
in `role_matrix.test.sql`.

| Table | Operation | anon | new session | user A | user B | specialist A | specialist B | switched off | admin |
|---|---|---|---|---|---|---|---|---|---|
| `users` | SELECT | deny | deny | deny | deny | deny | deny | deny | deny |
| `users` | INSERT | deny | deny | deny | deny | deny | deny | deny | deny |
| `users` | UPDATE | deny | deny | deny | deny | deny | deny | deny | deny |
| `users` | DELETE | deny | deny | deny | deny | deny | deny | deny | deny |
| `specialists` | SELECT | deny | deny | deny | deny | deny | deny | deny | **allow** |
| `specialists` | INSERT | deny | deny | deny ¹ | deny | deny ¹ | deny | deny | deny ¹ |
| `specialists` | UPDATE | deny | deny | deny ¹ | deny | deny | deny | deny | **allow** |
| `specialists` | DELETE | deny | deny | deny | deny | deny | deny | deny | deny ¹ |
| `admins` | SELECT | deny ² | deny | deny ² | deny | deny ² | deny | deny | deny ² |
| `admins` | INSERT | deny | deny | deny ² | deny | deny ² | deny | deny | deny ² |
| `admins` | UPDATE | deny | deny | deny | deny | deny | deny | deny | deny ² |
| `admins` | DELETE | deny | deny | deny | deny | deny ² | deny | deny | deny ² |
| `requests` | SELECT | deny | deny | deny | deny | deny | deny | deny | deny |
| `requests` | INSERT | deny | deny | deny | deny | deny | deny | deny | deny |
| `requests` | UPDATE | deny | deny | deny | deny | deny | deny | deny | deny |
| `requests` | DELETE | deny | deny | deny | deny | deny | deny | deny | deny |
| `messages` | SELECT | deny | deny | deny | deny | deny | deny | deny | deny |
| `messages` | INSERT | deny | deny | deny | deny | deny | deny | deny | deny |
| `messages` | UPDATE | deny | deny | deny | deny | deny | deny | deny | deny |
| `messages` | DELETE | deny | deny | deny | deny | deny | deny | deny | deny |
| `audit_events` | SELECT | deny | deny | deny ¹ | deny | deny ¹ | deny | deny | **allow** ¹ |
| `audit_events` | INSERT | deny | deny | deny | deny | deny | deny | deny | deny |
| `audit_events` | UPDATE | deny | deny | deny | deny | deny | deny | deny | deny |
| `audit_events` | DELETE | deny | deny | deny | deny | deny | deny | deny | deny |
| `safe_points` | SELECT | deny | deny | deny | deny | deny | deny | deny | **allow** |
| `safe_points` | INSERT | deny | deny | deny | deny | deny | deny | deny | **allow** |
| `safe_points` | UPDATE | deny | deny | deny | deny | deny | deny | deny | **allow** |
| `safe_points` | DELETE | deny | deny | deny | deny | deny | deny | deny | **allow** |
| `guides` | SELECT | deny | deny | deny | deny | deny | deny | deny | **allow** |
| `guides` | INSERT | deny | deny | deny | deny | deny | deny | deny | **allow** |
| `guides` | UPDATE | deny | deny | deny | deny | deny | deny | deny | **allow** |
| `guides` | DELETE | deny | deny | deny | deny | deny | deny | deny | **allow** |
| `resources` | SELECT | deny | deny | deny | deny | deny | deny | deny | **allow** |
| `resources` | INSERT | deny | deny | deny | deny | deny | deny | deny | **allow** |
| `resources` | UPDATE | deny | deny | deny | deny | deny | deny | deny | **allow** |
| `resources` | DELETE | deny | deny | deny | deny | deny | deny | deny | **allow** |
| `law_chunks` | SELECT | deny | deny | deny | deny | deny | deny | deny | deny |
| `law_chunks` | INSERT | deny | deny | deny | deny | deny | deny | deny | deny |
| `law_chunks` | UPDATE | deny | deny | deny | deny | deny | deny | deny | deny |
| `law_chunks` | DELETE | deny | deny | deny | deny | deny | deny | deny | deny |
| `settings` | SELECT | deny ¹ | deny | deny ¹ | deny | deny ¹ | deny | deny | **allow** ¹ |
| `settings` | INSERT | deny | deny | deny ¹ | deny | deny ¹ | deny | deny | deny ¹ |
| `settings` | UPDATE | deny ¹ | deny | deny ¹ | deny | deny ¹ | deny | deny | **allow** ¹ |
| `settings` | DELETE | deny | deny | deny ¹ | deny | deny | deny | deny | deny ¹ |
| `settings_history` | SELECT | deny ¹ | deny | deny ¹ | deny | deny ¹ | deny | deny | **allow** ¹ |
| `settings_history` | INSERT | deny | deny | deny ¹ | deny | deny ¹ | deny | deny | deny ¹ |
| `settings_history` | UPDATE | deny | deny | deny | deny | deny | deny | deny | deny ¹ |
| `settings_history` | DELETE | deny | deny | deny | deny | deny | deny | deny | deny ¹ |
384 cells: 366 deny, 18 allow. **Foreign reads and changes: 0.**

How it was made sure that a refusal means something:

- UPDATE and DELETE run with and without a filter, and the owner of the
  database compares the rows before and after. A change that the role itself
  cannot see would be found.
- Every statement also runs without the access rules and then does work.
- 11 holes were made on purpose, one at a time, for example a policy that lets
  the admin read requests, or a delete function without the owner check. The
  test failed each time.
- The test fails when `public` gets a table, or clients get a function, that
  the matrix does not have.

### Functions

| Function | Who may call it | Everybody else |
|---|---|---|
| `delete_request` (request a1) | user A | refused |
| `delete_my_account` | users A and B, only their own data changes | refused |
| `register_user` | new session | refused, also users who are registered |
| `recover_access` | new session; a wrong phrase and an unknown ID both give `invalid` | refused, also a registered user with the right phrase of another one |
| `create_specialist_row`, `match_law_chunks` | service_role only | refused |

anon can call no function and has no privilege on any table.

## Automated checks

| Check | Command or workflow | Passed / failed / skipped | Result |
|---|---|---|---|
| Migrations and pgTAP | `supabase db start`, `supabase test db` | 618 / 0 / 0 in 6 files; 518 of them in `role_matrix.test.sql` | pass |
| pytest | `python -m pytest -q tests` in `ai-service/` | 153 / 0 / 0 | pass |
| Integration scripts, local stack | `check-auth`, `check-chat`, `check-deletion`, `check-specialist` | all checks passed | pass |
| Integration checks, live project | Actions → Integration checks, input `all`, two runs | both runs success | pass |

## Logs

### Where the code writes logs

| Part | What it writes | Texts, phrases or tokens |
|---|---|---|
| `ai-service` | One line per request: method, path without the query, status, time (`app/main.py:113`) | No |
| `ai-service` | A warning when the prompts are not read: the type of the error (`app/prompts.py:85`) | No |
| `ai-service` | A warning when a specialist is not created: status codes and, if the cleanup failed, the ID of the auth account (`app/main.py:231`) | No email or password |
| `ai-service` | uvicorn writes a traceback for an unexpected error. Access log off (`render.yaml`), httpx and httpcore only warnings | None in the two tracebacks provoked here |
| `ai-service/scripts` | `search_check.py` prints the control questions. Run by hand, they are not user questions | Not user data |
| `admin-web` | No `console` call and no analytics or error reporting. Errors for the screen are fixed strings | No |
| `mobile` | No `console` call and no analytics or crash reporting in `app`, `lib`, `components`. Errors are fixed strings | No |
| `mobile/scripts/check-*.mjs` | Names and results of the checks. `check-auth` also prints the recovery ID of its test account | No phrase. The ID belongs to a test account |

The clients send texts, phrases and questions only in the body of a request,
never in a URL. In code only: logcat of a real build was not read.

### Local logs

The four integration scripts and about 40 requests with markers were sent,
valid and broken ones. Then all logs of the containers and of the AI lawyer
service were searched.

| Log | Found |
|---|---|
| API gateway | Method, path and query: internal IDs and column names. No texts, no tokens |
| Postgres | Errors with the statement, where values are `$1`. **Text in two cases: Failure 2** |
| Auth | User IDs, the IP address and, for specialists and the admin, their email. No email, phone or password of a user |
| Realtime, PostgREST | No texts |
| AI lawyer service | Only the lines from the table above. No questions, answers, tokens, emails or passwords |

## Logs of the live project

Reviewed by a team member on 2026-12-30, on the day of the run. **Leaks: 0.**

1. [x] Actions → Integration checks → Run workflow, input `all`. Two runs, both
       success: [52762161655](https://github.com/240956-hash/anonymous-assistance-platform/actions/runs/52762161655)
       and [52763052627](https://github.com/240956-hash/anonymous-assistance-platform/actions/runs/52763052627).
       Time of both: 18:42 to 18:49 (UTC+5), that is 13:42 to 13:49 UTC.
2. [ ] Optional, for NFR3-N1: in the app, create a new account and send the
       marker `MARKER-AAP60-<4 digits>` in a request, in its chat and in a
       question to the AI lawyer. **Not done.** The texts of the Integration checks
       were the markers.
3. [x] The logs were read for the time of the runs.

**What to search for.** Expected everywhere: 0 findings, except where the table
says otherwise.

| What | Search strings |
|---|---|
| Requests | `AAP-41 check`, `AAP-43 check`, `AAP-44 check`, `AAP-47 check`, `AAP-80 check` |
| Messages | `first message`, `yyyyy` (the text that is too long), the marker |
| Questions | `убьёт`, `защитное предписание`, `алиментов`, `aaaaa`, the marker |
| Phrase | `"phrase":"` and `JSON data`. The phrases of the checks are random and not printed, so look for the place where one could be. With step 2: also two words of that phrase |
| Email | `@example.com`, `@` |
| Position | `latitude`, `longitude`, `lat=`, `lng=`, `51.1`, `71.4` |
| Tokens and keys | `eyJ`, `Bearer`, `sb_secret_` |

**Supabase Dashboard → Logs**

| Log | What is normal there | Seen on 2026-12-30 | Result |
|---|---|---|---|
| API (API Gateway) | Paths with IDs. The column names `lat` and `lng` in the path of `safe_points`; `sb_publishable_` in the Realtime address: a public key | 195 lines together with Postgres. No texts of requests, messages or questions, no phrase, no `JSON data`, no `eyJ`, no email. The addresses hold only UUIDs. The key in the Realtime address is written as `apikey=REDACTED` | 0 leaks |
| Postgres | Errors of the checks and statements with `$1`. A line `CONTEXT: JSON data` with a text is Failure 2 | Counted and searched together with API. Only general errors: `request is closed`, `text must be 1 to 5000 characters`, RLS, `permission denied` | 0 leaks |
| Auth | User IDs, IP addresses and the email of `aap.lawyer` and `aap.psychologist`: staff test accounts. An email of an app user is a finding | Email only of `aap.lawyer@example.com` and `aap.psychologist@example.com`. Anonymous sign-ins: only the UUID. IP addresses of the GitHub Actions and Render servers | 0 leaks |
| Realtime | Connections and subscriptions | Only service lines about start and stop | 0 leaks |

**Render → service `aap-ai-lawyer` → Logs**

| What to look at | Expected | Seen on 2026-12-30 |
|---|---|---|
| Lines of the run | Only `POST /ask <status> <time>ms`, `GET /warmup …`, `GET /health …` and the start of the service | 10 lines `POST /ask`: 6 x 200, 2 x 401, 2 x 413. Only the method, path, status and time. uvicorn runs with `--no-access-log` |
| The search strings above | 0 findings | No texts of questions |
| `Traceback` | None. If there is one, read it to the end: no question and no token | None |
| `supabase.co`, `generativelanguage` | None: the request lines of the HTTP client are off | None |

**Settings of the live database.** Dashboard → SQL Editor; the query only reads.

```sql
select name, setting from pg_settings
where name in ('log_statement', 'log_min_duration_statement',
               'log_parameter_max_length_on_error', 'pgaudit.log');

select c.relname, c.relrowsecurity as rls,
       has_table_privilege('anon', c.oid, 'select') as anon_select,
       has_table_privilege('authenticated', c.oid, 'truncate') as auth_truncate
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v')
order by 1;
```

| Setting | Expected | Seen |
|---|---|---|
| `log_statement` | `ddl` or `none` | `ddl`, as expected |
| `log_min_duration_statement` | `-1`. With another value Postgres also logs the parameters of slow statements, that is, the texts | `-1`, as expected |
| `log_parameter_max_length_on_error` | `0` | `0`, as expected |
| `pgaudit.log` | `none` or no row | `none`, as expected |
| Tables | The 12 tables of the matrix, `rls` true, the other two columns false | `rls` true for all tables of `public`. The columns `anon_select` and `auth_truncate`: not reported |

A separate search of the Supabase logs for phone numbers and coordinates: 0
findings.

**Total leaks in the live logs: 0. The criterion is met.** The runs send no
U+0000 and no broken JSON with `columns`, so this result does not close
Failure 2.

## Failures

| № | Scenario ID | What went wrong | YouTrack task | Checked again (date, commit, result) |
|---|---|---|---|---|
| 1 | NFR2-N2, row 14 | Realtime sends events about foreign rows to a client without a session | AAP-83 | |
| 2 | NFR3-N2 | The Postgres log keeps a part of a text or a whole phrase if the body has `\u0000` or is broken JSON | AAP-84 | |
| 3 | NFR2-N1, row 35 | A stranger who knows the ID of a request can learn that it is closed; `delete_request` answers 500 for a foreign request | AAP-85 | |

**1. Realtime without a session.** A client with only the publishable key
subscribes to `requests` and `messages` and gets an event for every new message
and every change of a request on the platform. The event holds the table, the
kind of the change and `Error 401: Unauthorized`; `new` and `old` are empty: no
ID, text or status. A filter by request is refused. So the client learns when
and how often people write, but not who. roles.md, Section 3, says that anon
receives nothing. A signed-in client that is not registered receives nothing.
Cause: Realtime sends this error to a subscriber whose role may not read the
table, and accepts the subscription. Seen on the local Realtime 2.181.0, not
checked on the live project.

**2. Text in the Postgres log.** If the JSON of a request holds the character
U+0000, Postgres refuses it and writes a line like
`CONTEXT: JSON data, line 1: ...<the text before the character>\u0000...`. It
keeps about 50 bytes before the character: in the test the last 24 characters
of a long request in Russian, and a whole six-word phrase in `recover_access`. The same line appears for broken JSON sent
with the parameter `columns`. The triggers do not help: the error comes before
them. How likely: the app checks a phrase against the word list, so its own
phrases cannot get there; it does not remove U+0000 from requests and messages.
Whether a phone lets a user paste this character was not checked. The setting
that hides the line (`log_error_verbosity`) cannot be changed by the `postgres`
role.

**3. "request is closed" for a foreign request.** INSERT into `messages` with
the ID of a foreign request gives 42501 while the request is open or does not
exist, but 22023 `request is closed` when it is closed: the trigger
`messages_before_insert` runs before the RLS check. Nothing is written or read.
The ID is a random UUID that only the user and the specialist see, so this
matters mostly for a specialist who no longer has the request.

For the same task (AAP-85), a remark from the review of the live logs: `delete_request`
for a foreign request answers HTTP 500 (`P0002`, `request not found`). 403 or
404 would be correct. This is not a leak: by the code, a foreign request and one
that does not exist give the same error, and nothing is deleted.

## Remarks

Not failures of this task:

- **IP addresses.** The Auth log holds the IP address, and `auth.sessions`
  keeps it with the user agent next to the user ID, for anonymous users too.
  Supabase does this itself. The threat model (A4) accepts that Supabase sees
  IP addresses, but does not say that they are stored next to the account.
- **500 from the AI lawyer.** A question with half of a surrogate pair
  (`\ud800`) and a token with a letter outside ASCII give 500 and a traceback
  instead of 422 and 401. The traceback has neither the question nor the token.
- **Integration checks leave test accounts in the live project.** From the code
  of `mobile/scripts/check-*.mjs`; the scripts are not changed here:

  | Script | `delete_my_account` | Left after a successful run | Left after an exception |
  |---|---|---|---|
  | `check-auth` | Never called | 1 registered account with an open request, 1 not registered | Every account created so far |
  | `check-chat` | Never called | 2 registered | Every account created so far |
  | `check-specialist` | Never called | 1 registered | The account, if already created |
  | `check-deletion` | Called for users A and B at the end, not in `finally`; the result for B is not checked | 1 not registered: client C only signs out | A and B, if not deleted yet, and C |
  | `check-ai` | Called in `finally`, the result is checked | None | None, unless the call itself fails |

  One run of `all` leaves 6 anonymous accounts, 4 of them registered. Two runs
  give 12 and 8, exactly what was counted after the run. A failed check alone
  does not stop a script; an exception does. If the workflow is cancelled or
  times out, even `finally` may not run.

  Registered accounts have no time limit. Their closed requests are deleted 30
  days after closing, but the open request of `check-auth` stays.

  Proposal, for a separate task: in `check-auth`, `check-chat`,
  `check-specialist` and `check-deletion`, put the checks in `try` and call
  `delete_my_account` in `finally` for every registered account, with a check of
  the result, as `check-ai` does. In `check-auth` the account moves from device
  A to device B, so the cleanup must use the client that holds it. Delete the
  registered test accounts that are already there once, by hand.

## After the run

- [x] The local database and its data are deleted (`supabase stop --no-backup`)
- [x] The accounts that Integration checks leave in the live project are
      counted: 12 anonymous accounts in `auth.users` in 24 hours, 8 of them
      registered in `public.users`. `run_retention` deletes the 4 that are not
      registered after 7 days. **The 8 registered ones stay**: see "Remarks"
- [x] The protocol has no real personal data, passwords, codes or phrases

## Conclusion

Access matrix: 384 cells and 6 functions checked, foreign reads and changes: 0.
Scenarios: 11. Passed: 9. Failed: 2. Failure 3 is a side effect of a cell that
itself passed.

Logs: no leaks in Supabase and Render after Integration checks on 2026-12-30.
The log criterion is met. The failures have
separate tasks: AAP-83, AAP-84 and AAP-85.

What this run does not show:

- The access matrix on the live project, and the table privileges there. The
  live settings for logs and `rls` were checked and are as expected. The local
  database is built from the same migrations, but settings changed in the
  dashboard are not in them.
- Failures 1 and 2 on the live project: they were provoked only locally.
- Logcat of a real build, the search of the APK for keys (SEC-N1) and the
  message with HTML in the specialist web (FR5-N5).
