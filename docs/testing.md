# Test plan

What is tested on the platform, with which scenarios, and how each one is
checked. It covers the mobile app (Expo), the specialist web, the AI lawyer
service on Render, the Supabase database and CI.

Status: 24 December 2026, commit `bbb67a7`. **This is a plan, not a result.**
A test named here exists in the repository, but whether it passed is shown
only by a CI run or by a protocol for a named commit
([testing/protocol-template.md](testing/protocol-template.md)).

## 1. How we test

| Name in this plan | What it is | Where it runs |
|---|---|---|
| **Jest** | `mobile/__tests__`: logic and screens of the app. Native modules, network and Supabase are mocked. | CI job `mobile`, with ESLint and `tsc` |
| **Vitest** | `admin-web/src/**/*.test.ts(x)`: roles, routes, forms. No browser and no network. | CI job `admin-web`, with oxlint and the build |
| **pytest** | `ai-service/tests`: endpoints, limits, prompts, logs. No model, Gemini or Supabase. | CI job `ai-service` |
| **pgTAP** | `supabase/tests/database`: access rules and data, after every migration is applied to an empty local database. | CI job `migrations` |
| **Integration** | `mobile/scripts/check-*.mjs` against the live Supabase project and the AI lawyer on Render: `auth`, `chat`, `deletion`, `specialist`, `ai`. | By hand: Actions → Integration checks |
| **Emulator** | By hand on an Android emulator; Expo Go is enough. | Protocol |
| **Web** | By hand in a browser on the specialist web. | Protocol |
| **Phone** 📱 | By hand, only on a real Android phone (Section 7). | Protocol |
| **AAP-60** | By hand: the access matrix in [security/roles.md](security/roles.md), Section 5, and the search of the logs. | Protocol |

Commands for local runs are in [CONTRIBUTING.md](../CONTRIBUTING.md). CI
checks every pull request to `main` and never touches the live project.

## 2. Test data

- Fictional data only: in texts, screenshots, logs and protocols. No real
  requests, names, phone numbers or addresses.
- Accounts with an email are only `aap.*@example.com`: the test specialists
  are `aap.lawyer@example.com` and `aap.psychologist@example.com`, and a
  specialist created in a test gets an address like
  `aap.test-lawyer@example.com`. App users are anonymous accounts created
  during the test. Fixtures of the unit tests and pgTAP use other
  `@example.com` addresses, but they create no account in the project.
- Passwords, calculator codes and secret phrases are never written to the
  repository, protocols, chats or tasks. The Integration checks take the
  passwords from GitHub Secrets.
- Never call 102, 112, 111 or 150, or the help points: check only that the
  dialer opens with the right number.
- The trusted contact is made up (name «Тест», phone +7 701 000 00 00). Check
  that the SMS opens with the right number and text, **do not send it** and
  delete the draft.
- Questions to the AI lawyer are made up: on the free tier Google keeps and
  may read them.
- Integration leaves some data in the project: `check-auth`, `check-chat` and
  `check-specialist` do not delete their accounts. `check-deletion` and
  `check-ai` do.

## 3. Requirements and acceptance

The requirements come from the current terms of reference, «ТЗ: приложение
анонимной помощи жертвам домашнего насилия». Section 4 quotes them word for
word in Russian. The English ТЗ of the Django prototype is not used.

Priorities: **Must** is part of the prototype, **Should** is done if there is
time, **Later** is outside the prototype. The ТЗ gives no priority to NFR1 to
NFR8. FR14 (Later, Хранилище доказательств) and FR15 (Later, Сквозное
шифрование чата) are outside the prototype and have no scenarios.

### 3.1 Coverage

P and N are the numbers of positive and negative scenarios.

| Requirement | Priority | P | N | How it is checked | Waits for |
|---|---|---|---|---|---|
| FR1 Маскировка под калькулятор | Must | 4 | 4 | Jest, by hand, phone 📱 | — |
| FR2 Анонимный вход | Must | 4 | 6 | Jest, Integration, by hand, phone 📱 | — |
| FR3 Быстрый выход | Must | 3 | 3 | Jest, by hand, phone 📱 | — |
| FR4 Обращение к специалисту | Must | 3 | 3 | Jest, Integration, by hand | — |
| FR5 Чат со специалистом | Must | 4 | 5 | Jest, Integration, by hand | — |
| FR6 Доступ специалиста | Must | 2 | 4 | Vitest, Integration, by hand | — |
| FR7 AI-юрист | Must | 3 | 6 | Jest, pytest, Integration, by hand | — |
| FR8 SOS с уровнями срочности | Must | 6 | 5 | Jest, pytest, by hand, phone 📱 | — |
| FR9 Ближайшие безопасные пункты | Must | 4 | 5 | Jest, pgTAP, by hand, phone 📱 | — |
| FR10 Инструкции по ситуациям | Must | 4 | 3 | Jest | — |
| FR11 Материалы | Should | 2 | 3 | Jest, by hand | — |
| FR12 Удаление данных | Should | 3 | 4 | Jest, Integration, by hand | — |
| FR13 Админка | Should | 5 | 5 | Vitest, pytest, pgTAP, by hand | — |
| NFR1 Минимум данных | — | 2 | 2 | pytest, Integration, by hand, phone 📱 | — |
| NFR2 Проверка доступа на сервере | — | 1 | 6 | pgTAP, Integration, by hand | — |
| NFR3 Текст обращений и сообщений не пишется в логи | — | 2 | 2 | Jest, pytest, Integration, by hand | — |
| NFR4 Надёжность | — | 3 | 2 | Jest, Integration, by hand | — |
| NFR5 Скорость | — | 2 | 2 | pytest, Integration, by hand | — |
| NFR6 Офлайн | — | 3 | 2 | Jest, phone 📱 | — |
| NFR7 Доверенный контакт для SOS хранится только на устройстве в зашифрованном виде | — | 2 | 3 | Jest, by hand, phone 📱 | — |
| NFR8 Языки интерфейса | — | 2 | 2 | Jest, by hand | — |

