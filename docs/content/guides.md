# Guides for five situations (AAP-55)

**Review status: специалистом не проверено.** A crisis centre specialist
has not checked these texts. The migration publishes them
(`is_published = true`), but **a specialist must check them before the app
is used by real people**. When one does, write their name, organisation and
the date here and in the AAP-55 comment, and put their corrections in a new
migration.

## Purpose

Short steps the app shows in the "Guides" section (FR10) for five situations.
The texts are loaded into `public.guides` by
`supabase/migrations/20261222130000_guides_content.sql` (language `ru`,
`is_published = true`). This file and the migration hold the same text:
change both together.

## How the texts were written

- Every step comes from a crisis service's safety plan or an official
  Kazakhstan page listed below. The letters after a step name its sources.
  The one exception is guide 2: see its note.
- Calm imperative, addressed as «вы» like the rest of the app. No blame and
  no "why didn't you leave".
- Safety first: no step asks to argue, resist or confront the abuser. Calling
  for help is always "if it is safe".
- Numbers: 102 police, 112 single emergency service, 103 ambulance, 111
  family, women and children contact centre, 150 helpline. For 111 and 150
  the texts say only what gov.kz says now (E, F).
- No legal advice: reports, protection orders and court are for the AI
  lawyer and the lawyer specialists.
- The schema allows 3 to 7 non-empty steps and a source of up to 300
  characters (`20261207215736_content_tables.sql`).

## Sources

All pages were opened and read on **2026-12-22**.

| Id | Source | Link | Date on the page |
|----|--------|------|------------------|
| A | Women's Aid Federation of England, "I want to leave my relationship safely", section "Making a safety plan" | https://www.womensaid.org.uk/?p=20510 | none |
| B | Women's Aid (Ireland), "Safety Planning" | https://www.womensaid.ie/get-help/your-rights-options/safety-planning/ | none |
| C | National Domestic Violence Hotline (USA), "Safety Planning While Living with an Abusive Partner" | https://www.thehotline.org/resources/safety-planning-while-living-with-an-abusive-partner/ | none |
| D | UN Women, "FAQs: The signs of relationship abuse and how to help" | https://www.unwomen.org/en/articles/faqs/faqs-the-signs-of-relationship-abuse-and-how-to-help | 23.11.2026 |
| E | gov.kz, «Что делать в случае бытового насилия?» | https://www.gov.kz/situations/677/1395?lang=ru | updated 16.10.2026 |
| F | gov.kz, «Кризисные центры» | https://www.gov.kz/situations/677/1396?lang=ru | updated 07.10.2026 |
| G | gov.kz, «Куда обращаться в случае бытового насилия в Казахстане?» | https://www.gov.kz/situations/677/intro?lang=ru | none |
| H | UN Women, Spotlight Initiative Central Asia, «Рядом с тобой» | https://ru.endgbv-ca.org/the-person-next-to-you | none |

What each source gives:

- **A**: the safest place near an exit and a phone; avoid the kitchen and
  rooms where you can be trapped; keep the phone charged; ask neighbours to
  call the police; teach children to call the emergency number and say their
  name, address and phone; rehearse the escape plan with children; leave when
  the partner is not around; an emergency bag kept at a friend's; avoid
  mutual friends; keep the new address to yourself; change passwords and turn
  off location only after leaving, because doing it earlier can make the
  abuse worse.
