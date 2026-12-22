-- AAP-76: an admin reads their own row in admins, so the specialist web can
-- open the admin section only for admins (docs/security/roles.md, rule 7).
-- Any other account reads nothing there, nobody reads another admin's row, and
-- only service_role writes the table. The web check only decides what is
-- shown: every admin action is still checked by RLS or by the AI lawyer
-- service.
create policy admins_select_own on public.admins for select to authenticated
  using (user_id = (select auth.uid()));

-- Client roles get only this column, and only for reading. The revoke makes
-- a local database, where the CLI grants everything by default, match the
-- project, where admins had no client privileges.
revoke all on public.admins from anon, authenticated;
grant select (user_id) on public.admins to authenticated;
