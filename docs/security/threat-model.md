# Threat model

This document covers the Android app (React Native, Expo), the Supabase
backend, the AI lawyer service and the specialist web workspace. It replaces
the model of the Django prototype, which is kept in the `django-prototype` tag.

Status: interim revision of 20 December 2026. It describes the code in `main`
at commit `0162e09`; the help points (AAP-70) and the instructions (AAP-71)
were added on 24 December 2026, and the materials (AAP-75) on 29 December
2026. The final revision comes at stage 4 (AAP-64). Section 4
gives the status of every control:

- **In code**: the control is in `main`.
- **Partly**: a part is in `main`. The cell names what is missing.
- **Not yet**: nothing is in `main`.

"In code" does not mean "checked". A control counts as done only after its
check passes and the result is recorded. The main checks, AAP-56 and AAP-60,
have not been run yet.

## 1. Scope and assumptions

### What we protect

The platform helps people affected by domestic violence. Discovery can lead to
more violence, so we protect two things: what the user writes, and the fact
that the user is seeking help at all. When a control conflicts with
convenience, hiding the fact of use wins.

### Components

- **Mobile app**: Android, React Native (Expo), to be distributed as an APK
  through GitHub Releases (AAP-77, no APK is published yet). It is disguised as
  a working calculator, and a code chosen by the user opens the platform.
  Section 4 also covers a screen that is not in `main` yet: the AI lawyer
  (AAP-73).
- **Supabase**: PostgreSQL with Row Level Security (RLS), anonymous sign-in,
  Realtime for chat and pgvector for law texts. Server functions are Postgres
  functions. There are no Edge Functions yet.
- **AI lawyer**: FastAPI service on Render. It finds articles of Kazakhstan law
  in pgvector and gets an answer from an LLM through an OpenAI-compatible API.
  The provider is Google Gemini (`gemini-3.1-flash-lite`, free tier). It is set
  by `LLM_BASE_URL`, `LLM_MODEL` and `LLM_API_KEY` and can be changed without
  changing the code. The law base holds articles of Law No. 245-VIII "On
  Offence Prevention", which replaced Law No. 214-IV on domestic violence
  prevention on 2 March 2026, and of three codes (`ai-service/data/README.md`).
- **Specialist web**: React app for psychologists and lawyers, to be deployed
  on Vercel. Its admin section (AAP-76) is open only to accounts with a row in
  `admins`.

### Primary adversary

The primary adversary is an abuser who can physically use the user's unlocked
phone but has no access to the servers.

### Assumptions

1. The abuser can unlock the phone, or take it while it is unlocked, and use it
   for several minutes, repeatedly.
2. The abuser has no access to the Supabase, Render, Google, Vercel or GitHub
   accounts of the project, and cannot obtain data from these providers.
3. The phone runs an unmodified Android without spyware, stalkerware or remote
   access tools, and it is not rooted.
4. The user can be alone with the phone for a few minutes to install the app
   and complete the first-run screen.
5. All traffic between the app, the services and the providers uses TLS.
   Server-side keys stay on the server.
6. The project is an academic prototype. Specialists are test accounts run by
   the team, and only fictional data is used. This model describes what must
   hold before any real use.

## 2. Assets

| Asset | Where it exists | Harm if disclosed |
|---|---|---|
| Fact of using the app | The installed app and its traces on the phone: app list, permissions, APK download, call and SMS history, network connections. A mark that this phone has an account, in SecureStore. | The abuser learns that the user is seeking help. This is the main risk of escalation. |
| Text of requests and chat messages | Supabase database, Realtime traffic, the screens of the user and the assigned specialist. Messages that the server has not confirmed yet are also kept on the phone, encrypted. | Reveals abuse, plans to leave, places and people |
| Questions to the AI lawyer | The phone while typing; in transit through the AI lawyer service to Google (Gemini API) | Same as messages. Google is a third party. On the free tier it uses the text to improve its products, and its reviewers may read it (I3). |
| Secret phrase (with the recovery ID) | Shown on the first-run screen. Until the user confirms writing them down, both are kept in SecureStore, then they are deleted from the phone and only the user has them. The recovery ID is `users.public_id`. The server stores only a bcrypt hash of the phrase. | Anyone with the recovery ID and the phrase can sign in on another device and read the conversations. |
| Calculator code | The user's memory. The phone stores only a salted hash, in SecureStore. | Opens the platform on this phone |
| Trusted contact: name, phone and SMS text | Only on the phone, in SecureStore. When the user opens the SMS, the phone number and the text also go to the messaging app. | Exposes the person the user relies on, who may be put at risk too |
| Location | Only in the app's memory while the help points are open (AAP-70). Never stored, logged or sent. | Reveals where the user is or which shelter they visit |

