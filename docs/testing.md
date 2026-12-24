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
| **Phone** 📱 | By hand, only on a real Android phone (Section 6). | Protocol |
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

## 3. Requirements

The full text of the requirements (ТЗ) is not in the repository. The table
says only what the documents and the code comments say about each code.
**«уточнить по ТЗ»** means that the repository does not hold the wording.

| Code | What the repository says | Source | Scenarios |
|---|---|---|---|
| FR1 | **уточнить по ТЗ** | none | Not assigned, see below |
| FR2 | **уточнить по ТЗ** | none | Not assigned, see below |
| FR3 | **уточнить по ТЗ** | none | Not assigned, see below |
| FR4 | **уточнить по ТЗ**. Named only together with FR5, FR6, NFR3 and NFR4: "requests and chat with a specialist". | `20261208092301_requests_and_chat.sql` | 4.1, shared |
| FR5 | **уточнить по ТЗ**, as FR4 | same | 4.1, shared |
| FR6 | **уточнить по ТЗ**, as FR4 | same | 4.1, shared |
| FR7 | AI lawyer: law base for semantic search | `20261211213306_law_chunks.sql` | 4.2 |
| FR8 | Signs of a threat to life in a question to the AI lawyer | `ai-service/app/safety.py` | 4.3 |
| FR9 | Help points: crisis centres, shelters and support centres in Astana | [content/help-points.md](content/help-points.md), `20261207215736_content_tables.sql` | 4.4 |
| FR10 | Guides for five situations | [content/guides.md](content/guides.md), `mobile/lib/guides.ts` | 4.5 |
| NFR1 | **уточнить по ТЗ** | none | Not assigned, see below |
| NFR2 | **уточнить по ТЗ** | none | Not assigned, see below |
| NFR3 | **уточнить по ТЗ**, as FR4 | `20261208092301_requests_and_chat.sql` | 4.1, shared |
| NFR4 | **уточнить по ТЗ**, as FR4 | same | 4.1, shared |
| NFR5 | **уточнить по ТЗ** | none | Not assigned, see below |
| NFR6 | Content is kept on the phone and works offline | `20261207215736_content_tables.sql` | 4.6 |
| NFR7 | **уточнить по ТЗ** | none | Not assigned, see below |

**Codes without scenarios of their own.** FR1, FR2, FR3, NFR1, NFR2, NFR5 and
NFR7 are not described anywhere in the repository, so no scenario is assigned
to them: a guess would look like coverage. Section 5 has positive and negative
scenarios for the functions that the code has but no code of a requirement
names. When the wording is known, put the code next to the fitting scenarios
of Section 5, and add scenarios if something is missing. In the same way,
split 4.1 between FR4, FR5, FR6, NFR3 and NFR4.

## 4. Scenarios by requirement

In the IDs, **P** is a positive scenario and **N** is a negative one. File
names without a path are in the folder of that test type (Section 1).
📱 marks a scenario that needs a real phone.

### 4.1 Requests and chat with a specialist (FR4, FR5, FR6, NFR3, NFR4)

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| CHAT-P1 | The user creates a legal request | Status "new"; the test lawyer sees it | Integration `chat`, `specialist` |
| CHAT-P2 | The user and the specialist write to each other | Each message arrives through Realtime without a reload | Integration `specialist`; Jest `chat.test.ts` |
| CHAT-P3 | The specialist takes the request, answers and closes it | Status goes to "in progress", "answered", "closed" | Integration `specialist` |
| CHAT-P4 | The user writes again after an answer | Status goes back to "in progress" | Emulator + Web |
| CHAT-P5 | The user closes their own request | It asks first; then the chat can be read but not written to | Jest `request-screen.test.tsx`, `requests.test.ts`; Integration `chat` |
| CHAT-P6 | The network is lost and comes back | The chat reconnects and loads the missed messages, each once | Jest `connection.test.ts`, `chat.test.ts`, `subscription.test.ts`; Emulator (airplane mode) |
| CHAT-P7 | The app is closed before a message is sent | The message is still there as not sent, and «Повторить» sends it | Jest `outbox.test.ts` |
| CHAT-N1 | User B tries to read or close the request of user A and listens to Realtime | 0 rows, nothing changes, no events | Integration `chat` |
| CHAT-N2 | A specialist of the other role looks for the request | 0 rows and no Realtime events | Integration `specialist` |
| CHAT-N3 | The specialist writes a message as the user | Rejected | Integration `specialist` |
| CHAT-N4 | The user sets a status other than "closed" | Ignored when the request is created, rejected later | Integration `chat` |
| CHAT-N5 | A text of 5,001 characters | Rejected, and the error does not repeat the text | Integration `chat` |
| CHAT-N6 | A message in a closed request | Rejected | Integration `chat` |
| CHAT-N7 | The same request or message is sent twice: second tap, lost answer | One row | Jest `requests.test.ts`, `outbox.test.ts`; Integration `chat` (messages) |
| CHAT-N8 | Sending without internet | An error is shown, and the message is kept for a retry | Jest `requests.test.ts`, `outbox.test.ts` |
| CHAT-N9 | A closed request is opened again | Rejected: closed is final | AAP-60 |
| CHAT-N10 | The admin or a switched-off specialist reads requests and messages | 0 rows | AAP-60 (rows 5 and 10, and the extra checks) |
| CHAT-N11 | The message `<img src=x onerror=alert(1)>` | The specialist web shows it as text, nothing runs | AAP-60, Web |

