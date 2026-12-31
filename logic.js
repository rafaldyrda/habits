// Pure date and progress calculations. No network, no DOM, so they are easy to test.
// Days are handled as local-time dates and stored as 'YYYY-MM-DD' strings.

export function ymd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseYmd(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date, n) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
}

// Monday of the week that contains `date`.
export function mondayOf(date) {
  const day = date.getDay(); // 0 = Sunday
  return addDays(date, day === 0 ? -6 : 1 - day);
}

export function isoWeek(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
}

export function dayOfYear(date) {
  const start = new Date(date.getFullYear(), 0, 1);
  return Math.round((startOfDay(date) - start) / 86400000) + 1;
}

export function daysInYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
}

export function isScheduled(habit, date) {
  return habit.days.includes(date.getDay());
}

// First day the habit counts from: its start date, or the day it was created.
export function habitStart(habit) {
  return habit.start_date ? parseYmd(habit.start_date) : startOfDay(new Date(habit.created_at));
}

const NONE = new Set();

// A weekly habit is done "so many times a week" on any days, not on fixed weekdays.
export function isWeekly(habit) {
  return habit.times_per_week != null;
}

// Is the habit offered on this day? Fixed-day habits: scheduled, on or after the
// start date. Weekly habits: every day from the start date.
export function isPlanned(habit, date) {
  if (date < habitStart(habit)) return false;
  return isWeekly(habit) || isScheduled(habit, date);
}

// Does the habit count toward this day's total? Fixed-day habits count when planned
// and not skipped. Weekly habits count only on the days they were actually done,
// so a rest day never looks like a miss.
export function countsOn(habit, date, done, skipped = NONE) {
  const key = ymd(date);
  if (done.has(key)) return true;
  if (isWeekly(habit)) return false;
  return isPlanned(habit, date) && !skipped.has(key);
}

// Does the Monday-to-Sunday week starting on `monday` contain any day of `days`?
export function weekTouches(days, monday) {
  if (!days.size) return false;
  for (let i = 0; i < 7; i++) if (days.has(ymd(addDays(monday, i)))) return true;
  return false;
}

// Days done in the Monday-to-Sunday week that contains `date`.
export function weekCount(done, date) {
  const monday = mondayOf(date);
  let count = 0;
  for (let i = 0; i < 7; i++) if (done.has(ymd(addDays(monday, i)))) count++;
  return count;
}

// For a weekly habit: did last week fall short of its target?
// Returns { done, target } when it did, otherwise null. A first, partial week is not judged.
// A week with a paused day in it is not judged either. `paused` is the Set of paused days.
export function lastWeekShort(habit, done, today, paused = NONE) {
  if (!isWeekly(habit)) return null;
  const lastMonday = addDays(mondayOf(today), -7);
  if (habitStart(habit) > lastMonday) return null;
  if (weekTouches(paused, lastMonday)) return null;
  const count = weekCount(done, lastMonday);
  return count < habit.times_per_week ? { done: count, target: habit.times_per_week } : null;
}

// How many scheduled days in a row, right before today, were missed.
// 0 means the last scheduled day was done (or the habit is new).
// Skipped days are passed over: they are neither a miss nor a done day.
export function missedRun(habit, done, today, skipped = NONE, lookback = 14) {
  if (isWeekly(habit)) return 0; // weekly habits have short weeks, not missed days
  const start = habitStart(habit);
  let missed = 0;
  for (let i = 1; i <= lookback; i++) {
    const day = addDays(today, -i);
    if (day < start) break;
    const key = ymd(day);
    if (done.has(key)) break;
    if (skipped.has(key)) continue;
    if (isScheduled(habit, day)) missed++;
  }
  return missed;
}

// Check-ins this week (Monday to Sunday) against the days planned this week.
// Skipped days are not planned.
export function weekProgress(habit, done, today, skipped = NONE) {
  if (isWeekly(habit)) return { done: weekCount(done, today), planned: habit.times_per_week };
  const monday = mondayOf(today);
  let planned = 0;
  let count = 0;
  for (let i = 0; i < 7; i++) {
    const day = addDays(monday, i);
    const key = ymd(day);
    const isDone = done.has(key);
    if (isDone) count++;
    if (isDone || (isPlanned(habit, day) && !skipped.has(key))) planned++;
  }
  return { done: count, planned };
}

// Completion rate, best streak and current streak from `from` (or the habit's
// first day, whichever is later) up to today. Today only counts once it is done,
// so an unchecked habit this morning does not break a streak.
// A skipped day neither counts nor breaks a streak.
export function streakStats(habit, done, from, today, skipped = NONE) {
  if (isWeekly(habit)) return weeklyStats(habit, done, from, today, skipped);
  const start = habitStart(habit);
  let day = from > start ? startOfDay(from) : start;
  let total = 0;
  let hits = 0;
  let run = 0;
  let best = 0;
  while (day <= today) {
    const key = ymd(day);
    const isDone = done.has(key);
    const isToday = day.getTime() === today.getTime();
    if (isDone) {
      total++;
      hits++;
      run++;
      if (run > best) best = run;
    } else if (skipped.has(key)) {
      // passed over
    } else if (isScheduled(habit, day) && !isToday) {
      total++;
      run = 0;
    }
    day = addDays(day, 1);
  }
  return { total, done: hits, rate: total ? Math.round((hits / total) * 100) : null, best, current: run, unit: 'day' };
}

