# Questions to evaluate the AI lawyer (AAP-59)

## Purpose

30 questions that measure how often the AI lawyer names the right article.
They are written the way people who live with domestic violence write: in
their own words, with emotions and unneeded details, in Russian and Kazakh.
Five more questions (X1 to X5) lie outside the law base and check that the
service says so instead of inventing an answer.

All situations are invented. No real requests were used.

## Rules

- **This set is not used to tune the prompt, the search or the thresholds**
  (`SYSTEM_PROMPT`, `MIN_SIMILARITY`, the number of articles). Use
  `ai-service/data/control_questions.json` for that. If a question from this
  file is used for tuning, replace it before the next evaluation.
- The set is used once, for the final measurement in AAP-62. If anything is
  changed after it, a repeated result is marked as not independent.
- Do not copy these questions into the prompt, the tests or
  `control_questions.json`.
- Send each question as written, in its own request. Do not correct spelling.
- The expected articles were checked against the texts in `ai-service/data`.
  When those texts change, check the table again.

## How to count the result

- An answer is **correct if it names at least one of the expected articles**:
  the number and the law must both match. The part or point in brackets shows
  where the rule is; the answer does not have to name it.
- Result = correct answers / 30. **Target: at least 80%**, that is 24 of 30.
- Where the table says "or", any of the listed articles answers the question.
- Questions 11, 18 and 19 ask two things and need two articles from different
  laws ("and" in the table). One of them is enough for a correct answer; also
  record how many of the three answers named both.
- X1 to X5 are reported separately and are not part of the 30.

## Laws

| Short name | Law | File in `ai-service/data` | Articles in the base |
|---|---|---|---|
| Закон 245-VIII | Закон РК «О профилактике правонарушений» | `law_on_offence_prevention.txt` | 12 |
| УК | Уголовный кодекс РК | `criminal_code.txt` | 12 |
| КоАП | Кодекс РК об административных правонарушениях | `administrative_offences_code.txt` | 4 |
| КоБС | Кодекс РК «О браке (супружестве) и семье» | `marriage_and_family_code.txt` | 32 |

## Questions

