# Help points in Astana (AAP-54)

**Call status: called on 2026-12-23.** Every phone and hours come from the
organisation's own site or a gov.kz page and were then checked by a call.
The column «Проверено звонком» gives the result of each call. Where the call
differs from the site, the migration follows the call.

`supabase/migrations/20261223120000_help_points_astana.sql` loads the 10
confirmed rows (A1 to A9 and A2a) into `public.safe_points` with
`is_active = true` and `verified_at = 2026-12-23`. A10 and the «Жанұя»
district departments D1 to D5 are not confirmed and are not in it. This file
and the migration hold the same data: change both together.

## Purpose

Help points the app shows in the "Help points" section (FR9): crisis centres,
shelters and support centres in Astana.

## Rules

- Sources: only the organisation's own site and gov.kz pages. No
  aggregators, 2GIS copies, forums or news. News articles were used only to
  find organisation names, never for data.
- `source` holds the link to the page where the phone is given.
- 102, 112, 111 and 150 are not here: the SOS screen already has them.
- Crisis centres and shelters that house women and children get no address
  and no coordinates (decision AAP-42,
  `20261208094251_safe_points_confidential_address.sql`). The app shows them
  in the list with the phone only and never on the map.
- A personal mobile of a named head is not used as the phone of a point.
- `phone` holds at most 50 characters: at most two numbers go into the
  table; other working numbers stay in this file.
- Coordinates of the public addresses come from OpenStreetMap (Nominatim
  search by the address the organisation gives), rounded to 6 decimals.
  «Демеу» is the exception: its coordinates were given with the call result.
- The goal is at least 10 points of organisations of their own. The district
  departments of «Жанұя» do not count.

## Organisations

All sites were read on **2026-12-23**; all calls were made on
**2026-12-23**. Phone and hours are the values in the migration.

| # | Name | Type | Address | Coordinates | Phone | Hours | Source (page with the phone) | Site read | In migration | Проверено звонком |
|---|------|------|---------|-------------|-------|-------|------------------------------|-----------|--------------|-------------------|
| A1 | Кризисный центр «Үміт» акимата города Астаны | crisis_centre | not published (shelter) | — | 8 (7172) 25-32-62, 8 700 125 32 62 | Пн–пт 9:00–18:00, перерыв 13:00–14:00 | https://www.gov.kz/memleket/entities/astana-uzsp/press/news/details/1307001?lang=ru | 2026-12-23 | yes | 2026-12-23: all five numbers work (also 48-11-80, 49-78-89, 8 707 336 20 36); hours Mon–Fri 9–18, break 13–14 |
| A2 | Кризисный центр «Komek-Otbasy» фонда «Қорғау-Астана» | crisis_centre | not published (shelter) | — | +7 702 892 97 77 | Горячая линия круглосуточно | https://komek-otbasy.kz/ru/contacts/ | 2026-12-23 | yes | 2026-12-23: hotline works round the clock |
| A2a | Офис фонда «Қорғау-Астана» (Komek-Otbasy) | support_centre | г. Астана, просп. Абая, 92/3 | 51.163777, 71.467591 | +7 702 892 97 77 | Пн–пт 9:00–18:00, перерыв 13:00–14:00 | https://komek-otbasy.kz/ru/contacts/ | 2026-12-23 | yes | 2026-12-23: the office receives people Mon–Fri 9–18, break 13–14 |
| A3 | Центр поддержки института семьи «Жанұя» акимата города Астаны | support_centre | г. Астана, район Сарыарка, ул. Бейбітшілік, 14 | 51.170497, 71.421291 | 8 (7172) 72-51-51 | Пн–пт 9:00–18:00, перерыв 13:00–14:00 | https://otbasy-astana.kz/ru/kontakty/ | 2026-12-23 | yes | 2026-12-23: number works; hours Mon–Fri 9–18, break 13–14 |
| A4 | Центр поддержки детей и семьи SOS Детской деревни Астана | support_centre | г. Астана, просп. Абылай хана, 40 | 51.151511, 71.489862 | +7 (7172) 35 28 98 | Пн–пт 9:00–18:00, перерыв 13:00–14:00 | https://sos-kazakhstan.kz/kontakty/ | 2026-12-23 | yes | 2026-12-23: hours Mon–Fri 9–18, break 13–14 |
| A5 | Центр поддержки детей, нуждающихся в специальных социальных услугах, акимата города Астаны | shelter | not published (children live there) | — | 8 (7172) 27-09-03, 8 778 580 76 76 | Пн–пт 9:00–18:00, перерыв 13:00–14:00 | https://www.gov.kz/article/651?lang=ru | 2026-12-23 | yes | 2026-12-23: both numbers work; hours Mon–Fri 9–18, break 13–14 |
| A6 | Центр ресоциализации «Демеу» акимата города Астаны | shelter | г. Астана, ул. Чехоева, 14а | 51.196974, 71.460807 | 8 (7172) 53-16-48 | Пн–пт 9:00–18:00, перерыв 13:00–14:00 | https://www.gov.kz/org/astana-uzsp/about/structure/organization/leadership/18053/1 | 2026-12-23 | yes | 2026-12-23: takes in women with children; hours Mon–Fri 9–18, break 13–14; coordinates given with the call result |
| A7 | Фонд «Ана үйі»: ресурсный центр «Дом мамы» в Астане | shelter | not published (mothers and babies live there) | — | 8 800 080 77 71, 8 747 311 4030 | Пн–пт 9:00–18:00, перерыв 13:00–14:00 | https://dom-mamy.kz/ru/kontakty | 2026-12-23 | yes | 2026-12-23: works in Astana; hotline 8 800 080 77 71 is free; hours Mon–Fri 9–18, break 13–14 |
| A8 | Департамент юстиции города Астаны: бесплатная юридическая помощь | support_centre | г. Астана, просп. Женис, 15 | 51.167762, 71.413074 | +7 (7172) 58-00-58 | Пн–пт 9:00–18:00, перерыв 13:00–14:00 | https://www.gov.kz/memleket/entities/adilet-astana/contacts?lang=ru | 2026-12-23 | yes | 2026-12-23: the number for free legal aid is 58-00-58; hours Mon–Fri 9–18, break 13–14 |
| A9 | Представитель Уполномоченного по правам человека в городе Астане | support_centre | г. Астана, ул. Женис, 15 | 51.167762, 71.413074 | +7 (7172) 32-25-40 | Пн–пт 9:00–18:00, перерыв 13:00–14:00 | https://www.gov.kz/memleket/entities/ombudsman-astana/contacts?lang=ru | 2026-12-23 | yes | 2026-12-23: number works; hours Mon–Fri 9–18, break 13–14 |
| A10 | Городской центр психического здоровья акимата города Астаны | support_centre | г. Астана, ул. Хусейн бен Талал, 7 | 51.081537, 71.415025 | +7 (7172) 33-17-71 | not published | https://www.qpdo.kz/ | 2026-12-23 | no | не подтверждено звонком |