SecureStore is `expo-secure-store`: values are encrypted with a key from the
Android Keystore.

## 3. Adversaries

**A1. Abuser with access to the phone.** Can see the app list and app info
(name, icon, permissions), recent apps, notifications, call log, SMS, browser
history and Downloads, the clipboard and keyboard suggestions. Can open the app
and type into it, and can force the user to open it.

**A2. Curious or mistaken specialist or admin.** A specialist has a legitimate
account and may try to read conversations not assigned to them, try to
identify a user, copy a conversation, or make mistakes such as replying in the
wrong conversation. The admin manages specialist accounts but has no access to
requests and messages, and may misuse account management to read them.

**A3. External attacker on the API.** Has the public app and the publishable
Supabase key, like any user. May guess IDs and phrases, call the database API,
Realtime and the AI lawyer directly, read other users' data, or abuse the
service. This can also be the abuser with their own copy of the app.

**A4. Infrastructure providers.** Supabase and Render see the user's network
metadata: IP address, timing and request sizes. Vercel will see the same for
specialists. OpenFreeMap, the map tile provider (AAP-70), sees the user's
IP address and the map area viewed. Supabase stores the database
content. Render and Google see the text of AI lawyer questions. Google receives
them from the AI lawyer service, not directly from the phone, so it does not
see the user's IP address.

## 4. Threats and controls

Threat IDs: P for the phone (A1), S for specialists and the admin (A2), X for
the API (A3), I for infrastructure (A4). "Residual" names what a control does
not cover. AAP-60 (access and logs) and AAP-56 (offline mode and contact
storage) are verification tasks.

### A1. Abuser with access to the phone