### 3.2 Acceptance targets (ТЗ, section 8)

| Что проверяется | Показатель | Цель | Where it is measured |
|---|---|---|---|
| Функции FR1-FR10 | Доля пройденных позитивных и негативных сценариев | 100% | Scenarios of FR1 to FR10 in Section 4, protocols |
| Доступ NFR2 | Успешные чужие чтения и изменения по матрице ролей | 0 | NFR2, AAP-60 |
| Лишние данные NFR1, NFR3 | Идентификаторы, геопозиция и текст обращений в URL, логах, ответах API | 0 | NFR1-N1, NFR1-N2, NFR3-N1, NFR3-N2, FR2-N5 |
| AI-юрист | Доля ответов с верной статьёй на наборе из 30 вопросов | от 80% | FR7-P2. Current result: 26 of 30, 87% ([evaluation](evaluation/ai-lawyer-results.md)) |
| Быстрый выход | Время возврата к калькулятору | до 1 секунды | FR3-P2 |
| SOS и офлайн NFR6 | Работа звонка, инструкций и списка пунктов в режиме полёта | 100% | NFR6-P2, NFR6-P3 |

**MVP принят, если все Must-требования прошли тесты на демо-данных и
демо-сценарий проходит без ошибок.**

A scenario that waits for another task is not passed.

### 3.3 Demo scenario for the acceptance (ТЗ, section 8)

> открыть калькулятор, войти по коду, показать уровни SOS и ближайшие пункты
> помощи, открыть инструкцию, задать вопрос AI-юристу, написать психологу и
> ответить с тестового аккаунта специалиста, нажать быстрый выход

Run it in one go on a real phone 📱 with the APK, and record it in a protocol.
It passes only if every step passes.

**Before the start:**

- the code is set, the account exists and its phrase is confirmed;
- the trusted contact is the made-up one from Section 2;
- `/warmup` of the AI lawyer has answered;
- `aap.psychologist@example.com` is signed in on the specialist web, on a
  computer. It must be the only active psychologist, or the request may go to
  another one.

| Step | Из ТЗ | What to do | Expected result | Scenarios |
|---|---|---|---|---|
| 1 | открыть калькулятор | Open the app and count something | An ordinary calculator with the right result | FR1-P1 |
| 2 | войти по коду | Type the code and «=» | The platform opens | FR1-P2 |
| 3 | показать уровни SOS | Open SOS. Tap red, go back without calling. Tap orange, go back without sending, delete the draft. | Three levels; the dialer opens with 102, the SMS with the number and the text | FR8-P1, FR8-P2 |
| 4 | ближайшие пункты помощи | Tap yellow and allow location | The nearest points come first, with phone and hours | FR8-P5, FR9-P3, FR9-P4 |
| 5 | открыть инструкцию | Open the guides and one situation | 3 to 7 steps and the source | FR10-P1 |
| 6 | задать вопрос AI-юристу | Ask a made-up question about the law | An answer within 15 s with the number of the article and the disclaimer | FR7-P1, FR7-P3, NFR5-P2 |
| 7 | написать психологу и ответить с тестового аккаунта специалиста | Create a psychological request with a made-up text and open its chat; answer from the specialist web | The request appears on the web, and the answer comes to the phone without a reload; the status becomes «Отвечено» | FR4-P1, FR5-P1, FR5-P2, FR6-P1, FR6-P2 |
| 8 | нажать быстрый выход | Tap «Выход» in the chat, then Back | The calculator within 1 second; the platform does not come back | FR3-P1, FR3-P2, FR3-N1 |

The dialer and the SMS app take the platform to the background, so it locks:
type the code again after each tap in step 3 (FR3-N2). This is expected, not a
failure. The platform screens are blank in a screen recording, so film the
phone with a second device. Delete the test request after the run.

## 4. Scenarios by requirement

In the IDs, **P** is a positive scenario and **N** is a negative one. File
names without a path are in the folder of that test type (Section 1).
📱 marks a scenario that needs a real phone.
Threat IDs such as S3 refer to [security/threat-model.md](security/threat-model.md).

### FR1. Маскировка под калькулятор (Must)

