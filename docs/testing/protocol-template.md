# Test protocol: <what was checked> (<task ID>)

<!--
Copy this file to docs/testing/protocol-<YYYY-MM-DD>-<task ID>.md and fill in
the copy. One protocol is one run on one commit. The scenario IDs come from
docs/testing.md.

Fictional data only. Never write here: passwords, calculator codes, secret
phrases, account IDs, session tokens, keys, real names, real phone numbers
or phone serial numbers. Never call 102, 112, 111 or 150.
-->

## Run

| | |
|---|---|
| Date and time (UTC+5) | YYYY-MM-DD, HH:MM to HH:MM |
| Commit | full hash from `git rev-parse HEAD` |
| Branch | `main` |
| Tester | team member |
| Task | AAP-NN |
| Build of the app | Expo Go / debug build / APK: EAS build ID and profile / not used |
| Device | emulator: AVD and API level / phone: model and Android version / none |
| Browser (specialist web) | name and version / not used |
| Backend | local database / Supabase project / AI lawyer on Render: deployed commit |
| CI or Integration checks run | link to the run / not used |

## Test data

Everything the scenarios used, so that another person can repeat them. All of
it is made up.

| What | Value |
|---|---|
| Accounts | for example `aap.lawyer@example.com`, one anonymous account created in this run |
| Texts of requests, messages and questions | for example «Тестовое обращение, все данные вымышлены» |
| Trusted contact | for example name «Тест», phone +7 701 000 00 00; the SMS was not sent |
| Other | |

## Results

Result: **pass**, **fail**, **blocked** (could not be run, say why) or
**skipped** (not run on purpose, say why). Write what was really seen in
"Actual result", not "as expected". One row per scenario and device.

| Scenario ID | Steps | Test data | Expected result | Actual result | Result | Evidence |
|---|---|---|---|---|---|---|
| | | | | | | |

Evidence is the output of a command, a link to a CI run or a screenshot with
fictional data. Screens of the platform block screenshots (FLAG_SECURE):
describe in words what was seen.

## Automated checks

Fill in only the rows that were run in this protocol; delete the others.

| Check | Command or workflow | Passed / failed / skipped | Result |
|---|---|---|---|
| Jest | `npm test` in `mobile/` | | |
| Vitest | `npm test` in `admin-web/` | | |
| pytest | `python -m pytest -q tests` in `ai-service/` | | |
| Migrations and pgTAP | CI job `migrations` | | |
| Integration checks | Actions → Integration checks, input `check` | | |

## Failures

| Scenario ID | What went wrong | YouTrack task | Checked again (date, commit, result) |
|---|---|---|---|
| | | | |

## After the run

- [ ] Test accounts and requests created in this run are deleted, or listed
      here as left: …
- [ ] The trusted contact and SMS drafts are deleted from the phone
- [ ] The protocol has no real personal data, passwords, codes or phrases

## Conclusion

Scenarios run: … Passed: … Failed: … Blocked or skipped: …

What this run does not show: …