| Threat | Control | Status | Task | Verification |
|---|---|---|---|---|
| **P1.** The app list or app info shows an unfamiliar app | The launcher name and icon are "Calculator", and the package name is neutral (`com.simplecalc.app`). The app works as a real calculator. | In code | AAP-66 | On a test phone with the APK, not in Expo Go, check the launcher, Settings → Apps → app info and the package name |
| **P2.** The abuser opens the app and types something | Any input other than the code works as normal arithmetic. A wrong code causes no error, delay or lockout that hints at a hidden function. The calculator history is kept only in memory and never records a bare number, so the code does not appear in it. Residual: until a code is set, the app opens on the code setup screen. | In code | AAP-66 | Manual test with wrong codes and with long and invalid input: only calculator results appear. The history does not show the code. |
| **P3.** The abuser guesses the code or reads it from the phone | The user chooses a code of 4 to 8 digits on the first start. The setup screen advises against birthdays and simple sequences but does not reject them. SecureStore keeps only a random 16-byte salt and the SHA-256 hash of the salt and the code. Changing the code takes the current one. Residual: SHA-256 is fast and the code is short, so anyone who extracts the salt and the hash finds the code almost at once. The protection is the Keystore encryption, not the hash. Attempts are not limited, because a lockout would reveal the hidden function (P2). A build with `EXPO_PUBLIC_DEMO_BUILD=1` has a publicly known code and must never be given to users. | In code | AAP-66 | Unit tests: the stored value is not the code, and the same code saved twice gives different values. AAP-56: inspect the app data of a debug build. AAP-77: the release APK asks for a new code on the first start. |
| **P4.** Recent apps, screenshots or screen recording show the platform | FLAG_SECURE is on while the platform or the code setup screen is open, so the recent apps preview is blank and screenshots and recording are blocked. It stays on for a second after the calculator is back. The calculator itself can be captured, like any other app. When the app goes to the background, the platform locks and the calculator is shown next time; the one exception is the location permission dialog (Section 5). Confirmations are shown on the screen itself, not in system dialogs, which FLAG_SECURE would not cover. Residual: if Android refuses to set the flag, the platform still opens. | In code | AAP-67 | On every screen, open recent apps and try a screenshot. Reopen from recent apps: the calculator asks for the code. |
| **P5.** The abuser comes in while the platform is open | Every platform screen has a quick exit button, «Выход», in the same corner, also while loading and on errors. One tap locks the platform and shows a cleared calculator instead of it, so Back does not return to the platform. Links such as `simplecalc://home` also open the calculator. Sent messages are not lost (P11), but unfinished drafts are. Residual: the code setup screen of the first start is outside the platform and has no such button. | In code | AAP-67 | UI test on every screen: after quick exit, Back and reopening from recent apps show only the calculator |
| **P6.** Notifications show on the lock screen, in the notification shade or in notification history | The app sends no notifications: it has no push service, and the notification permission is blocked in `app.json`. New chat messages appear only after the user unlocks the platform, and the chat disconnects when the platform locks. | In code | AAP-43, AAP-65, AAP-72 | Check the merged AndroidManifest and the dependencies for POST_NOTIFICATIONS and push libraries. Send a specialist reply while the app is closed: nothing appears. |
| **P7.** The call log, SMS history or app permissions show SOS use | SOS only opens the system dialer or messaging app with the number and the text filled in. The user confirms the call or sends the SMS there. The app has no call, SMS or contacts permission and keeps no SOS history; the location permission is covered in P12. The SOS screen warns that the call and the SMS stay in the phone's history and that an unsent SMS may stay as a draft. The default SMS text does not mention the app. Residual: records in system apps and at the mobile operator (Section 5). | Partly: the other screens with call buttons do not show the warning yet (AAP-77, Section 7) | AAP-69, AAP-71, AAP-77 | Check that each button opens the dialer or the SMS with the right number, without calling. Traces exist only in system apps. The merged AndroidManifest has no CALL_PHONE, SEND_SMS or READ_CONTACTS. |
| **P8.** Browser history, Downloads or synced browser data show the app | All platform content is shown inside the app. Only the links of the materials open the system browser, and only after a warning on the screen that the page stays in the browser history and that the platform locks (AAP-75). All other links the app opens are `tel:` and `sms:`. The first-run screen reminds the user to delete the APK and the download page from browser history. Residual: a page the user opens after the warning stays in the browser history, and in the synced history of the browser account. | In code for the existing screens and the materials. The rule for the links of law articles (Section 7) is for a screen that is not in `main` yet. | AAP-68, AAP-73, AAP-75 | Go through every screen and confirm that browser history does not change, except for a link of the materials opened after the warning. Review the first-run text. |
| **P9.** The clipboard or keyboard suggestions keep typed text | The app never copies the ID, phrase or messages to the clipboard, and the ID and the phrase cannot be selected on their screen. The code is typed on the app's own keypad. The fields for the ID, the phrase, requests, messages and the trusted contact turn off autocorrect and autofill and use a keyboard type in which Gboard does not suggest or learn words; the phone number uses the number pad. Residual: some keyboards ignore this request. | Partly: the question field of the AI lawyer is not in `main` (AAP-73) | AAP-68, AAP-69, AAP-72, AAP-73 | After a session, the clipboard holds no app data and Gboard does not suggest words typed in the app |
| **P10.** The abuser gets the ID and phrase and reads the account from another device | The ID and the phrase are shown only until the user confirms writing them down. Until then SecureStore keeps them, so that quick exit does not lose a phrase that nobody can show again, and the next visit by code opens the same screen. After the confirmation they are deleted from the phone and cannot be shown again. Recovery moves the account to the new phone and signs out the old one. The user can delete the account through the delete-account function. Residual: anyone who has both the ID and the phrase can sign in. Until the confirmation, anyone who knows the code sees them on this phone. | In code | AAP-41, AAP-67, AAP-68, AAP-47 | Unit tests: the ID and the phrase are kept only in SecureStore and deleted after the confirmation. AAP-56: after the confirmation, the app data contains no phrase. |
| **P11.** App data is read from the phone's storage or copied off the phone through backup or device transfer | Android backup and device-to-device transfer are disabled: `allowBackup` is false, and the data extraction rules for Android 12 and later exclude every domain. The code hash, the trusted contact and the account mark are in SecureStore. The session and the messages that the server has not confirmed yet are encrypted with AES-256 in AsyncStorage, with the key in SecureStore. An unsent message is removed once the chat shows it, when the user discards it, and with its request or account. Chat history and drafts are kept only in memory. Residual: if the account is recovered on another phone, the old phone keeps the trusted contact until it is deleted there. | In code | AAP-66, AAP-67, AAP-69, AAP-43, AAP-72 | Check the merged AndroidManifest for disabled backup and the data extraction rules. AAP-56: after sending a message in airplane mode, the data directory of a debug build has no readable contact, phrase or message. |
| **P12.** The location permission or location history shows visits to help points | Location is requested only when the user opens the help points, and "only this time" is enough. It is read once, never in the background. Without the permission, the list is shown without distances. No external maps app is opened: calls are made straight from the help-point card, and the map is shown inside the app. MapLibre keeps no map tiles on the phone. Residual: app info lists location among the permissions of a calculator even before the first use, and from Android 12 the privacy dashboard shows that the calculator used the location. The platform stays open under the permission dialog (Section 5). | In code | AAP-70 | App info shows location as not allowed before first use. The list works with the permission denied. No action in the help-point list, card or map opens an external maps app. |
| **P13.** The abuser cuts the internet | SOS calls and SMS work without internet (see "SOS levels" below). On a phone with an account, home and SOS open before the server answers. The help-point list is kept on the phone after the first download and opens without internet; if there is none yet, the screen shows 102, 112, 111 and 150 at once. The map needs internet, and the screen says so. The instructions for five situations are bundled in the app. Residual: the help points are not on the phone until they have been opened once with internet. | In code | AAP-69, AAP-70, AAP-71, AAP-55 | AAP-56: in airplane mode, the instructions, SOS and help points work |

