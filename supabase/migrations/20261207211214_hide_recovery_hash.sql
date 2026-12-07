-- AAP-41: the app reads only the ID of its own account, never the phrase
-- hash. Only register_user and recover_access use recovery_hash.
revoke select on public.users from authenticated;
grant select (id, public_id, created_at) on public.users to authenticated;