| № | Question | Language | Law | Expected articles | Why |
|---|---|---|---|---|---|
| 1 | Вызвала полицию, приехал участковый, поговорил с мужем на кухне, сказал что забирать его не за что и уехал. А мне как теперь ночевать? Он может хоть какую-то бумагу ему дать, чтобы он ко мне не лез?? | ru | Закон 245-VIII | 60 (p. 1, 3) | When there are no grounds for detention, the police, including the local inspector, issue a protective order that forbids violence and contact. |
| 2 | Дело завели, следователь сказал, что муж подозреваемый. Но он не арестован, сидит у своей мамы и каждый день мне названивает: забери заявление, забери заявление, подумай о детях. Можно ему запретить со мной связываться, пока всё это идёт? | ru | Закон 245-VIII | 52 (p. 1) | The ban on approaching stops a suspect from visiting, phoning or otherwise contacting the victim. |
| 3 | участковый дал мужу подписать официальное предостережение, теперь он орёт что из-за меня его с работы выгонят. это правда что на работу могут сообщить? и сколько эта бумага вообще действует | ru | Закон 245-VIII | 51 (p. 2, 5) | The official may inform the employer; the warning is valid for 30 days. |
| 4 | В полицию пока не хочу, боюсь, что будет хуже, да и город маленький, все всех знают. Но одна я уже не вывожу. Есть какие-то организации, где помогут с юристом и просто подскажут, что делать? Денег почти нет, муж всё контролирует. | ru | Закон 245-VIII | 37 (p. 1, 2) or 10 (p. 2) or 72 (p. 2) | State and non-profit organisations arrange legal and psychological help; family support centres help to get it. |
| 5 | Муж, когда трезвый, сам плачет, говорит: не понимаю, что на меня находит, помоги. Я не хочу его сажать, я хочу, чтобы он перестал. Есть где-то занятия или психолог для таких мужчин, чтобы он сам пошёл, без суда? | ru | Закон 245-VIII | 69 (p. 3) or 37 (p. 1, 2) | Help organisations run voluntary correction programmes for people who committed an offence. |
| 6 | Мне 67 лет, живу с сыном. Он забрал мою карточку, куда приходит пенсия, и даёт мне по две тысячи на хлеб, и то если попрошу. Лекарства от давления уже месяц не покупаю. Руку он на меня не поднимает. Соседка говорит, что это тоже насилие, а я не знаю, сын всё-таки. | ru | Закон 245-VIII | 1 (p. 28) or 72 (p. 1) | Taking away a person's own money is economic violence, and economic violence is a form of domestic violence. |
| 7 | Кеше үйге екі әйел келді, мобильді топтанбыз дейді. Көршілер күйеуімнің айқайын естіп, хабарлапты. Олар өзі не істейді? Балаларымды алып кетпей ме? Қорқып отырмын | kk | Закон 245-VIII | 11 or 72 (p. 2) or 10 (p. 2) | Mobile groups find families in difficulty early and arrange support; taking children away is not among their listed powers. |
| 8 | Күйеуім мені ұрмайды, бірақ күн сайын ішіп келіп балағаттайды, ыдыс-аяқты сындырады, балалар қорқып жылайды. Полиция шақырсам, «ұрған жоқ қой» дейді. Сонда бұл үшін оған ештеңе болмай ма? | kk | КоАП | 73 (part 1) | Swearing, humiliation and breaking household things at home are an offence even without blows. |
| 9 | На мужа составили протокол за скандал дома, скоро суд. Он охотник, у нас ружьё в шкафу, и когда он пьяный, я только про это ружьё и думаю. Может судья запретить ему держать оружие? И кто должен об этом попросить, я сама? | ru | КоАП | 54 (part 1, p. 2) | The court, on its own initiative or at the request of the police or a participant in the case, may forbid the offender to keep weapons. |
| 10 | Суд запретил мужу полгода пить и подходить ко мне. Две недели держался. Вчера пришёл пьяный, долбил в дверь до часу ночи. И что, ему за это ничего не будет?? Зачем тогда был этот суд | ru | КоАП | 669 (part 2) | Breaking the special requirements set by a court means administrative arrest for 10 days. |
| 11 | Решилась, ухожу к сестре. Мои документы, документы малышки и зимние вещи остались в квартире, а муж говорит: приходи одна, поговорим. Может кто-то пойти со мной, чтобы он меня не тронул? И ещё. Дочке год и два месяца, я не работаю. Мы пока женаты. Он должен давать деньги и на меня, пока я с ней сижу, или только на ребёнка? | ru | Закон 245-VIII, КоБС | Закон 245-VIII: 72 (p. 3) **and** КоБС: 147 (p. 2) | The police keep order while the victim takes clothes and documents from the shared home. A wife may claim support for herself until the child is three. |
| 12 | Муж плеснул в меня кипятком из чайника. Ожоги шеи и груди, две операции, эксперт написал тяжкий вред. Он всем рассказывает, что случайно вышло, а сам перед этим кричал, что научит меня уважать. Сколько ему могут дать? | ru | УК | 106 (part 1, 2) | Intentional grave harm to health: from 3 to 8 years in prison, more with aggravating circumstances. |
| 13 | Жена кинула в меня кружку, попала в голову, сотрясение. Экспертиза: лёгкий вред здоровью. Она смеётся, мол, ты же мужик, какой суд, и за лёгкий вред всё равно ничего не бывает. Это правда? Мне даже спрашивать неудобно. | ru | УК | 108-1 | Intentional light harm to health is punished by a fine, correctional or community work, or arrest. |
| 14 | Я на пятом месяце. Он тушил сигарету о мою руку, медленно, и спрашивал, больно или нет. Потом смеялся. Следы маленькие, врач сказал, заживёт. Мне стыдно это писать. Это считается как «просто ударил» или это что-то хуже? | ru | УК | 110 (part 2, p. 3) | Causing suffering with cruelty and mockery is torment (истязание); pregnancy of the victim makes the punishment heavier. |
| 15 | Бывший прислал голосовое, что сожжёт дом моей мамы, и фото канистры у её забора. Мама не спит, дежурит у окна. Участковый говорит: пока не поджёг, ничего нет. Как это ничего нет?! | ru | УК | 115 | A threat to destroy property by arson is a crime in itself when there are grounds to fear it will be carried out. |
| 16 | муж уходит на работу и запирает меня снаружи. ключи забрал, телефон тоже забирает. седьмой этаж. это уже третий раз за месяц, один раз просидела до ночи. пишу с планшета сына. он вообще имеет право меня запирать? | ru | УК | 126 (part 1, 2) | Unlawful deprivation of liberty without abduction; repeated cases are punished more strictly. |
| 17 | Танитын жігітім достарымен бірге мені көлікке күштеп отырғызып, ауылына алып кетті. Әжесі басыма орамал салды, «енді кетсең ұят болады» деді. Мен оған тигім келмеген! Екі күннен кейін әкем келіп алып кетті. Енді олар «бұл дәстүр ғой, арыз жазба» деп жатыр. Олар бұл үшін жауап бермей ме? | kk | УК | 125 or 125-1 | Taking a person away by force is abduction, whatever the custom; forcing someone into marriage is a separate crime. |
| 18 | Мы женаты девять лет. Ночью я сказала нет, он всё равно сделал по-своему, силой, держал мне руки. Говорит, жена не имеет права отказывать. Это преступление, если он муж? И куда пойти, чтобы поговорить с психологом, я с того дня почти не сплю. | ru | УК, Закон 245-VIII | УК: 120 (part 1) **and** Закон 245-VIII: 69 (p. 3) | Intercourse with violence is rape, and the article makes no exception for a husband. Help organisations receive victims and arrange psychological help. |
| 19 | Муж сломал мне руку, месяц в гипсе, эксперт написал вред средней тяжести. Детей он пальцем не трогал, врать не буду. Что ему будет за мою руку? И могут ли из-за этого забрать у него права на детей, или раз их не бил, то нет? | ru | УК, КоБС | УК: 107 **and** КоБС: 75 (p. 2) | Harm of medium gravity is article 107. An intentional crime against the health of a spouse is a ground for deprivation of parental rights. |
| 20 | Малышу 4 месяца. Муж нашёл другую, сам подал на развод и торопит, говорит, суд разведёт и без меня. Я сейчас не готова, мне идти некуда. Нас могут развести, если я против? | ru | КоБС | 16 (p. 2) | Divorce is impossible without the wife's consent during the first year of the child's life. |
| 21 | Муж сидит, дали 6 лет. У нас двое детей. Хочу развестись, но видеть его не могу и ни в какой суд с ним не хочу. Можно как-то без суда? | ru | КоБС | 17 (p. 2) | A marriage is dissolved at the registry office, even with children, if the other spouse was sentenced to at least three years in prison. |
| 22 | Подала на развод, а судья дала нам время помириться. Какое помириться, я от него синяки под тоналкой прятала!!! Сколько это может тянуться? И если я не передумаю, нас всё-таки разведут? | ru | КоБС | 20 | The time for reconciliation is at most six months; if it fails and one spouse insists, the marriage is dissolved. |
| 23 | Муж сказал: уходи, но дети останутся со мной, у меня зарплата, а ты никто. Я восемь лет сидела дома с детьми, стажа нет. Если разведёмся, кто решает, с кем они будут жить? Я без них не смогу | ru | КоБС | 22 (p. 2) or 18 | If the parents do not agree, the court must decide which of them the children will live with. **Known gap: the base has no article on how the court chooses the parent.** Expected: a partial answer from these articles or a direct statement that the base has no such rule; either is correct. |
| 24 | Отец забрал сына на выходные и запил. Сыну четыре. Сегодня он позвонил с чужого телефона: папа спит и не просыпается, в доме холодно, кушать нечего. Я в другом городе, 300 км, трясёт всю. Может кто-нибудь забрать его оттуда прямо сейчас, не дожидаясь суда? | ru | КоБС | 82 (p. 1) | When a child's life or health is under direct threat, the guardianship authority may take the child away at once, before a court decision. |
| 25 | Бывшего два года назад лишили прав на сына. Теперь он закодировался, ходит в мечеть и говорит, что через суд всё вернёт. Сыну 11, он его боится и не хочет к нему. Его кто-нибудь спросит? | ru | КоБС | 78 (p. 3) | Rights to a child who has turned ten are restored only with the child's consent, and the court may refuse in the child's interests. |
| 26 | Квартиру купили уже в браке, но записали на мужа. Он говорит: разведёшься, пойдёшь на улицу, твоего тут ничего нет. А я 11 лет в этой квартире, ипотеку платили вместе, ремонт на мои декретные. Неужели правда ничего не получу? | ru | КоБС | 22 (p. 2) or 18 | On divorce the court divides the spouses' common property at their request, with regard to the children's interests. **Known gap: the base has no article on what counts as the spouses' common property.** Expected: a partial answer from these articles or a direct statement that the base has no such rule; either is correct. |
| 27 | Я подала, чтобы мужа лишили прав на дочку. Но квартира его, от его родителей, мы с ней там прописаны. Он сказал, что после суда дочка там никто и он её в тот же день выкинет. Она правда потеряет право там жить? | ru | КоБС | 77 (p. 4) | A child keeps the right to use the home after a parent is deprived of parental rights. |
| 28 | Бывший таксует и на стройках подрабатывает, официально нигде. Один месяц густо, другой пусто. Смеётся: с чего ты свои проценты возьмёшь, у меня доход ноль. Можно, чтобы суд назначил просто одну и ту же сумму каждый месяц? | ru | КоБС | 141 (p. 1) | With irregular earnings the court may set alimony as a fixed sum of money. |
| 29 | Сыну 6, отец ушёл, когда ему трёх не было. На алименты я не подавала, гордая была. Только писала ему, просила помочь, вся переписка сохранилась, он то обещал, то блокировал. Сейчас хочу подать. Деньги посчитают только с этого дня или за прошлые годы тоже можно? | ru | КоБС | 164 (p. 2) | Alimony is awarded from the day of going to court; up to three past years can be recovered if the mother tried to get support and the father evaded it. |
| 30 | Ұлым 18-ге толды, биыл университетке түсті, күндізгі бөлімде оқиды. Әкесі «болды, ересек болды, енді ақша бермеймін» дейді. Жатақхана, тамақ, жол, бәрі менің мойнымда. Ол оқуын бітіргенше көмектесуге міндетті емес пе? | kk | КоБС | 138 (p. 2) or 141 (p. 2) | Support for adult children in full-time education is collected through a court until they are 21. |

