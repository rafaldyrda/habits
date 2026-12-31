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

// Is the habit planned on this day? (Scheduled, on or after its start date.)
export function isPlanned(habit, date) {
  return isScheduled(habit, date) && date >= habitStart(habit);
}

// How many scheduled days in a row, right before today, were missed.
// 0 means the last scheduled day was done (or the habit is new).
// Skipped days are passed over: they are neither a miss nor a done day.
export function missedRun(habit, done, today, skipped = NONE, lookback = 14) {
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
  return { total, done: hits, rate: total ? Math.round((hits / total) * 100) : null, best, current: run };
}

// The "year in pixels" grid: 31 rows (days) by 12 columns (months).
// Each cell is 'none' (no such date), 'done', 'skipped', 'missed', 'today', 'ahead' or 'off'.
export function yearCells(habit, done, year, today, skipped = NONE) {
  const start = habitStart(habit);
  const rows = [];
  for (let d = 1; d <= 31; d++) {
    const row = [];
    for (let m = 0; m < 12; m++) {
      const day = new Date(year, m, d);
      if (day.getMonth() !== m) {
        row.push('none');
        continue;
      }
      const key = ymd(day);
      if (done.has(key)) row.push('done');
      else if (skipped.has(key)) row.push('skipped');
      else if (day.getTime() === today.getTime()) row.push('today');
      else if (day > today) row.push('ahead');
      else if (day < start || !isScheduled(habit, day)) row.push('off');
      else row.push('missed');
    }
    rows.push(row);
  }
  return rows;
}
