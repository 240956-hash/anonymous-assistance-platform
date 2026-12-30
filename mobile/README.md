# mobile

Android app on React Native (Expo). Opens as a working calculator; the secret
code unlocks the platform.

Owner: Kuan Akerke. The Expo project is created in AAP-65.

Environment: copy `.env.example` to `.env`. Only the Supabase publishable key
belongs here; the secret key must never be added to the app.

## Run

Requirements: Node.js 24 LTS, pinned in `.nvmrc` (Expo SDK 58 does not
support Node 25), npm, and an Android emulator or an Android phone with
Expo Go.

```sh
cd mobile
cp .env.example .env   # then set the Supabase URL and publishable key
npm install
npx expo start --android
```

The app opens on the calculator screen. On first run it asks for a code of 4
to 8 digits, entered twice. Typing the code and `=` on the calculator opens
the platform; any other input works as normal arithmetic. The phone keeps only
a salted SHA-256 hash of the code, in SecureStore.

To change the code, unlock and tap «Сменить код входа» at the bottom of the
home screen; it asks for the current code first. The calculator's history
(⋮ → «История») lives in memory only and never records a bare number, so the
code does not appear there.

Every platform screen has a «Выход» button in the top right corner. One tap
locks the platform and brings back the calculator; Back then leaves the app,
and only the code opens the platform again. Leaving the app (home, recent
apps, another app, the screen turned off) locks it too. While the platform or
the code setup screen is open, screenshots, screen recording and the recent
apps preview show a blank screen (FLAG_SECURE); the calculator can be captured
as usual.

On first run the platform shows the new account's ID and phrase. Until
«Продолжить» on that screen they are kept in SecureStore, so quick exit or
leaving the app does not lose them: the next visit by code opens the same
screen. Then they are deleted from the phone.

«SOS» on the home screen has three levels. Red opens the dialer with 102 (112,
111 and 150 are next to it), orange opens an SMS to the trusted contact with a
ready text, and yellow opens the help points. The app only opens the dialer or
the messaging app through `tel:` and `sms:` links, without call, SMS or
contacts permissions; the user confirms the call or sends the SMS there.