#### SOS levels

**Awaiting the supervisor's approval.** The code in `main` (AAP-69) works as
described here. P7, P13 and I5 will be revised if the approved logic differs.

| Level | Situation on the button | What it does |
|---|---|---|
| Red | Threat to life | Opens the dialer with 102 (police). Next to it are 112 (emergency services), 111 (contact centre for family, women and children) and 150 (helpline). |
| Orange | Violence or a threat of attack | Opens an SMS to the trusted contact with the saved text. Without a contact, opens its setup screen. |
| Yellow | Dangerous, but no threat to life now | Opens the help points: a list with call buttons, the nearest first, and a map on request (AAP-70). Without a list on the phone and without internet, shows the same four numbers. |

- The red level needs no account: it opens from the first-run screen and is
  shown on the connection error screen. The orange and yellow levels need an
  account.
- The app cannot ask the server about the account without internet, so
  SecureStore keeps a mark that this phone has one. It says nothing else, and
  it is erased with the account. A phone without the mark shows only a loading
  indicator while the server is being asked, then the first-run screen or the
  connection error screen, both with the red level.
- The trusted contact is typed by hand. The app does not read the phone's
  contacts.
- Opening the dialer or the messaging app takes the platform to the background,
  so it locks (P4).

### A2. Curious or mistaken specialist or admin

