# Help points in Astana (AAP-54)

**Call status: not called yet.** Every phone and hours below come from the
organisation's own site or a gov.kz page. Nobody has called them yet. The
column «Проверено звонком» is for the person who calls: write the date and
the result («номер работает», «часы другие: …», «не дозвонились»). If a call
shows a mistake, fix it in a new migration, not in
`20261223120000_help_points_astana.sql`.

## Purpose

Help points the app shows in the "Help points" section (FR9): crisis centres,
shelters and support centres in Astana. The rows are loaded into
`public.safe_points` by
`supabase/migrations/20261223120000_help_points_astana.sql`
(`is_active = true`, `verified_at` = the date the site was read). This file
and the migration hold the same data: change both together.

## Rules

- Sources: only the organisation's own site and gov.kz pages. No
  aggregators, 2GIS copies, forums or news. News articles were used only to
  find organisation names, never for data.
- `source` holds the link to the page where the phone is given.
- 102, 112, 111 and 150 are not here: the SOS screen already has them.
- Crisis centres and shelters that do not publish where women and children
  live get no address and no coordinates (decision AAP-42,
  `20261208094251_safe_points_confidential_address.sql`). The app shows them
  in the list with the phone only and never on the map. The same applies to
  a point whose address is not published at all (rows 5 to 9).
- Coordinates of the public addresses come from OpenStreetMap (Nominatim
  search by the address the organisation gives), rounded to 6 decimals.

## Help points

All sites were read on **2026-12-23**. Phones are as the page gives them.

| # | Name | Type | Address | Coordinates | Phone | Hours | Source (page with the phone) | Site read | Проверено звонком |
|---|------|------|---------|-------------|-------|-------|------------------------------|-----------|-------------------|
| 1 | Кризисный центр «Үміт» акимата города Астаны | crisis_centre | not published (shelter) | — | 8 (7172) 25-32-62, 8 700 125 32 62 | Телефон доверия круглосуточно | https://www.gov.kz/memleket/entities/astana-uzsp/press/news/details/1307001?lang=ru | 2026-12-23 | |
| 2 | Кризисный центр «Komek-Otbasy» фонда «Қорғау-Астана» | crisis_centre | not published (shelter) | — | +7 702 892 97 77 | Горячая линия круглосуточно | https://komek-otbasy.kz/ru/contacts/ | 2026-12-23 | |
| 3 | Офис фонда «Қорғау-Астана» (Komek-Otbasy) | support_centre | г. Астана, просп. Абая, 92/3 | 51.163777, 71.467591 | +7 702 892 97 77 | Пн–пт 9:00–18:00 | https://komek-otbasy.kz/ru/contacts/ | 2026-12-23 | |
| 4 | Центр поддержки института семьи «Жанұя» акимата города Астаны | support_centre | г. Астана, район Сарыарка, ул. Бейбітшілік, 14 | 51.170497, 71.421291 | 8 (7172) 72-51-51 | Пн–пт 9:00–18:00, перерыв 13:00–14:00 | https://otbasy-astana.kz/ru/kontakty/ | 2026-12-23 | |
| 5 | Центр «Жанұя»: отдел социального сопровождения семьи района «Алматы» | support_centre | not published | — | 8 (7172) 72-55-23, +7 705 754 85 04 | Пн–пт 9:00–18:00, перерыв 13:00–14:00 | https://otbasy-astana.kz/ru/departaments/ | 2026-12-23 | |
| 6 | Центр «Жанұя»: отдел социального сопровождения семьи района «Байконур» | support_centre | not published | — | 8 (7172) 72-55-24, +7 705 754 92 47 | Пн–пт 9:00–18:00, перерыв 13:00–14:00 | https://otbasy-astana.kz/ru/departaments/ | 2026-12-23 | |
| 7 | Центр «Жанұя»: отдел социального сопровождения семьи района «Есиль» | support_centre | not published | — | 8 (7172) 72-55-29, +7 705 754 92 48 | Пн–пт 9:00–18:00, перерыв 13:00–14:00 | https://otbasy-astana.kz/ru/departaments/ | 2026-12-23 | |
| 8 | Центр «Жанұя»: отдел социального сопровождения семьи района «Нұра» | support_centre | not published | — | 8 (7172) 72-55-32, +7 708 425 30 46 | Пн–пт 9:00–18:00, перерыв 13:00–14:00 | https://otbasy-astana.kz/ru/departaments/ | 2026-12-23 | |
| 9 | Центр «Жанұя»: отдел социального сопровождения семьи района «Сарыарка» | support_centre | not published | — | 8 (7172) 72-55-31, +7 705 754 92 45 | Пн–пт 9:00–18:00, перерыв 13:00–14:00 | https://otbasy-astana.kz/ru/departaments/ | 2026-12-23 | |
| 10 | Центр поддержки детей и семьи SOS Детской деревни Астана | support_centre | г. Астана, просп. Абылай хана, 40 | 51.151511, 71.489862 | +7 (7172) 35 28 98 | not published: «Часы работы не опубликованы, уточняйте по телефону» | https://sos-kazakhstan.kz/kontakty/ | 2026-12-23 | |
| 11 | Центр поддержки детей, нуждающихся в специальных социальных услугах, акимата города Астаны | shelter | not published (children live there) | — | 8 (7172) 27-09-03 | not published: «Часы работы не опубликованы, уточняйте по телефону» | https://www.gov.kz/article/651?lang=ru | 2026-12-23 | |