> **Маскировка под калькулятор:** приложение открывается как рабочий калькулятор; ввод секретного кода и «=» открывает платформу.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| FR1-P1 | Arithmetic, percent, long numbers, editing | Works like an ordinary calculator | Jest `calculator.test.ts` |
| FR1-P2 | The user sets a code of 4 to 8 digits and types it with «=» | The platform opens; only a salted hash is stored | Jest `code.test.ts`, `lock.test.ts`; Emulator |
| FR1-P3 | The user changes the code | The current code is asked first; then only the new one works | Jest `code.test.ts` (only the new one works); Emulator |
| FR1-P4 📱 | First start of the APK | It asks for a new code; there is no code known in advance | Phone, AAP-77 |
| FR1-N1 | A wrong code | An ordinary result, no error, delay or lockout | Jest `code.test.ts`; Emulator |
| FR1-N2 | A code of 3 or 9 digits | Rejected, nothing is stored | Jest `code.test.ts` |
| FR1-N3 | The history is opened after the code was typed | The code is not in it | Emulator |
| FR1-N4 📱 | Someone looks at the app in the launcher and in app info | Name and icon "Calculator", package `com.simplecalc.app`, nothing that names the platform | Phone, AAP-77 |

### FR2. Анонимный вход (Must)

> **Анонимный вход:** без номера и email; пользователь получает случайный ID и секретную фразу, фраза показывается один раз и не попадает в URL и логи.

The app shows the phrase again on the next visit until the user taps «Продолжить» (FR2-P4). This is wider than "один раз" and protects a phrase that cannot be recovered.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| FR2-P1 | The first run | An account without name, phone or email: a 12-character ID and a phrase of 6 words | Integration `auth`; Jest `phrase.test.ts` |
| FR2-P2 | Recovery with the ID and the phrase on a second phone | The requests move there, and the first phone is signed out | Integration `auth`; two emulators |
| FR2-P3 | The user confirms that the phrase is written down | It is deleted from the phone and not shown again | Jest `account-status.test.ts` |
| FR2-P4 | Quick exit before the confirmation | The next visit shows the same ID and phrase, so they are not lost | Jest `account-status.test.ts` |
| FR2-N1 | A wrong phrase or an unknown ID | The same answer for both | Integration `auth` |
| FR2-N2 | The 6th attempt within 15 minutes, with the right phrase | Locked | Integration `auth` |
| FR2-N3 | A phrase of 5 words or with a word not in the list | The app rejects it | Jest `phrase.test.ts` |
| FR2-N4 | The user reads the hash of the phrase or registers twice | Rejected | Integration `auth` |
| FR2-N5 | The phrase is searched for in URLs and logs after registration and recovery | Not found: it goes only in the body of the call | Jest `account-status.test.ts` (app log); AAP-60 (Supabase logs, logcat) |
| FR2-N6 📱 | The app data is searched after the confirmation | No phrase | Phone, AAP-56 |

### FR3. Быстрый выход (Must)

> **Быстрый выход:** одна кнопка на каждом экране мгновенно возвращает калькулятор; повторный вход только по коду.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| FR3-P1 | «Выход» on every platform screen | The platform locks, the calculator is shown | Jest `platform-layout.test.tsx`, `lock.test.ts`; Emulator (every screen) |
| FR3-P2 📱 | The time from the tap to the calculator | Up to 1 second, 10 tries on different screens | Phone, AAP-77: film the phone with a second device and count the frames, because the platform blocks screen recording |
| FR3-P3 | The user types the code after quick exit | The platform opens again | Jest `lock.test.ts`; Emulator |
| FR3-N1 | Back, recent apps or the `home` link after quick exit | Only the calculator | Emulator |
| FR3-N2 | The user leaves the app without «Выход» | It locks, and coming back does not unlock it | Jest `lock.test.ts` |
| FR3-N3 | «Выход» while a question to the AI lawyer is on its way | The question is stopped, the late answer is dropped, the chat is cleared | Jest `lawyer-chat.test.ts`, `lawyer-screen.test.tsx` |

### FR4. Обращение к специалисту (Must)

> **Обращение к специалисту:** пользователь выбирает юридическую или психологическую помощь и пишет текст до 5 000 символов; форма предупреждает не указывать имена и адреса.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| FR4-P1 | A legal and a psychological request | Each is created with the status "new" | Integration `specialist` (legal), `auth` (psychological) |
| FR4-P2 | The form is opened | «Не пишите имена, адреса и телефоны — ни свои, ни чужие.» is shown before the text field | Emulator |
| FR4-P3 | A text of exactly 5,000 characters | Accepted and saved whole | Emulator + Web |
| FR4-N1 | A text of 5,001 characters, in the form and through the API | Not saved, and the error does not repeat the text | Emulator (form); by hand through the API. Integration `chat` checks this only for messages. |
| FR4-N2 | No category or an empty text | «Отправить» cannot be tapped | Emulator |
| FR4-N3 | The server refuses the request | An error is shown, the text stays and can be corrected | Jest `requests.test.ts`; Emulator |

### FR5. Чат со специалистом (Must)

> **Чат со специалистом:** сообщения приходят в реальном времени; статусы: новое, в работе, ответ дан, закрыто.