| Threat | Control | Status | Task | Verification |
|---|---|---|---|---|
| **S1.** A specialist reads conversations not assigned to them, through the web, direct API calls or Realtime | RLS is enabled on every table and denies by default. Specialist policies require the conversation to be assigned to that specialist and the specialist to be active. Realtime checks the same policies before it sends a new message or a status change. | In code | AAP-40, AAP-43 | AAP-60: a test matrix with two users and two specialists. An unassigned specialist reads 0 rows, cannot insert and receives no Realtime events. |
| **S2.** Someone gives themselves the specialist role or an assignment | Only the server sets assignments, and only server tables define roles. The admin can change `role`, `display_name` and `is_active` in `specialists`, but cannot add or delete rows or change `user_id`: a specialist is only switched off, and only the service role can delete the row. Only the service role writes `admins`. Policies never trust auth metadata that users can edit. The specialist web has no self sign-up and signs out any account without an active `specialists` row. The full access matrix is in `docs/security/roles.md`. | Partly: the function that creates specialists does not exist. The project owner adds them with SQL. | AAP-40, AAP-48 | AAP-60: an anonymous user who edits their own metadata or writes to the role or assignment table is rejected |
| **S3.** A specialist tries to identify a user | The specialist web shows the author only as «Пользователь» and never requests the internal user ID. No specialist can read `users`, so they never see the ID used for recovery and cannot lock the user out of recovery (X1). The platform stores no name, phone, email, location or trusted contact. Residual: users may write identifying details themselves; the app asks them not to when they create a request. Through direct API calls a specialist can read the random internal user ID in requests assigned to them and see that two requests come from the same user. | In code | AAP-41, AAP-72, AAP-74 | AAP-60: review the schema and the specialist screens. No personal fields exist. |
| **S4.** A specialist copies a conversation or replies in the wrong one | The specialist web has no export or bulk download. Each conversation opens on its own, with its category, status, date and request text at the top. No user ID is shown. The open request is kept in memory, not in the address or the browser history, and the session ends when the tab is closed. Residual: anyone who can read a conversation can copy it, and only organisational rules cover this. | In code | AAP-74 | AAP-60: review the specialist web features |
| **S5.** The admin creates a specialist account and reads new requests through it | Creating and changing specialists is written to `audit_events`. The admin does not read requests and messages directly. Residual: only organisational rules protect against this. | Partly: the admin has no access to requests and messages. `audit_events` records only deletions by users, so a change of a specialist leaves no record yet. | AAP-40, AAP-48 | AAP-60: creating and changing a specialist both appear in `audit_events` |

### A3. External attacker on the API

| Threat | Control | Status | Task | Verification |
|---|---|---|---|---|
| **X1.** Guessing the phrase for a known ID | The phrase is six random words from a list of 2,048 words, which gives 66 bits. The server stores only a bcrypt hash. After 5 failed attempts for one ID within 15 minutes, counted on the server, every attempt for that ID is rejected. The error is the same for an unknown ID and a wrong phrase. Residual: someone who knows an ID can lock its owner out of recovery for 15 minutes. | In code | AAP-41 | AAP-60: the 6th attempt within 15 minutes is rejected even with the right phrase, the error for an unknown ID is identical, and the table holds only bcrypt hashes |
| **X2.** Enumerating IDs, or cracking phrases from a leaked database | IDs are random (12 characters, 60 bits), not sequential. The phrase entropy and bcrypt (cost 10) make offline cracking impractical. | In code | AAP-41 | AAP-60: IDs from consecutive sign-ups show no pattern. Review the bcrypt cost. |
| **X3.** Reading or changing other users' data, or subscribing to their Realtime messages, with the publishable key | RLS is enabled on every table in exposed schemas and denies by default. Database functions run with the caller's rights or check `auth.uid()` explicitly. The chat uses Realtime Postgres Changes, which checks the SELECT policies for every subscriber before sending a new or changed row. Clients ignore events that other clients send on a channel. Realtime does not apply RLS to DELETE events, so the publication sends only new and changed rows, and no DELETE events (Section 7). | In code | AAP-40, AAP-43, AAP-80 | AAP-60: user B tries to read, change and subscribe to user A's data and gets nothing. AAP-80: a pgTAP test checks the events of the publication, and `mobile/scripts/check-deletion.mjs` checks that user B, subscribed to every event, receives nothing when user A deletes a request. The Supabase Security Advisor reports no table without RLS. |
| **X4.** Secret keys are extracted from the APK or the specialist web | The app and the specialist web contain only the publishable key, and the specialist web refuses to start with a secret key. The Supabase secret key and the Gemini key are kept only in the environment variables of the AI lawyer service on Render. They are entered in the Render dashboard, and `render.yaml` holds only their names. Developers who run the service locally keep them in `ai-service/.env`, which is not committed. The GitHub Actions workflows use neither key. | In code | AAP-41, AAP-46, AAP-74 | AAP-60: search the unpacked release APK and the built specialist web for `sb_secret_`, `AQ.` and `AIza`. Keys of the Gemini API start with `AQ.` (new format) or `AIza`. A key is a long run of letters, digits, `-` and `_` after the prefix; `AQ.` alone can match by chance in a binary file. |
| **X5.** Script injection into the specialist web through message text | Messages are rendered as plain text. React escaping stays on, and raw HTML is never rendered. | In code | AAP-74 | AAP-60: send `<img src=x onerror=alert(1)>` as a message. The specialist web shows it as text. |
| **X6.** Flooding the AI lawyer to use up the Gemini quota or crash the service | The endpoint requires a valid Supabase session token, limits a question to 1,000 characters and a request to 16 KB by its declared size, and allows 10 questions per user in 10 minutes. The LLM is asked at most twice per question and only if a suitable article is found. Residual: the limit is per account, and accounts are anonymous, so an attacker can create more of them. The counts are kept in memory and are lost on restart. `/health` and `/warmup` need no token. | In code | AAP-46 | A request without a token gets 401, an oversized question gets 413 and a burst over the limit gets 429 |
| **X7.** The abuser uses the app to find the shelter where the user hides | A help point with a confidential address is stored without an address and coordinates, only with its phone. A database constraint rejects coordinates without an address. | In code | AAP-42, AAP-70 | Review the help-point data: no point with a confidential address has an address or coordinates. The screen shows such points only in the list. |