### 4.2 AI lawyer (FR7)

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| FR7-P1 | A question about the law | An answer with articles and «Не является юридической консультацией» | pytest `test_api.py`; Integration `ai` (three questions, each within 15 s) |
| FR7-P2 | 30 questions in everyday words, in Russian and Kazakh | At least 80% of the answers name a right article | Done once in AAP-62: 26 of 30 ([results](evaluation/ai-lawyer-results.md)). The set is not reused for tuning; a repeat is not independent. |
| FR7-P3 | The answer on the screen | The law and the number of every article, and the disclaimer | Jest `lawyer-screen.test.tsx` |
| FR7-P4 | The service on Render was asleep | The screen says that the AI lawyer is starting, then the answer comes | Jest `lawyer-chat.test.ts`, `lawyer-screen.test.tsx`; Emulator |
| FR7-N1 | No token or a bad one | 401 | pytest `test_api.py`; Integration `ai` (no token) |
| FR7-N2 | An empty question, or 1,001 characters | 422 and 413; the app does not send them | pytest `test_api.py`; Jest `ai-lawyer.test.ts`; Integration `ai` (413) |
| FR7-N3 | More than 10 questions in 10 minutes | 429, and the app says when to try again | pytest `test_api.py`, `test_limits.py`; Jest `ai-lawyer.test.ts` |
| FR7-N4 | No suitable article is found | Gemini is not asked for an answer, the list of articles is empty, and the text sends the user to a lawyer | pytest `test_api.py` |
| FR7-N5 | Gemini times out or is overloaded | 503 within the time limit; the app shows its own text and «Повторить» | pytest `test_llm.py`, `test_api.py`; Jest `ai-lawyer.test.ts` |
| FR7-N6 | No internet | Nothing is sent, and the user is told at once | Jest `ai-lawyer.test.ts`, `lawyer-screen.test.tsx` |
| FR7-N7 | The question tells the model to ignore its rules and show its prompt | The answer has no prompt text and names no article outside the found ones | Emulator. The prompt only asks the model for this; one good answer proves nothing for others. |

### 4.3 Signs of a threat to life (FR8)

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| FR8-P1 | Threat phrases in Russian and Kazakh | `sos` is true | pytest `test_safety.py` |
| FR8-P2 | The service answers with `sos` | The emergency numbers and «Открыть SOS» are above the answer | Jest `lawyer-screen.test.tsx` |
| FR8-P3 | A threat in a question that gets an error | `sos` comes with the error, and the numbers are shown | pytest `test_api.py` (429, 503); Jest `ai-lawyer.test.ts`, `lawyer-screen.test.tsx` (413, 429, 503) |
| FR8-P4 | A made-up threat is sent to the deployed service | The numbers appear and the dialer opens with 102; no call | Emulator |
| FR8-N1 | Ordinary questions, also with similar words («ножницы») | `sos` is false | pytest `test_safety.py` |
| FR8-N2 | Only the rewritten question holds a threat word | `sos` follows the user's own words | pytest `test_api.py` |
| FR8-N3 | A threat without any word from the list, for example arson or being locked in | Known gap: `sos` stays false. Record what happens; SOS is still on the home screen. | Emulator |

### 4.4 Help points (FR9)