- **B**: get out if you can, otherwise go to a lower risk area; get to a room
  with a phone; avoid the kitchen and small rooms; alert a friend or
  neighbour; a code word for children, friends and neighbours; an escape
  route taught to children; children's belongings ready; decide where you
  will go; leave money, keys and copies of documents with someone you trust;
  what to take (ID, birth certificates, medication, children's toys); "do
  not worry if you cannot take anything with you"; save threatening messages
  and keep a record with the date and time.
- **C**: move to safe areas with an exit before arguments escalate; children
  should not get involved and need a signal for getting help or leaving; if
  violence is unavoidable, curl into a ball in a corner and protect the face
  and head; plausible reasons to leave the house; tell trusted friends and
  neighbours.
- **D**: code words, sentences or emojis agreed with a trusted person; keep a
  phone charged; several plausible reasons to leave home (the pharmacy, the
  shop); call the police if your life is in danger and it is safe to call.
- **E**: 102 police; 103 ambulance if injured; 111 «по вопросам семьи,
  защиты прав женщин и детей работает круглосуточно» and gives
  «консультационную, психологическую и организационную помощь»; information
  about crisis centres «можно уточнить по номеру 111».
- **F**: crisis centres give free temporary accommodation (up to a month,
  can be extended), psychological and legal help; «Обратитесь за помощью по
  номерам: 102 (полиция), 111 (контакт-центр по защите семьи и детей) или
  150 (телефон доверия)». This is all the guides say about 150.
- **G**: when life or health is threatened, contact the police at once.
- **H**: «Если вы в опасности — позвоните»: 102 police, 112 single
  emergency service, 103 ambulance, all 24/7. Only 112 is taken from here;
  what the page says about 111 is not used.

Read but not used: the 2020 memo of the National Commission for Women and
Family and Demographic Policy and UNFPA (kazakhstan.unfpa.org). Its details
about line 150 are older than gov.kz and its website is no longer the
helpline's, so the guides follow gov.kz instead.

## 1. Агрессор рядом (`abuser_nearby`)

1. Если вам угрожает опасность и вы можете уйти, уйдите из дома и позвоните в полицию: 102 или 112. — B, D, G, E, H
2. Если уйти нельзя, перейдите туда, где есть выход и телефон. Если ссора нарастает, сделайте это заранее. — A, B, C
3. Не заходите на кухню, в ванную, кладовку и другие тесные комнаты: там есть ножи и другие опасные предметы или оттуда трудно выйти. — A, B
4. Держите телефон при себе и заряженным. — A, D
5. Если можете, подайте знак близкому человеку или соседу условным словом или сообщением, о котором договорились заранее. — B, D
6. Если удара не избежать, отойдите в угол, сожмитесь и закройте руками голову и лицо. — C
7. Когда будете в безопасности: при травмах вызовите скорую — 103, за помощью звоните 111 или на телефон доверия 150. — E, F

Source in the database: «Планы безопасности Women's Aid (womensaid.org.uk/?p=20510, womensaid.ie) и National Domestic Violence Hotline (thehotline.org); номера: gov.kz/situations/677/1395 и /1396, ru.endgbv-ca.org/the-person-next-to-you»

## 2. Вас заперли (`locked_in`)

**No dedicated source.** None of the sources has a section for being locked
in. These steps are collected from the general safety plans (A, B, D) and
the Kazakhstan numbers (E, F, H): the parts that still apply when you cannot
leave. The specialist should check this guide first.

1. Если звонить безопасно, позвоните 102 или 112 и назовите адрес. — E, H, D; the address: A (what children practise saying)
2. Если говорить вслух опасно, напишите близкому человеку или соседу условное слово или сообщение и попросите вызвать полицию. — B, D, A
3. Если агрессора нет рядом, дайте знать соседям, что вам нужна помощь, и попросите вызвать полицию. — B, A
4. Если можете выбирать, где оставаться, выберите комнату с телефоном, подальше от кухни и опасных предметов. — B, A
5. Берегите заряд телефона и держите его при себе. — A, D
6. Когда опасность минует, позвоните 111: там окажут психологическую помощь и подскажут, где найти кризисный центр. Можно позвонить и на телефон доверия 150. — E, F

Source in the database: «Планы безопасности Women's Aid (womensaid.org.uk/?p=20510, womensaid.ie) и ООН-Женщины (unwomen.org); номера: gov.kz/situations/677/1395 и /1396, ru.endgbv-ca.org/the-person-next-to-you»

## 3. Рядом ребёнок (`child_nearby`)

1. Заранее объясните детям: во время ссоры не вмешиваться, а уйти в безопасное место или позвать на помощь. — C
2. Договоритесь с детьми об условном слове: услышав его, они уходят из дома или зовут на помощь. — B, C
3. Научите детей звонить 102 или 112 и называть имя, адрес и номер телефона. Потренируйтесь вместе. — A; numbers: E, H
4. Продумайте путь выхода из дома и отрепетируйте его с детьми. — A, B
5. Держите наготове вещи детей: свидетельства о рождении, лекарства, любимую игрушку. — B, A
6. За помощью для себя и детей звоните 111 — контакт-центр по вопросам семьи, женщин и детей, работает круглосуточно. Можно позвонить и на телефон доверия 150. — E, F

Source in the database: «Планы безопасности National Domestic Violence Hotline (thehotline.org) и Women's Aid (womensaid.ie, womensaid.org.uk/?p=20510); номера: gov.kz/situations/677/1395 и /1396, ru.endgbv-ca.org/the-person-next-to-you»

## 4. Угрожают физической расправой (`threatened`)

1. Если угрозу могут исполнить прямо сейчас, уйдите в безопасное место, если можете, и позвоните 102 или 112. — D, G, B, E, H
2. Если напряжение растёт, не ждите вспышки: заранее перейдите туда, где есть выход и телефон, или уйдите из дома. — C, A
3. Сохраняйте угрозы: сообщения, голосовые, скриншоты. Записывайте дату, время и что было сказано. Храните копии там, где агрессор их не найдёт. — B, A
4. Расскажите о происходящем человеку, которому доверяете, и договоритесь об условном слове на случай опасности. — D, C, B
5. Заранее решите, куда пойдёте, если придётся срочно уйти: к близким или в кризисный центр. — B, F
6. Позвоните 111: там окажут психологическую помощь и подскажут, где найти кризисный центр. Можно позвонить и на телефон доверия 150. — E, F

Source in the database: «ООН-Женщины (unwomen.org), планы безопасности Women's Aid (womensaid.ie, womensaid.org.uk/?p=20510) и National Domestic Violence Hotline (thehotline.org); номера: gov.kz/situations/677/1395 и /1396»

## 5. Нужно незаметно уйти из дома (`leave_unnoticed`)

1. Выберите время, когда агрессора нет рядом. — A
2. Заранее решите, куда пойдёте: к человеку, которому доверяете, или в кризисный центр. Где найти ближайший центр, подскажут по номеру 111. — B, E
3. Соберите сумку: удостоверение личности, документы детей, деньги, лекарства, ключи, важные номера телефонов. Оставьте её у человека, которому доверяете. — A, B
4. Придумайте несколько правдоподобных причин выйти из дома в разное время, например в аптеку или магазин. — D, C
5. Не рассказывайте о плане общим с агрессором знакомым. Новый адрес держите в тайне. — A
6. Пароли и геолокацию на телефоне меняйте только после ухода: раньше это может вызвать подозрения и сделать агрессора опаснее. — A
7. Если взять вещи не получается, уходите без них: главное — добраться до безопасного места. В опасности звоните 102 или 112. — B; numbers: E, H

Source in the database: «Планы безопасности Women's Aid (womensaid.org.uk/?p=20510, womensaid.ie) и ООН-Женщины (unwomen.org); номера: gov.kz/situations/677/1395 и /1396, ru.endgbv-ca.org/the-person-next-to-you»

## Decisions (team lead, 2026-12-22)

- **Line 150 and 111.** The guides say only what gov.kz says now: 111 works
  round the clock and helps, including with crisis centres; 150 is the
  helpline («телефон доверия»). The WhatsApp number from the 2020 memo is
  not given. The helpline website named in that memo showed unrelated
  content on 2026-12-22, so no guide or document links to it.
- **Locked in.** The guide stays, marked above as collected from general
  safety plans without a dedicated source.
- **Published before review.** `is_published` stays `true`; the review by a
  crisis centre specialist is still required before real use (see the top of
  this file).
- **«Отойдите в угол, сожмитесь»** (guide 1, step 6) stays, with C as its
  source.

## Open questions for the specialist

- **Locked in.** Should the guide say not to climb out of a window or onto a
  balcony, and should it name the police app «102» for people who cannot
  speak? Neither is in the sources, so neither is in the text.
- **Sources from abroad.** The practical steps come from crisis services in
  England, Ireland and the USA and from UN Women; the Kazakhstan sources
  give only the numbers and the crisis centres. Please check that the steps
  fit Kazakhstan, for example a code word with neighbours in a flat.
- **Children.** Source A also advises taking children along when leaving,
  because of where they will live later. This is close to legal advice, so
  it is left out.
- **WHO.** The WHO Q&A on violence against women did not show its text
  (who.int gave only the menu, emro.who.int answered 502), so WHO is not a
  source here.
