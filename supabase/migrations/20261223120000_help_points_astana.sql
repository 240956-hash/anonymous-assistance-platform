-- AAP-54: help points in Astana (FR9). The draft with the source of every
-- row, the date the site was read and the phone check is
-- docs/content/help-points.md; change both together. Crisis centres and
-- shelters that house women and children, and points whose address is not
-- published, have no address and no coordinates (AAP-42). 102, 112, 111 and
-- 150 are on the SOS screen and are not here. Later changes go in a new
-- migration or through the admin, not by editing this one.
--
-- safe_points has no natural key, so a row is inserted only if no point with
-- the same name exists: running the insert again adds nothing.

insert into public.safe_points
  (type, name, address, lat, lng, phone, hours, source, verified_at, is_active)
select v.type::public.safe_point_type, v.name, v.address, v.lat, v.lng,
       v.phone, v.hours, v.source, date '2026-12-23', true
from (values
  ('crisis_centre', 'Кризисный центр «Үміт» акимата города Астаны',
   null, null::double precision, null::double precision,
   '8 (7172) 25-32-62, 8 700 125 32 62', 'Телефон доверия круглосуточно',
   'https://www.gov.kz/memleket/entities/astana-uzsp/press/news/details/1307001?lang=ru'),
  ('crisis_centre', 'Кризисный центр «Komek-Otbasy» фонда «Қорғау-Астана»',
   null, null, null,
   '+7 702 892 97 77', 'Горячая линия круглосуточно',
   'https://komek-otbasy.kz/ru/contacts/'),
  ('support_centre', 'Офис фонда «Қорғау-Астана» (Komek-Otbasy)',
   'г. Астана, просп. Абая, 92/3', 51.163777, 71.467591,
   '+7 702 892 97 77', 'Пн–пт 9:00–18:00',
   'https://komek-otbasy.kz/ru/contacts/'),
  ('support_centre', 'Центр поддержки института семьи «Жанұя» акимата города Астаны',
   'г. Астана, район Сарыарка, ул. Бейбітшілік, 14', 51.170497, 71.421291,
   '8 (7172) 72-51-51', 'Пн–пт 9:00–18:00, перерыв 13:00–14:00',
   'https://otbasy-astana.kz/ru/kontakty/'),
  ('support_centre', 'Центр «Жанұя»: отдел социального сопровождения семьи района «Алматы»',
   null, null, null,
   '8 (7172) 72-55-23, +7 705 754 85 04', 'Пн–пт 9:00–18:00, перерыв 13:00–14:00',
   'https://otbasy-astana.kz/ru/departaments/'),
  ('support_centre', 'Центр «Жанұя»: отдел социального сопровождения семьи района «Байконур»',
   null, null, null,
   '8 (7172) 72-55-24, +7 705 754 92 47', 'Пн–пт 9:00–18:00, перерыв 13:00–14:00',
   'https://otbasy-astana.kz/ru/departaments/'),
  ('support_centre', 'Центр «Жанұя»: отдел социального сопровождения семьи района «Есиль»',
   null, null, null,
   '8 (7172) 72-55-29, +7 705 754 92 48', 'Пн–пт 9:00–18:00, перерыв 13:00–14:00',
   'https://otbasy-astana.kz/ru/departaments/'),
  ('support_centre', 'Центр «Жанұя»: отдел социального сопровождения семьи района «Нұра»',
   null, null, null,
   '8 (7172) 72-55-32, +7 708 425 30 46', 'Пн–пт 9:00–18:00, перерыв 13:00–14:00',
   'https://otbasy-astana.kz/ru/departaments/'),
  ('support_centre', 'Центр «Жанұя»: отдел социального сопровождения семьи района «Сарыарка»',
   null, null, null,
   '8 (7172) 72-55-31, +7 705 754 92 45', 'Пн–пт 9:00–18:00, перерыв 13:00–14:00',
   'https://otbasy-astana.kz/ru/departaments/'),
  ('support_centre', 'Центр поддержки детей и семьи SOS Детской деревни Астана',
   'г. Астана, просп. Абылай хана, 40', 51.151511, 71.489862,
   '+7 (7172) 35 28 98', 'Часы работы не опубликованы, уточняйте по телефону',
   'https://sos-kazakhstan.kz/kontakty/'),
  ('shelter', 'Центр поддержки детей, нуждающихся в специальных социальных услугах, акимата города Астаны',
   null, null, null,
   '8 (7172) 27-09-03', 'Часы работы не опубликованы, уточняйте по телефону',
   'https://www.gov.kz/article/651?lang=ru')
) as v (type, name, address, lat, lng, phone, hours, source)
where not exists (select 1 from public.safe_points s where s.name = v.name);
