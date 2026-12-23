# Help points in Astana (AAP-54)

**Call status: not called yet.** Every phone and hours below come from the
organisation's own site or a gov.kz page. Nobody has called them yet. The
column «Проверено звонком» is for the person who calls: write the date and
the result («номер работает», «часы другие: …», «не дозвонились»).

**The migration is behind this file.**
`supabase/migrations/20261223120000_help_points_astana.sql` holds the first
11 rows (A1 to A6 and the five «Жанұя» departments D1 to D5). Organisations
A7 to A11 are not in it yet, and the departments must leave it unless a call
confirms their own reception (see "District departments of «Жанұя»"). The
migration will be fixed after the calls.

## Purpose

Help points the app shows in the "Help points" section (FR9): crisis centres,
shelters and support centres in Astana. The rows go into
`public.safe_points` (`is_active = true`, `verified_at` = the date the site
was read).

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
  a point whose address is not published at all.
- A personal mobile of a named head is not used as the phone of a point.
- Coordinates of the public addresses come from OpenStreetMap (Nominatim
  search by the address the organisation gives), rounded to 6 decimals.
- The goal is at least 10 organisations of their own. The district
  departments of «Жанұя» do not count.

## Organisations

All sites were read on **2026-12-23**. Phones are as the page gives them.
«In migration» says whether the row is already in
`20261223120000_help_points_astana.sql`.

| # | Name | Type | Address | Coordinates | Phone | Hours | Source (page with the phone) | Site read | In migration | Проверено звонком |
|---|------|------|---------|-------------|-------|-------|------------------------------|-----------|--------------|-------------------|
| A1 | Кризисный центр «Үміт» акимата города Астаны | crisis_centre | not published (shelter) | — | 8 (7172) 25-32-62, 8 700 125 32 62 | Телефон доверия круглосуточно | https://www.gov.kz/memleket/entities/astana-uzsp/press/news/details/1307001?lang=ru | 2026-12-23 | yes | |
| A2 | Кризисный центр «Komek-Otbasy» фонда «Қорғау-Астана» | crisis_centre | not published (shelter) | — | +7 702 892 97 77 | Горячая линия круглосуточно | https://komek-otbasy.kz/ru/contacts/ | 2026-12-23 | yes | |
| A2a | Офис фонда «Қорғау-Астана» (Komek-Otbasy); same organisation as A2 | support_centre | г. Астана, просп. Абая, 92/3 | 51.163777, 71.467591 | +7 702 892 97 77 | Пн–пт 9:00–18:00 | https://komek-otbasy.kz/ru/contacts/ | 2026-12-23 | yes | |
| A3 | Центр поддержки института семьи «Жанұя» акимата города Астаны | support_centre | г. Астана, район Сарыарка, ул. Бейбітшілік, 14 | 51.170497, 71.421291 | 8 (7172) 72-51-51 | Пн–пт 9:00–18:00, перерыв 13:00–14:00 | https://otbasy-astana.kz/ru/kontakty/ | 2026-12-23 | yes | |
| A4 | Центр поддержки детей и семьи SOS Детской деревни Астана | support_centre | г. Астана, просп. Абылай хана, 40 | 51.151511, 71.489862 | +7 (7172) 35 28 98 | not published | https://sos-kazakhstan.kz/kontakty/ | 2026-12-23 | yes | |
| A5 | Центр поддержки детей, нуждающихся в специальных социальных услугах, акимата города Астаны | shelter | not published (children live there) | — | 8 (7172) 27-09-03 | not published | https://www.gov.kz/article/651?lang=ru | 2026-12-23 | yes | |
| A6 | Центр ресоциализации «Демеу» акимата города Астаны | shelter | г. Астана, ул. Чехоева, 14а | not found, see below | 8 (7172) 53-16-48 | Round-the-clock stay (page); reception hours not published | https://www.gov.kz/org/astana-uzsp/about/structure/organization/leadership/18053/1 | 2026-12-23 | no | |
| A7 | Фонд «Ана үйі», ресурсный центр «Дом мамы» в Астане | shelter | not published (mothers and babies live there) | — | 8 747 311 4030; горячая линия 8 800 080 77 71 | not published | https://dom-mamy.kz/ru/kontakty | 2026-12-23 | no | |
| A8 | Департамент юстиции города Астаны: гарантированная государством юридическая помощь | support_centre | г. Астана, просп. Женис, 15 | 51.167762, 71.413074 | +7 (7172) 58-00-58 | Пн–пт 8:00–17:30, перерыв 12:00–13:30 | https://www.gov.kz/memleket/entities/adilet-astana/contacts?lang=ru | 2026-12-23 | no | |
| A9 | Представитель Уполномоченного по правам человека в городе Астане | support_centre | г. Астана, ул. Женис, 15 | 51.167762, 71.413074 | +7 (7172) 32-25-40 | not published | https://www.gov.kz/memleket/entities/ombudsman-astana/contacts?lang=ru | 2026-12-23 | no | |
| A10 | Городской центр психического здоровья акимата города Астаны | support_centre | г. Астана, ул. Хусейн бен Талал, 7 | 51.081537, 71.415025 | +7 (7172) 33-17-71 | not published | https://www.qpdo.kz/ | 2026-12-23 | no | |

