# Resources (AAP-58)

Podcasts, books and articles about domestic violence and help for survivors
that the app shows in the "Resources" section (FR11, a Should requirement).

`supabase/migrations/20261224140000_resources_content.sql` loads all
15 rows (3 podcasts, 5 books, 7 articles; 11 in Russian, 4 in Kazakh)
into `public.resources` with `is_published = true`. This file and the
migration hold the same data: change both together.

## Rules

- Sources: state sites, the UN, publishers' own sites and the official pages
  of podcasts. No pirate copies of books, Telegram channels or forums, and no
  telefon150.kz (it now shows a casino).
- Books link to the publisher's page, not to a file or a shop. The
  description says that the book is paid.
- Descriptions are our own words based on the linked page. They say when the
  laws and phone numbers belong to another country or are out of date.
- `language` is the language of the material itself.

## How the links were checked

«Проверено» is the date the link was opened by a script. A link passes if it
answers 200 over https on the same site and the page holds the expected text.
The status alone is not enough: gov.kz answers 200 for missing pages too.
The podcasts were not listened to and the books were not read in full: their
descriptions follow the episode lists and the publishers' pages.

## Resources

| # | Type | Language | Title | Description | Link | Source | Проверено |
|---|------|----------|-------|-------------|------|--------|-----------|
| P1 | podcast | ru | Домашнее насилие (SBS на русском) | Серия подкастов русской службы австралийского общественного вещателя SBS: истории людей, переживших домашнее или семейное насилие, и рекомендации специалистов. Есть выпуски о принудительном контроле и о слежке через телефон и другие устройства. Законы, телефоны и службы в выпусках австралийские. Некоторые истории тяжело слушать. | https://www.sbs.com.au/language/russian/ru/podcast/domestic-violence-russian | SBS (Australian public broadcaster), the show's own page | 2026-12-24 |
| P2 | podcast | ru | Подкаст на тему гендера (Steppe и «ООН-женщины» в Казахстане) | Пять интервью, записанных в Казахстане к акции «16 дней активных действий против гендерного насилия». Правозащитница Айман Умарова говорит о насилии над женщинами и о том, почему о нём молчат. Другие выпуски посвящены стереотипам в школе, медиа и семье. Выпуски записаны несколько лет назад, законы с тех пор изменились. | https://podcasts.apple.com/kz/podcast/id1544391114 | Steppe with UN Women in Kazakhstan, the show's Apple Podcasts page | 2026-12-24 |
| P3 | podcast | kk | Қызым саған айтам... | Қыз-келіншектерге арналған қысқа аудиокеңестер. Дағдарыс орталығы деген не, тұрмыстық зорлық-зомбылықтың куәгері болсаңыз не істеу керек және зардап шеккендерге қандай мемлекеттік шаралар көзделген деген жеке шығарылымдары бар. Подкаст Қазақстан Президенті жанындағы Әйелдер істері және отбасылық-демографиялық саясат жөніндегі ұлттық комиссияның қолдауымен жасалған. 2023 жылы жазылған, содан бері заңдар өзгерді. | https://podcasts.apple.com/kz/podcast/id1675120592 | Made with the support of the National Commission for Women's Affairs under the President, the show's Apple Podcasts page | 2026-12-24 |
| B1 | book | ru | Почему он делает это? Как распознать и блокировать его атаки. Ланди Бэнкрофт | Психолог, который больше 20 лет изучает поведение абьюзеров, объясняет, как они думают и почему жестокость не вина партнёрши. Книга помогает распознать разные виды насилия, в том числе без побоев. На странице издательства есть описание и фрагмент, книга платная. | https://eksmo.ru/book/pochemu-on-delaet-eto-kto-takoy-abyuzer-i-kak-emu-protivostoyat-novoe-oformlenie-s-rukami-ITD1340419/ | Eksmo (publisher) | 2026-12-24 |
| B2 | book | ru | Больная любовь. Как остановить домашнее насилие и освободиться от власти абьюзера. Джесс Хилл | Журналистка, которая много лет пишет о домашнем насилии, предлагает спрашивать не «почему она не ушла», а «почему он это сделал». В книге истории пострадавших, типы агрессоров и пути выхода. Лауреат премии Stella 2020 года. На странице издательства есть описание и фрагмент, книга платная. | https://eksmo.ru/book/bolnaya-lyubov-kak-ostanovit-domashnee-nasilie-i-osvoboditsya-ot-vlasti-abyuzera-ITD1326663/ | Eksmo (publisher) | 2026-12-24 |
| B3 | book | ru | Без видимых повреждений. Рэйчел Луиза Снайдер | Большое журналистское исследование домашнего насилия на материале США. Автор говорила с пострадавшими, с агрессорами и с теми, кто защищает пострадавших. В книге есть рассказы об убийствах в семье, читать её может быть тяжело. На странице издательства есть описание, книга платная. | https://ast.ru/book/bez-vidimykh-povrezhdeniy-848256/ | AST, Corpus (publisher) | 2026-12-24 |
| B4 | book | ru | Ты не виновата: Почему домашнее насилие — это не про любовь. Диана Садреева | Практическое руководство для тех, кто столкнулся с насилием сам или хочет помочь близкому человеку. В основе 50 интервью с пострадавшими. Автор рассказывает, как подготовиться к уходу и куда обращаться. Законы и организации в книге российские. На странице издательства есть описание и фрагмент, книга платная. | https://alpinabook.ru/catalog/book-ty-ne-vinovata/ | Alpina (publisher) | 2026-12-24 |
| B5 | book | ru | После насилия. Как снова научиться жить, любить и доверять. Ольга Таусинова | Книга психотерапевта о восстановлении после насилия в близких отношениях. Основана на исследовании, в котором участвовали 80 женщин. Отдельные главы посвящены детям и правовой защите. На странице издательства есть описание и фрагмент, книга платная. | https://alpinabook.ru/catalog/book-posle-nasiliya/ | Alpina PRO (publisher) | 2026-12-24 |
| A1 | article | ru | Что делать в случае бытового насилия? | Короткая инструкция официального портала Казахстана по шагам: полиция 102, скорая помощь 103, круглосуточный контакт-центр 111 и кризисный центр. Объясняет, зачем сохранять медицинские документы о травмах. | https://www.gov.kz/situations/677/1395?lang=ru | gov.kz | 2026-12-24 |
| A2 | article | kk | Тұрмыстық зорлық-зомбылық болған жағдайда не істеу керек? | Қазақстанның ресми порталындағы қысқа нұсқаулық: полиция 102, жедел жәрдем 103, тәулік бойы жұмыс істейтін 111 байланыс орталығы және дағдарыс орталығы. Жарақат туралы медициналық құжаттарды не үшін сақтау керегі айтылған. | https://www.gov.kz/situations/677/1395?lang=kk | gov.kz | 2026-12-24 |
| A3 | article | ru | Кризисные центры | Официальный портал рассказывает, чем помогают кризисные центры Казахстана: бесплатное временное проживание, помощь психолога и юриста, восстановление документов, поиск работы. Есть порядок обращения: можно прийти самой или по направлению полиции. | https://www.gov.kz/situations/677/1396?lang=ru | gov.kz | 2026-12-24 |
| A4 | article | kk | Дағдарыс орталықтары | Ресми портал Қазақстандағы дағдарыс орталықтары қалай көмектесетінін түсіндіреді: тегін уақытша тұру, психолог пен заңгердің көмегі, құжаттарды қалпына келтіру, жұмысқа орналасу. Орталыққа өзіңіз де, полицияның жолдамасымен де бара аласыз. | https://www.gov.kz/situations/677/1396?lang=kk | gov.kz | 2026-12-24 |
| A5 | article | kk | Зорлық-зомбылық түрлері | Ресми портал тұрмыстық зорлық-зомбылықтың төрт түрін түсіндіреді: күш көрсету, психологиялық, сексуалдық және экономикалық. Ұрып-соғу болмаса да, қорқыту, қорлау немесе ақшадан айыру да зорлық-зомбылыққа жатады. | https://www.gov.kz/situations/677/1394?lang=kk | gov.kz | 2026-12-24 |
| A6 | article | ru | Что такое бытовая агрессия? | Статья ООН со списком признаков насилия: унижения, запугивание, контроль, запрет видеться с близкими. По вопросам из списка можно спокойно посмотреть на свои отношения. Напоминает, что насилие не вина пострадавшей. Службы поддержки, о которых говорит страница, работают не в Казахстане. | https://www.un.org/ru/coronavirus/what-is-domestic-abuse | United Nations | 2026-12-24 |
| A7 | article | ru | Планирование мер безопасности | Статья ООН о плане безопасности: что продумать, если вы живёте с агрессивным партнёром, готовитесь уйти или уже ушли. Копии ключей и документов, предупреждение для школы и работы, безопасность в сети. Отмечает, что уход бывает опасным моментом и к нему лучше подготовиться. | https://www.un.org/ru/coronavirus/safety-planning | United Nations | 2026-12-24 |

## Notes

- No Kazakh book on the topic was found on a publisher's site.
- A1 to A5 are sections of one gov.kz guide, «Куда обращаться в случае
  бытового насилия в Казахстане?». It refers to the current Law No. 245-VIII.
- P2 and P3 were recorded before that law. Their descriptions say so.
