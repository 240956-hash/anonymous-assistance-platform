# Threat model

This document covers the Android app (React Native, Expo), the Supabase
backend, the AI lawyer service and the specialist web workspace. It replaces
the model of the Django prototype, which is kept in the `django-prototype` tag.

Status: design target. At this revision none of the controls below is
implemented yet. Each control names the task that builds it and the check
that will show it works. A control counts as done only after that check passes.

## 1. Scope and assumptions

### What we protect

The platform helps people affected by domestic violence. Discovery can lead to
more violence, so we protect two things: what the user writes, and the fact
that the user is seeking help at all. When a control conflicts with
convenience, hiding the fact of use wins.

### Components

- **Mobile app**: Android, React Native (Expo), distributed as an APK through
  GitHub Releases. It is disguised as a working calculator, and a code chosen by
  the user opens the platform.
- **Supabase**: PostgreSQL with Row Level Security (RLS), anonymous sign-in,
  Realtime for chat and pgvector for law texts.
- **AI lawyer**: FastAPI service on Render. It retrieves articles of Kazakhstan
  law from pgvector and gets an answer from an LLM through Groq.
- **Specialist web**: React app on Vercel, used by psychologists, lawyers and
  the admin.

### Primary adversary

The primary adversary is an abuser who can physically use the user's unlocked
phone but has no access to the servers.

### Assumptions

1. The abuser can unlock the phone, or take it while it is unlocked, and use it
   for several minutes, repeatedly.
2. The abuser has no access to the Supabase, Render, Groq, Vercel or GitHub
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
| Fact of using the app | The installed app and its traces on the phone: app list, permissions, APK download, call and SMS history, network connections | The abuser learns that the user is seeking help. This is the main risk of escalation. |
| Text of requests and chat messages | Supabase database, Realtime traffic, the screens of the user and the assigned specialist | Reveals abuse, plans to leave, places and people |
| Questions to the AI lawyer | The phone while typing; in transit through the AI lawyer service to Groq | Same as messages. Groq is a third party with its own retention rules. |
| Secret phrase (with the recovery ID) | Shown once on the first-run screen and kept by the user. The recovery ID is `users.public_id`. The server stores only a bcrypt hash of the phrase. | Anyone with the recovery ID and the phrase can sign in on another device and read the conversations. |
| Calculator code | The user's memory. The phone stores only a hash. | Opens the platform on this phone |
| Trusted contact | Only on the phone, encrypted | Exposes the person the user relies on, who may be put at risk too |
| Location | Only on the phone, briefly, when the user asks for nearby help points | Reveals where the user is or which shelter they visit |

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
service.

**A4. Infrastructure providers.** Supabase and Render see the user's network
metadata: IP address, timing and request sizes. Vercel sees the same for
specialists. OpenFreeMap, the map tile provider, sees the user's IP address and
the map area viewed. Supabase stores the database content. Render and Groq
see the text of AI lawyer questions. Groq receives them from the AI lawyer
service, not directly from the phone.

## 4. Threats and controls

Threat IDs: P for the phone (A1), S for specialists and the admin (A2), X for
the API (A3), I for infrastructure (A4). "Residual" names what a control does
not cover. AAP-60 (access and logs) and AAP-56 (offline mode and contact
storage) are verification tasks.

### A1. Abuser with access to the phone