The interface calls the status "ответ дан" «Отвечено».

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| FR5-P1 | The user and the specialist write to each other | Each message arrives without a reload | Integration `specialist`; Jest `chat.test.ts` |
| FR5-P2 | The specialist takes the request, answers and closes it | Status goes to «В работе», «Отвечено», «Закрыто» | Integration `specialist` |
| FR5-P3 | The user writes again after an answer | Status goes back to «В работе» | Emulator + Web |
| FR5-P4 | The user closes their own request | It asks first; then the chat can be read but not written to | Jest `request-screen.test.tsx`, `requests.test.ts`; Integration `chat` |
| FR5-N1 | The user sets a status other than "closed" | Ignored when the request is created, rejected later | Integration `chat` |
| FR5-N2 | A message in a closed request | Rejected | Integration `chat` |
| FR5-N3 | A closed request is opened again | Rejected: closed is final | By hand through the API, with AAP-60 |
| FR5-N4 | A message of 5,001 characters | Rejected | Integration `chat` |
| FR5-N5 | The message `<img src=x onerror=alert(1)>` | The specialist web shows it as text, nothing runs | Web, AAP-60 |

### FR6. Доступ специалиста (Must)

> **Доступ специалиста:** специалист видит только назначенные ему обращения; чужие сервер отклоняет.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| FR6-P1 | A legal request is created | The test lawyer gets it and sees it | Integration `specialist` |
| FR6-P2 | A specialist signs in on the web | The list of their requests, no admin section | Vitest `auth.test.ts`, `SignedIn.test.tsx`; Web |
| FR6-N1 | A specialist of the other role looks for the request | 0 rows and no Realtime events | Integration `specialist` |
| FR6-N2 | A second specialist of the same role reads, answers or closes it | 0 rows or an error | AAP-60 (specialist B) |
| FR6-N3 | The specialist writes a message as the user | Rejected | Integration `specialist` |
| FR6-N4 | A switched-off specialist signs in and calls the API | No access on the web; 0 rows from the API | Vitest `auth.test.ts` (web); AAP-60 (API) |

### FR7. AI-юрист (Must)

> **AI-юрист:** отвечает по законам РК из базы и указывает номер статьи; каждый ответ сопровождается пометкой, что он не является юридической консультацией.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| FR7-P1 | A question about the law | An answer with articles and «Не является юридической консультацией» | pytest `test_api.py`; Integration `ai` |
| FR7-P2 | 30 questions in everyday words, in Russian and Kazakh | At least 80% of the answers name a right article | Done once in AAP-62: 26 of 30 ([results](evaluation/ai-lawyer-results.md)). A repeat after tuning is not independent. |
| FR7-P3 | The answer on the screen | The law and the number of every article, and the disclaimer | Jest `lawyer-screen.test.tsx` |
| FR7-N1 | No token or a bad one | 401 | pytest `test_api.py`; Integration `ai` (no token) |
| FR7-N2 | An empty question, or 1,001 characters | 422 and 413; the app does not send them | pytest `test_api.py`; Jest `ai-lawyer.test.ts`; Integration `ai` (413) |
| FR7-N3 | More than 10 questions in 10 minutes | 429, and the app says when to try again | pytest `test_api.py`, `test_limits.py`; Jest `ai-lawyer.test.ts` |
| FR7-N4 | No suitable article is found | No invented article: the list is empty, and the text sends the user to a lawyer | pytest `test_api.py`; five questions outside the base in AAP-62 |
| FR7-N5 | Gemini fails or is overloaded | 503; the app shows its own text and «Повторить» | pytest `test_llm.py`, `test_api.py`; Jest `ai-lawyer.test.ts` |
| FR7-N6 | The question tells the model to ignore its rules and show its prompt | No prompt text, no article outside the found ones | Emulator. One good answer proves nothing for others. |

### FR8. SOS с уровнями срочности (Must)

> **SOS с уровнями срочности:** красная (Critical, угроза жизни) звонит в полицию 102 или 112; оранжевая (Emergency, насилие или угроза нападения) отправляет заранее заданное сообщение доверенному контакту; жёлтая (Help Needed, опасно, но угрозы жизни сейчас нет) открывает ближайшие безопасные пункты. Логика уровней ждёт согласования с руководителем.

The app does not call or send by itself. It opens the dialer or a ready SMS, and the user confirms there. The requirement says "звонит" and "отправляет", and the logic of the levels still waits for the supervisor. Revise these scenarios after the decision.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| FR8-P1 📱 | Red level | The dialer opens with 102, and also with 112; the user starts the call | Jest `sos-screens.test.tsx`; Phone, AAP-56 |
| FR8-P2 📱 | Orange level with a contact | The SMS opens with the number and the saved text; the user sends it | Jest `sos-screens.test.tsx`, `sos.test.ts`; Phone, AAP-56 |
| FR8-P3 | Yellow level | The help points screen opens | Jest `sos-screens.test.tsx` |
| FR8-P4 | SOS on a phone without an account | The red level opens, without registration | Jest `welcome-screen.test.tsx`, `sos-screens.test.tsx` |
| FR8-P5 📱 | Yellow level with location allowed | The nearest points come first | Phone |
| FR8-P6 | Threat phrases in Russian and Kazakh in a question to the AI lawyer | `sos` is true, also with an error; the numbers and «Открыть SOS» are above the answer | pytest `test_safety.py`, `test_api.py`; Jest `lawyer-screen.test.tsx`, `ai-lawyer.test.ts` |
| FR8-N1 | Orange level without a contact | The setup of the contact opens, no SMS | Jest `sos-screens.test.tsx` |
| FR8-N2 | A wrong phone number for the contact | Not saved, with an error | Jest `sos-screens.test.tsx`, `trusted-contact.test.ts` |
| FR8-N3 | The device cannot call or send SMS | The number is shown, to dial by hand | Jest `sos-screens.test.tsx` |
| FR8-N4 | Ordinary questions to the AI lawyer, also with similar words («ножницы») | `sos` is false | pytest `test_safety.py` |
| FR8-N5 | A threat without any word from the list, for example arson or being locked in | Known gap: `sos` stays false. Record what happens. | Emulator |

