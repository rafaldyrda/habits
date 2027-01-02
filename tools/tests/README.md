# Quick checks

These run the real `app.js` in a pretend browser (jsdom) with made-up data and a stand-in for Supabase.
They catch errors and wrong text on screen; they do not talk to the real database.

    npm install
    bash run.sh

- `harness.mjs` sets up the pretend browser, the made-up data (`base()`) and the stand-in backend.
- `pre.mjs` is loaded first; it can pin the date with `FAKE_NOW=2027-01-03T10:00:00`.
- `f1.mjs` to `f33.mjs` each check one feature. Several take settings through environment variables
  (for example `MODE=invite node --import ./pre.mjs f28.mjs`); open the file to see which.
- Run one check by hand: copy `app.js`, `logic.js`, `config.js` and `i18n.js` from the repository root into this
  folder, then `node --import ./pre.mjs f31.mjs`. A passing check ends with `ERRORS: none`.

What each group covers: f1 to f23 the core app (goals, habits, today, calendar, reviews, groups, invites, profile,
language), f24 the install prompt, f25 reminders, f26 pausing, f27 cheers, f28 and f29 group challenges,
f30 celebrations, f31 habit order, f32 habit counts in groups, f33 a challenge that ends on a chosen date. f15 is out of date and is skipped.

Database rules are tested separately, directly in Supabase, with SQL that is rolled back afterwards.