| Threat | Control | Task | Verification |
|---|---|---|---|
| **P1.** The app list or app info shows an unfamiliar app | The launcher name and icon are "Calculator", and the package name is neutral. The app works as a real calculator. | AAP-66 | On a test phone, check the launcher, Settings → Apps → app info and the package name |
| **P2.** The abuser opens the app and types something | Any input other than the code works as normal arithmetic. A wrong code causes no error, delay or lockout that hints at a hidden function. | AAP-66 | Manual test with wrong codes and with long and invalid input: only calculator results appear |
| **P3.** The abuser guesses the code or reads it from the phone | The user chooses the code on the first-run screen, which advises against birthdays and simple sequences. The phone stores only a salted, slow hash in Keystore-backed storage. Residual: a short code can be brute-forced if the hash is extracted. | AAP-66, AAP-68 | Unit test: the stored value is not the code and differs between two installs with the same code. AAP-56: inspect the app data of a debug build. |
| **P4.** Recent apps, screenshots or screen recording show the platform | FLAG_SECURE is set on every platform screen, so the recent apps preview is blank and screenshots and recording are blocked. When the app goes to the background, the platform locks and the calculator is shown next time. | AAP-67 | On every screen, open recent apps and try a screenshot. Reopen from recent apps: the calculator asks for the code. |
| **P5.** The abuser comes in while the platform is open | Every platform screen has a quick exit button. One tap shows a cleared calculator and clears the navigation history, so Back does not return to the platform. | AAP-67 | UI test on every screen: after quick exit, Back and reopening from recent apps show only the calculator |
| **P6.** Notifications show on the lock screen, in the notification shade or in notification history | The app sends no notifications: it has no push service and no notification permission. New chat messages appear only after the user unlocks the platform. | AAP-43 | Check the merged AndroidManifest and the dependencies for POST_NOTIFICATIONS and push libraries. Send a specialist reply while the app is closed: nothing appears. |
| **P7.** The call log and SMS history show SOS use | SOS passes calls and SMS to the system dialer and messaging app. The app keeps no SOS history of its own. The offline instructions tell the user where traces remain. Residual: records in system apps and at the mobile operator (Section 5). | AAP-69 | Use a debug build that calls a team test number instead of 102/112. After each SOS level, traces exist only in system apps. |
| **P8.** Browser history, Downloads or synced browser data show the app | All platform content is shown inside the app, which never opens the system browser for its own pages. The first-run screen reminds the user to delete the APK and the download page from browser history. | AAP-68 | Go through every screen and confirm that browser history does not change. Review the first-run text. |
| **P9.** The clipboard or keyboard suggestions keep typed text | The app never copies the ID, phrase or messages to the clipboard. Message and question fields turn off autocorrect and suggestions and ask the keyboard not to learn, where Android allows it. Residual: some keyboards ignore this request. | AAP-43, AAP-46, AAP-68 | After a session, the clipboard holds no app data and Gboard does not suggest words typed in the app |
| **P10.** The abuser gets the ID and phrase and reads the account from another device | The phrase is shown only once, on the first-run screen. The app never stores it or shows it again. The user can delete the account through the delete-account function. Residual: anyone who has both the ID and the phrase can sign in. | AAP-41, AAP-68, AAP-47 | Code review: no screen shows the phrase after the first run. AAP-56: the app data contains no phrase. |
| **P11.** App data is copied off the phone through backup or device transfer | Android backup and device-to-device transfer are disabled for the app. The session token, code hash and trusted contact are kept in Keystore-backed encrypted storage. Chat messages are not cached in plain files. | AAP-66, AAP-67, AAP-69, AAP-43 | Check the merged AndroidManifest for disabled backup and the data extraction rules. AAP-56: the data directory of a debug build has no readable contact, phrase or message. |
| **P12.** The location permission or location history shows visits to help points | Location is requested only when the user taps the yellow button, and "only this time" is enough. Without the permission, the list is shown without distances. No external maps app is opened: calls are made straight from the help-point card, and the map is shown inside the app. | AAP-70 | App info shows no location permission before first use. The list works with the permission denied. No action in the help-point list, card or map opens an external maps app. |
| **P13.** The abuser cuts the internet | SOS calls and SMS work without internet. The help-point list is stored on the phone. The instructions for five situations are bundled in the app. | AAP-69, AAP-70, AAP-71, AAP-55 | AAP-56: in airplane mode, the instructions, SOS and help points work |

### A2. Curious or mistaken specialist or admin