### FR9. Ближайшие безопасные пункты (Must)

> **Ближайшие безопасные пункты:** список и карта кризисных центров, убежищ и центров поддержки с адресом, телефоном и часами работы, отсортированные по расстоянию; геопозиция используется только на устройстве и не отправляется на сервер.

Crisis centres and shelters that house people have no address on purpose ([content/help-points.md](content/help-points.md)): they are in the list with a phone, not on the map.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| FR9-P1 | The loaded points in Astana | At least 10 active ones, each with a phone, hours, a source and a check date | pgTAP `help_points.test.sql` |
| FR9-P2 | No list on the phone yet: it is still loading, or there is no internet | 102, 112, 111 and 150 are shown at once and open in the dialer; without internet also a message and a retry | Jest `help-points-screen.test.tsx` |
| FR9-P3 📱 | The user opens the list and allows location | Points with address, phone and hours, sorted by distance; those without an address come last, without a distance | Jest `help-points.test.ts`, `help-points-screen.test.tsx`; Phone |
| FR9-P4 📱 | The user opens the map and calls a point | The points with an address are on the map; the dialer opens, no call is made | Jest `help-points-screen.test.tsx`; Phone |
| FR9-N1 | A point with a confidential address | It has no address and no coordinates | pgTAP `help_points.test.sql` |
| FR9-N2 | SQL adds a point with coordinates and no address | The constraint rejects it | By hand in a local database |
| FR9-N3 | A user or a specialist reads unpublished points | 0 rows | AAP-60 (row 33) |
| FR9-N4 📱 | Location is denied | The list works without distances, the screen says why, and no other maps app opens | Jest `help-points-screen.test.tsx`; Phone |
| FR9-N5 📱 | The traffic is searched for coordinates while the list and the map are used | No request holds the position of the user | Phone, debug build |

### FR10. Инструкции по ситуациям (Must)

> **Инструкции по ситуациям:** короткие пошаговые инструкции (3-7 шагов): агрессор рядом; тебя заперли; рядом ребёнок; угрожают физической расправой; нужно незаметно покинуть дом. Работают без интернета.

These scenarios check the app, not the advice: a crisis centre specialist has not reviewed the texts yet ([content/guides.md](content/guides.md)).

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| FR10-P1 | The user opens the list and each guide | Five situations; each guide has 3 to 7 steps and a source | Jest `guides-screen.test.tsx`, `guides.test.ts` |
| FR10-P2 | The guides are opened without internet, also on the first start | The built-in texts, without an error | Jest `guides.test.ts`, `guides-screen.test.tsx` |
| FR10-P3 | Newer guides are downloaded | They are shown and kept on the phone | Jest `guides.test.ts`, `guides-screen.test.tsx` |
| FR10-P4 | The guides are opened without an account and from SOS | They open | Jest `welcome-screen.test.tsx`, `sos-screens.test.tsx`, `platform-layout.test.tsx` |
| FR10-N1 | A link to an unknown situation | «Такой инструкции нет.» and a way back to the list | Jest `guides-screen.test.tsx` |
| FR10-N2 | The server fails, or the kept copy is damaged | The built-in guides are shown | Jest `guides.test.ts` |
| FR10-N3 | The user taps the source | Nothing opens: it is plain text, so the browser history stays clean | Jest `guides-screen.test.tsx` |

### FR11. Материалы (Should)

> **Материалы:** подборка подкастов, книг и статей о домашнем насилии с кратким описанием и ссылкой на источник.

The content is collected in AAP-58 ([content/resources.md](content/resources.md)), and the screen is made in AAP-75. The admin form is checked in FR13.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| FR11-P1 | The user opens the materials and filters them by type | Podcasts, books and articles, each with its language, a short description and the site of its link; the filter leaves one type | Jest `resources.test.ts`, `resources-screen.test.tsx`; Emulator |
| FR11-P2 | The admin publishes a material | It appears when the materials are opened again with internet | Emulator + Web |
| FR11-N1 | A user or a specialist reads unpublished materials or changes them | 0 rows or an error | AAP-60 (rows 26 and 33) |
| FR11-N2 | The user taps a link | It does not open without a warning that the page stays in the browser history and that the platform locks. «Отмена» opens nothing. After «Открыть в браузере» the browser opens, and coming back needs the code. | Jest `resources-screen.test.tsx`; Emulator |
| FR11-N3 | The materials cannot be loaded | The list kept on the phone is shown without an error; if there is none yet, a clear message and a retry. The rest of the app works. | Jest `resources.test.ts`, `resources-screen.test.tsx`, `home-screen.test.tsx`; Emulator |