That is **10 organisations** (A1 to A10; A2a is the office of A2, not a
separate organisation). For rows with «not published» hours the migration
writes «Часы работы не опубликованы, уточняйте по телефону» until a call
gives the hours.

What each organisation does, from its page:

- **A1 «Үміт»**: the city crisis centre for victims of domestic violence:
  round-the-clock stay for up to 6 months, 57 places (17 women, 40 children)
  on the gov.kz organisation page (18054); the 2024 news page (757039) says
  70 places, women come with their children.
- **A2 and A2a «Қорғау-Астана» / Komek-Otbasy**: free psychologist, lawyer
  and social worker; a safe shelter for women and children for up to 6
  months (komek-otbasy.kz/ru/). A2 is the shelter, reached by the 24-hour
  hotline; A2a is the foundation's office, open on weekdays.
- **A3 «Жанұя»**: the city family support centre: psychological, social and
  legal help to families in a difficult situation, large, single-parent and
  low-income families.
- **A4 SOS**: helps families in a difficult situation and families with
  foster children.
- **A5**: a city centre that takes in children who need special social
  services (children's homes list on gov.kz).
- **A6 «Демеу»**: a city centre of special social services for people with
  no fixed place to live: round-the-clock stay for up to a year and a night
  stay, 230 places. Its address is public: it is not a shelter for victims
  of violence.
- **A7 «Ана үйі»**: «Дом мамы» resource centres for mothers in a difficult
  situation with a newborn and for mothers about to give up their child:
  accommodation, food, medical, psychological and legal help (paternity,
  documents, alimony) (dom-mamy.kz/en/support-for-women). The site gives
  only the Astana phone, no address; the foundation's legal address is not a
  point of help.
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
departments of A3, not organisations. **They go into the table only if a call
confirms that the department receives people on its own** (where and when).
Until then they do not count toward the 10. They are in the current
migration and will leave it after the calls unless confirmed.

| # | Name | Phone | Hours (of A3) | Source | Site read | In migration | Проверено звонком (свой приём: адрес, часы) |
|---|------|-------|---------------|--------|-----------|--------------|---------------------------------------------|
| D1 | Центр «Жанұя»: отдел социального сопровождения семьи района «Алматы» | 8 (7172) 72-55-23, +7 705 754 85 04 | Пн–пт 9:00–18:00, перерыв 13:00–14:00 | https://otbasy-astana.kz/ru/departaments/ | 2026-12-23 | yes | |
| D2 | Центр «Жанұя»: отдел социального сопровождения семьи района «Байконур» | 8 (7172) 72-55-24, +7 705 754 92 47 | same | https://otbasy-astana.kz/ru/departaments/ | 2026-12-23 | yes | |
| D3 | Центр «Жанұя»: отдел социального сопровождения семьи района «Есиль» | 8 (7172) 72-55-29, +7 705 754 92 48 | same | https://otbasy-astana.kz/ru/departaments/ | 2026-12-23 | yes | |
| D4 | Центр «Жанұя»: отдел социального сопровождения семьи района «Нұра» | 8 (7172) 72-55-32, +7 708 425 30 46 | same | https://otbasy-astana.kz/ru/departaments/ | 2026-12-23 | yes | |
| D5 | Центр «Жанұя»: отдел социального сопровождения семьи района «Сарыарка» | 8 (7172) 72-55-31, +7 705 754 92 45 | same | https://otbasy-astana.kz/ru/departaments/ | 2026-12-23 | yes | |

## Records to check first

These rows have an old page, data that differs between official pages, or a
gap the site does not fill. Call them first.

1. **A1 Үміт, phones and hours differ between official pages.**
   - The gov.kz news page with the 24-hour phone (1307001, 07.10.2026) gives
     the trust phone 25-32-62, 8-700-125-32-62, round the clock, but does not
     name the centre. It is the city social protection department's page
     about the temporary-stay centre for women and children.
   - The gov.kz organisation page of «Үміт» (18054, no date) gives
     48-11-80, 49-78-89 and 8 707 336 20 36. The 2024 gov.kz news page
     (757039, 23.04.2024) gives 48-11-80, 49-78-89.
   - The centre's own site umitastana.kz has empty phone and email fields
     and gives office hours «Дс-Жм 8:30-18:00, Сб-Жс 9:00-18:00», not round
     the clock. The site shows no dates.
   - The migration uses 25-32-62 and 8 700 125 32 62. On the call: which
     numbers are current, and which one answers round the clock.
   - Both gov.kz pages publish the street address. It is not in the table:
     the centre houses women and children (AAP-42).
2. **A2 and A2a Komek-Otbasy / Қорғау-Астана, site partly unfinished.** The
   footer says «© 2020-2026», but the home page statistics show «0» in every
   figure, the blog link returns 404 and there are no dated news. The site
   gives one phone only. The landline +7 7172 30 60 73 appears only outside
   the foundation's site, so it is not used. On the call: whether the hotline
   answers round the clock and whether the office at Abay 92/3 receives
   visitors.
3. **A3 Жанұя.** The gov.kz organisation page (18051) gives one more line,
   72-55-01, besides 72-51-51. The second domain otbasy.astana.kz did not
   open (TLS error); otbasy-astana.kz is current (news up to 06.07.2026).
4. **A4 SOS, no hours.** The contacts page gives the address and phone but no
   hours.
5. **A5 children's centre, no hours and two phones.** gov.kz (updated
   11.02.2026) gives 87172270903. The egov.kz children's homes list (version
   05.07.2024) gives 87785807676 under the name «Центр поддержки детей,
   находящихся в трудной жизненной ситуации», according to the search
   results. egov.kz pages build their text with JavaScript and could not be
   read, so that number was not seen on the page and is not used. The gov.kz
   page publishes the street address; it is not in the table because
   children live there.