| Number | What it is | Source |
|---|---|---|
| 102, 112 | Police, emergency services | [gov.kz](https://www.gov.kz/situations/677/1457?lang=ru) |
| 111 | Contact centre for family, women and children, round the clock | [gov.kz](https://www.gov.kz/situations/677/1457?lang=ru) |
| 150 | Helpline | [gov.kz](https://www.gov.kz/situations/677/1396?lang=ru) |

General information on protection from domestic violence:
[gov.kz](https://www.gov.kz/situations/734/intro?lang=en).

SOS works without internet. On a phone that already has an account, home and
SOS open at once, before the server answers and after a connection error; the
other sections wait for the server. SecureStore keeps only a mark that the
phone has an account, and it is erased with the account. Without an account,
«SOS» on the welcome screen opens only the red level; the trusted contact and
the rest of the platform need an account.

The trusted contact (a name, a phone and the text of the SMS) is typed by hand
and kept only on the phone, encrypted in SecureStore. It is never sent to the
server or logged. It can be deleted on its screen, and deleting the account
erases it too.

The help points (AAP-70) are the active rows of `safe_points`, downloaded in
full and kept in AsyncStorage, so the list opens without internet. The app asks
for the location when the screen opens and only to sort the list: the distance
is counted on the phone, and the position is never sent, stored or logged.
Without the permission the list is shown unsorted. Points without coordinates
are at the bottom and never on the map. The map opens only on request: MapLibre
with OpenFreeMap tiles, no key, no tile cache on the phone, and no links to the
browser or a maps app.

The map is a native module, so it does not open in Expo Go; the list does. To
run a native build on an emulator (JDK 17 and the Android SDK are needed), run
`npx expo run:android`. It also rewrites the `android` and `ios` scripts in
`package.json`: do not commit that change.

The materials (AAP-75) are the published podcasts, books and articles of
`resources`, downloaded in full and kept in AsyncStorage in the same way; the
type is filtered on the phone. «Материалы» on the home screen opens without
internet too. A link never opens inside the app: a warning first says that the
page opens in the browser and stays in its history, and only «Открыть в
браузере» there opens it. The browser takes the platform to the background, so
it locks, as with SOS, and the code is needed to come back.

When testing SOS, never start a call to these numbers: check only that the
dialer opens with the number.

«Новое обращение» and «Мои обращения» on the home screen open the requests to
a specialist and their chats. The phone makes the ID of every request and
message, so a second tap or a retry after a lost connection does not create a
duplicate. The chat listens through Supabase Realtime; after an error or a lost
network it reconnects by itself and loads the missed messages. Messages that
are not sent yet are kept encrypted on the phone until the server has them, so
they survive quick exit and closing the app. Unfinished drafts are not kept.
«Закрыть обращение» in the chat closes the request after a confirmation: it
cannot be opened again, the chat stays readable, and the server deletes it 30
days later.
«Удалить аккаунт» deletes the account with all requests and messages and locks
the platform; the calculator code stays, and the next visit by it starts with
the first run.

«AI-юрист» on the home screen opens a chat with the AI lawyer (`ai-service`,
see «AI lawyer API» in `ai-service/README.md`); it needs an account. The app
sends the question to `POST /ask` of `EXPO_PUBLIC_AI_SERVICE_URL` with the
access token of the current Supabase session. A question is at most 1000
characters; the field stops there and counts them. Under the field the screen
says «AI-юрист для пользователей старше 18 лет»: the terms of the free Gemini
tier do not allow users under 18. Every answer lists its
articles as the law name and the article number, and ends with «Не является
юридической консультацией.» The articles are plain text, not links: a page on
adilet.zan.kz would stay in the browser history. When the service sees a
threat to life (`sos`, which also comes with 413, 429 and 503), the emergency
numbers and «Открыть SOS» appear above the answer or the error, and the list
scrolls to show them.

The free Render plan puts the service to sleep after 15 minutes without
requests, and the first request after that can take a minute. So opening the
screen calls `GET /warmup`; after 5 s without an answer the chat says «AI-юрист
запускается, это может занять до минуты», and the app waits up to 90 s. Without
internet the question is not sent, and the chat says so at once. Every error
has its own message («Повторить» where repeating can help), and none shows the
server's text.

The questions and answers live only in memory: never in SecureStore,
AsyncStorage or the logs. Back to home keeps them; quick exit and leaving the
app clear them and stop the question on its way, so a late answer is dropped.

For a demo build, set `EXPO_PUBLIC_DEMO_BUILD=1` in `.env`: on first run the
code is set to 0734 without the setup screen. Leave it empty in other builds.

Expo Go runs the app inside the Expo Go app, so the name, package, backup and
permission settings from `app.json` apply only to a native build
(`npx expo run:android` or EAS Build). The `android/` and `ios/` folders are
generated by these builds and are not committed.

The config plugin `plugins/with-no-backup.js` keeps app data out of the
Android cloud backup and out of the transfer to a new phone
(`android:allowBackup="false"` and `android:dataExtractionRules`). To see what
it generates without a build, run `npx expo prebuild --platform android
--no-install` in a copy of `mobile/` (prebuild also rewrites the scripts in
`package.json`) and look at `android/app/src/main/AndroidManifest.xml` and
`android/app/src/main/res/xml/data_extraction_rules.xml`.

On the Android emulator, `localhost` is the emulator itself. To reach the AI
lawyer service running on your computer, set
`EXPO_PUBLIC_AI_SERVICE_URL=http://10.0.2.2:8000` in `.env`.

Checks before a pull request:

```sh
npm run lint
npx tsc --noEmit
npm test
npx expo export --platform android
```

`npm test` runs the Jest unit tests in `__tests__/` (calculator, secret
phrase, calculator code, platform lock, account status, requests and messages
without duplicates, Realtime reconnects, closing, deletion, the AI lawyer
client, its chat and screen). They mock the native
modules and use no network.

## Build an APK

EAS Build makes the APK in the Expo cloud. It is a test build for the team:
it installs only on Android (there is no iOS build), it is not a release and
is not published anywhere. Unlike Expo Go, it uses the name, package, icon,
backup and permission settings from `app.json`.

The `preview` profile in `eas.json` builds an APK for internal distribution.
The build does not get `.env` (it is not committed), so the three variables
are set in `env` of that profile: the Supabase URL, the publishable key and
the address of the AI lawyer on Render. Only public values belong there, never
an `sb_secret_` key or a Gemini key. `EXPO_PUBLIC_DEMO_BUILD` is not set, so
the code is chosen on first run as usual.

Commands, from `mobile/`, with an Expo account:

```sh
npm install -g eas-cli
eas login
eas init
eas build --platform android --profile preview
```

`eas init` is needed once: it creates the project on expo.dev and writes its
ID to `app.json` (`extra.eas.projectId`). Commit that change, so later builds
use the same project. On the first build EAS offers to generate an Android
keystore: answer yes. EAS keeps it and signs every later APK with it, so a new
APK installs over the old one.

Where to get the link: when the build is done, `eas build` prints the link to
install it. The same build page is on expo.dev, in the project's Builds, and
`eas build:list --platform android --limit 1` shows it too. Open the link on
an Android phone, tap «Install» and allow installing apps from this source.
Anyone with the link can download the APK.