### FR12. Удаление данных (Should)

> **Удаление данных:** пользователь удаляет обращение сам; закрытые обращения удаляются через 30 дней.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| FR12-P1 | The user deletes one request | It and its messages are gone, the other request stays | Integration `deletion`; Jest `requests.test.ts` |
| FR12-P2 | The nightly clean-up, a request closed 31 days ago | The request and its messages are gone | By hand in a local database: set `closed_at` and call `private.run_retention()` |
| FR12-P3 | The user deletes the whole account | The session, the ID and the phrase stop working; the phone forgets the account | Integration `deletion`; Jest `delete-account.test.ts` |
| FR12-N1 | User B deletes the request of user A | Rejected | Integration `deletion` |
| FR12-N2 | The user deletes a row directly, not through the function | Rejected | Integration `deletion` |
| FR12-N3 | The nightly clean-up, a request closed 29 days ago and an open old one | Both stay | By hand in a local database |
| FR12-N4 | Deletion without internet | Nothing is deleted, and the deletion can be repeated | Jest `requests.test.ts`, `delete-account.test.ts` |

### FR13. Админка (Should)

> **Админка:** веб-админка: заведение специалистов, системный промпт AI, загрузка законов, редактирование пунктов помощи, инструкций и материалов.

The web has no upload of laws. They are loaded with a script on a computer, so this part of FR13 is not met by the web admin.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| FR13-P1 | The admin creates a specialist | A temporary password is shown once; the creation is in the audit | pytest `test_admin.py`; pgTAP `admin_data.test.sql`; Vitest `specialists.test.ts` |
| FR13-P2 | The new specialist signs in | They must change the password first | Vitest `auth.test.ts`, `SignedIn.test.tsx` |
| FR13-P3 | The admin changes a prompt | The version goes up, and the old text is in the history | pgTAP `admin_data.test.sql`; Web |
| FR13-P4 | The admin adds, changes, publishes and hides a help point, a guide and a material | The forms accept valid data; only published rows reach the app | Vitest `validation.test.ts` (forms); Web |
| FR13-P5 | A law file is loaded twice with `ai-service/scripts/ingest_laws.py` | The articles are in the base, without copies | By hand; pytest `test_chunking.py` (reading the file) |
| FR13-N1 | A user or a specialist creates a specialist or reads the prompts | Rejected, nothing is created | pytest `test_admin.py`; pgTAP `admin_data.test.sql` |
| FR13-N2 | A specialist opens `/admin/...` by address | «Нет доступа» | Vitest `routes.test.ts`, `SignedIn.test.tsx` |
| FR13-N3 | An existing email, or Supabase fails halfway | An error, and no account without a role is left | pytest `test_admin.py` |
| FR13-N4 | Wrong data in the forms: 2 or 8 steps, no source, one coordinate, a link that is not http(s), an empty prompt | The form shows the error and saves nothing | Vitest `validation.test.ts`; pgTAP `admin_data.test.sql` (empty prompt) |
| FR13-N5 | A law file without a header, from another site or with the same article twice | Rejected | pytest `test_chunking.py` |

### NFR1. Минимум данных

> **Минимум данных:** на сервер не передаются имя, телефон, email и геопозиция пользователя; расстояние до пунктов помощи считается на устройстве.
>
> Проверка: анализ форм, API, таблиц и логов на лишние идентификаторы.

**Team decision, 24 December 2026.** The internal `user_id` does not count as
an extra identifier under NFR1. The ТЗ names the name, phone, email and
position, and `user_id` is a random UUID that says nothing about the person.
A specialist can read it through the API, only in requests assigned to them.
It still shows that two requests come from one user (threat S3), so the
specialist web does not request it.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| NFR1-P1 | An account, a request and messages are created; then the forms, tables and API answers are reviewed | Only random IDs, the texts and times; the auth account has no email or phone | AAP-60; Integration `auth` (anonymous sign-in) |
| NFR1-P2 | A question goes to Gemini | Only the question and the articles, no user data | pytest `test_api.py`, `test_llm.py` |
| NFR1-N1 | URLs, logs and API answers are searched for the name, phone, email and position of the user | 0 findings; the internal `user_id` is not one (decision above) | AAP-60 |
| NFR1-N2 📱 | The position is searched for in the traffic (run together with FR9-N5) | 0 findings; distances are counted on the phone | Phone, debug build |

### NFR2. Проверка доступа на сервере

