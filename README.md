# Habit journal

A small personal tracking app in the spirit of a bullet journal: set goals for the year, break them into small daily habits, check in each day, and see the year fill in. Several people can use it, each with their own account, and share how much of their plan they completed with a group. Habits, goals and notes are never shared.

## What is in it

- **Today**: the day's habits as a one-tap checklist, a "missed" warning so you never miss twice, a week strip, and a one-line note. Move back to an earlier day to check off something you forgot, or skip a day so it does not count as missed.
- **Habits to quit**: a habit can be one to build or one to quit. Quit habits ask what you will do instead, and each day you confirm you stayed clear.
- **Counts and weekly targets**: a habit can have a daily amount to reach, such as 8 glasses, and can be set as "so many times a week" on any days.
- **Goals**: yearly goals with an optional number target, and the habits that feed each one. Each goal can have an area, picked from a list or typed in, and goals are grouped by area.
- **Calendar**: opens on the current month, with one row per habit and one square per day, so you can see each habit's completion day by day. Switch to the year view for one square per day across the whole year, with completion rate and best streak. The "All habits" view shows kept days: days with at least 60% of habits done.
- **Weekly review**: a short look back at the week with three prompts, offered from Sunday to Tuesday and always available from the Year screen. The first review of a month also asks whether to keep, shrink or drop each habit.
- **Group**: create a group or join one by invite link. Once you switch sharing on, members see three percentages for you: today, this week and this month. Each group also has a shared streak that grows on every day all its sharing members keep their day. They never see your habits, goals or notes.

The **Profile** tab holds your photo, nickname, email and password changes, sign out, and account deletion. Photos are stored privately and are visible only to you and the members of your groups.

The app is **invite-only**. Each person has their own invite code, shown on the Profile tab with a shareable link. A new account can only be created with a valid code, and the Profile tab lists who joined with yours. The check runs in the database, so it cannot be bypassed.

Forgotten passwords can be reset from the sign-in screen by email, and changed from the Profile screen once signed in.

## How it is built

- Plain HTML, CSS and JavaScript. There is no build step: the files in this folder are the app.
- [Supabase](https://supabase.com) handles sign-in and stores the data (project `habit-journal`).
- Every table uses row-level security, so each person can only read and change their own data. Group members get completion percentages through one database function and nothing else. The rules are in `supabase/migrations/`.
- `config.js` holds the Supabase address and publishable key. That key is designed to be public; the security rules above are what protect the data.

| File | Purpose |
| --- | --- |
| `index.html` | Page shell |
| `styles.css` | Look and layout ("Sunrise" colours: orange, plum and amber) |
| `app.js` | Screens, forms and talking to Supabase |
| `logic.js` | Date, streak and progress calculations |
| `config.js` | Supabase connection details |
| `supabase/migrations/` | Database tables and privacy rules |

## Publishing on GitHub Pages

1. In the repository, open **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, then branch `main` and folder `/ (root)`.
3. The app appears at `https://<your-username>.github.io/habits/` after a minute or two.

## Supabase settings to check

In the Supabase dashboard for the `habit-journal` project, under **Authentication**:

1. **URL configuration**: set the Site URL to the address of the published app, and add the same address under Redirect URLs. Confirmation emails link back to it.
2. **Email**: Supabase's built-in email sender is for testing only. It sends very few emails per hour and only to addresses on the project's team. Before inviting other people, either connect your own email sender (custom SMTP) or turn off "Confirm email" so new accounts work without a confirmation message.

## Running it locally

Serve the folder with any static web server, for example:

```
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Releasing

Run `python3 tools/stamp.py` before committing. It stamps a new version on the links to `app.js`, `logic.js`, `config.js` and `styles.css`, so browsers fetch the new files straight away. The Supabase library is a fixed copy in `vendor/`.

## Reminders

People can switch on one daily notification on Profile. It is sent only when habits are still open that day.

- `sw.js` shows the notification on the phone. It caches nothing.
- `supabase/functions/reminders/` is the sending service (a Supabase Edge Function). Deploy it with JWT checking off: it checks callers itself.
- `supabase/migrations/0017_reminders.sql` adds the settings and subscription tables and a schedule that calls the service every five minutes.
- The signing keys and the schedule password are created on the server and kept in Supabase Vault. Only the public key is in `config.js`.
- On iPhone and iPad, notifications work only after the app is added to the Home Screen.

## Pausing and cheers

- A pause is a row in `habit_pauses` (start day, optional end day). Paused days are passed over everywhere a skipped day is: streaks, calendars, group percentages, the group streak and reminders.
- A cheer is a row in `cheers`, at most one per person, per group, per day, made through the `send_cheer` database function. The `reminders` service sends the notification.
- Both come from `supabase/migrations/0018_pauses_and_cheers.sql`.

## Group challenges

- A challenge is one shared habit that a group does for 7, 14, 21, 30 or 66 days, or until an end date the starter picks (3 days to two years, `0023` and `0024`). Anyone in the group can start one.
- The challenge habit has the same choices as a habit of your own (`0025`): build or quit, a "when" or an "instead", done-or-not or a daily number, and set weekdays or so many times a week. Everyone who joins gets a copy with those settings. A "times a week" challenge counts times instead of days, and a week never counts for more than its target. The app calls `start_challenge_with` and `update_challenge_with`; the older `start_challenge` and `update_challenge` stay for copies of the app that have not refreshed yet.
- Joining adds the habit to the person's own list. Only people who joined see each other's daily ticks for that habit.
- The tables (`challenges`, `challenge_members`) are closed. Everything goes through database functions: `start_challenge`, `join_challenge`, `leave_challenge`, `close_challenge` and `challenge_board`.
- Added by `supabase/migrations/0019_challenges.sql`. The `reminders` service sends the "new challenge" notification.

## Habit order

On Today, "Reorder" opens a list of your habits with up and down arrows. The order is saved per person
(`habits.sort_order`, written by the `set_habit_order` function) and is used everywhere habits are listed.
Habits that have not been placed yet come after the placed ones, oldest first.

## Habit counts in groups

Beside each name on the Group page the app shows how many habits that person has today, for example
"Maya (3 habits today)". The number comes from `group_habit_counts`, which follows the same rule as the
percentages: you see yourself and group mates who share their progress. Only the number is shared, never the habits.

## Video tour and Help

`media/` holds the tutorial video in two shapes (`tour-landscape.mp4`, `tour-vertical.mp4`) and their preview images.
The Polish versions end in `-pl` and are used by the Polish welcome page and by Help when the app is in Polish.
The welcome page hero is one centred column (headline, subheadline, video preview, waiting-list form). The preview has a play button; pressing it opens the video in a pop-up (phones held upright get the vertical file, everything else the landscape one).
In the app, every page has a "Help" button in its header. It opens a short guide with the same video and one line about each screen.
The video only starts loading when someone presses play, and it opens full screen when it starts.
