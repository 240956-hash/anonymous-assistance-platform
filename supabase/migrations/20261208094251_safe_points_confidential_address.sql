-- AAP-42 fix: crisis centres and shelters in Astana do not publish their
-- address, so that the abuser cannot find the woman; the address is given
-- by phone. Such points have no address and no coordinates: the app shows
-- them in the list with the phone only and never on the map.
alter table public.safe_points alter column address drop not null;
alter table public.safe_points alter column lat drop not null;
alter table public.safe_points alter column lng drop not null;
alter table public.safe_points add constraint safe_points_coordinates_together
  check ((lat is null) = (lng is null));
alter table public.safe_points add constraint safe_points_hidden_address_no_map
  check (address is not null or lat is null);