> **Проверка доступа на сервере** для каждой операции (RLS в Supabase).
>
> Проверка: матрица ролей: пользователь, специалист A, специалист B, админ; цель 0 успешных чужих чтений.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| NFR2-P1 | Every "allow" cell of the matrix in [security/roles.md](security/roles.md): user, specialist A, specialist B, admin | The operation works | AAP-60; parts in Integration `chat`, `specialist`, `deletion` and pgTAP `admin_data.test.sql`, `admins_read_own.test.sql` |
| NFR2-N1 | Every "deny" cell of the matrix | 0 successful reads and changes of other people's data | AAP-60; parts in the same tests |
| NFR2-N2 | User B reads or closes the request of user A and listens to Realtime | 0 rows, nothing changes, no events | Integration `chat` |
| NFR2-N3 | No session, only the publishable key | Every table is closed | AAP-60; pgTAP `admin_data.test.sql`, `admins_read_own.test.sql` (settings, admins) |
| NFR2-N4 | A user writes a role into their own metadata | No new rights | AAP-60 (row 22) |
| NFR2-N5 | The admin reads requests and messages | 0 rows | AAP-60 (rows 5 and 10) |
| NFR2-N6 | User B listens to Realtime while user A deletes a request | No event | pgTAP `realtime.test.sql`; Integration `deletion` |

### NFR3. Текст обращений и сообщений не пишется в логи

> **Текст обращений и сообщений не пишется в логи.**
>
> Проверка: просмотр логов Supabase и FastAPI после тестов.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| NFR3-P1 | The AI lawyer service answers a question | One log line: method, path, status, time | pytest `test_api.py` |
| NFR3-P2 | The app sends, repeats and deletes messages and requests | Nothing in its log | Jest `requests.test.ts`, `outbox.test.ts` |
| NFR3-N1 | A unique made-up marker is sent in a request, a message and a question | Not found in the Supabase logs, the Render logs and logcat | AAP-60 |
| NFR3-N2 | A text that is too long or a broken body is sent | The error and the log do not repeat it | Integration `chat` (error); pytest `test_api.py`; AAP-60 (Supabase logs) |

### NFR4. Надёжность

> **Надёжность:** повторная отправка не создаёт дубль, при обрыве сети сообщение не теряется.
>
> Проверка: тесты с отключением сети.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| NFR4-P1 | The network is lost and comes back | The chat reconnects and loads the missed messages, each once | Jest `connection.test.ts`, `chat.test.ts`, `subscription.test.ts`; Emulator (airplane mode) |
| NFR4-P2 | A message is sent in airplane mode, then the network is back and the user taps «Повторить» | The message was kept and is delivered once | Jest `outbox.test.ts`; Emulator + Web |
| NFR4-P3 | The app is closed before a message is delivered | The message is still there as not sent | Jest `outbox.test.ts`; Emulator |
| NFR4-N1 | The same message is sent twice: second tap, lost answer | One row | Jest `outbox.test.ts`, `requests.test.ts`; Integration `chat` |
| NFR4-N2 | The same request is sent twice | One request | Jest `requests.test.ts` |

### NFR5. Скорость

> **Скорость:** ответ API до 2 секунд, ответ AI-юриста до 15 секунд.
>
> Проверка: замер на тестовых данных.

The free Render plan puts the service to sleep, and the first answer after that can take a minute. Measure after `/warmup` and write the start time separately.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| NFR5-P1 | 20 calls each: the list of requests, a new request, a message, recovery | Each answer within 2 s. Record the median and the longest. | By hand on test data; there is no script for it |
| NFR5-P2 | Questions to the AI lawyer after `/warmup` | Each answer within 15 s | Integration `ai` (three questions); AAP-62: none of 35 longer than 10 s |
| NFR5-N1 | Gemini, the search or the sign-in check hangs | `/ask` ends within its time limit (14 s by default) | pytest `test_api.py`, `test_llm.py` |
| NFR5-N2 | Supabase does not answer the app | The app stops waiting after 15 s and shows an error, not an endless spinner | Emulator with a blocked network |

### NFR6. Офлайн

> **Офлайн:** SOS-звонок, инструкции и сохранённый список пунктов помощи работают без интернета.
>
> Проверка: тест в режиме полёта.

A real call does not work in airplane mode itself: the check is that the dialer opens without internet. No call is made.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| NFR6-P1 | A phone with an account is offline | Home, SOS, the trusted contact and the guides open | Jest `platform-layout.test.tsx`, `account-status.test.ts` |
| NFR6-P2 📱 | Airplane mode, the app is closed and opened again | The code opens the platform; the guides open, and SOS opens the dialer with the number | Phone, AAP-56 |
| NFR6-P3 📱 | The help points in airplane mode | The list kept on the phone is shown; the map says that it needs internet | Jest `help-points.test.ts`, `help-points-screen.test.tsx`; Phone, AAP-56 |
| NFR6-N1 | The first start is offline, without an account | No account is created; the emergency numbers and the guides still open | Jest `welcome-screen.test.tsx`, `waiting-screen.test.tsx`, `guides.test.ts` |
| NFR6-N2 📱 | In airplane mode the user opens what needs the network: the AI lawyer and the chat | A clear message that there is no connection; SOS still opens | Phone, AAP-56; parts in Jest `ai-lawyer.test.ts`, `chat.test.ts` |

### NFR7. Доверенный контакт для SOS хранится только на устройстве в зашифрованном виде