| Threat | Control | Task | Verification |
|---|---|---|---|
| **S1.** A specialist reads conversations not assigned to them, through the web, direct API calls or Realtime | RLS is enabled on every table and denies by default. Specialist policies require the conversation to be assigned to that specialist. Realtime delivers chat events under the same policies. | AAP-40, AAP-43 | AAP-60: a test matrix with two users and two specialists. An unassigned specialist reads 0 rows, cannot insert and receives no Realtime events. |
| **S2.** Someone gives themselves the specialist role or an assignment | Only the service role and the admin change roles and assignments. The admin changes and deletes rows in `specialists`, except `user_id`, and creates specialists only through a server function. Only the service role writes `admins`. Policies never trust auth metadata that users can edit. The specialist web has no self sign-up. The full access matrix is in `docs/security/roles.md`. | AAP-40 | AAP-60: an anonymous user who edits their own metadata or writes to the role or assignment table is rejected |
| **S3.** A specialist tries to identify a user | The specialist sees only the internal user ID and the conversation, not the ID used for recovery, so they cannot lock the user out of recovery (X1). The platform stores no name, phone, email, location or trusted contact. Residual: users may write identifying details themselves. | AAP-41, AAP-70 | AAP-60: review the schema and the specialist screens. No personal fields exist. |
| **S4.** A specialist copies a conversation or replies in the wrong one | The specialist web has no export or bulk download. Each conversation opens on its own, with the internal user ID shown, not the ID used for recovery. Residual: anyone who can read a conversation can copy it, and only organisational rules cover this. | AAP-43 | AAP-60: review the specialist web features |
| **S5.** The admin creates a specialist account and reads new requests through it | Creating and changing specialists is written to `audit_events`. The admin does not read requests and messages directly. Residual: only organisational rules protect against this. | AAP-48 | AAP-60: creating and changing a specialist both appear in `audit_events` |

### A3. External attacker on the API

| Threat | Control | Task | Verification |
|---|---|---|---|
| **X1.** Guessing the phrase for a known ID | The phrase is six words from a list of at least 2,048 words, which gives at least 66 bits. The server stores only a bcrypt hash. Recovery allows 5 attempts per ID per 15 minutes, counted on the server. The error is the same for an unknown ID and a wrong phrase. Residual: someone who knows an ID can lock its owner out of recovery for 15 minutes. | AAP-41 | AAP-60: the 6th attempt within 15 minutes is rejected even with the right phrase, the error for an unknown ID is identical, and the table holds only bcrypt hashes |
| **X2.** Enumerating IDs, or cracking phrases from a leaked database | IDs are random, not sequential. The phrase entropy and bcrypt make offline cracking impractical. | AAP-41 | AAP-60: IDs from consecutive sign-ups show no pattern. Review the bcrypt cost. |
| **X3.** Reading or changing other users' data, or subscribing to their Realtime messages, with the publishable key | RLS is enabled on every table in exposed schemas and denies by default. Database functions run with the caller's rights or check `auth.uid()` explicitly. Chat uses private Realtime channels authorised by RLS. | AAP-40, AAP-43 | AAP-60: user B tries to read, change and subscribe to user A's data and gets nothing. The Supabase Security Advisor reports no table without RLS. |
| **X4.** Secret keys are extracted from the APK | The app contains only the publishable key. The Supabase secret key is kept only in the AI lawyer service environment, the Supabase Edge Functions secrets and GitHub Secrets. The Groq key is kept only in the AI lawyer service environment and GitHub Secrets. | AAP-41, AAP-46 | AAP-60: search the unpacked release APK for `sb_secret_` and `gsk_` |
| **X5.** Script injection into the specialist web through message text | Messages are rendered as plain text. React escaping stays on, and raw HTML is never rendered. | AAP-43 | AAP-60: send `<img src=x onerror=alert(1)>` as a message. The specialist web shows it as text. |
| **X6.** Flooding the AI lawyer to use up the Groq quota or crash the service | The endpoint requires a valid Supabase session token, limits the question length and limits requests per user. | AAP-46 | A request without a token gets 401, an oversized question gets 413 and a burst over the limit gets 429 |