6. **A6 Демеу, no coordinates and an undated page.** OpenStreetMap finds the
   street «Илья Чехоев» but not house 14а (its 14А is on Chekhov street, a
   different street), so the coordinates are left empty until someone checks
   the building on a map. The gov.kz page has no date; the other phone on it
   is the head's mobile and is not used. On the call: hours of reception and
   whether women with children are taken in.
7. **A7 Ана үйі, site from 2024.** The footer says «© 2024» and «© 2023»;
   no Astana address and no hours. On the call: whether the Astana «Дом
   мамы» works, whether 8 800 080 77 71 is free and round the clock.
8. **A8 Department of Justice, which phone.** No phone on the page is named
   for guaranteed legal aid. 58-00-58 is the Ministry's «Правовая
   информационная служба» for Astana and Almaty. The head of the department
   for legal services to the population has +7 (7172) 32-85-81, the same
   number the page gives for the press service. The hours on the contacts
   page lost their per-day cells; they read as Mon–Fri 8:00–17:30. On the
   call: which number a victim of violence calls to get a free lawyer.
9. **A9 Ombudsman representative, no hours.** One phone, no reception hours.
   The address «ул. Женис, 15» is the same building as A8, so the
   coordinates are the same.
10. **A10 Mental health centre, phones differ and no crisis line.** Its own
    site qpdo.kz gives only +7 (7172) 33-17-71 and the address. The gov.kz
    list of medical call-centres (607109, 14.02.2024) gives 33-14-06 and
    54-76-17. News name a crisis department trust line 54-76-03, but no
    official page does, so it is not used. On the call: whether there is a
    crisis line and its hours.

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