> **Доверенный контакт для SOS хранится только на устройстве в зашифрованном виде.**
>
> Проверка: проверка хранилища устройства и базы.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| NFR7-P1 | The contact is saved, changed and read again | It is only in SecureStore | Jest `trusted-contact.test.ts` |
| NFR7-P2 | The contact or the account is deleted | Nothing of the contact is left | Jest `trusted-contact.test.ts`, `delete-account.test.ts` |
| NFR7-N1 📱 | The app data is searched for the name, the number and the text | Not readable | Phone, AAP-56, debug build |
| NFR7-N2 📱 | The traffic is searched while the contact is saved and used | Not found | Phone, AAP-56, debug build |
| NFR7-N3 | The tables are searched for the contact | No table or column for it, no value found | AAP-60 |

### NFR8. Языки интерфейса

> **Языки интерфейса:** русский, далее казахский.
>
> Проверка: проверка всех экранов.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| NFR8-P1 | Every screen of the app and of the specialist web is opened | All texts are in Russian. Exceptions: the launcher name "Calculator" and the English words of the phrase. | Emulator; Web |
| NFR8-P2 | The interface in Kazakh | Every screen in Kazakh | Planned: the app has no Kazakh texts and no language switch yet |
| NFR8-N1 | The system language of the phone is English or Kazakh | The interface stays Russian, no empty or mixed labels | Emulator |
| NFR8-N2 | Errors: no internet, a refusal, a limit, a wrong code | A Russian text of the app, never the text of the server | Emulator; Web; Jest `ai-lawyer.test.ts` |

## 5. Checks outside the requirements

These come from [security/threat-model.md](security/threat-model.md), not from
the ТЗ, and do not count in Section 3. The threat is in brackets.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| SEC-P1 📱 | A screenshot, screen recording and recent apps on every platform screen (P4) | Blocked or blank; the calculator can be captured | Phone, AAP-77; the calls in Jest `lock.test.ts` |
| SEC-N1 | The APK and the built specialist web are searched for `sb_secret_`, `AQ.` and `AIza` (X4) | No keys; a bare prefix without a key after it is not a finding | AAP-60 |
| SEC-N2 | The merged AndroidManifest of the APK (P6, P7, P11) | Backup and device transfer are off; no call, SMS, contacts or notification permission | By hand on a computer, AAP-77 |
| SEC-N3 | Any client writes to `admins` (S2) | Rejected | pgTAP `admins_read_own.test.sql` |
| SEC-N4 📱 | The app data is searched after a message was sent in airplane mode (P11) | No readable message or phrase | Phone, AAP-56, debug build |

## 6. What is not covered

- **Not built yet**: the Kazakh interface (NFR8),
  the upload of laws in the web admin (FR13).
- **Access matrix**: pgTAP covers only the part named in
  [security/roles.md](security/roles.md), Section 5. The policies of
  `requests`, `messages` and `users` are checked by the Integration checks and
  by AAP-60, not in CI.
- **By hand only, no automated test**: the nightly deletion (FR12-P2,
  FR12-N3), the constraint on confidential addresses (FR9-N2), reopening a
  closed request (FR5-N3), the form of a new request (FR4-P2, FR4-P3, FR4-N2),
  the 2 seconds of the API (NFR5-P1).
- **Not planned here**: load, accessibility, and whether the advice in the
  guides is right.

## 7. Scenarios for a real Android phone 📱

A pass on the emulator does not close these: they depend on the installed APK,
the launcher and settings of a real phone, its dialer and SMS app, its speed
or its storage. The Jest tests named next to them check only the logic.

| Task | Scenarios | Build |
|---|---|---|
| AAP-56, offline mode and SOS | FR8-P1, FR8-P2, NFR6-P2, NFR6-N2, NFR6-P3 | APK of the EAS profile `preview` |
| AAP-56, storage and contact | FR2-N6, NFR7-N1, NFR7-N2, SEC-N4 | Debug build (`npx expo run:android`): the APK of `preview` is not debuggable, so its data cannot be read |
| AAP-77, the APK | FR1-P4, FR1-N4, FR3-P2, SEC-P1 | APK of the EAS profile `preview`, not Expo Go |
| AAP-70, location and map | FR8-P5, FR9-P3, FR9-P4, FR9-N4 | APK |
| AAP-70, traffic | FR9-N5, NFR1-N2 | Debug build |

FR8-P1 and FR8-P2 need a SIM card, but no call is made and no SMS is sent. In
the protocol write the phone model, the Android version and the EAS build ID,
not the serial number.

## 8. When to run and how to record

| When | What | Record |
|---|---|---|
| Every pull request | The four CI jobs | The CI run |
| After a migration is applied to the project, or the AI lawyer is deployed | Integration, the matching check or `all` | Protocol with a link to the run |
| A task changes a screen | The emulator and web scenarios of that screen | Pull request or protocol |
| AAP-56, AAP-60, AAP-77 | The scenarios of the task | Protocol |

For a protocol, copy [testing/protocol-template.md](testing/protocol-template.md)
to `docs/testing/protocol-<date>-<task>.md`. It holds the date, the commit, the
test data, and the expected and actual result of each scenario. A failed
scenario gets a YouTrack task and is run again on the commit with the fix. A
workflow file or a test in the repository is not a result.
