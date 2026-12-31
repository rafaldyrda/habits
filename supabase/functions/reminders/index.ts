// @ts-nocheck
// Sends daily habit reminders as push notifications.
//   GET                      -> the public key browsers need to subscribe
//   POST {action:"test"}     -> a signed-in person sends a test notification to their own devices
//   POST {action:"run"}      -> the database schedule (every five minutes) sends what is due
import { createClient } from "npm:@supabase/supabase-js@2";
import { newVapid, sendPush } from "./webpush.ts";

// ---------- Day rules (the same ones the app uses in logic.js) ----------

function ymd(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function parseYmd(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function addDays(date, n) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
}
function mondayOf(date) {
  const day = date.getDay();
  return addDays(date, day === 0 ? -6 : 1 - day);
}
function habitStart(habit) {
  if (habit.start_date) return parseYmd(habit.start_date);
  const made = new Date(habit.created_at);
  return new Date(made.getFullYear(), made.getMonth(), made.getDate());
}
function isWeekly(habit) {
  return habit.times_per_week != null;
}
function isPlanned(habit, date) {
  if (date < habitStart(habit)) return false;
  return isWeekly(habit) || habit.days.includes(date.getDay());
}
function weekCount(done, date) {
  const monday = mondayOf(date);
  let count = 0;
  for (let i = 0; i < 7; i++) if (done.has(ymd(addDays(monday, i)))) count++;
  return count;
}

const APP_ORIGIN = "https://habits.e-rafal.com";
const CONTACT = "https://habits.e-rafal.com/";
const cors = {
  "Access-Control-Allow-Origin": APP_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Vary": "Origin",
};

function adminKey() {
  const named = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (named) {
    try {
      const keys = JSON.parse(named);
      if (keys.default) return keys.default;
    } catch { /* fall through to the older variable */ }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
}

const admin = createClient(Deno.env.get("SUPABASE_URL"), adminKey(), { auth: { persistSession: false, autoRefreshToken: false } });

let cached = null;
async function config() {
  if (cached) return cached;
  let { data, error } = await admin.rpc("reminder_config");
  if (error) throw error;
  if (!data.vapid) {
    const fresh = await newVapid();
    const saved = await admin.rpc("reminder_config_init", { p_vapid: JSON.stringify(fresh) });
    if (saved.error) throw saved.error;
    ({ data, error } = await admin.rpc("reminder_config"));
    if (error) throw error;
  }
  cached = { vapid: JSON.parse(data.vapid), cron: data.cron };
  return cached;
}

function same(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

function message(lang, left) {
  if (lang === "pl") {
    const mod10 = left % 10, mod100 = left % 100;
    const few = mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14);
    const body = left === 1 ? "Został Ci 1 nawyk na dziś." : few ? `Zostały Ci ${left} nawyki na dziś.` : `Zostało Ci ${left} nawyków na dziś.`;
    return { title: "Habit Journal", body: `${body} To tylko chwila.` };
  }
  return { title: "Habit Journal", body: `${left === 1 ? "1 habit" : `${left} habits`} left today. It only takes a moment.` };
}

// Sends to every device of one person and forgets devices the push service says are gone.
async function sendTo(userId, payload, vapid) {
  const { data: subs, error } = await admin.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", userId);
  if (error) throw error;
  let sent = 0, failed = 0;
  const gone = [];
  for (const sub of subs) {
    let status = 0;
    try { status = await sendPush(sub, payload, vapid, CONTACT); } catch { status = 0; }
    if (status >= 200 && status < 300) sent++;
    else if (status === 404 || status === 410) gone.push(sub.id);
    else failed++;
  }
  if (gone.length) await admin.from("push_subscriptions").delete().in("id", gone);
  return { devices: subs.length, sent, gone: gone.length, failed };
}

// How many of today's habits are still open for this person.
async function habitsLeft(userId, localDay) {
  const today = parseYmd(localDay);
  const [habits, checkins] = await Promise.all([
    admin.from("habits").select("id, days, start_date, created_at, times_per_week").eq("user_id", userId).is("archived_at", null),
    admin.from("checkins").select("habit_id, day, status").eq("user_id", userId).gte("day", ymd(mondayOf(today))).lte("day", localDay),
  ]);
  if (habits.error) throw habits.error;
  if (checkins.error) throw checkins.error;
  const done = new Map(), closedToday = new Set();
  for (const row of checkins.data) {
    if (row.status === "done") {
      if (!done.has(row.habit_id)) done.set(row.habit_id, new Set());
      done.get(row.habit_id).add(row.day);
    }
    if (row.day === localDay && (row.status === "done" || row.status === "skipped")) closedToday.add(row.habit_id);
  }
  let left = 0;
  for (const habit of habits.data) {
    if (!isPlanned(habit, today) || closedToday.has(habit.id)) continue;
    if (isWeekly(habit) && weekCount(done.get(habit.id) || new Set(), today) >= habit.times_per_week) continue;
    left++;
  }
  return left;
}

async function runDue(vapid) {
  const { data: due, error } = await admin.rpc("reminder_due");
  if (error) throw error;
  const totals = { due: due.length, reminded: 0, nothingLeft: 0, errors: 0 };
  for (const person of due) {
    try {
      const left = await habitsLeft(person.user_id, person.local_day);
      if (left > 0) {
        const result = await sendTo(person.user_id, { ...message(person.lang, left), tag: "daily", url: "./" }, vapid);
        // Nothing got through and something failed for now: leave it for the next run.
        if (!result.sent && result.failed) { totals.errors++; continue; }
        totals.reminded++;
      } else totals.nothingLeft++;
      await admin.from("reminder_settings").update({ last_sent_on: person.local_day }).eq("user_id", person.user_id);
    } catch (error) {
      totals.errors++;
      console.error("reminder failed", error && error.message);
    }
  }
  return totals;
}

Deno.serve(async (req) => {
  try {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const { vapid, cron } = await config();
    if (req.method === "GET") return json({ publicKey: vapid.publicKey });
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
    const body = await req.json().catch(() => ({}));

    if (body.action === "run") {
      if (!same(req.headers.get("x-cron-secret"), cron)) return json({ error: "Not allowed" }, 401);
      return json(await runDue(vapid));
    }

    if (body.action === "test") {
      const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      const { data, error } = await admin.auth.getUser(token);
      if (error || !data || !data.user) return json({ error: "You need to sign in first." }, 401);
      const text = body.lang === "pl"
        ? { title: "Habit Journal", body: "Przypomnienia działają. Do zobaczenia o wybranej godzinie." }
        : { title: "Habit Journal", body: "Reminders are working. See you at the time you picked." };
      return json(await sendTo(data.user.id, { ...text, tag: "test", url: "./" }, vapid));
    }
    return json({ error: "Unknown action" }, 400);
  } catch (error) {
    console.error("reminders error", error && error.message);
    return json({ error: "Something went wrong." }, 500);
  }
});
