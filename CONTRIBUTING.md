# Contribution process

Each team member commits and pushes with their own GitHub account and their own
verified Git email. Do not change author details to impersonate another
contributor or backdate commits.

## One task

1. Take the task in YouTrack and move it to In Progress.
2. Branch from the current `main`: `AAP-43-calculator-login`.
3. Make small commits, one finished change each:
   `feat(AAP-43): add calculator screen`.
   Types: `feat`, `fix`, `test`, `docs`, `chore`, `refactor`, `ci`.
4. Push the branch and open a pull request with the task ID and how the change
   was checked.
5. Another team member reviews and approves.
6. Squash merge, delete the branch, move the task to Done.

A branch contains commits of one person only.

## Rules

- `main` accepts changes only through a reviewed pull request.
- Keys and passwords live in `.env` files and GitHub Secrets. Never commit
  `.env`, real requests or personal data.
- Run the checks of the folder you changed before opening a pull request and
  state any check that was not run.