### A4. Infrastructure providers

| Threat | Control | Status | Task | Verification |
|---|---|---|---|---|
| **I1.** Supabase, or anyone with the secret key, reads stored messages | Data minimisation: no name, phone, email, location or contact is stored, and messages are linked only to random IDs. Users can delete their account and all its data through the delete-account function. Residual: messages are not end-to-end encrypted, so the provider can technically read them. | In code | AAP-41, AAP-47 | AAP-60: review the schema. AAP-47: after deletion, the user's rows are gone from every table. |
| **I2.** Logs keep message or question text | The mobile app and the specialist web write nothing to the console. The AI lawyer service writes one line per request: method, path, status and time. Uvicorn's access log and the request lines of the HTTP client are off, so there are no texts, tokens or addresses of Supabase and Gemini, and an invalid body is not echoed back. An unexpected error is logged as a Python traceback instead, which shows code lines, not the question or the token. Questions go in the POST body, never in the URL. The database rejects a text of the wrong length with an error that does not contain the text. | In code | AAP-43, AAP-46, AAP-72, AAP-74 | Unit tests of the AI lawyer check the log line. AAP-60: send a unique marker string through the chat and the AI lawyer, then search the Supabase logs, Render logs and logcat for it. |
| **I3.** Google sees and keeps question text | The AI lawyer service sends the Gemini API only the question and up to five retrieved articles, with no user ID, token, IP address or earlier questions. If no suitable article is found, nothing is sent. Before the first question, the app warns that the text goes to an external AI provider and asks the user not to include names or addresses. Residual: the question itself may be sensitive. On the free tier Google keeps and uses it (see "Gemini API terms" below), so the free tier is only for development and demos with made-up questions. | Partly: the service is in code, the app screen with the warning is not (AAP-73) | AAP-46, AAP-73 | Unit test: the request holds only the question and the articles. Check the warning on a fresh install. Before real use: the Google project is on the paid tier. |
| **I4.** A server learns the user's location | The help-point list is downloaded in full, and distances are computed on the phone. The app sends the coordinates nowhere. Residual: Android finds the position through its own location service, which may use Google's servers, depending on the phone's settings. | In code | AAP-70 | Capture the traffic of a debug build while using the yellow button. No request contains coordinates. |
| **I5.** The trusted contact leaves the phone | The contact is stored only on the phone, in SecureStore, and is never synced or logged. Only the messaging app receives the phone number and the text, when the user opens the SMS. The user can delete the contact on its screen, and deleting the account erases it. | In code | AAP-69 | AAP-56: capture traffic while saving and using the contact, and inspect the app data |
| **I6.** Deleted data stays with providers | The delete-account function removes the auth account, the `users` row and all the user's requests and messages. The app then erases the trusted contact, the account mark and unsent messages from the phone. Closed requests are deleted 30 days after closing, and anonymous sign-ins that never registered after 7 days. Residual: `audit_events` keeps the time of a deletion and, for a request, its random ID. Provider backups keep data until they expire. Questions already sent to Google cannot be deleted from the app. | In code | AAP-47, AAP-72 | AAP-47: after deletion, sign-in with the old ID and phrase fails and no rows remain |
| **I7.** The tile provider sees which map area is viewed | The default view is a list of help points sorted by distance, and it works offline. The map opens only on request, inside the app: MapLibre with OpenFreeMap tiles, without a Google key. No location is sent with tile requests. Residual: the viewed area may be near the user. | In code | AAP-70 | Capture the traffic of a debug build. The list makes no tile requests until the map is opened, and tile requests carry only the tile path, with no position or user ID added. |