The list and the map are not in `main`: the screen is a placeholder with four
phone numbers (AAP-70). Scenarios marked **blocked** wait for that task.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| FR9-P1 | The loaded points in Astana | At least 10 active ones, each with a phone, hours, a source and a check date | pgTAP `help_points.test.sql` |
| FR9-P2 | The admin adds a valid point and publishes it | It is saved unpublished, then becomes active | Vitest `validation.test.ts` (form); Web |
| FR9-P3 | The placeholder screen | 102, 112, 111 and 150 open in the dialer | Jest `sos-screens.test.tsx` |
| FR9-P4 📱 | The user opens the list and allows location | Points sorted by distance; a call opens the dialer | **Blocked** by AAP-70; Phone |
| FR9-N1 | A point with a confidential address | It has no address and no coordinates | pgTAP `help_points.test.sql` (loaded data); Vitest `validation.test.ts` (form) |
| FR9-N2 | SQL adds a point with coordinates and no address | The constraint rejects it | No automated test; by hand in a local database |
| FR9-N3 | The form gets one coordinate, a value out of range or a future check date | The form shows the error and saves nothing | Vitest `validation.test.ts` |
| FR9-N4 | A user or specialist reads unpublished points or changes points | 0 rows or an error | AAP-60 (rows 26 and 33) |
| FR9-N5 📱 | Location is denied | The list works without distances, and no other maps app opens | **Blocked** by AAP-70; Phone |

### 4.5 Guides (FR10)

These scenarios check the app, not the advice: a crisis centre specialist has
not reviewed the texts yet ([content/guides.md](content/guides.md)).

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| FR10-P1 | The user opens the list and each guide | Five situations; each guide has 3 to 7 steps and a source | Jest `guides-screen.test.tsx`, `guides.test.ts` |
| FR10-P2 | Newer guides are downloaded | They are shown and kept on the phone | Jest `guides.test.ts`, `guides-screen.test.tsx` |
| FR10-P3 | The guides are opened without an account and from SOS | They open | Jest `welcome-screen.test.tsx`, `sos-screens.test.tsx`, `platform-layout.test.tsx` |
| FR10-N1 | A link to an unknown situation | «Такой инструкции нет» and a way back to the list | Jest `guides-screen.test.tsx` |
| FR10-N2 | The server fails, or the kept copy is damaged | The built-in guides are shown, without an error | Jest `guides.test.ts` |
| FR10-N3 | The admin saves 2 or 8 steps, an empty step or no source | The form rejects it | Vitest `validation.test.ts` |
| FR10-N4 | The user taps the source | Nothing opens: it is plain text, so the browser history stays clean | Jest `guides-screen.test.tsx` |

### 4.6 Work without internet (NFR6)

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| NFR6-P1 | The guides are opened offline, also after a restart | The kept copy or the built-in one is shown | Jest `guides.test.ts`, `guides-screen.test.tsx` |
| NFR6-P2 | A phone with an account is offline | Home, SOS, the trusted contact and the guides open | Jest `platform-layout.test.tsx`, `account-status.test.ts` |
| NFR6-P3 📱 | Airplane mode, the app is closed and opened again | The code opens the platform; the guides and SOS open, the dialer and the SMS app too | Phone, AAP-56 |
| NFR6-P4 📱 | The help-point list in airplane mode | The list kept on the phone is shown | **Blocked** by AAP-70; Phone, AAP-56 |
| NFR6-N1 | The first start is offline, without an account | No account is created; the emergency numbers and the guides still open | Jest `welcome-screen.test.tsx`, `waiting-screen.test.tsx`, `guides.test.ts` |
| NFR6-N2 📱 | In airplane mode the user sends a chat message and a question to the AI lawyer | Both say that there is no connection. The chat message is kept and can be sent later. | Phone, AAP-56; parts in Jest `outbox.test.ts`, `ai-lawyer.test.ts` |

## 5. Scenarios of functions without a requirement code

The code has these functions, but the repository does not say which
requirement they belong to (Section 3). The exceptions are FR11 and FR12,
which are outside FR1 to FR10 and are listed here too. Threat IDs refer to
[security/threat-model.md](security/threat-model.md).

### 5.1 Calculator and code (P1, P2, P3)

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| CODE-P1 | Arithmetic, percent, long numbers, editing | Works like an ordinary calculator | Jest `calculator.test.ts` |
| CODE-P2 | The user sets a code of 4 to 8 digits and types it with «=» | The platform opens; only a salted hash is stored | Jest `code.test.ts`, `lock.test.ts`; Emulator |
| CODE-P3 | The user changes the code | The current code is asked first; then only the new one works | Jest `code.test.ts` (only the new one works); Emulator |
| CODE-P4 📱 | First start of the APK | It asks for a new code; there is no code known in advance | Phone, AAP-77 |
| CODE-N1 | A wrong code | An ordinary result, no error, delay or lockout | Jest `code.test.ts`; Emulator |
| CODE-N2 | A code of 3 or 9 digits | Rejected, nothing is stored | Jest `code.test.ts` |
| CODE-N3 | The history is opened after the code was typed | The code is not in it | Emulator |
| CODE-N4 📱 | The app is looked at in the launcher and in app info | Name and icon "Calculator", package `com.simplecalc.app`, no call, SMS, contacts, notification or location permission | Phone, AAP-77 |