What each point does, from its page:

- **1 «Үміт»**: the city crisis centre for women and children who suffered
  domestic violence, 70 places, women come with their children
  (gov.kz/org/astana-uzsp/press/news/details/757039). The page with the phone
  (1307001) describes temporary-stay special social services for women and
  children facing family violence and gives the round-the-clock trust phone.
- **2 and 3 «Қорғау-Астана» / Komek-Otbasy**: free psychologist, lawyer and
  social worker; a safe shelter for women and children for up to 6 months
  (komek-otbasy.kz/ru/). Row 2 is the shelter, reached by the 24-hour
  hotline; row 3 is the foundation's office, open on weekdays.
- **4 to 9 «Жанұя»**: the city family support centre: psychological, social
  and legal help to families in a difficult situation. Rows 5 to 9 are its
  district departments of family support with their own phones.
- **10 SOS**: helps families in a difficult situation and families with
  foster children (sos-kazakhstan.kz).
- **11**: a city centre that takes in children who need special social
  services (children's homes list on gov.kz).

## Records to check first

These rows have an old page, data that differs between official pages, or a
gap the site does not fill. Call them first.

1. **Үміт, phone and hours differ between official pages.**
   - The gov.kz page with the phone (1307001, dated 07.10.2026) gives the
     trust phone 25-32-62, 8-700-125-32-62, round the clock, but does not
     name the centre. It is the city social protection department's page
     about the temporary-stay centre for women and children; «Үміт» is the
     only city crisis centre in Astana.
   - The gov.kz page that names «Үміт» (757039, dated 23.04.2024, two and a
     half years old) gives other numbers: 48-11-80, 49-78-89.
   - The centre's own site umitastana.kz has empty phone and email fields
     (the labels «Байланыс», «Қабылдау», «Сенім телефондары» have no values)
     and gives office hours «Дс-Жм 8:30-18:00, Сб-Жс 9:00-18:00», not round
     the clock. The site shows no dates.
   - The 2024 page publishes the street address. It is not in the table:
     the centre houses women and children (AAP-42).
   - On the call: which number is the trust phone now, and whether it
     answers round the clock.
2. **Komek-Otbasy / Қорғау-Астана, site partly unfinished.** The footer says
   «© 2020-2026», but the home page statistics show «0» in every figure, the
   blog link returns 404 and there are no dated news. The site gives one
   phone only. The landline +7 7172 30 60 73 appears only outside the
   foundation's site, so it is not used. On the call: whether the hotline
   answers round the clock and whether the office at Abay 92/3 receives
   visitors.
3. **Жанұя district departments (rows 5 to 9), no address and no own
   hours.** The site lists the departments with phones only. The hours are
   the centre's hours from the contacts page. The second domain
   otbasy.astana.kz did not open (TLS error); otbasy-astana.kz is current
   (news up to 06.07.2026). On the call: where each department receives
   people and whether the hours are the same.
4. **SOS (row 10), no hours.** The contacts page gives the address and phone
   but no hours.
5. **Children's centre (row 11), no hours and two phones.** gov.kz (updated
   11.02.2026) gives 87172270903. The egov.kz children's homes list (version
   05.07.2024) gives 87785807676 under the name «Центр поддержки детей,
   находящихся в трудной жизненной ситуации», according to the search
   results. egov.kz pages build their text with JavaScript and could not be
   read, so that number was not seen on the page and is not used. The gov.kz page publishes the
   street address; it is not in the table because children live there.

## Found but not included

- **Городской центр психического здоровья акимата города Астаны**
  (qpdo.kz): the site gives only the reception phone +7 (7172) 33-17-71 and
  the address ul. Хусейн бен Талал, 7, with no crisis line and no hours. It
  is a psychiatric hospital, not a help point for violence. Can be added
  after a call if a crisis line is confirmed.
- **Центр социального обслуживания «Камкор»**: on the same gov.kz page as
  «Үміт», but it is for adults with psychoneurological diseases and is
  outside Astana (Akmola region).
- **«Ана үйі»** (mothers in a difficult situation): no official site found;
  the contacts come only from catalogues.
- **NeMolchi.kz**: a national foundation, not a point in Astana.
- **Police units for the protection of women from violence**: police, not a
  help point; 102 is already in SOS.
