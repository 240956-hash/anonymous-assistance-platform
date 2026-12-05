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
- **Specialist web**: React app on Vercel, used by psychologists and lawyers.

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
| Secret phrase (with the user ID) | Shown once on the first-run screen and kept by the user. The server stores only a bcrypt hash. | Anyone with the ID and the phrase can sign in on another device and read the conversations. |
| Calculator code | The user's memory. The phone stores only a hash. | Opens the platform on this phone |
| Trusted contact | Only on the phone, encrypted | Exposes the person the user relies on, who may be put at risk too |
| Location | Only on the phone, briefly, when the user asks for nearby help points | Reveals where the user is or which shelter they visit |

## 3. Adversaries

**A1. Abuser with access to the phone.** Can see the app list and app info
(name, icon, permissions), recent apps, notifications, call log, SMS, browser
history and Downloads, the clipboard and keyboard suggestions. Can open the app
and type into it, and can force the user to open it.

**A2. Curious or mistaken specialist.** Has a legitimate specialist account. May
try to read conversations not assigned to them, try to identify a user, copy a
conversation, or make mistakes such as replying in the wrong conversation.

**A3. External attacker on the API.** Has the public app and the publishable
Supabase key, like any user. May guess IDs and phrases, call the database API,
Realtime and the AI lawyer directly, read other users' data, or abuse the
service.

**A4. Infrastructure providers.** Supabase and Render see the user's network
metadata: IP address, timing and request sizes. Vercel sees the same for
specialists. Supabase stores the database content. Render and Groq see the
text of AI lawyer questions. Groq receives them from the AI lawyer service,
not directly from the phone.