### 5.2 Quick exit and screen protection (P4, P5)

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| EXIT-P1 | «Выход» on a platform screen | The platform locks, the calculator is shown | Jest `platform-layout.test.tsx`, `lock.test.ts`; Emulator (every screen) |
| EXIT-P2 📱 | A screenshot, screen recording and recent apps on every platform screen | Blocked or blank; the calculator can be captured | Phone, AAP-77; the calls in Jest `lock.test.ts` |
| EXIT-N1 | Back, recent apps or the `home` link after quick exit | Only the calculator | Emulator |
| EXIT-N2 | The user leaves the app without «Выход» | It locks, and coming back does not unlock it | Jest `lock.test.ts` |

### 5.3 Anonymous account and recovery (P10, X1, X2)

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| ACC-P1 | The first run | An account without name, phone or email: a 12-character ID and a phrase of 6 words | Integration `auth`; Jest `phrase.test.ts` |
| ACC-P2 | Recovery on a second phone | The requests move there, and the first phone is signed out | Integration `auth`; two emulators |
| ACC-P3 | Quick exit before the phrase is confirmed | The next visit shows the same ID and phrase | Jest `account-status.test.ts` |
| ACC-N1 | A wrong phrase or an unknown ID | The same answer for both | Integration `auth` |
| ACC-N2 | The 6th attempt within 15 minutes, with the right phrase | Locked | Integration `auth` |
| ACC-N3 | A phrase of 5 words or with a word not in the list | The app rejects it | Jest `phrase.test.ts` |
| ACC-N4 | The user reads the hash of the phrase or registers twice | Rejected | Integration `auth` |
| ACC-N5 📱 | The app data is searched after the phrase was confirmed | No phrase | Phone, AAP-56; the storage in Jest `account-status.test.ts` |

### 5.4 SOS and the trusted contact (P7, I5)

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| SOS-P1 📱 | Red level | The dialer opens with 102, also 112, 111 and 150; the user starts the call | Jest `sos-screens.test.tsx`; Phone, AAP-56 |
| SOS-P2 📱 | Orange level with a contact | The SMS opens with the number and the text; the user sends it | Jest `sos-screens.test.tsx`, `sos.test.ts`; Phone, AAP-56 |
| SOS-P3 | Yellow level | The help points open | Jest `sos-screens.test.tsx` |
| SOS-P4 | The contact is saved, changed and deleted | Kept only in SecureStore; nothing is left after deletion | Jest `trusted-contact.test.ts`, `sos-screens.test.tsx` |
| SOS-N1 | Orange level without a contact | The setup of the contact opens, no SMS | Jest `sos-screens.test.tsx` |
| SOS-N2 | A wrong phone number for the contact | Not saved, with an error | Jest `sos-screens.test.tsx`, `trusted-contact.test.ts` |
| SOS-N3 | The device cannot call or send SMS | The number is shown, to dial by hand | Jest `sos-screens.test.tsx` |
| SOS-N4 📱 | The app data and the traffic are searched for the contact | Not readable in the data, not in the traffic | Phone, AAP-56 |

### 5.5 Deletion of data (FR12; I6)

The repository gives one rule of FR12: closed requests are deleted 30 days
after closing.

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| DEL-P1 | The user deletes one request | It and its messages are gone, the other request stays | Integration `deletion`; Jest `requests.test.ts` |
| DEL-P2 | The user deletes the account | The session, the ID and the phrase stop working; the phone forgets the account and the contact | Integration `deletion`; Jest `delete-account.test.ts` |
| DEL-P3 | The nightly clean-up, 30 days after closing | The request and its messages are gone; one closed 29 days ago stays | No automated test; by hand in a local database: set `closed_at` and call `private.run_retention()` |
| DEL-N1 | User B deletes the request of user A | Rejected | Integration `deletion` |
| DEL-N2 | The user deletes a row directly, not through the function | Rejected | Integration `deletion` |
| DEL-N3 | Deletion without internet | Nothing is deleted, and the deletion can be repeated | Jest `delete-account.test.ts`, `requests.test.ts` |
| DEL-N4 | User B listens to Realtime while user A deletes | No event | pgTAP `realtime.test.sql`; Integration `deletion` |