### A4. Infrastructure providers

| Threat | Control | Task | Verification |
|---|---|---|---|
| **I1.** Supabase, or anyone with the secret key, reads stored messages | Data minimisation: no name, phone, email, location or contact is stored, and messages are linked only to random IDs. Users can delete their account and all its data through the delete-account function. Residual: messages are not end-to-end encrypted, so the provider can technically read them. | AAP-41, AAP-47 | AAP-60: review the schema. AAP-47: after deletion, the user's rows are gone from every table. |
| **I2.** Logs keep message or question text | The mobile app, the specialist web, Supabase Edge Functions and the AI lawyer service never log request bodies or content. Questions go in the POST body, never in the URL. | AAP-43, AAP-46 | AAP-60: send a unique marker string through the chat and the AI lawyer, then search the Supabase logs, Render logs and logcat for it |
| **I3.** Groq sees and may keep question text | The AI lawyer service sends Groq only the question and the retrieved articles, with no user ID, token or IP address. Before the first question, the app warns that the text goes to an external AI provider and asks the user not to include names or addresses. | AAP-46 | Review the code that builds the Groq request. Check the warning on a fresh install. Retention: Section 6. |
| **I4.** A server learns the user's location | The help-point list is bundled with the app or downloaded in full, and distances are computed on the phone. Coordinates never leave the phone. | AAP-70 | Capture the traffic of a debug build while using the yellow button. No request contains coordinates. |
| **I5.** The trusted contact leaves the phone | The contact is stored only on the phone, encrypted, and is never synced. | AAP-69 | AAP-56: capture traffic while saving and using the contact, and inspect the app data |
| **I6.** Deleted data stays with providers | The delete-account function removes all the user's requests and messages, the `users` row and the auth account. Residual: provider backups keep data until they expire, and Groq retention is not yet known. | AAP-47 | AAP-47: after deletion, sign-in with the old ID and phrase fails and no rows remain |
| **I7.** The tile provider sees which map area is viewed | The default view is a list of help points sorted by distance, and it works offline. The map opens only on request, inside the app: MapLibre with OpenFreeMap tiles, without a Google key. No location is sent with tile requests. Residual: the viewed area may be near the user. | AAP-70 | Capture the traffic of a debug build. The list makes no tile requests until the map is opened, and tile requests carry only the tile path, with no position or user ID added. |

### Verification rules

- Record the date, commit, APK build and result of every check.
- Never call 102 or 112 in tests. Use a debug build that sends SOS to a team
  test number.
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
  app and on the contact's phone. The app cannot delete them. The offline
  instructions explain where they remain.
- **Coercion and observation.** If the abuser forces the user to open the app
  and enter the code, or to reveal the phrase, everything in the account is
  exposed. The same is true if the abuser watches the user type the code or
  photographs the screen. Quick exit and data deletion reduce what can be
  found, but no technical control prevents this.
- **Accounts shared with the abuser.** If the abuser can access the user's
  Google account, synced browser history and Maps location history may show
  the download page or visits to help points.

## 6. Open questions

1. **Groq data retention.** AAP-46 checks whether Groq keeps question text,
   for how long and whether it uses the text for training. Until this is
   confirmed, assume that questions may be retained and keep the warning
   described in I3.
2. **SOS levels.** The logic of the three SOS levels is still waiting for the
   supervisor's approval. P7, P13 and I5 will be revised once it is approved.
   This includes whether the red button calls directly or opens the dialer
   with the number filled in. A direct call needs the CALL_PHONE permission,
   which is visible in app info.
3. **Retention periods.** Closed requests and all their messages are deleted
   automatically 30 days after closing by a pg_cron schedule (FR12, AAP-47).
   Still not agreed: how long inactive accounts are kept and how long Supabase
   backups keep deleted data. AAP-47 decides.
