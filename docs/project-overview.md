# Habit Journal: project overview

Read this first. It is the short map of the project; the README has the detail on each feature.

## What it is

An invite-only web app for turning one big goal into a few small daily habits, alone or with a group of friends.
English and Polish. It installs to a phone's Home Screen like an app (a PWA), but it is a website.

## Where everything lives

| Thing | Where |
| --- | --- |
| The app | `https://habits.e-rafal.com/` (`index.html`, `app.js`, `logic.js`, `i18n.js`, `styles.css`) |
| Welcome page and waiting list | `/welcome/` (English) and `/welcome/pl/` (Polish), each a single self-contained HTML file |
| Hosting | GitHub Pages, from the `main` branch of this repository. A push is live in about a minute. |
| Data, sign-in, photos | Supabase project `habit-journal`. The address and public key are in `config.js`. |
| Database history | `supabase/migrations/`, numbered in the order they were applied |
| Reminder sender | Supabase edge function `reminders` (`supabase/functions/reminders/`), run every 5 minutes by a database timer |
| Tutorial videos | `/media/` (English and Polish, landscape and vertical) |
| Checks | `tools/tests/` |
| Video scripts | `tools/video/` |

## How it is built

- Plain HTML, CSS and JavaScript modules. **No build step and no framework**: what is in the repository is what runs.
- `app.js` draws every screen. `logic.js` holds the date and streak rules and has no screen code. `i18n.js` holds
  the Polish text: English is the key, so a missing translation falls back to English.
- **The database is the security boundary.** Every table has row-level rules, and anything that crosses between
  people (groups, invites, challenges, cheers) goes through a database function that checks who is asking.
  The browser is never trusted.
- Group members see each other's percentages, a habit count and (inside a challenge they joined) one daily tick.
  They never see habits, goals or notes.

## Making a change

1. Edit the files.
2. Run the checks: `cd tools/tests && npm install && bash run.sh`.
3. If text on screen changed, add the Polish line to `i18n.js`.
4. Run `python3 tools/stamp.py`. It stamps a new version on the links to the app's files so browsers fetch them fresh.
5. Commit and push to `main`. Check the live site a minute later.

Database changes: write a new numbered file in `supabase/migrations/`, apply it to the Supabase project, and test
the rules with SQL that is rolled back. Prefer additions; avoid dropping or deleting in a migration.

## Things that are easy to get wrong

- The welcome pages are separate hand-written files. A change to one language usually needs making in the other.
- The app has a strict security policy in `index.html` (no inline scripts, nothing from other sites). New outside
  resources will be blocked unless the policy is changed on purpose.
- Dates are the person's local day. The database accepts a day one either side of its own to allow for time zones.
- Reminders only work after the person adds the app to their Home Screen on iPhone, and allows notifications.
- The tutorial videos show the real screens. When a screen changes a lot, the videos go out of date
  (see `tools/video/README.md` for how to remake them).