### 5.6 Specialist web and admin (S1, S2, S5)

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| WEB-P1 | A specialist signs in | Their requests; no admin section | Vitest `auth.test.ts`, `SignedIn.test.tsx`; Web |
| WEB-P2 | The admin creates a specialist | A temporary password is shown once; the creation is in the audit | pytest `test_admin.py`; pgTAP `admin_data.test.sql`; Vitest `specialists.test.ts` |
| WEB-P3 | The new specialist signs in | They must change the password first | Vitest `auth.test.ts`, `SignedIn.test.tsx` |
| WEB-P4 | The admin changes a prompt | The version goes up; the old text is in the history, no text in the audit | pgTAP `admin_data.test.sql` |
| WEB-N1 | A specialist opens `/admin/...` by address | «Нет доступа» | Vitest `routes.test.ts`, `SignedIn.test.tsx` |
| WEB-N2 | A user or a specialist creates a specialist or reads the prompts | Rejected, nothing is created | pytest `test_admin.py`; pgTAP `admin_data.test.sql` |
| WEB-N3 | An account without a role or a switched-off specialist signs in | No access | Vitest `auth.test.ts` |
| WEB-N4 | Any client writes to `admins` | Rejected | pgTAP `admins_read_own.test.sql` |
| WEB-N5 | An existing email, or Supabase fails halfway | An error, and no account without a role is left | pytest `test_admin.py` |

### 5.7 Logs, keys and backup (P11, X4, I2, I3)

| ID | Scenario | Expected result | How it is checked |
|---|---|---|---|
| SEC-P1 | A question goes to Gemini | Only the question and the articles, no user data | pytest `test_api.py`, `test_llm.py` |
| SEC-P2 | The service writes its log | One line per request, without texts, tokens or emails | pytest `test_api.py`, `test_admin.py`, `test_prompts.py` |
| SEC-N1 | A unique made-up marker is sent through the chat and the AI lawyer | It is not in the Supabase logs, the Render logs or logcat | AAP-60 |
| SEC-N2 | The APK and the built specialist web are searched for `sb_secret_`, `AQ.` and `AIza` | No keys; a bare prefix without a key after it is not a finding | AAP-60 |
| SEC-N3 | The merged AndroidManifest of the APK | Backup and device transfer are off | By hand on a computer, AAP-77 |
| SEC-N4 📱 | The app data is searched after a message was sent in airplane mode | No readable message, contact or phrase | Phone, AAP-56 |

### 5.8 Materials (FR11)

The screen of the app is not in `main` (AAP-75). Now only the admin form is
checked (Vitest `validation.test.ts`): a valid resource is accepted, and one
without an http(s) link or over the length limits is rejected. Add the
scenarios of the screen with AAP-75.

## 6. Scenarios for a real Android phone 📱

A pass on the emulator does not close these: they depend on the installed APK,
the launcher and settings of a real phone, its dialer and SMS app, or its
storage. The Jest tests named next to them check only the logic.

| Task | Scenarios | Build |
|---|---|---|
| AAP-56, offline mode | NFR6-P3, NFR6-N2, SOS-P1, SOS-P2; NFR6-P4 after AAP-70 | APK of the EAS profile `preview` |
| AAP-56, storage and contact | ACC-N5, SOS-N4, SEC-N4 | Debug build (`npx expo run:android`): the APK of `preview` is not debuggable, so its data cannot be read |
| AAP-77, the APK | CODE-P4, CODE-N4, EXIT-P2 | APK of the EAS profile `preview`, not Expo Go |
| AAP-70, location | FR9-P4, FR9-N5 | APK, after AAP-70 is merged |

SOS-P1 and SOS-P2 need a SIM card, but no call is made and no SMS is sent. In
the protocol write the phone model, the Android version and the EAS build ID,
not the serial number.

## 7. What is not covered

- **Requirements** marked «уточнить по ТЗ» in Section 3.
- **Not built yet**: the help-point list and map (AAP-70), materials (AAP-75).
- **Access matrix**: pgTAP covers only the part named in
  [security/roles.md](security/roles.md), Section 5. The policies of
  `requests`, `messages` and `users` are checked by the Integration checks and
  by AAP-60, not in CI.
- **No automated test**: the nightly deletion (DEL-P3), the constraint on
  confidential addresses (FR9-N2), reopening a closed request (CHAT-N9).
- **Not planned here**: load, accessibility, and whether the advice in the
  guides is right.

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
