-- AAP-82: the admin no longer deletes specialists rows. The admin section only
-- switches a specialist off (is_active), which hands their open requests to
-- another specialist (specialists_reassign). Deleting the row instead sets
-- requests.specialist_id to null (on delete set null) and leaves the open
-- requests without a specialist. service_role keeps DELETE, and deleting an
-- auth account still removes its specialists row (FK cascade).
drop policy specialists_delete_admin on public.specialists;
revoke delete on public.specialists from authenticated;