// The same figures for a weekly habit, counted in sessions and in weeks.
// Each full week counts its target; the current week and a partial first week
// only count what was done, so they can raise the rate but never lower it.
// A week with a paused day in it is open too: it can add to the totals, never break a streak.
function weeklyStats(habit, done, from, today, paused = NONE) {
  const target = habit.times_per_week;
  const start = habitStart(habit);
  const thisMonday = mondayOf(today);
  let monday = mondayOf(from > start ? from : start);
  let total = 0;
  let hits = 0;
  let run = 0;
  let best = 0;
  while (monday <= thisMonday) {
    const count = Math.min(weekCount(done, monday), target);
    const open = monday.getTime() === thisMonday.getTime() || monday < start || weekTouches(paused, monday);
    hits += count;
    total += open ? count : target;
    if (count >= target) {
      run++;
      if (run > best) best = run;
    } else if (!open) {
      run = 0;
    }
    monday = addDays(monday, 7);
  }
  return { total, done: hits, rate: total ? Math.round((hits / total) * 100) : null, best, current: run, unit: 'week' };
}

// One habit on one day: 'done', 'skipped', 'missed', 'today', 'ahead' or 'off'.
export function cellState(habit, done, day, today, skipped = NONE) {
  const key = ymd(day);
  if (done.has(key)) return 'done';
  if (skipped.has(key)) return 'skipped';
  if (day.getTime() === today.getTime()) return 'today';
  if (day > today) return 'ahead';
  if (isWeekly(habit) || day < habitStart(habit) || !isScheduled(habit, day)) return 'off';
  return 'missed';
}

// The "year in pixels" grid: 31 rows (days) by 12 columns (months).
// Each cell is 'none' (no such date) or a cellState.
export function yearCells(habit, done, year, today, skipped = NONE) {
  const rows = [];
  for (let d = 1; d <= 31; d++) {
    const row = [];
    for (let m = 0; m < 12; m++) {
      const day = new Date(year, m, d);
      row.push(day.getMonth() !== m ? 'none' : cellState(habit, done, day, today, skipped));
    }
    rows.push(row);
  }
  return rows;
}

export function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

// One habit across one month: a cellState per day, first day first.
export function monthCells(habit, done, year, month, today, skipped = NONE) {
  const cells = [];
  for (let d = 1; d <= daysInMonth(year, month); d++) {
    cells.push(cellState(habit, done, new Date(year, month, d), today, skipped));
  }
  return cells;
}

// ---------- Kept days ----------

// A day is "kept" when at least this share of its planned habits is done.
export const KEPT_SHARE = 0.6;

// Totals for one day across all habits. `doneOf` and `skippedOf` take a habit id
// and return that habit's Set of done or skipped days.
export function dayScore(habits, doneOf, skippedOf, date) {
  let planned = 0;
  let done = 0;
  const key = ymd(date);
  for (const habit of habits) {
    const doneDays = doneOf(habit.id);
    if (!countsOn(habit, date, doneDays, skippedOf(habit.id))) continue;
    planned++;
    if (doneDays.has(key)) done++;
  }
  return { planned, done, kept: planned > 0 && done / planned >= KEPT_SHARE };
}

// Share of days kept, and kept-day streaks, from `from` up to today. Days with
// nothing planned are passed over, and today only counts once it is kept.
export function keptStats(habits, doneOf, skippedOf, from, today) {
  let day = startOfDay(from);
  let total = 0;
  let hits = 0;
  let run = 0;
  let best = 0;
  while (day <= today) {
    const score = dayScore(habits, doneOf, skippedOf, day);
    const isToday = day.getTime() === today.getTime();
    if (score.kept) {
      total++;
      hits++;
      run++;
      if (run > best) best = run;
    } else if (score.planned > 0 && !isToday) {
      total++;
      run = 0;
    }
    day = addDays(day, 1);
  }
  return { total, done: hits, rate: total ? Math.round((hits / total) * 100) : null, best, current: run, unit: 'day' };
}

// All habits together on one day: 'done' marks a kept day.
export function keptState(habits, doneOf, skippedOf, day, today) {
  if (day > today) return 'ahead';
  const score = dayScore(habits, doneOf, skippedOf, day);
  if (score.kept) return 'done';
  if (day.getTime() === today.getTime()) return 'today';
  return score.planned === 0 ? 'off' : 'missed';
}

// The year grid for all habits together.
export function keptCells(habits, doneOf, skippedOf, year, today) {
  const rows = [];
  for (let d = 1; d <= 31; d++) {
    const row = [];
    for (let m = 0; m < 12; m++) {
      const day = new Date(year, m, d);
      row.push(day.getMonth() !== m ? 'none' : keptState(habits, doneOf, skippedOf, day, today));
    }
    rows.push(row);
  }
  return rows;
}

// One month for all habits together: a keptState per day.
export function keptMonthCells(habits, doneOf, skippedOf, year, month, today) {
  const cells = [];
  for (let d = 1; d <= daysInMonth(year, month); d++) {
    cells.push(keptState(habits, doneOf, skippedOf, new Date(year, month, d), today));
  }
  return cells;
}

// Which week a review is about: on a Sunday, the week ending today;
// on any other day, the week that ended last Sunday. Returns that week's Monday.
export function reviewWeek(today) {
  return today.getDay() === 0 ? mondayOf(today) : addDays(mondayOf(today), -7);
}
