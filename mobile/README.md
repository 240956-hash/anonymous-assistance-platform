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
ready text, and yellow opens the help points, for now a placeholder with the
same four numbers. The app only opens the dialer or the messaging app through
`tel:` and `sms:` links, without call, SMS, contacts or location permissions;
the user confirms the call or sends the SMS there.

| Number | What it is | Source |
|---|---|---|
| 102, 112 | Police, emergency services | [gov.kz](https://www.gov.kz/situations/677/1457?lang=ru) |
| 111 | Contact centre for family, women and children, round the clock | [gov.kz](https://www.gov.kz/situations/677/1457?lang=ru) |
| 150 | National helpline for people affected by violence, round the clock | [gov.kz](https://www.gov.kz/situations/677/1396?lang=ru) for the number, [UNFPA Kazakhstan](https://kazakhstan.unfpa.org/sites/default/files/pub-pdf/COVID-19%20GBV%20%281%29%20%2811%29%20%281%29.pdf) for the hours |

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
without duplicates, Realtime reconnects, closing, deletion). They mock the native
modules and use no network.