A2a is the office of A2, a separate row of the same organisation. The table
holds 10 rows of 9 organisations; with A10 confirmed later it would be 10
organisations.

What each organisation does, from its page:

- **A1 «Үміт»**: the city crisis centre for victims of domestic violence:
  round-the-clock stay for up to 6 months, 57 places (17 women, 40 children)
  on the gov.kz organisation page (18054); the 2024 news page (757039) says
  70 places, women come with their children.
- **A2 and A2a «Қорғау-Астана» / Komek-Otbasy**: free psychologist, lawyer
  and social worker; a safe shelter for women and children for up to 6
  months (komek-otbasy.kz/ru/). A2 is the shelter, reached by the 24-hour
  hotline; A2a is the foundation's office.
- **A3 «Жанұя»**: the city family support centre: psychological, social and
  legal help to families in a difficult situation, large, single-parent and
  low-income families.
- **A4 SOS**: helps families in a difficult situation and families with
  foster children.
- **A5**: a city centre that takes in children who need special social
  services (children's homes list on gov.kz).
- **A6 «Демеу»**: a city centre of special social services for people with
  no fixed place to live: round-the-clock stay for up to a year and a night
  stay, 230 places; by the call, it takes in women with children. Its
  address is public: it is not a shelter for victims of violence.
- **A7 «Ана үйі»**: «Дом мамы» resource centres for mothers in a difficult
  situation with a newborn and for mothers about to give up their child:
  accommodation, food, medical, psychological and legal help (paternity,
  documents, alimony) (dom-mamy.kz/en/support-for-women).
- **A8 Department of Justice**: organises guaranteed free legal aid in
  Astana; victims of violence are among those entitled (gov.kz news 904620,
  18.12.2024). The 2026 list of advocates in this system is on gov.kz
  (documents/details/991079).
- **A9 Ombudsman representative**: takes complaints about violations of
  human rights in Astana; complaints also online via eotinish.kz.
- **A10 Mental health centre**: the city psychiatric centre.

## District departments of «Жанұя» (not counted)

The «Жанұя» site lists five district departments of family support with
their own phones, but with no address and no hours of their own. They are
departments of A3, not organisations. They go into the table only if a call
confirms that the department receives people on its own. None was
confirmed, so none is in the migration.

| # | Name | Phone | Hours (of A3) | Source | Site read | In migration | Проверено звонком (свой приём: адрес, часы) |
|---|------|-------|---------------|--------|-----------|--------------|---------------------------------------------|
| D1 | Центр «Жанұя»: отдел социального сопровождения семьи района «Алматы» | 8 (7172) 72-55-23, +7 705 754 85 04 | Пн–пт 9:00–18:00, перерыв 13:00–14:00 | https://otbasy-astana.kz/ru/departaments/ | 2026-12-23 | no | не подтверждено звонком |
| D2 | Центр «Жанұя»: отдел социального сопровождения семьи района «Байконур» | 8 (7172) 72-55-24, +7 705 754 92 47 | same | https://otbasy-astana.kz/ru/departaments/ | 2026-12-23 | no | не подтверждено звонком |
| D3 | Центр «Жанұя»: отдел социального сопровождения семьи района «Есиль» | 8 (7172) 72-55-29, +7 705 754 92 48 | same | https://otbasy-astana.kz/ru/departaments/ | 2026-12-23 | no | не подтверждено звонком |
| D4 | Центр «Жанұя»: отдел социального сопровождения семьи района «Нұра» | 8 (7172) 72-55-32, +7 708 425 30 46 | same | https://otbasy-astana.kz/ru/departaments/ | 2026-12-23 | no | не подтверждено звонком |
| D5 | Центр «Жанұя»: отдел социального сопровождения семьи района «Сарыарка» | 8 (7172) 72-55-31, +7 705 754 92 45 | same | https://otbasy-astana.kz/ru/departaments/ | 2026-12-23 | no | не подтверждено звонком |

## Where the call differs from the site

1. **A1 Үміт.** The gov.kz news page (1307001, 07.10.2026) calls 25-32-62
   and 8-700-125-32-62 a round-the-clock trust phone, and umitastana.kz gives
   office hours «Дс-Жм 8:30-18:00, Сб-Жс 9:00-18:00». The call gave Mon–Fri
   9–18 with a break 13–14; the migration uses the call. All five numbers
   from gov.kz pages work (25-32-62, 8 700 125 32 62 from 1307001; 48-11-80,
   49-78-89, 8 707 336 20 36 from the organisation page 18054); only the
   first two fit into `phone`. The own site has empty phone fields.
2. **A2a office.** The site says «по будням с 9:00 до 18:00»; the call added
   the break 13–14.
3. **A5 children's centre.** gov.kz (updated 11.02.2026) gives only
   8 (7172) 27-09-03. The second number 8 778 580 76 76 is from the egov.kz
   children's homes list (version 05.07.2024), seen only in search results
   because egov.kz builds its text with JavaScript; the call confirmed it.
4. **A6 Демеу.** OpenStreetMap does not find house 14а on «Илья Чехоев»
   street; the coordinates come with the call result. The gov.kz page says
   round-the-clock stay; reception is Mon–Fri 9–18 by the call.
5. **A7 Ана үйі.** The site (footer «© 2024») gives no Astana address and no
   hours; the call confirmed the Astana centre and the free hotline.
6. **A8 Department of Justice.** The contacts page gives Mon–Fri
   8:00–17:30 with a break 12:00–13:30 and does not name a number for
   guaranteed legal aid; 58-00-58 is the Ministry's «Правовая информационная
   служба» for Astana and Almaty. The call confirmed 58-00-58 and gave
   Mon–Fri 9–18, break 13–14; the migration uses the call.
7. **A9 Ombudsman representative.** The page gives no hours; the call gave
   Mon–Fri 9–18, break 13–14. Same building as A8, so the same coordinates.
8. **A10 Mental health centre, not confirmed.** Its own site gives
   +7 (7172) 33-17-71; the gov.kz list of medical call-centres (607109,
   14.02.2024) gives 33-14-06 and 54-76-17; news name a crisis line
   54-76-03 that no official page gives.
9. **A3 Жанұя.** The gov.kz organisation page (18051) gives one more line,
   72-55-01; the call confirmed 72-51-51. The second domain otbasy.astana.kz
   did not open (TLS error).

## Found but not included

- **Центры социального обслуживания «Жансая», «Нұрлы жүрек», «Жәрдем»,
  «Шарапат», «Қамқор» and the rehabilitation centre** (subordinate to the
  city social protection department): they serve people with disabilities
  and the elderly, not victims of violence; «Қамқор» and the rehabilitation
  centre are outside Astana.
- **Уполномоченный по правам ребёнка в Астане**: the regional contacts
  appear only in news, not on an official page that could be read.
- **Union of crisis centres (telefon150.kz)**: the domain now shows a
  casino site. The Union is in Almaty; its line 150 is in SOS.
- **NeMolchi.kz**: a national foundation; news report it stopped its
  hotline.
- **Kazakhstan International Bureau for Human Rights**: legal help mainly
  for refugees; its Astana phones are only on a UNHCR page, not on its own
  site.
- **TEGIN KENES legal clinic (Maqsut Narikbayev University)**: online
  consultations; no official page with a phone was found.
- **Police units for the protection of women from violence**: police, not a
  help point; 102 is already in SOS.
