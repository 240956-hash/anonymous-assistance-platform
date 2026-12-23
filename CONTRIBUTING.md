# Contribution process

Each team member commits and pushes with their own GitHub account and their own
verified Git email. Do not change author details to impersonate another
contributor or backdate commits.

## One task

1. Take the task in YouTrack and move it to In Progress.
2. Branch from the current `main`: `AAP-66-calculator-login`.
3. Make small commits, one finished change each:
   `feat(AAP-66): add calculator screen`.
   Types: `feat`, `fix`, `test`, `docs`, `chore`, `refactor`, `ci`.
4. Push the branch and open a pull request with the task ID and how the change
   was checked.
5. Another team member reviews and approves.
6. Squash merge, delete the branch, move the task to Done.

A branch contains commits of one person only.

## Checks

Every pull request to `main` runs `.github/workflows/ci.yml`. Its four jobs
appear as checks in the pull request:

| Check | What it runs |
|---|---|
| `mobile` | ESLint, `tsc --noEmit` and the Jest unit tests in `mobile/__tests__` |
| `admin-web` | oxlint, the Vitest unit tests, then `tsc -b` and the Vite build (`npm run build`) |
| `ai-service` | pytest, with only `requirements-test.txt` installed |
| `migrations` | every file in `supabase/migrations`, applied to an empty local database by the Supabase CLI |

The checks use no secrets and do not touch the live Supabase project. To run
them locally (Node 24, Python 3, Supabase CLI and Docker):

```sh
cd mobile && npm ci && npm run lint && npx tsc --noEmit && npm test
cd admin-web && npm ci && npm run lint && npm test && npm run build
cd ai-service && pip install -r requirements-test.txt && python -m pytest -q tests
supabase db start               # from the repository root
supabase stop --no-backup       # deletes the local database, so the next start
                                # applies all migrations from scratch again
```

The integration checks against the live project (`mobile/scripts/check-*.mjs`)
create test accounts, so they are not run on pull requests. Run them by hand:
Actions → Integration checks → Run workflow. The secrets they need are listed
in `README.md`.

A failing check blocks the merge only once the repository owner requires it:
Settings → Branches → branch protection rule for `main` (or Settings → Rules →
Rulesets) → Require status checks to pass, with `mobile`, `admin-web`,
`ai-service` and `migrations` selected. A check can be selected after it has run at least once.

## Rules

- `main` accepts changes only through a reviewed pull request.
- Keys and passwords live in `.env` files and GitHub Secrets. Never commit
  `.env`, real requests or personal data.
- Run the checks of the folder you changed before opening a pull request and
  state any check that was not run.