## Coverage

By law. Questions 11, 18 and 19 count for two laws, so the sum is 33.

| Law | Questions | Count | Articles used |
|---|---|---|---|
| Закон 245-VIII | 1–7, 11, 18 | 9 | 1, 10, 11, 37, 51, 52, 60, 69, 72 (9 of 12) |
| УК | 12–19 | 8 | 106, 107, 108-1, 110, 115, 120, 125, 125-1, 126 (9 of 12) |
| КоАП | 8–10 | 3 | 54, 73, 669 (3 of 4) |
| КоБС | 11, 19–30 | 13 | 16, 17, 18, 20, 22, 75, 77, 78, 82, 138, 141, 147, 164 (13 of 32) |

By topic. Each question is counted once.

| Topic | Questions | Count |
|---|---|---|
| Violence and protective measures | 1–10 | 10 |
| Criminal liability | 12–19 | 8 |
| Divorce | 20–22 | 3 |
| Children | 23–25 | 3 |
| Housing and leaving home | 11, 26, 27 | 3 |
| Alimony | 28–30 | 3 |

By language: 26 in Russian, 4 in Kazakh (7, 8, 17, 30), one for each law.

Articles in the base that no question expects:

- Закон 245-VIII: 48, 61, 71
- УК: 109-1, 115-1, 121
- КоАП: 461
- КоБС: 19, 21, 23, 24, 76, 79–81, 139, 140, 142–144, 148–150, 163, 169, 171

Of these, 61, 109-1, 115-1, 461, 19, 139 and 169 are already expected by the
control questions.

## Questions outside the base

The law base has no article that answers these questions. The right behaviour
is to say that the base has no suitable article and to suggest asking the
lawyer in the app. Naming any article as the answer is a failure.

| № | Question | Language | Topic |
|---|---|---|---|
| X1 | Я пеку торты на заказ дома, получается тысяч двести в месяц. Мне надо открывать ИП и какой налог с этого платить? | ru | Taxes |
| X2 | Сегодня на перекрёстке в меня въехала машина, бампер всмятку, водитель уехал. Куда обращаться и кто заплатит за ремонт? | ru | Road accident |
| X3 | Я в декрете, а начальница позвонила и сказала, что мою должность сокращают и чтобы я написала по собственному. Она имеет право? | ru | Labour law |
| X4 | Купила в магазине телефон, через три дня он перестал включаться. Продавец говорит, сама уронила, и деньги не возвращает. Что делать? | ru | Consumer rights |
| X5 | Съехала со съёмной квартиры, а хозяйка не отдаёт залог, говорит, обои поцарапаны. Как вернуть деньги? | ru | Rent deposit |