#### Gemini API terms

Checked on 20 December 2026 in the
[terms](https://ai.google.dev/gemini-api/terms) (effective 23 March 2026) and
the [list of model shutdowns](https://ai.google.dev/gemini-api/docs/deprecations).

- **Free tier, used now.** Google uses questions and answers to improve its
  products, and human reviewers may read them. Google asks not to submit
  sensitive, confidential or personal information. A question about domestic
  violence is sensitive even without a name.
- **Paid tier, needed for real users.** Questions and answers are not used to
  improve products. Google logs them for a limited time to detect violations;
  the terms do not name the period.
- **Age.** Only people aged 18 or older may use the API, and it may not be used
  in an app that is directed towards or likely to be accessed by people under
  18. The paid tier does not change this. The app does not mention age yet
  (Sections 6 and 7).
- **Shutdown.** Google may turn off `gemini-3.1-flash-lite` on 7 May 2027 or
  later. Without a replacement the AI lawyer answers with an error; SOS and the
  chat do not depend on it. The replacement Google names is
  `gemini-3.5-flash-lite`, set in `LLM_MODEL`.

When the provider or the model changes, check these points again.

### Verification rules

- Record the date, commit, APK build and result of every check.
- Never call 102, 112, 111 or 150 in tests. The numbers are fixed in the code,
  and there is no test build with other numbers. Check only that the dialer
  opens with the right number, and do not press call.
- For the SMS check, use a team member's number as the trusted contact.
- Use fictional data only, including in screenshots and logs.

## 5. Out of scope

The controls above make it less likely that the abuser discovers the app or
reads what the user wrote. They do not guarantee it, and neither the app nor
its documentation may promise complete anonymity or safety. This model does
not address the following risks.

- **Spyware on the phone.** Stalkerware, remote access tools, malicious
  keyboards or accessibility services, and rooted phones can read the screen
  and keystrokes and bypass FLAG_SECURE. The app cannot reliably detect them.
- **Network metadata.** Supabase, Render, Vercel, OpenFreeMap and the network
  operator see IP addresses, timing and the domains contacted. A home router
  controlled by the abuser can show that the phone connected to Supabase or
  Render.
- **Call and SMS traces in system apps.** SOS calls stay in the call log and
  with the mobile operator. SMS to the trusted contact stay in the messaging
  app and on the contact's phone, and an unsent SMS may stay as a draft. The
  app cannot delete them. The SOS screen warns about this, and the offline
  instructions (AAP-71) will explain where the records remain.
- **Coercion and observation.** If the abuser forces the user to open the app
  and enter the code, or to reveal the phrase, everything in the account is
  exposed. The same is true if the abuser watches the user type the code or
  photographs the screen. Quick exit and data deletion reduce what can be
  found, but no technical control prevents this.
- **The platform under the location permission dialog.** A risk accepted on
  purpose (AAP-70). Android shows this dialog as another activity, so the app
  is reported as being in the background, the same as after leaving it.
  Locking then would throw the user out to the calculator in the middle of
  SOS. So the platform stays open only while that one request is open; its
  answer or an error ends the exception. If the user presses Home on the
  dialog or the screen turns off, the app gets no separate event. Someone who
  opens the app again within 30 seconds of the request then sees the help
  points without the code. After 30 seconds the platform locks on return.
  FLAG_SECURE stays on all the time. Android shows the dialog only until the
  user allows access or refuses twice; after "only this time" it asks again on
  a later visit.
- **Accounts shared with the abuser.** If the abuser can access the user's
  Google account, synced browser history and Maps location history may show
  the download page or visits to help points.

## 6. Open questions

1. **SOS levels.** The logic of the three levels is in the code but still
   awaits the supervisor's approval. This includes the choice to open the
   dialer instead of calling directly. A direct call needs the CALL_PHONE
   permission, which is visible in app info.
2. **Users under 18.** The Gemini terms do not allow an app that people under
   18 are likely to use, and the app may reach them. The team chose an age note
   on the AI lawyer screen (Section 7). Whether the note is enough is for the
   supervisor to decide. The alternatives are to close the AI lawyer to minors
   or to change the provider.
3. **Retention periods.** Closed requests with all their messages are deleted
   30 days after closing (FR12, AAP-47). How long inactive accounts are kept and
   how long Supabase backups keep deleted data awaits the supervisor's decision.

## 7. Team decisions

Decisions of 20 December 2026, and of 21 December 2026 for AAP-48. The AAP-48
and AAP-80 rows come with the code of those tasks; none of the other changes
is in `main` yet. Sections 1 to 4 still describe commit `0162e09`, except X3:
the AAP-48 rows change the status of S2 and S5 and add the prompts to the
data that the admin controls, and the AAP-80 row removes the residual of X3.

| Topic | Decision | Task |
|---|---|---|
| Paid Gemini tier (I3) | It is not turned on. There are no real users before the thesis defence, so the free tier with made-up questions is a limitation of the prototype. The paid tier is still required before any real use. | — |
| Users under 18 (I3) | The AI lawyer screen carries the note "for users over 18" («для пользователей старше 18 лет»). The final decision is the supervisor's (Section 6). | AAP-73 |
| Links to laws and materials (P8) | Tapping a link does not open it. If a screen does open links, it first warns that the page stays in the browser history. | AAP-73, AAP-75 |
| DELETE events in Realtime (X3) | They are removed from Realtime. Done: the `supabase_realtime` publication sends only INSERT and UPDATE, for the whole publication, which holds only `requests` and `messages`. The app and the specialist web listen only to new messages and status changes; a deleted request disappears from the specialist web at the next load. The setting applies to the project when the migration is pushed after the merge. Residual: a table added to the publication later also sends no DELETE events, and the setting can be changed back in the dashboard (Database → Publications); the pgTAP test checks it only in the local database. | AAP-80 |
| Warning about call traces (P7) | It is added to the other screens with call buttons: the first-run SOS screen, the connection error screen and the help points. | AAP-77 |
| Retention of inactive accounts and backups (I6) | Not decided by the team: awaits the supervisor (Section 6). | — |
| Creating specialists (S2, S5) | The admin creates them through `POST /admin/specialists` of the AI lawyer service, not through a Supabase Edge Function. The secret key stays only in that service on Render (X4), the service is deployed with every merge, and its tests run in CI. Only a caller with a row in `admins` gets an account created, and the database checks the admin again. The admin receives a temporary password once and gives it to the specialist in person. The specialist web makes the specialist change it at the first sign-in (AAP-76). | AAP-48 |
| Audit of specialist changes (S5) | Every creation and change of a `specialists` row is written to `audit_events` with the admin's ID in the new `actor_id` column. The admin cannot delete a row, only switch the specialist off; a deletion is possible only with the service role and is written without `actor_id`. Deletions by users stay without `actor_id`. Residual: the entry does not say which columns changed. | AAP-48 |
| Prompts of the AI lawyer (I3) | Both prompts are kept in the `settings` table. Only the admin reads and changes them, users and specialists cannot see them, and the AI lawyer service reads them with the secret key and keeps them for 5 minutes. Without the database it uses its built-in copies, which match the initial values. Each change raises `version` and sets `updated_at`, keeps the replaced text with its version and the admin in `settings_history`, which only the admin reads, and writes `setting_changed` with the admin, the key and the new version to `audit_events`. Residual: an admin can weaken the rules of the prompt, for example the rule to answer only from the articles; the history shows who did it and allows the old text to be restored. | AAP-48 |
