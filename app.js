// The Supabase library is a fixed copy in /vendor, loaded by index.html before this file.
const { createClient } = globalThis.supabase;
import { SUPABASE_URL, SUPABASE_KEY, PUSH_PUBLIC_KEY } from './config.js?v=202701021355';
import { t, tn, LANG, LOCALE, LANGUAGES, setLanguage } from './i18n.js?v=202701021355';
import {
  ymd, startOfDay, addDays, mondayOf, isoWeek, dayOfYear, daysInYear,
  parseYmd, isPlanned, isWeekly, countsOn, lastWeekShort, missedRun, weekProgress, streakStats, yearCells,
  habitStart, dayScore, keptStats, keptCells, reviewWeek, daysInMonth, monthCells, keptMonthCells,
} from './logic.js?v=202701021355';

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const app = document.getElementById('app');
const toastEl = document.getElementById('toast');

const DAY_LETTERS = LANG === 'pl' ? ['N', 'P', 'W', 'Ś', 'C', 'P', 'S'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = [t('Sunday'), t('Monday'), t('Tuesday'), t('Wednesday'), t('Thursday'), t('Friday'), t('Saturday')];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const MONTHS = LANG === 'pl' ? ['S', 'L', 'M', 'K', 'M', 'C', 'L', 'S', 'W', 'P', 'L', 'G'] : ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const HABIT_SOFT_LIMIT = 4;
const AREAS = ['Health', 'Mind', 'Money', 'Work', 'Relationships', 'Home', 'Learning', 'Fun'];

const state = {
  user: null,
  profile: null,
  tab: 'today',
  loading: true,
  loadError: null, // set when the first load fails, so the screen can offer a retry
  groupError: false,
  reminder: null, // this person's reminder settings, once loaded
  pushHere: false, // can this device receive reminders
  goals: [],
  habits: [],
  checkins: new Map(), // habit id -> Set of 'YYYY-MM-DD' that are done
  skips: new Map(), // habit id -> Set of 'YYYY-MM-DD' that are skipped
  pauses: [], // { id, habit_id, start_day, end_day }
  paused: new Map(), // habit id -> Set of 'YYYY-MM-DD' covered by a pause
  challenges: [], // the challenges of this person's groups, from challenge_board
  cheers: [], // recent cheers sent or received: { id, group_id, from_user, to_user, day, created_at }
  amounts: new Map(), // habit id -> Map of 'YYYY-MM-DD' -> amount logged (count habits)
  notes: new Map(), // 'YYYY-MM-DD' -> text
  reviews: new Map(), // Monday 'YYYY-MM-DD' -> saved weekly review
  viewDay: null, // the day shown on the Today screen; null means today
  loadedFrom: null, // earliest day whose check-ins are loaded
  yearHabit: null,
  inviteGroupId: null, // group sent with the app invite; null picks one, 'none' sends no group
  nameIdeas: 0, // which group name ideas are showing
  calendarView: 'month', // the Year tab opens on the current month
  monthOffset: 0, // 0 = this month, -1 = last month
  yearOffset: 0, // 0 = this year, -1 = last year
  groups: [],
  members: [], // { group_id, user_id }
  profiles: new Map(), // user id -> nickname
  avatars: new Map(), // user id -> temporary link to that person's photo
  referrals: [], // people who joined with this person's invite code: { display_name, joined_at }
  progress: new Map(), // user id -> { day_pct, week_pct, month_pct }
  streaks: new Map(), // group id -> { current_streak, best_streak, kept_today, sharing_today }
  authMode: 'signin',
  authMessage: null,
  booting: true,
};

// ---------- Small helpers ----------

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, value);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const ICONS = {
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  today: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 12l2 2 4-4"/>',
  goals: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  year: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  group: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  profile: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  prev: '<path d="M15 18l-6-6 6-6"/>',
  up: '<path d="M18 15l-6-6-6 6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.8.5-1.2 1-1.2 1.9"/><path d="M12 16.9v.1"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  next: '<path d="M9 18l6-6-6-6"/>',
  more: '<circle cx="5" cy="12" r="1.25"/><circle cx="12" cy="12" r="1.25"/><circle cx="19" cy="12" r="1.25"/>',
  share: '<path d="M12 15V3"/><path d="M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9 6.8 19.6l1-5.8L3.5 9.7l5.9-.8z" fill="currentColor"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  moreV: '<circle cx="12" cy="5" r="1.25"/><circle cx="12" cy="12" r="1.25"/><circle cx="12" cy="19" r="1.25"/>',
  skip: '<path d="M6 12h12"/>',
  minus: '<path d="M5 12h14"/>',
};

function icon(name, size = 20, stroke = 1.75) {
  const span = document.createElement('span');
  span.style.display = 'contents';
  // Static, hard-coded markup only: never user text.
  span.innerHTML = `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return span.firstChild;
}

let toastTimer;
function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3500);
}

function today() {
  return startOfDay(new Date());
}

function doneSet(habitId) {
  return state.checkins.get(habitId) || new Set();
}

// Days that are passed over for a habit: skipped one by one, or covered by a pause.
function skipSet(habitId) {
  const skipped = state.skips.get(habitId);
  const paused = state.paused.get(habitId);
  if (!paused) return skipped || new Set();
  if (!skipped) return paused;
  return new Set([...skipped, ...paused]);
}

function pausedOn(habitId, key) {
  const days = state.paused.get(habitId);
  return !!days && days.has(key);
}

// The pauses of one habit that cover a day.
function pausesOn(habitId, key) {
  return state.pauses.filter((row) => row.habit_id === habitId && row.start_day <= key && (row.end_day == null || row.end_day >= key));
}

// Turns pause rows into a Set of days per habit. Open-ended pauses are filled in for the year ahead.
function pausedDays(rows) {
  const map = new Map();
  const horizon = addDays(today(), 370);
  for (const row of rows) {
    const last = row.end_day ? parseYmd(row.end_day) : horizon;
    if (!map.has(row.habit_id)) map.set(row.habit_id, new Set());
    const days = map.get(row.habit_id);
    for (let day = parseYmd(row.start_day); day <= last && day <= horizon; day = addDays(day, 1)) days.add(ymd(day));
  }
  return map;
}

function amountOn(habitId, day) {
  const map = state.amounts.get(habitId);
  return map && map.has(day) ? map.get(day) : 0;
}

// Numbers are shown without trailing zeros: 8, 2.5.
function num(value) {
  return String(Math.round(Number(value) * 100) / 100);
}

// The day the Today screen is showing.
function viewDay() {
  return state.viewDay || today();
}

function friendly(error) {
  const message = (error && error.message) || t('Something went wrong.');
  if (/rate limit/i.test(message)) return t('Too many emails were sent in the last hour. Try again later.');
  if (/Invalid login credentials/i.test(message)) return t('That email and password do not match an account.');
  if (/Email not confirmed/i.test(message)) return t('Confirm your email first: open the link we sent you.');
  if (/Database error saving new user/i.test(message)) return t('We could not create your account. Check your invite code and try again.');
  if (/Failed to fetch|NetworkError/i.test(message)) return t('We could not reach the server. Check your connection and try again.');
  return t(message); // messages written by the database are translated too, when the list has them
}

function storageGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function storageSet(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* storage is optional */ }
}

// Reads every row of a query, 1000 at a time (the API's page size).
async function fetchAll(build) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build().range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

function groupCheckins(rows, status) {
  const map = new Map();
  for (const row of rows) {
    if ((row.status || 'done') !== status) continue;
    if (!map.has(row.habit_id)) map.set(row.habit_id, new Set());
    map.get(row.habit_id).add(row.day);
  }
  return map;
}

// ---------- Loading data ----------

async function loadOwn() {
  const me = state.user.id;
  const now = today();
  // The whole history is loaded, so past years stay visible and streaks carry over New Year.

  const [profile, goals, habits, checkins, notes, reviews, referrals, myCode, pauses] = await Promise.all([
    sb.from('profiles').select('id, display_name, share_progress, avatar_path').eq('id', me).maybeSingle(),
    sb.from('goals').select('*').eq('user_id', me).is('archived_at', null).order('created_at'),
    sb.from('habits').select('*').eq('user_id', me).is('archived_at', null).order('created_at'),
    fetchAll(() => sb.from('checkins').select('habit_id, day, status, amount').eq('user_id', me).order('day').order('habit_id')),
    sb.from('notes').select('day, body').eq('user_id', me),
    sb.from('reviews').select('week_start, worked, blocked, next_change').eq('user_id', me).order('week_start'),
    sb.rpc('my_referrals'),
    sb.rpc('my_invite_code'),
    sb.from('habit_pauses').select('id, habit_id, start_day, end_day').eq('user_id', me),
  ]);
  for (const result of [profile, goals, habits, notes, reviews, referrals, myCode, pauses]) if (result.error) throw result.error;
  state.referrals = referrals.data || [];

  // The invite code is read on its own: group mates can see a profile's name and photo, never its code.
  state.profile = profile.data && { ...profile.data, invite_code: typeof myCode.data === 'string' ? myCode.data : '' };
  state.goals = goals.data;
  state.habits = inOrder(habits.data);
  state.checkins = groupCheckins(checkins, 'done');
  state.skips = groupCheckins(checkins, 'skipped');
  state.pauses = pauses.data || [];
  state.paused = pausedDays(state.pauses);
  state.amounts = new Map();
  for (const row of checkins) {
    if (row.amount == null) continue;
    if (!state.amounts.has(row.habit_id)) state.amounts.set(row.habit_id, new Map());
    state.amounts.get(row.habit_id).set(row.day, Number(row.amount));
  }
  state.notes = new Map(notes.data.map((row) => [row.day, row.body]));
  state.reviews = new Map(reviews.data.map((row) => [row.week_start, row]));
  // Days can be browsed back to the first habit's start.
  const firstStart = habits.data.map(habitStart).sort((x, y) => x - y)[0];
  state.loadedFrom = ymd(firstStart && firstStart < now ? firstStart : now);
  if (state.yearHabit !== 'all' && !state.habits.some((habit) => habit.id === state.yearHabit)) {
    state.yearHabit = state.habits.length ? 'all' : null;
  }
}

async function loadGroup() {
  const [groups, members, profiles, progress, streaks, cheers, board, counts] = await Promise.all([
    sb.from('groups').select('id, name, invite_code, owner_id').order('created_at'),
    sb.from('group_members').select('group_id, user_id'),
    sb.from('profiles').select('id, display_name, avatar_path'),
    sb.rpc('group_progress', { today: ymd(today()) }),
    sb.rpc('group_streaks', { today: ymd(today()) }),
    sb.from('cheers').select('id, group_id, from_user, to_user, day, created_at').gte('day', ymd(addDays(today(), -1))),
    sb.rpc('challenge_board', { p_today: ymd(today()) }),
    sb.rpc('group_habit_counts', { today: ymd(today()) }),
  ]);
  for (const result of [groups, members, profiles, progress, streaks]) if (result.error) throw result.error;
  // How many habits each person has today. A nicety: a problem here never hides the group.
  state.habitCounts = new Map(counts.error || !Array.isArray(counts.data) ? [] : counts.data.map((row) => [row.user_id, row.habits_today]));

  state.groups = groups.data;
  state.members = members.data;
  state.profiles = new Map(profiles.data.map((p) => [p.id, p.display_name]));
  state.progress = new Map(progress.data.map((row) => [row.user_id, row]));
  state.streaks = new Map(streaks.data.map((row) => [row.group_id, row]));
  state.challenges = board.error || !Array.isArray(board.data) ? [] : board.data; // the same goes for challenges
  state.cheers = cheers.error ? [] : cheers.data || []; // cheers are a nicety: a problem here never hides the group
  await loadAvatars(profiles.data);
}

// Photos are private files, so each one is shown through a link that works for an hour.
async function loadAvatars(profiles) {
  const withPhoto = profiles.filter((profile) => profile.avatar_path);
  const avatars = new Map();
  if (withPhoto.length) {
    const { data, error } = await sb.storage.from('avatars').createSignedUrls(withPhoto.map((profile) => profile.avatar_path), 3600);
    if (!error && data) {
      data.forEach((entry, i) => { if (entry && entry.signedUrl) avatars.set(withPhoto[i].id, entry.signedUrl); });
    }
  }
  state.avatars = avatars;
}

// A round photo, or the person's initial when they have no photo.
function avatar(userId, name, size) {
  const url = state.avatars.get(userId);
  const style = `width: ${size}px; height: ${size}px; font-size: ${Math.round(size * 0.42)}px`;
  if (url) return h('img', { class: 'avatar', src: url, alt: '', width: size, height: size, style });
  const initial = (name || '?').trim().charAt(0).toUpperCase() || '?';
  return h('span', { class: 'avatar initial', style, 'aria-hidden': 'true' }, initial);
}

// Loads a picked picture so it can be shown and cropped.
function loadPicture(file) {
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => (Math.min(image.naturalWidth, image.naturalHeight) > 0 ? resolve({ image, url }) : reject(new Error('unreadable')));
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable')); };
    image.src = url;
  });
}

// Lets the person choose which part of their picture is used: drag to move it,
// pinch or use the slider to zoom. Resolves with a small square JPEG of the
// chosen part, or null if they cancel. Only that small copy is uploaded, and
// details stored inside the original file, such as where it was taken, are left behind.
function cropDialog(image, url, size = 320) {
  return new Promise((resolve) => {
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    let view = 300; // side of the square crop window, in screen pixels
    let minScale = 1;
    let scale = 1;
    let x = 0; // position of the picture's top-left corner inside the window
    let y = 0;
    let result = null;

    const picture = h('img', { src: url, alt: '', draggable: 'false' });
    const frame = h('div', { class: 'cropper', tabindex: '0', role: 'group', 'aria-label': t('Your picture. Drag to move it, or use the arrow keys.') }, picture);
    const slider = h('input', { class: 'zoom', type: 'range', min: '1', max: '4', step: '0.01', value: '1', 'aria-label': t('Zoom') });

    const place = () => {
      // Keep the window fully covered by the picture.
      x = Math.min(0, Math.max(view - width * scale, x));
      y = Math.min(0, Math.max(view - height * scale, y));
      picture.style.width = `${width * scale}px`;
      picture.style.height = `${height * scale}px`;
      picture.style.left = `${x}px`;
      picture.style.top = `${y}px`;
      slider.value = String(scale / minScale);
    };
    // Zoom while keeping the point at (cx, cy) in the window where it is.
    const zoomTo = (next, cx = view / 2, cy = view / 2) => {
      const clamped = Math.min(minScale * 4, Math.max(minScale, next));
      x = cx - (cx - x) * (clamped / scale);
      y = cy - (cy - y) * (clamped / scale);
      scale = clamped;
      place();
    };

    slider.addEventListener('input', () => zoomTo(minScale * Number(slider.value)));
    frame.addEventListener('keydown', (event) => {
      const step = { ArrowLeft: [20, 0], ArrowRight: [-20, 0], ArrowUp: [0, 20], ArrowDown: [0, -20] }[event.key];
      if (!step) return;
      event.preventDefault();
      x += step[0];
      y += step[1];
      place();
    });

    // Dragging with one finger or the mouse moves the picture; two fingers zoom.
    const pointers = new Map();
    let lastDistance = 0;
    const local = (event) => {
      const box = frame.getBoundingClientRect();
      return { px: event.clientX - box.left, py: event.clientY - box.top };
    };
    frame.addEventListener('pointerdown', (event) => {
      if (frame.setPointerCapture) frame.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, local(event));
      lastDistance = 0;
    });
    frame.addEventListener('pointermove', (event) => {
      if (!pointers.has(event.pointerId)) return;
      const before = pointers.get(event.pointerId);
      const now = local(event);
      pointers.set(event.pointerId, now);
      if (pointers.size === 1) {
        x += now.px - before.px;
        y += now.py - before.py;
        place();
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const distance = Math.hypot(a.px - b.px, a.py - b.py);
        if (lastDistance > 0) zoomTo(scale * (distance / lastDistance), (a.px + b.px) / 2, (a.py + b.py) / 2);
        lastDistance = distance;
      }
    });
    const release = (event) => { pointers.delete(event.pointerId); lastDistance = 0; };
    frame.addEventListener('pointerup', release);
    frame.addEventListener('pointercancel', release);

    const use = h('button', { class: 'btn primary', type: 'button' }, t('Use this photo'));
    use.addEventListener('click', () => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const side = view / scale; // the chosen square, measured on the original picture
      canvas.getContext('2d').drawImage(image, -x / scale, -y / scale, side, side, 0, 0, size, size);
      canvas.toBlob((blob) => { result = blob; dialog.close(); }, 'image/jpeg', 0.85);
    });

    const dialog = h('dialog', {},
      h('div', { class: 'stack-lg' },
        h('h2', { class: 'card-title' }, t('Position your photo')),
        frame,
        h('div', { class: 'row' }, h('span', { class: 'small muted' }, t('Zoom')), slider),
        h('p', { class: 'hint' }, t('Drag the picture to choose what shows inside the circle. Pinch or use the slider to zoom.')),
        h('div', { class: 'actions' },
          h('button', { class: 'btn ghost', type: 'button', onclick: () => dialog.close() }, t('Cancel')),
          use,
        ),
      ),
    );
    dialog.addEventListener('close', () => {
      dialog.remove();
      URL.revokeObjectURL(url);
      render();
      resolve(result);
    });
    document.body.append(dialog);
    dialog.showModal();

    // Start zoomed out as far as possible, centred.
    view = frame.clientWidth || 300;
    minScale = view / Math.min(width, height);
    scale = minScale;
    x = (view - width * scale) / 2;
    y = (view - height * scale) / 2;
    place();
  });
}

async function uploadPhoto(file) {
  if (!file) return;
  const me = state.user.id;
  const previous = state.profile ? state.profile.avatar_path : null;
  let picked;
  try {
    picked = await loadPicture(file);
  } catch {
    toast(t('That picture could not be read. Try a JPG or PNG.'));
    return;
  }
  const blob = await cropDialog(picked.image, picked.url);
  if (!blob) return; // cancelled
  toast(t('Saving your photo…'));
  // A new file name each time, so the old picture is never shown from a cache.
  const path = `${me}/avatar-${Date.now()}.jpg`;
  const upload = await sb.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '3600' });
  if (upload.error) {
    toast(t('We couldn\'t save your photo. {0}', friendly(upload.error)));
    return;
  }
  const saved = await sb.from('profiles').update({ avatar_path: path }).eq('id', me);
  if (saved.error) {
    await sb.storage.from('avatars').remove([path]);
    toast(t('We couldn\'t save your photo. {0}', friendly(saved.error)));
    return;
  }
  if (previous) await sb.storage.from('avatars').remove([previous]);
  await refresh();
  toast(t('Photo saved.'));
}

async function removePhoto() {
  const previous = state.profile ? state.profile.avatar_path : null;
  if (!previous || !confirm(t('Remove your photo?'))) return;
  const saved = await sb.from('profiles').update({ avatar_path: null }).eq('id', state.user.id);
  if (saved.error) {
    toast(t('We couldn\'t remove your photo. {0}', friendly(saved.error)));
    return;
  }
  await sb.storage.from('avatars').remove([previous]);
  await refresh();
  toast(t('Photo removed.'));
}

async function loadEverything() {
  state.loading = true;
  render();
  await loadAll();
  state.loading = false;
  render();
  if (!state.loadError) {
    loadReminder(); // not awaited: reminders never hold up the journal
    announceCheers();
    await offerPendingGroup();
    setTimeout(offerInstall, 1500); // gives the browser a moment to say whether it can install the app
  }
}

// Loads the person's own data and their group data separately, so a group problem never hides the journal.
async function loadAll() {
  const [own, group] = await Promise.allSettled([loadOwn(), loadGroup()]);
  const hadData = !!state.profile;
  state.loadError = own.status === 'rejected' && !hadData ? friendly(own.reason) : null;
  state.groupError = group.status === 'rejected';
  if (own.status === 'rejected' && hadData) toast(t('We couldn\'t refresh your journal. {0}', friendly(own.reason)));
  else if (group.status === 'rejected' && own.status !== 'rejected') toast(t('We couldn\'t load your groups. {0}', friendly(group.reason)));
}

// An invite link can carry a group. Once the person is signed in, ask whether they want to join it.
let offeringGroup = false;
async function offerPendingGroup() {
  const code = storageGet('pendingJoin');
  if (!code || offeringGroup || document.querySelector('dialog[open]')) return;
  offeringGroup = true;
  try {
    const { data, error } = await sb.rpc('group_offer', { code });
    const offer = data && data[0];
    if (error) return; // a connection problem: keep the invite and ask again on the next load
    if (!offer) {
      storageSet('pendingJoin', null);
      toast(t('That group invite was not found.'));
      return;
    }
    if (offer.already_member) {
      storageSet('pendingJoin', null);
      return;
    }
    const who = offer.inviter_name || t('Your friend');
    openDialog(
      t('Join {0}\'s group?', who),
      () => h('div', { class: 'stack' },
        h('p', {}, t('{0} invited you to join "{1}" so you can reach your goals together.', who, offer.group_name)),
        h('p', { class: 'small muted' }, t('The group never sees your habits. If you switch sharing on, members see only how much of your plan you completed.')),
      ),
      async () => {
        const result = await sb.rpc('join_group', { code });
        if (result.error) return result;
        state.tab = 'group';
        toast(t('You joined {0}.', offer.group_name));
        return result;
      },
      [],
      { submitLabel: t('Join group'), cancelLabel: t('Not now'), onClose: () => storageSet('pendingJoin', null) },
    );
  } finally {
    offeringGroup = false;
  }
}

// ---------- Celebrations ----------

// Fireworks for the first habit done today, and again when every habit for today is done.
// Each is shown once a day, and only for today (not when filling in a past day).
function maybeCelebrate(day) {
  const now = today();
  if (day !== ymd(now)) return;
  const counted = state.habits.filter((habit) => isPlanned(habit, now) && !pausedOn(habit.id, day) && countsOn(habit, now, doneSet(habit.id), skipSet(habit.id)));
  const doneCount = counted.filter((habit) => doneSet(habit.id).has(day)).length;
  if (!doneCount) return;
  let seen = {};
  try { seen = JSON.parse(storageGet('celebrated') || '{}'); } catch { seen = {}; }
  if (seen.day !== day) seen = { day };
  const allDone = doneCount >= counted.length;
  if (allDone && !seen.all) {
    seen.all = true;
    seen.first = true; // with a single habit, the "all done" message covers both
    storageSet('celebrated', JSON.stringify(seen));
    celebrate(t('Great job!'), counted.length === 1 ? t('You did today\'s habit. See you tomorrow.') : t('You did all {0} of today\'s habits. That is a kept day.', counted.length), true);
  } else if (doneCount === 1 && !seen.first) {
    seen.first = true;
    storageSet('celebrated', JSON.stringify(seen));
    celebrate(t('Congratulations!'), t('You did your first habit of the day.'), false);
  }
}

let celebration = null;
// A full-screen moment: the whole screen turns orange for the first habit and deep purple with
// gold for a finished day, with fireworks across it. Tapping anywhere closes it.
function celebrate(title, text, big) {
  if (celebration) celebration.remove();
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = h('canvas', { class: 'fireworks', 'aria-hidden': 'true' });
  const layer = h('div', { class: `celebrate${big ? ' big' : ''}`, role: 'status', onclick: () => close() },
    canvas,
    h('div', { class: 'celebrate-body' },
      h('span', { class: 'celebrate-mark', 'aria-hidden': 'true' }, icon(big ? 'star' : 'check', 48, big ? 1.5 : 3)),
      h('p', { class: 'celebrate-title' }, title),
      h('p', { class: 'celebrate-text' }, text),
    ),
    h('p', { class: 'celebrate-hint' }, t('Tap to continue')),
  );
  let frame = 0;
  let timer = 0;
  function close() {
    if (frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
    clearTimeout(timer);
    layer.remove();
    if (celebration === layer) celebration = null;
  }
  celebration = layer;
  document.body.append(layer);
  const lasts = big ? 6000 : 4200;
  timer = setTimeout(close, lasts);
  const context = !still && canvas.getContext ? canvas.getContext('2d') : null;
  if (!context || typeof requestAnimationFrame !== 'function') return;

  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  context.scale(ratio, ratio);
  // Colours that stand out on each background.
  const colours = big ? ['#FFC233', '#FF5A36', '#FFFFFF', '#FF8A70', '#FFE08A'] : ['#FFFFFF', '#FFC233', '#1F1235', '#FFE08A', '#FFD3C7'];
  const rockets = [];
  const sparks = [];
  const launches = big ? 16 : 8;
  for (let i = 0; i < launches; i++) {
    rockets.push({
      x: width * (0.1 + Math.random() * 0.8),
      top: height * (0.12 + Math.random() * 0.42),
      born: i * (big ? 300 : 380) + Math.random() * 120,
      rise: 520 + Math.random() * 200,
      colour: colours[i % colours.length],
      burst: false,
    });
  }
  const explode = (rocket, at) => {
    const count = big ? 70 : 54;
    const reach = (big ? 5.4 : 4.6) * Math.min(1.25, Math.max(0.85, width / 390));
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.25;
      const speed = reach * (0.35 + Math.random() * 0.65);
      sparks.push({
        x: rocket.x, y: rocket.top, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        born: at, life: 1100 + Math.random() * 700, size: 2.2 + Math.random() * 2.6,
        colour: Math.random() < 0.3 ? colours[(colours.indexOf(rocket.colour) + 2) % colours.length] : rocket.colour,
      });
    }
  };
  const started = performance.now();
  let last = started;
  const draw = (nowMs) => {
    const elapsed = nowMs - started;
    const step = Math.min((nowMs - last) / 16.7, 3);
    last = nowMs;
    context.clearRect(0, 0, width, height);
    let alive = false;
    for (const rocket of rockets) {
      const age = elapsed - rocket.born;
      if (age < 0) { alive = true; continue; }
      if (rocket.burst) continue;
      if (age >= rocket.rise) { rocket.burst = true; explode(rocket, elapsed); alive = true; continue; }
      alive = true;
      const progress = age / rocket.rise;
      const y = height - (height - rocket.top) * (1 - (1 - progress) ** 2);
      context.globalAlpha = 0.9;
      context.fillStyle = rocket.colour;
      context.beginPath();
      context.arc(rocket.x, y, 3, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 0.35;
      context.fillRect(rocket.x - 1, y, 2, 22);
    }
    for (const spark of sparks) {
      const age = elapsed - spark.born;
      if (age > spark.life) continue;
      alive = true;
      spark.vx *= 0.982 ** step;
      spark.vy = spark.vy * 0.982 ** step + 0.05 * step;
      spark.x += spark.vx * step;
      spark.y += spark.vy * step;
      const fade = 1 - age / spark.life;
      context.globalAlpha = Math.max(0, fade);
      context.fillStyle = spark.colour;
      context.beginPath();
      context.arc(spark.x, spark.y, spark.size * (0.6 + 0.4 * fade), 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    if (alive && celebration === layer) frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
}

// ---------- Group challenges ----------

const FINISH_SHARE = 0.8; // a challenge is finished with at least this share of its days done
const CHALLENGE_IDEAS = [
  [t('30 days of reading'), t('Read 10 pages')],
  [t('Daily walk'), t('Walk 20 minutes')],
  [t('Early to bed'), t('In bed by 10:30 pm')],
  [t('Morning stretch'), t('Stretch 5 minutes')],
  [t('No sugar'), t('No sweets or sugary drinks')],
];

// The running or upcoming challenge a habit belongs to, if the person is still in it.
function challengeOfHabit(habitId) {
  return state.challenges.find((item) => item.me && !item.me.has_left && item.me.habit_id === habitId && item.status !== 'ended');
}

function finishLine(challenge) {
  return Math.ceil(challenge.total_days * FINISH_SHARE);
}

// Challenge days that have come round so far, today included.
function challengeDaysSoFar(challenge) {
  // A "times a week" challenge is counted against its whole total.
  if (challenge.times_per_week != null) return challenge.total_days;
  const now = today();
  const last = parseYmd(challenge.end_day) < now ? parseYmd(challenge.end_day) : now;
  let count = 0;
  for (let day = parseYmd(challenge.start_day); day <= last; day = addDays(day, 1)) if (challenge.days.includes(day.getDay())) count++;
  return count;
}

function challengeDate(key) {
  return parseYmd(key).toLocaleDateString(LOCALE, { weekday: 'short', month: 'short', day: 'numeric' });
}

function challengeDaysLabel(challenge) {
  if (challenge.times_per_week != null) return challenge.times_per_week === 1 ? t('once a week') : t('{0} times a week', challenge.times_per_week);
  if (challenge.days.length === 7) return t('every day');
  if (challenge.days.length === 5 && !challenge.days.includes(0) && !challenge.days.includes(6)) return t('weekdays');
  return challenge.days.slice().sort().map((day) => DAY_NAMES[day].slice(0, 3)).join(', ');
}

function dismissedChallenges() {
  try { return JSON.parse(storageGet('challengesDismissed') || '[]'); } catch { return []; }
}

const CHALLENGE_LENGTHS = [7, 14, 21, 30, 66];
const CHALLENGE_MIN_DAYS = 3;
const CHALLENGE_MAX_DAYS = 731; // two years

// The "How long" part of a challenge form: a preset number of days, or an end date the person picks.
// "start" is the form's start-date input. Returns the fields and a way to read the length in days.
function challengeLengthFields(start, lengthDays, endDay) {
  const preset = CHALLENGE_LENGTHS.includes(lengthDays);
  const select = h('select', { class: 'input', name: 'length' },
    CHALLENGE_LENGTHS.map((days) => h('option', { value: String(days), selected: preset && days === lengthDays }, `${days} ${tn(days, 'day')}`)),
    h('option', { value: 'date', selected: !preset }, t('Until a date I pick')));
  const end = h('input', { class: 'input', type: 'date', name: 'end' });
  const note = h('p', { class: 'hint' });
  const endField = field(t('Ends'), end);
  endField.append(note);
  const days = () => {
    if (select.value !== 'date') return Number(select.value);
    if (!start.value || !end.value) return NaN;
    return Math.round((parseYmd(end.value) - parseYmd(start.value)) / 86400000) + 1;
  };
  const sync = () => {
    const custom = select.value === 'date';
    endField.hidden = !custom;
    end.required = custom;
    if (!start.value) return;
    const first = parseYmd(start.value);
    end.min = ymd(addDays(first, CHALLENGE_MIN_DAYS - 1));
    end.max = ymd(addDays(first, CHALLENGE_MAX_DAYS - 1));
    if (custom && !end.value) end.value = ymd(addDays(first, 29));
    const count = days();
    note.textContent = !custom || Number.isNaN(count) ? ''
      : count < CHALLENGE_MIN_DAYS || count > CHALLENGE_MAX_DAYS
        ? t('Pick an end date that makes the challenge at least {0} days long and no more than two years.', CHALLENGE_MIN_DAYS)
        : t('That makes it {0} long.', `${count} ${tn(count, 'day')}`);
  };
  if (!preset && endDay) end.value = endDay;
  for (const input of [select, start, end]) { input.addEventListener('change', sync); input.addEventListener('input', sync); }
  sync();
  return {
    fields: [field(t('How long'), select), endField],
    // The length in days, or an error the form can show.
    read() {
      const count = days();
      if (Number.isNaN(count) || count < CHALLENGE_MIN_DAYS || count > CHALLENGE_MAX_DAYS) {
        return { error: new Error(t('Pick an end date that makes the challenge at least {0} days long and no more than two years.', CHALLENGE_MIN_DAYS)) };
      }
      return { days: count };
    },
  };
}

// The habit part of a challenge form. It offers the same choices as a habit of your own:
// build or quit, a "when" or an "instead", done-or-not or a number, and set days or times a week.
function challengeHabitFields(challenge) {
  const isQuit = !!challenge && challenge.kind === 'quit';
  const hasTarget = !!challenge && challenge.target_count != null;
  const weekly = !!challenge && challenge.times_per_week != null;
  const days = challenge && !weekly ? challenge.days : [0, 1, 2, 3, 4, 5, 6];
  const title = h('input', { class: 'input', name: 'habit', required: true, maxlength: 120, value: challenge ? challenge.habit_title : '', placeholder: isQuit ? t('No phone in bed') : t('Read 10 pages') });
  const cueField = field(t('When will you do it?'), h('input', { class: 'input', name: 'cue', maxlength: 120, value: challenge && challenge.cue ? challenge.cue : '', placeholder: t('After morning coffee') }));
  const replacementField = field(t('What will you do instead?'), h('input', { class: 'input', name: 'replacement', maxlength: 120, value: challenge && challenge.replacement ? challenge.replacement : '', placeholder: t('Read 5 pages') }));
  const targetRow = h('div', { class: 'row' },
    h('div', { class: 'grow' }, field(t('Daily target'), h('input', { class: 'input', name: 'target', type: 'number', min: '0', step: 'any', inputmode: 'decimal', value: hasTarget ? num(challenge.target_count) : '', placeholder: '8' }))),
    h('div', { class: 'grow' }, field(t('Unit'), h('input', { class: 'input', name: 'unit', maxlength: 20, value: challenge && challenge.unit ? challenge.unit : '', placeholder: 'glasses' }))),
  );
  const daysField = h('div', { class: 'field' },
    h('span', { class: 'legend' }, t('Days')),
    h('div', { class: 'days', role: 'group', 'aria-label': t('Days of the week') },
      WEEK_ORDER.map((day) => h('label', {},
        h('input', { type: 'checkbox', name: 'days', value: day, checked: days.includes(day), 'aria-label': DAY_NAMES[day] }),
        DAY_LETTERS[day],
      )),
    ),
  );
  const timesField = field(t('Times a week'), h('input', { class: 'input', name: 'times', type: 'number', min: '1', max: '7', step: '1', inputmode: 'numeric', value: weekly ? challenge.times_per_week : 3 }), t('Any days count. The week runs Monday to Sunday.'));
  const frequencyDays = h('input', { type: 'radio', name: 'frequency', value: 'days', checked: !weekly, onchange: () => setFrequency('days') });
  const frequencyWeekly = h('input', { type: 'radio', name: 'frequency', value: 'weekly', checked: weekly, onchange: () => setFrequency('weekly') });
  function setFrequency(value) {
    frequencyDays.checked = value === 'days';
    frequencyWeekly.checked = value === 'weekly';
    daysField.hidden = value === 'weekly';
    timesField.hidden = value !== 'weekly';
  }
  const frequencyField = h('div', { class: 'field' },
    h('span', { class: 'legend' }, t('How often?')),
    h('div', { class: 'choice', role: 'radiogroup', 'aria-label': t('How often?') },
      h('label', {}, frequencyDays, t('On set days')),
      h('label', {}, frequencyWeekly, t('Times a week')),
    ),
  );
  const measureYes = h('input', { type: 'radio', name: 'measure', value: 'yesno', checked: !hasTarget, onchange: () => { targetRow.hidden = true; } });
  const measureNumber = h('input', { type: 'radio', name: 'measure', value: 'number', checked: hasTarget, onchange: () => { targetRow.hidden = false; } });
  const measureField = h('div', { class: 'field' },
    h('span', { class: 'legend' }, t('How do you measure it?')),
    h('div', { class: 'choice', role: 'radiogroup', 'aria-label': t('How do you measure it?') },
      h('label', {}, measureYes, t('Done or not')),
      h('label', {}, measureNumber, t('A number')),
    ),
    h('p', { class: 'hint' }, t('With a number, a day counts once the daily amount is reached.')),
  );
  const kindBuild = h('input', { type: 'radio', name: 'kind', value: 'build', checked: !isQuit, onchange: () => setKind('build') });
  const kindQuit = h('input', { type: 'radio', name: 'kind', value: 'quit', checked: isQuit, onchange: () => setKind('quit') });
  // Show the questions that fit the kind of habit. Quit habits are confirmed day by day, so they keep set days.
  function setKind(kind) {
    const quit = kind === 'quit';
    kindBuild.checked = !quit;
    kindQuit.checked = quit;
    cueField.hidden = quit;
    replacementField.hidden = !quit;
    title.placeholder = quit ? t('No phone in bed') : t('Read 10 pages');
    frequencyField.hidden = quit;
    measureField.hidden = quit;
    if (quit) setFrequency('days');
    targetRow.hidden = quit || !measureNumber.checked;
  }
  const kindField = h('div', { class: 'field' },
    h('span', { class: 'legend' }, t('What kind of habit?')),
    h('div', { class: 'choice', role: 'radiogroup', 'aria-label': t('What kind of habit?') },
      h('label', {}, kindBuild, t('Build')),
      h('label', {}, kindQuit, t('Quit')),
    ),
  );
  setFrequency(weekly ? 'weekly' : 'days');
  setKind(isQuit ? 'quit' : 'build');
  return {
    title,
    // Fills the form from one of the ready-made ideas.
    fill(text) { title.value = text; },
    fields: [
      kindField,
      field(t('The one habit everyone does'), title, t('Keep it small enough for a busy day.')),
      cueField,
      replacementField,
      measureField,
      targetRow,
      frequencyField,
      daysField,
      timesField,
    ],
    // What to send: the habit's settings, or { error } when something is missing.
    read(data) {
      const quit = data.get('kind') === 'quit';
      const isWeekly = !quit && data.get('frequency') === 'weekly';
      const picked = isWeekly ? [0, 1, 2, 3, 4, 5, 6] : data.getAll('days').map(Number);
      if (!picked.length) return { error: new Error(t('Pick at least one day.')) };
      const times = parseInt(data.get('times'), 10);
      if (isWeekly && !(times >= 1 && times <= 7)) return { error: new Error(t('Times a week must be between 1 and 7.')) };
      const wantsNumber = !quit && data.get('measure') === 'number';
      const target = parseFloat(data.get('target'));
      if (wantsNumber && !(target > 0)) return { error: new Error(t('Type a daily target above 0, or choose "Done or not".')) };
      return {
        habit: {
          title: data.get('habit').trim(),
          kind: quit ? 'quit' : 'build',
          cue: quit ? null : data.get('cue').trim() || null,
          replacement: quit ? data.get('replacement').trim() || null : null,
          days: picked,
          times_per_week: isWeekly ? times : null,
          target_count: wantsNumber ? target : null,
          unit: wantsNumber ? data.get('unit').trim() || null : null,
        },
      };
    },
  };
}

// A short line about what the challenge asks for: "8 glasses · every day", "3 times a week", "quit · weekdays".
function challengePlanLabel(challenge) {
  const parts = [];
  if (challenge.kind === 'quit') parts.push(t('quit'));
  if (challenge.target_count != null) parts.push(`${num(challenge.target_count)}${challenge.unit ? ` ${challenge.unit}` : ''}`);
  parts.push(challengeDaysLabel(challenge));
  return parts.join(' · ');
}

// A "times a week" challenge counts times, the others count days.
function challengeCount(challenge, done, total) {
  return challenge.times_per_week != null ? t('{0} of {1} times', done, total) : t('{0} of {1} days', done, total);
}

function startChallengeDialog(group) {
  const now = today();
  const nextMonday = addDays(mondayOf(now), 7);
  const name = h('input', { class: 'input', name: 'name', required: true, maxlength: 60, placeholder: t('30 days of reading') });
  const habit = challengeHabitFields(null);
  const start = h('input', { class: 'input', type: 'date', name: 'start', required: true, min: ymd(now), max: ymd(addDays(now, 60)), value: ymd(nextMonday) });
  const length = challengeLengthFields(start, 30, null);
  openDialog(
    t('Start a group challenge'),
    () => h('div', { class: 'stack' },
      h('div', { class: 'chips' }, CHALLENGE_IDEAS.map(([ideaName, ideaHabit]) => h('button', {
        class: 'chip', type: 'button', onclick: () => { name.value = ideaName; habit.fill(ideaHabit); },
      }, ideaName))),
      field(t('Challenge name'), name),
      ...habit.fields,
      field(t('Starts'), start),
      ...length.fields,
      h('p', { class: 'hint' }, t('Everyone in "{0}" is told about it and can choose to join. People who join get this habit on their own list and see each other\'s daily tick for it. Nothing else is shared.', group.name)),
    ),
    async (data) => {
      const chosen = length.read();
      if (chosen.error) return chosen;
      const plan = habit.read(data);
      if (plan.error) return plan;
      const result = await sb.rpc('start_challenge_with', {
        p_group: group.id,
        p_name: data.get('name'),
        p_habit: plan.habit,
        p_length: chosen.days,
        p_start: data.get('start'),
        p_today: ymd(today()),
      });
      if (!result.error) {
        toast(t('Group challenge started. Your group has been told.'));
        // Let the group's phones know. Nothing depends on the answer.
        try { sb.functions.invoke('reminders', { body: { action: 'challenge', id: result.data } }).catch(() => {}); } catch { /* optional */ }
      }
      return result;
    },
    [],
    { submitLabel: t('Start group challenge') },
  );
}

function deleteChallengeAction(challenge) {
  const text = challenge.status === 'upcoming'
    ? t('Delete "{0}" for everyone? It has not started yet, so the habit is taken off everyone\'s list.', challenge.name)
    : t('Delete "{0}" for everyone? People who joined keep the habit as a private habit of their own. This cannot be undone.', challenge.name);
  return () => confirm(text) && run(() => sb.rpc('delete_challenge', { p_challenge: challenge.id, p_today: ymd(today()) }), t('Challenge deleted.'));
}

// The person who started a challenge can change it. Dates are fixed once it is running.
function editChallengeDialog(challenge) {
  const now = today();
  const upcoming = challenge.status === 'upcoming';
  const start = h('input', { class: 'input', type: 'date', name: 'start', required: true, min: ymd(now), max: ymd(addDays(now, 60)), value: challenge.start_day });
  const length = challengeLengthFields(start, challenge.length_days, challenge.end_day);
  const habit = challengeHabitFields(challenge);
  openDialog(
    t('Edit group challenge'),
    () => h('div', { class: 'stack' },
      field(t('Challenge name'), h('input', { class: 'input', name: 'name', required: true, maxlength: 60, value: challenge.name })),
      ...(upcoming ? habit.fields : [field(t('The one habit everyone does'), habit.title)]),
      upcoming && field(t('Starts'), start),
      ...(upcoming ? length.fields : []),
      h('p', { class: 'hint' }, upcoming
        ? t('Everyone who joined gets the change on their own list.')
        : t('Once a challenge has started, only its name and the habit\'s name can change. Everyone who joined sees the new name.')),
    ),
    async (data) => {
      const chosen = upcoming ? length.read() : { days: challenge.length_days };
      if (chosen.error) return chosen;
      const plan = upcoming ? habit.read(data) : { habit: { title: data.get('habit').trim() } };
      if (plan.error) return plan;
      const result = await sb.rpc('update_challenge_with', {
        p_challenge: challenge.id,
        p_name: data.get('name'),
        p_habit: plan.habit,
        p_length: chosen.days,
        p_start: upcoming ? data.get('start') : challenge.start_day,
        p_today: ymd(today()),
      });
      if (!result.error) toast(t('Challenge saved.'));
      return result;
    },
    [{ label: t('Delete group challenge'), danger: true, run: deleteChallengeAction(challenge) }],
  );
}

// The cards for one group's challenges, in the order they start.
function challengeBlocks(group) {
  const list = state.challenges.filter((item) => item.group_id === group.id);
  return list.map((item) => challengeCard(group, item)).filter(Boolean);
}

function challengeCard(group, challenge) {
  const me = state.user.id;
  const mine = challenge.me && !challenge.me.has_left;
  const ended = challenge.status === 'ended';
  const upcoming = challenge.status === 'upcoming';
  const nameOf = (id) => (id === me ? t('{0} (you)', state.profile ? state.profile.display_name : t('You')) : state.profiles.get(id) || t('Member'));
  const others = challenge.members.filter((member) => member.user_id !== me).map((member) => state.profiles.get(member.user_id) || t('Member'));
  const whoIsIn = others.length ? t('In so far: {0}', nameList(others)) : t('No one else has joined yet.');
  const join = async (event) => {
    event.target.disabled = true;
    if (await run(() => sb.rpc('join_challenge', { p_challenge: challenge.id, p_today: ymd(today()) }), upcoming ? t('You are in. The habit appears on Today when the challenge starts on {0}.', challengeDate(challenge.start_day)) : t('You are in. The habit is on your Today list.'))) refresh();
    else event.target.disabled = false;
  };
  const kicker = (text) => h('p', { class: 'label green challenge-kicker' }, icon('flag', 13, 2.4), h('span', {}, text));
  // The person who started it can edit or delete it. The group owner can delete it.
  const canEdit = challenge.created_by === me && !ended;
  const canDelete = !canEdit && group.owner_id === me && !ended;
  const manage = canEdit
    ? h('button', { class: 'btn ghost small', type: 'button', 'aria-label': t('Edit {0}', challenge.name), onclick: () => editChallengeDialog(challenge) }, t('Edit'))
    : canDelete
      ? h('button', { class: 'btn ghost small', type: 'button', 'aria-label': t('Delete {0}', challenge.name), onclick: async () => { if (await deleteChallengeAction(challenge)()) refresh(); } }, t('Delete'))
      : null;

  if (ended) {
    if (!mine || challenge.me.closed) return null;
    return challengeFinish(challenge, nameOf, kicker);
  }

  if (!mine) {
    const hidden = !challenge.joinable || dismissedChallenges().includes(challenge.id) || (challenge.me && challenge.me.has_left);
    if (hidden) {
      return h('div', { class: 'challenge slim' },
        h('span', { class: 'grow' },
          h('span', { class: 'strong' }, challenge.name),
          h('span', { class: 'hint' }, upcoming ? t('Starts {0}', challengeDate(challenge.start_day)) : t('Day {0} of {1}', challenge.day_number, challenge.length_days)),
        ),
        challenge.joinable && h('button', { class: 'btn secondary small', type: 'button', 'aria-label': t('Join {0}', challenge.name), onclick: join }, t('Join')),
        manage,
      );
    }
    return h('div', { class: 'challenge invite' },
      h('div', { class: 'row between' }, kicker(t('New group challenge')), manage),
      h('h3', { class: 'card-title' }, challenge.name),
      h('p', { class: 'small muted' }, t('Started by {0}', nameOf(challenge.created_by)), ' · ', upcoming ? t('begins {0}', challengeDate(challenge.start_day)) : t('began {0}', challengeDate(challenge.start_day))),
      h('div', { class: 'challenge-habit' },
        h('span', { class: 'strong' }, challenge.habit_title),
        h('span', { class: 'hint' }, t('{0}, for {1} days', challengePlanLabel(challenge), challenge.length_days)),
      ),
      h('p', { class: 'small muted' }, whoIsIn),
      h('p', { class: 'hint' }, upcoming ? t('If you join, the habit appears on your Today list from the start day. The others in the challenge see whether you ticked it each day. Your other habits stay private.') : t('If you join, the habit is added to your Today list. The others in the challenge see whether you ticked it each day. Your other habits stay private.')),
      h('div', { class: 'row', style: 'gap: 8px' },
        h('button', { class: 'btn primary grow', type: 'button', onclick: join }, t('Join challenge')),
        h('button', {
          class: 'btn secondary', type: 'button',
          onclick: () => { storageSet('challengesDismissed', JSON.stringify([...dismissedChallenges(), challenge.id].slice(-50))); render(); },
        }, t('Not this time')),
      ),
    );
  }

  const soFar = challengeDaysSoFar(challenge);
  const doneToday = challenge.members.filter((member) => member.today_done).length;
  const ordered = [...challenge.members].sort((x, y) => (x.user_id === me ? -1 : y.user_id === me ? 1 : 0));
  return h('div', { class: 'challenge' },
    h('div', { class: 'row between' }, kicker(t('Group challenge')), manage),
    h('h3', { class: 'card-title' }, challenge.name),
    h('p', { class: 'small muted' }, `${challenge.habit_title} · ${challengePlanLabel(challenge)}`),
    upcoming && h('p', { class: 'small strong' }, t('Starts {0}', challengeDate(challenge.start_day))),
    !upcoming && h('div', { class: 'challenge-bar', role: 'img', 'aria-label': t('Day {0} of {1}', challenge.day_number, challenge.length_days) },
      h('span', { style: `width: ${Math.round((challenge.day_number / challenge.length_days) * 100)}%` })),
    !upcoming && h('div', { class: 'row between small' },
      h('b', {}, t('Day {0} of {1}', challenge.day_number, challenge.length_days)),
      h('span', { class: 'muted' }, `${challenge.length_days - challenge.day_number} ${tn(challenge.length_days - challenge.day_number, 'day')} ${t('to go')}`),
    ),
    !upcoming && h('p', { class: 'small strong' }, t('{0} of {1} done today', doneToday, challenge.members.length)),
    upcoming && h('p', { class: 'small muted' }, whoIsIn),
    !upcoming && h('p', { class: 'hint' }, challenge.times_per_week != null ? t('The squares show each person\'s last 7 days. A tick means done today, or done for the week.') : t('The squares show each person\'s last 7 challenge days.')),
    !upcoming && ordered.map((member) => {
      const name = nameOf(member.user_id);
      const isMe = member.user_id === me;
      const cheered = state.cheers.some((cheer) => cheer.group_id === group.id && cheer.from_user === me && cheer.to_user === member.user_id && cheer.day === ymd(today()));
      return h('div', { class: 'challenge-member' },
        h('div', { class: 'row', style: 'gap: 10px' },
          avatar(member.user_id, name, 32),
          h('span', { class: 'grow' },
            h('span', { class: 'strong' }, name),
            h('span', { class: 'hint' }, challengeCount(challenge, member.days_done, soFar), !member.today_done && !isMe && challenge.times_per_week == null ? ` · ${t('not yet today')}` : ''),
          ),
          h('span', { class: `tick${member.today_done ? ' on' : ''}`, role: 'img', 'aria-label': member.today_done ? t('Done today') : t('Not done yet today') }, member.today_done && icon('check', 14, 3)),
        ),
        h('div', { class: 'row between' },
          h('span', { class: 'row', style: 'gap: 8px' },
            h('span', { class: 'dots', role: 'img', 'aria-label': t('{0} of the last {1} days done', (member.last7 || []).filter((state7) => state7 === 'd').length, (member.last7 || []).length) },
              (member.last7 || []).map((state7) => h('span', { class: state7 === 'd' ? 'd' : state7 === 't' ? 't' : state7 === 'r' ? 'r' : 'm' }))),
          ),
          !isMe && h('button', {
            class: 'btn secondary small', type: 'button', disabled: cheered,
            'aria-label': cheered ? t('You cheered {0} on today', name) : t('Cheer {0} on', name),
            onclick: (event) => { event.target.disabled = true; sendCheer(group, member.user_id, name); },
          }, cheered ? t('👏 Cheered today') : t('👏 Cheer on')),
        ),
      );
    }),
    h('div', { class: 'row between small' },
      h('span', { class: 'muted' }, t('Finish line: {0}', challengeCount(challenge, finishLine(challenge), challenge.total_days))),
      h('button', {
        class: 'btn ghost small', type: 'button',
        onclick: async () => {
          if (!confirm(t('Leave "{0}"? The habit stays on your list as a private habit of your own.', challenge.name))) return;
          if (await run(() => sb.rpc('leave_challenge', { p_challenge: challenge.id }), t('You left the challenge.'))) refresh();
        },
      }, t('Leave challenge')),
    ),
  );
}

// The result card each participant sees once, after the last day.
function challengeFinish(challenge, nameOf, kicker) {
  const me = state.user.id;
  const line = finishLine(challenge);
  const weekly = challenge.times_per_week != null;
  const members = [...challenge.members].sort((x, y) => y.days_done - x.days_done);
  const finished = members.filter((member) => member.days_done >= line).length;
  const totalDone = members.reduce((sum, member) => sum + member.days_done, 0);
  const share = members.length ? Math.round((totalDone / (members.length * challenge.total_days)) * 100) : 0;
  const myHabit = state.habits.find((habit) => habit.id === challenge.me.habit_id);
  const myDays = (members.find((member) => member.user_id === me) || { days_done: 0 }).days_done;
  const close = async (archive) => {
    if (archive && myHabit) {
      const archived = await sb.from('habits').update({ archived_at: new Date().toISOString() }).eq('id', myHabit.id);
      if (archived.error) { toast(t('We couldn\'t save that. {0}', friendly(archived.error))); return; }
    }
    if (await run(() => sb.rpc('close_challenge', { p_challenge: challenge.id }), archive ? t('Habit archived.') : t('The habit stays on your list.'))) refresh();
  };
  const stat = (value, label) => h('div', { class: 'stat' }, h('b', {}, value), h('span', {}, label));
  return h('div', { class: 'challenge' },
    kicker(t('Group challenge complete')),
    h('h3', { class: 'card-title' }, challenge.name),
    h('div', { class: 'statrow' }, stat(t('{0} of {1}', finished, members.length), t('finished')), stat(`${share}%`, weekly ? t('of the target done') : t('of days done')), stat(String(totalDone), weekly ? t('times in total') : t('days in total'))),
    members.map((member) => {
      const name = nameOf(member.user_id);
      const made = member.days_done >= line;
      return h('div', { class: 'challenge-member' },
        h('div', { class: 'row', style: 'gap: 10px' },
          avatar(member.user_id, name, 32),
          h('span', { class: 'grow' },
            h('span', { class: 'strong' }, name),
            h('span', { class: 'hint' }, challengeCount(challenge, member.days_done, challenge.total_days)),
          ),
          h('span', { class: `badge ${made ? 'dark' : 'neutral'}` }, made ? t('Finished') : weekly ? t('{0} times', member.days_done) : `${member.days_done} ${tn(member.days_done, 'day')}`),
        ),
      );
    }),
    h('div', { class: 'stack' },
      h('p', { class: 'strong' }, myHabit ? t('What happens to "{0}"?', challenge.habit_title) : t('The challenge is over.')),
      myHabit && h('p', { class: 'hint' }, t('You did it on {0} of {1} days. It can stay as one of your own habits.', myDays, challenge.total_days)),
      h('div', { class: 'row', style: 'gap: 8px' },
        h('button', { class: 'btn primary grow', type: 'button', onclick: () => close(false) }, myHabit ? t('Keep the habit') : t('Done')),
        myHabit && h('button', { class: 'btn secondary', type: 'button', onclick: () => close(true) }, t('Archive it')),
      ),
    ),
  );
}

// ---------- Pausing habits ----------

const PAUSE_LENGTHS = [[3, t('3 days')], [7, t('1 week')], [14, t('2 weeks')], [30, t('1 month')]];

function pauseDialog(habit) {
  const now = today();
  const todayKey = ymd(now);
  const others = state.habits.filter((item) => item.id !== habit.id && !pausedOn(item.id, todayKey));
  const dateField = h('input', { class: 'input', type: 'date', name: 'until', min: ymd(addDays(now, 1)), value: ymd(addDays(now, 7)) });
  const dateWrap = h('div', { hidden: true }, field(t('Back on'), dateField, t('The habit returns on this day.')));
  const length = h('select', { class: 'input', name: 'length', onchange: (event) => { dateWrap.hidden = event.target.value !== 'date'; dateField.required = !dateWrap.hidden; } },
    PAUSE_LENGTHS.map(([days, label]) => h('option', { value: String(days), selected: days === 7 }, label)),
    h('option', { value: 'date' }, t('Until a date I pick')),
    h('option', { value: 'open' }, t('Until I resume it')),
  );
  openDialog(
    t('Pause "{0}"', habit.title),
    () => h('div', { class: 'stack' },
      field(t('Pause for'), length),
      dateWrap,
      others.length > 0 && h('label', { class: 'check' },
        h('input', { type: 'checkbox', name: 'all' }),
        h('span', {}, h('span', { class: 'strong' }, t('Pause all my habits')), h('span', { class: 'hint' }, t('Handy for a holiday or when you are ill.'))),
      ),
      h('p', { class: 'hint' }, t('Paused days are never counted as missed. They do not break your streak, lower your group percentages or set off reminders. You can resume at any time.')),
    ),
    async (data) => {
      const choice = data.get('length');
      let end = null;
      if (choice === 'date') {
        const back = data.get('until');
        if (!back || back <= todayKey) throw new Error(t('Pick a day after today.'));
        end = ymd(addDays(parseYmd(back), -1));
      } else if (choice !== 'open') end = ymd(addDays(now, Number(choice) - 1));
      const habits = data.get('all') ? [habit, ...others] : [habit];
      const saved = await sb.from('habit_pauses').insert(habits.map((item) => ({ habit_id: item.id, user_id: state.user.id, start_day: todayKey, end_day: end })));
      if (!saved.error) toast(habits.length > 1 ? t('All your habits are paused.') : t('Habit paused.'));
      return saved;
    },
    [],
    { submitLabel: t('Pause') },
  );
}

// Ends the pause from today on. Days already paused stay passed over.
async function resumeHabits(habits) {
  const now = today();
  const todayKey = ymd(now);
  const yesterday = ymd(addDays(now, -1));
  const ids = habits.flatMap((habit) => pausesOn(habit.id, todayKey)).map((row) => row.id);
  if (!ids.length) return;
  if (await run(() => sb.from('habit_pauses').update({ end_day: yesterday }).in('id', ids), habits.length > 1 ? t('Your habits are back.') : t('Habit resumed.'))) refresh();
}

// ---------- Cheers ----------

function nameList(names) {
  try { return new Intl.ListFormat(LOCALE, { style: 'long', type: 'conjunction' }).format(names); } catch { return names.join(', '); }
}

async function sendCheer(group, userId, name) {
  const { data, error } = await sb.rpc('send_cheer', { p_group: group.id, p_to: userId, p_today: ymd(today()) });
  if (error) { toast(t('We couldn\'t save that. {0}', friendly(error))); return; }
  if (!data) { toast(t('You already cheered {0} on today.', name)); refresh(); return; }
  state.cheers.push({ id: data, group_id: group.id, from_user: state.user.id, to_user: userId, day: ymd(today()), created_at: new Date().toISOString() });
  toast(t('You cheered {0} on.', name));
  render();
  // Let their phone know, if they have notifications on. Nothing depends on the answer.
  try { sb.functions.invoke('reminders', { body: { action: 'cheer', id: data } }).catch(() => {}); } catch { /* optional */ }
}

// On opening the app, say who cheered the person on since they last looked.
function announceCheers() {
  const me = state.user && state.user.id;
  if (!me) return;
  const seen = storageGet('cheersSeen') || '';
  const fresh = state.cheers.filter((cheer) => cheer.to_user === me && cheer.created_at > seen);
  if (!fresh.length) return;
  storageSet('cheersSeen', fresh.map((cheer) => cheer.created_at).sort().pop());
  const names = [...new Set(fresh.map((cheer) => state.profiles.get(cheer.from_user) || t('Member')))];
  toast(t('{0} cheered you on 👏', nameList(names)));
}

// ---------- Daily reminder ----------

function pushSupported() {
  return 'serviceWorker' in navigator && typeof window.PushManager !== 'undefined' && typeof window.Notification !== 'undefined';
}

function localTz() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; }
}

// The background helper that shows notifications. Resolves to null when it cannot start in time.
let workerReady = null;
function pushWorker() {
  if (!workerReady) {
    workerReady = Promise.race([
      navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready),
      new Promise((resolve) => setTimeout(() => resolve(null), 5000)),
    ]).catch(() => null);
  }
  return workerReady;
}

// Reads the person's reminder settings and whether this device can receive them.
async function loadReminder() {
  try {
    const me = state.user.id;
    const { data, error } = await sb.from('reminder_settings').select('enabled, remind_at, tz, lang, cheer_push').eq('user_id', me).maybeSingle();
    if (error) return;
    state.reminder = data;
    state.pushHere = false;
    if (pushSupported() && Notification.permission === 'granted') {
      const worker = await pushWorker();
      state.pushHere = !!(worker && await worker.pushManager.getSubscription());
    }
    // After travel or a language change, keep the reminder on the person's own clock and language.
    if (data && data.enabled && state.pushHere && (data.tz !== localTz() || data.lang !== LANG)) {
      const fixed = await sb.from('reminder_settings').update({ tz: localTz(), lang: LANG }).eq('user_id', me);
      if (!fixed.error) state.reminder = { ...data, tz: localTz(), lang: LANG };
    }
    const typing = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if (state.tab === 'profile' && !typing && !document.querySelector('dialog[open]')) render();
  } catch { /* reminders are optional */ }
}

function keyBytes(text) {
  const raw = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

function saveReminder(values) {
  const me = state.user.id;
  const row = { ...values, tz: localTz(), lang: LANG };
  // Insert and update are separate on purpose: people may not change every column.
  return state.reminder
    ? sb.from('reminder_settings').update(row).eq('user_id', me)
    : sb.from('reminder_settings').insert({ user_id: me, ...row });
}

// Switches the reminder on for the account and subscribes this device.
async function turnReminderOn(time) {
  // The permission question has to come first, straight from the tap.
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error(t('Notifications are blocked for Habit Journal. Allow them in your phone\'s settings, then try again.'));
  const worker = await pushWorker();
  if (!worker) throw new Error(t('Notifications could not start on this device. Close the app, open it again and try once more.'));
  let subscription = await worker.pushManager.getSubscription();
  if (!subscription) subscription = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUSH_PUBLIC_KEY) });
  const details = subscription.toJSON();
  const stored = await sb.rpc('save_push_subscription', { p_endpoint: details.endpoint, p_p256dh: details.keys.p256dh, p_auth: details.keys.auth });
  if (stored.error) throw stored.error;
  const saved = await saveReminder({ enabled: true, remind_at: time });
  if (saved.error) throw saved.error;
  state.pushHere = true;
  state.reminder = { cheer_push: true, ...state.reminder, enabled: true, remind_at: time, tz: localTz(), lang: LANG };
}

async function sendTestReminder() {
  const { data, error } = await sb.functions.invoke('reminders', { body: { action: 'test', lang: LANG } });
  if (error) throw error;
  if (!data || !data.sent) throw new Error(t('No device received it. Switch the reminder off and on again on this phone.'));
}

function reminderCard() {
  const settings = state.reminder;
  const time = settings && settings.remind_at ? settings.remind_at.slice(0, 5) : '19:00';
  const on = !!(settings && settings.enabled && state.pushHere);
  const title = h('div', {},
    h('h2', { class: 'card-title' }, t('Daily reminder')),
    h('p', { class: 'small muted' }, t('One notification a day, and only if habits are still open. It never says what your habits are.')),
  );
  if (!pushSupported()) {
    const needsInstall = phoneKind() === 'ios' && !isInstalled();
    return h('section', { class: 'card' },
      title,
      h('p', { class: 'hint' }, needsInstall
        ? t('On iPhone and iPad, reminders work once Habit Journal is on your Home Screen. Add it, open it from there, then come back to this page.')
        : t('This browser cannot show notifications.')),
      needsInstall && h('button', { class: 'btn secondary', type: 'button', style: 'align-self: flex-start', onclick: installDialog }, t('Add to Home Screen')),
    );
  }
  const timeInput = h('input', {
    class: 'input', type: 'time', value: time, required: true,
    onchange: async (event) => {
      const next = event.target.value;
      if (!next || !on) return;
      if (await run(() => saveReminder({ remind_at: next }), t('Reminder time saved.'))) state.reminder = { ...state.reminder, remind_at: next };
      else event.target.value = time;
    },
  });
  return h('section', { class: 'card' },
    title,
    h('label', { class: 'check' },
      h('input', {
        type: 'checkbox', checked: on,
        onchange: async (event) => {
          const box = event.target;
          box.disabled = true;
          const ok = box.checked
            ? await run(() => turnReminderOn(timeInput.value || time), t('Reminder is on.'))
            : await run(async () => {
              const saved = await saveReminder({ enabled: false });
              if (!saved.error) state.reminder = { ...state.reminder, enabled: false };
              return saved;
            }, t('Reminder is off.'));
          if (!ok) box.checked = !box.checked;
          box.disabled = false;
          render();
        },
      }),
      h('span', {},
        h('span', { class: 'strong' }, t('Remind me every day')),
        settings && settings.enabled && !state.pushHere && h('span', { class: 'hint' }, t('Reminders are on for your account, but not on this device yet. Switch this on to get them here too.')),
      ),
    ),
    field(t('Time'), timeInput, t('It can arrive up to 5 minutes after the time you pick.')),
    on && h('label', { class: 'check' },
      h('input', {
        type: 'checkbox', checked: settings.cheer_push !== false,
        onchange: async (event) => {
          const wanted = event.target.checked;
          if (await run(() => saveReminder({ cheer_push: wanted }), wanted ? t('Group notifications are on.') : t('Group notifications are off.'))) state.reminder = { ...state.reminder, cheer_push: wanted };
          else event.target.checked = !wanted;
        },
      }),
      h('span', {}, h('span', { class: 'strong' }, t('Tell me what happens in my groups')), h('span', { class: 'hint' }, t('A notification when someone cheers you on or starts a challenge.'))),
    ),
    on && h('button', {
      class: 'btn secondary', type: 'button', style: 'align-self: flex-start',
      onclick: (event) => {
        const button = event.target;
        button.disabled = true;
        run(sendTestReminder, t('Test sent. It should arrive within a few seconds.')).then(() => { button.disabled = false; });
      },
    }, t('Send a test notification')),
  );
}

// ---------- Install on the phone ----------

// Android browsers hand over an "install" event when the app can be installed with one tap.
let installEvent = null;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installEvent = event;
});
window.addEventListener('appinstalled', () => {
  installEvent = null;
  storageSet('installAsked', '1');
});

function isInstalled() {
  return navigator.standalone === true || (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches);
}

// 'ios', 'android' or null (not a phone or tablet).
function phoneKind() {
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return null;
}

// Apps such as Instagram and Facebook open links in their own small browser, which cannot install anything.
function inAppBrowser() {
  return /FBAN|FBAV|FB_IAB|Instagram|Line\/|Messenger|LinkedInApp|TikTok|Snapchat|GSA\//.test(navigator.userAgent || '');
}

function canInstall() {
  return !isInstalled() && !!phoneKind();
}

// Asks once per phone, the first time the person is signed in there.
function offerInstall() {
  if (!state.user || !canInstall() || storageGet('installAsked') || document.querySelector('dialog[open]')) return;
  storageSet('installAsked', '1');
  installDialog();
}

function installDialog() {
  const kind = phoneKind();
  const oneTap = !!installEvent;
  const step = (number, ...content) => h('li', { class: 'install-step' }, h('span', { class: 'install-num' }, String(number)), h('span', {}, content));
  let steps;
  if (oneTap) steps = null;
  else if (inAppBrowser()) {
    steps = [
      step(1, t('Open this page in your phone\'s browser first (Safari or Chrome). Look for "Open in browser" in the menu.')),
      step(2, t('Then come back to Profile and tap "Add to Home Screen".')),
    ];
  } else if (kind === 'ios') {
    steps = [
      step(1, t('Tap the Share button'), ' ', icon('share', 18, 2), ' ', t('in your browser\'s toolbar.')),
      step(2, t('Scroll down and tap "Add to Home Screen".')),
      step(3, t('Tap "Add".')),
    ];
  } else {
    steps = [
      step(1, t('Open your browser\'s menu'), ' ', icon('moreV', 18, 2)),
      step(2, t('Tap "Add to Home screen" or "Install app".')),
      step(3, t('Tap "Install" or "Add".')),
    ];
  }
  openDialog(
    t('Add Habit Journal to your Home Screen'),
    () => h('div', { class: 'stack' },
      h('p', {}, t('It opens like an app, full screen and one tap away, so checking off your habits takes seconds.')),
      steps && h('ol', { class: 'install-steps' }, steps),
      h('p', { class: 'small muted' }, t('You can do this later from Profile.')),
    ),
    async () => {
      if (!oneTap || !installEvent) return null;
      const event = installEvent;
      installEvent = null; // the browser allows one use
      await event.prompt();
      const choice = await event.userChoice;
      if (choice && choice.outcome === 'accepted') toast(t('Habit Journal is on your Home Screen.'));
      return null;
    },
    [],
    oneTap ? { submitLabel: t('Install'), cancelLabel: t('Not now') } : { submitLabel: t('Got it'), cancelLabel: t('Not now') },
  );
}

// ---------- Actions ----------

// Habit-days with a save on its way. A second tap on the same one waits for the first to finish.
const saving = new Set();

// Sets one habit's state for one day: 'done', 'skipped' or null (nothing recorded).
// The screen updates first; if saving fails, it is put back the way it was.
async function setDayState(habit, day, next) {
  const lock = `${habit.id}|${day}`;
  if (saving.has(lock)) return;
  if (!state.checkins.has(habit.id)) state.checkins.set(habit.id, new Set());
  if (!state.skips.has(habit.id)) state.skips.set(habit.id, new Set());
  const done = state.checkins.get(habit.id);
  const skipped = state.skips.get(habit.id);
  if (!state.amounts.has(habit.id)) state.amounts.set(habit.id, new Map());
  const amounts = state.amounts.get(habit.id);
  const previous = done.has(day) ? 'done' : skipped.has(day) ? 'skipped' : null;
  const previousAmount = amounts.has(day) ? amounts.get(day) : null;
  if (previous === next && !(next === null && previousAmount != null)) return;
  // For a habit with a daily amount, "done" means the full target was reached.
  const nextAmount = next === 'done' && habit.target_count != null ? Number(habit.target_count) : null;
  const apply = (value, amount) => {
    done.delete(day);
    skipped.delete(day);
    amounts.delete(day);
    if (value === 'done') done.add(day);
    if (value === 'skipped') skipped.add(day);
    if (amount != null) amounts.set(day, amount);
  };
  apply(next, nextAmount);
  render();
  if (next === 'done') maybeCelebrate(day);
  saving.add(lock);
  let error;
  try {
    ({ error } = next
      ? await sb.from('checkins').upsert({ habit_id: habit.id, user_id: state.user.id, day, status: next, amount: nextAmount })
      : await sb.from('checkins').delete().eq('habit_id', habit.id).eq('day', day));
  } catch (problem) {
    error = problem;
  } finally {
    saving.delete(lock);
  }
  if (error) {
    apply(previous, previousAmount);
    render();
    toast(t('We couldn\'t save that. {0}', friendly(error)));
  }
}

function toggleCheckin(habit, day) {
  return setDayState(habit, day, doneSet(habit.id).has(day) ? null : 'done');
}

// Records an amount for a habit with a daily target. The day is done once the
// amount reaches the target; a smaller amount is kept as partial progress.
async function setAmount(habit, day, value) {
  const amount = Math.max(0, Math.round(Number(value) * 100) / 100);
  if (!Number.isFinite(amount)) return;
  const lock = `${habit.id}|${day}`;
  if (saving.has(lock)) return;
  if (!state.checkins.has(habit.id)) state.checkins.set(habit.id, new Set());
  if (!state.skips.has(habit.id)) state.skips.set(habit.id, new Set());
  if (!state.amounts.has(habit.id)) state.amounts.set(habit.id, new Map());
  const done = state.checkins.get(habit.id);
  const skipped = state.skips.get(habit.id);
  const amounts = state.amounts.get(habit.id);
  const before = { done: done.has(day), skipped: skipped.has(day), amount: amounts.has(day) ? amounts.get(day) : null };
  const reached = amount >= Number(habit.target_count);
  done.delete(day);
  skipped.delete(day);
  amounts.delete(day);
  if (amount > 0) amounts.set(day, amount);
  if (amount > 0 && reached) done.add(day);
  render();
  if (reached && !before.done) maybeCelebrate(day);
  saving.add(lock);
  let error;
  try {
    ({ error } = amount > 0
      ? await sb.from('checkins').upsert({ habit_id: habit.id, user_id: state.user.id, day, status: reached ? 'done' : 'partial', amount })
      : await sb.from('checkins').delete().eq('habit_id', habit.id).eq('day', day));
  } catch (problem) {
    error = problem;
  } finally {
    saving.delete(lock);
  }
  if (error) {
    done.delete(day);
    amounts.delete(day);
    if (before.done) done.add(day);
    if (before.skipped) skipped.add(day);
    if (before.amount != null) amounts.set(day, before.amount);
    render();
    toast(t('We couldn\'t save that. {0}', friendly(error)));
  }
}

function amountDialog(habit, day) {
  const key = ymd(day);
  const unit = habit.unit ? ` ${habit.unit}` : '';
  openDialog(habit.title, () => [
    field(`${t('Amount')}${habit.unit ? ` (${habit.unit})` : ''}`, h('input', { class: 'input', name: 'amount', type: 'number', min: '0', step: 'any', inputmode: 'decimal', required: true, value: amountOn(habit.id, key) || '' }),
      t('Type the total for the day. The target is {0}{1}.', num(habit.target_count), unit)),
  ], async (data) => {
    const value = parseFloat(data.get('amount'));
    if (!(value >= 0)) throw new Error(t('Type a number that is 0 or more.'));
    await setAmount(habit, key, value);
  });
}

async function saveNote(day, body) {
  const text = body.trim().slice(0, 500);
  if (text === (state.notes.get(day) || '')) return;
  const { error } = text
    ? await sb.from('notes').upsert({ user_id: state.user.id, day, body: text, updated_at: new Date().toISOString() })
    : await sb.from('notes').delete().eq('user_id', state.user.id).eq('day', day);
  if (error) toast(t('We couldn\'t save your note. {0}', friendly(error)));
  else {
    if (text) state.notes.set(day, text); else state.notes.delete(day);
    toast(t('Note saved.'));
  }
}

async function run(action, successMessage) {
  try {
    const result = await action();
    if (result && result.error) throw result.error;
    if (successMessage) toast(successMessage);
    return true;
  } catch (error) {
    toast(t('We couldn\'t save that. {0}', friendly(error)));
    return false;
  }
}

async function refresh() {
  if (!state.user) {
    render();
    return;
  }
  await loadAll();
  render();
}

// ---------- Dialogs ----------

const shrinkQueue = []; // habit ids to open for editing, one after another

function openDialog(titleText, buildFields, onSubmit, extraActions = [], options = {}) {
  const errorBox = h('p', { class: 'error', hidden: true });
  const submit = h('button', { class: `btn ${options.danger ? 'danger-solid' : 'primary'}`, type: 'submit' }, options.submitLabel || t('Save'));
  const form = h('form', { method: 'dialog' },
    h('h2', { class: 'card-title' }, titleText),
    buildFields(),
    errorBox,
    h('div', { class: 'actions' },
      extraActions.map((action) => h('button', {
        class: `btn ${action.danger ? 'danger' : 'ghost'} left`,
        type: 'button',
        onclick: async () => { if (await action.run()) dialog.close(); },
      }, action.label)),
      h('button', { class: 'btn ghost', type: 'button', onclick: () => dialog.close() }, options.cancelLabel || t('Cancel')),
      submit,
    ),
  );
  const dialog = h('dialog', {}, form);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    submit.disabled = true;
    errorBox.hidden = true;
    try {
      const result = await onSubmit(new FormData(form));
      if (result && result.error) throw result.error;
      dialog.close();
    } catch (error) {
      errorBox.textContent = t('We couldn\'t save that. {0}', friendly(error));
      errorBox.hidden = false;
      submit.disabled = false;
    }
  });
  dialog.addEventListener('close', async () => {
    dialog.remove();
    if (options.onClose) options.onClose();
    await refresh();
    setTimeout(async () => { await offerPendingGroup(); offerInstall(); }, 0); // a group invite or the install question that waited behind this form
    // After a monthly reset, open each habit the person chose to make smaller.
    while (shrinkQueue.length) {
      const id = shrinkQueue.shift();
      const habit = state.habits.find((item) => item.id === id);
      if (habit) {
        habitDialog(habit);
        break;
      }
    }
  });
  document.body.append(dialog);
  dialog.showModal();
}

function field(label, input, hint) {
  const id = `f-${Math.random().toString(36).slice(2, 9)}`;
  input.id = id;
  return h('div', { class: 'field' }, h('label', { for: id }, label), input, hint && h('p', { class: 'hint' }, hint));
}

// A short list of actions for one habit on one day.
// The person's own order first; habits they have not placed yet follow, oldest first.
function inOrder(habits) {
  return [...habits].sort((x, y) => {
    const a = x.sort_order == null ? Infinity : x.sort_order;
    const b = y.sort_order == null ? Infinity : y.sort_order;
    if (a !== b) return a - b;
    return String(x.created_at || '').localeCompare(String(y.created_at || ''));
  });
}

// Lets the person put their habits in the order they want to see them on Today.
function reorderDialog() {
  let list = [...state.habits];
  const rows = h('div', { class: 'stack order-list' });
  const move = (index, step) => {
    const target = index + step;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    draw(list[target].id, step);
  };
  const draw = (focusId, step) => {
    rows.replaceChildren(...list.map((habit, index) => {
      const goal = habit.goal_id ? state.goals.find((item) => item.id === habit.goal_id) : null;
      return h('div', { class: 'order-row' },
        h('span', { class: 'order-place', 'aria-hidden': 'true' }, index + 1),
        h('span', { class: 'grow' },
          h('span', { class: 'strong' }, habit.title),
          goal && h('span', { class: 'hint' }, goal.title),
        ),
        h('button', { class: 'more', type: 'button', 'data-move': `${habit.id}:-1`, 'aria-label': t('Move {0} up', habit.title), disabled: index === 0, onclick: () => move(index, -1) }, icon('up', 20, 2)),
        h('button', { class: 'more', type: 'button', 'data-move': `${habit.id}:1`, 'aria-label': t('Move {0} down', habit.title), disabled: index === list.length - 1, onclick: () => move(index, 1) }, icon('down', 20, 2)),
      );
    }));
    // Keep the finger or keyboard on the habit that just moved.
    if (focusId) {
      const same = rows.querySelector(`[data-move="${focusId}:${step}"]`);
      const other = rows.querySelector(`[data-move="${focusId}:${-step}"]`);
      const next = same && !same.disabled ? same : other;
      if (next) next.focus();
    }
  };
  draw();
  const close = () => dialog.close();
  const save = async () => {
    const ids = list.map((habit) => habit.id);
    saveButton.disabled = true;
    const ok = await run(() => sb.rpc('set_habit_order', { habit_ids: ids }), t('Order saved.'));
    saveButton.disabled = false;
    if (!ok) return;
    list.forEach((habit, index) => { habit.sort_order = index + 1; });
    state.habits = inOrder(state.habits);
    close();
  };
  const saveButton = h('button', { class: 'btn primary', type: 'button', onclick: save }, t('Save order'));
  const dialog = h('dialog', {},
    h('div', { class: 'stack-lg' },
      h('div', {},
        h('h2', { class: 'card-title' }, t('Order your habits')),
        h('p', { class: 'hint' }, t('Use the arrows to move a habit up or down. This is the order you see on Today.')),
      ),
      rows,
      h('div', { class: 'actions' },
        h('button', { class: 'btn ghost', type: 'button', onclick: close }, t('Cancel')),
        saveButton,
      ),
    ),
  );
  dialog.addEventListener('close', () => { dialog.remove(); render(); });
  document.body.append(dialog);
  dialog.showModal();
}

// "compact" shows the icon alone, for headers that are already full.
function helpButton(compact = false) {
  if (compact) return h('button', { class: 'navbtn', type: 'button', 'aria-label': t('Help'), onclick: helpDialog }, icon('help', 22, 2));
  return h('button', { class: 'navbtn help-btn', type: 'button', onclick: helpDialog }, icon('help', 20, 2), t('Help'));
}

// Opens a video full screen as soon as it starts playing, and leaves full screen when it ends.
function playFullScreen(video) {
  video.addEventListener('play', () => {
    try {
      if (document.fullscreenElement || video.webkitDisplayingFullscreen) return;
      if (video.requestFullscreen) { const asked = video.requestFullscreen(); if (asked && asked.catch) asked.catch(() => {}); }
      else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
    } catch { /* the video still plays in place */ }
  });
  video.addEventListener('ended', () => {
    try {
      if (document.fullscreenElement === video && document.exitFullscreen) document.exitFullscreen().catch(() => {});
      else if (video.webkitDisplayingFullscreen && video.webkitExitFullscreen) video.webkitExitFullscreen();
    } catch { /* nothing to leave */ }
  });
  return video;
}

// A short guide to the app: the video tour and what each screen is for.
function helpDialog() {
  const item = (title, text) => h('li', { class: 'help-item' }, h('span', { class: 'strong' }, title), h('span', { class: 'hint' }, text));
  const tour = LANG === 'pl' ? 'tour-vertical-pl' : 'tour-vertical';   // the tour has a version for each language
  const close = () => dialog.close();
  const dialog = h('dialog', { class: 'help' },
    h('div', { class: 'stack-lg' },
      h('div', {},
        h('h2', { class: 'card-title' }, t('How to use Habit Journal')),
        h('p', { class: 'hint' }, t('Watch the two-minute tour, or read the short version below.')),
      ),
      playFullScreen(h('video', { class: 'help-video', controls: '', preload: 'none', poster: `./media/${tour}.jpg`, 'aria-label': t('Video tour of Habit Journal') },
        h('source', { src: `./media/${tour}.mp4`, type: 'video/mp4' }),
      )),
      h('p', { class: 'hint', style: 'text-align: center' }, t('The video opens full screen when you press play.')),
      h('ul', { class: 'help-list' },
        item(t('Goals'), t('Set where you want to be by the end of the year, then add a few small habits to each goal.')),
        item(t('Today'), t('Tick off your habits each day. Use + and − for habits you count. The menu beside a habit lets you skip a day, pause or edit it, and "Reorder" puts your habits in your own order.')),
        item(t('Calendar'), t('See your kept days for the month or the year, and do a five-minute review each week.')),
        item(t('Group'), t('Join friends, keep a group streak, cheer each other on and start group challenges. Your group sees how much of your plan you did, never what your habits are.')),
        item(t('Profile'), t('Switch on a daily reminder, add the app to your Home Screen, change the language and invite friends.')),
      ),
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary', type: 'button', onclick: close }, t('Got it')),
      ),
    ),
  );
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

function habitMenu(habit, day) {
  const key = ymd(day);
  const isSkipped = skipSet(habit.id).has(key);
  const dayLabel = day.getTime() === today().getTime() ? t('today') : day.toLocaleDateString(LOCALE, { weekday: 'long', month: 'short', day: 'numeric' });
  const close = () => dialog.close();
  const dialog = h('dialog', {},
    h('div', { class: 'stack-lg' },
      h('h2', { class: 'card-title' }, habit.title),
      h('div', { class: 'stack' },
        !isWeekly(habit) && h('button', {
          class: 'btn secondary block', type: 'button',
          onclick: () => { close(); setDayState(habit, key, isSkipped ? null : 'skipped'); },
        }, isSkipped ? t('Undo skip for {0}', dayLabel) : t('Skip {0}', dayLabel)),
        !isWeekly(habit) && !isSkipped && h('p', { class: 'hint' }, t('A skipped day is not counted as missed and does not break your streak.')),
        isWeekly(habit) && h('p', { class: 'hint' }, t('This habit can be done on any day of the week, so there is nothing to skip.')),
        h('button', { class: 'btn secondary block', type: 'button', onclick: () => { close(); pauseDialog(habit); } }, t('Pause this habit')),
        h('button', { class: 'btn secondary block', type: 'button', onclick: () => { close(); habitDialog(habit); } }, t('Edit habit')),
      ),
      h('div', { class: 'actions' }, h('button', { class: 'btn ghost', type: 'button', onclick: close }, t('Close'))),
    ),
  );
  dialog.addEventListener('close', () => { dialog.remove(); render(); });
  document.body.append(dialog);
  dialog.showModal();
}

// Areas a person has typed themselves, on top of the built-in list.
function customAreas() {
  const own = state.goals.map((goal) => goal.category).filter((area) => area && !AREAS.includes(area));
  return [...new Set(own)].sort((x, y) => x.localeCompare(y));
}

// Ready-made goals with their small habits, shown when adding a goal so people can see how one is set up.
const GOAL_EXAMPLES = [
  {
    title: t('Run a half marathon'), category: 'Health', target: 21, unit: 'km',
    habits: [
      { title: t('Run 20 minutes'), cue: t('After morning coffee'), days: [1, 3, 5], when: t('Mon, Wed, Fri') },
      { title: t('Stretch 5 minutes'), cue: t('Before bed'), days: [0, 1, 2, 3, 4, 5, 6], when: t('Every day') },
    ],
  },
  {
    title: t('Read 20 books'), category: 'Mind', target: 20, unit: 'books',
    habits: [
      { title: t('Read 10 pages'), cue: t('Before bed'), days: [0, 1, 2, 3, 4, 5, 6], when: t('Every day') },
      { title: t('No phone in bed'), kind: 'quit', replacement: t('Read 5 pages'), days: [0, 1, 2, 3, 4, 5, 6], when: t('A habit to quit') },
    ],
  },
  {
    title: t('Save $5,000'), category: 'Money', target: 5000, unit: '$',
    habits: [
      { title: t('Move $20 to savings'), cue: t('After morning coffee'), days: [1, 2, 3, 4, 5], when: t('Weekdays') },
      { title: t('Review spending for 5 minutes'), times: 1, days: [0, 1, 2, 3, 4, 5, 6], when: t('Once a week') },
    ],
  },
];

function goalDialog(goal) {
  let example = null; // the example the person chose to start from, if any
  const exampleNote = h('div', { class: 'notice', hidden: true });
  const useExample = (item, form) => {
    example = item;
    form.elements.title.value = item.title;
    form.elements.category.value = item.category;
    form.elements.target.value = item.target;
    form.elements.unit.value = t(item.unit);
    newArea.hidden = true;
    exampleNote.replaceChildren(
      h('label', { class: 'check' },
        h('input', { type: 'checkbox', name: 'withHabits', checked: true }),
        h('span', {}, h('span', { class: 'strong' }, t('Also add its habits: ')), item.habits.map((habit) => habit.title).join(', '), '.'),
      ),
      h('p', { class: 'hint' }, t('Change anything above first if you like. You can edit or archive the habits afterwards.')),
    );
    exampleNote.hidden = false;
    form.elements.title.focus();
  };
  const examples = h('details', { class: 'examples' },
    h('summary', {}, t('See examples of a goal and its habits')),
    h('div', { class: 'stack' },
      GOAL_EXAMPLES.map((item) => h('div', { class: 'example' },
        h('p', { class: 'label green' }, t('Goal · {0}', t(item.category))),
        h('p', { class: 'strong' }, item.title),
        h('p', { class: 'small muted' }, t('Target: {0}', item.unit === '$' ? `$${item.target.toLocaleString(LOCALE)}` : `${item.target} ${t(item.unit)}`)),
        h('p', { class: 'label', style: 'margin-top: 8px' }, t('Small habits')),
        h('ul', {}, item.habits.map((habit) => h('li', {}, habit.title, h('span', { class: 'muted' }, ` · ${habit.when}`)))),
        h('button', { class: 'btn secondary small', type: 'button', onclick: (event) => useExample(item, event.target.closest('form')) }, t('Use this example')),
      )),
    ),
  );
  const current = goal && goal.category ? goal.category : '';
  const newArea = h('input', { class: 'input', name: 'categoryNew', maxlength: 30, placeholder: t('Name your area'), 'aria-label': t('New area name') });
  newArea.hidden = true;
  const areaSelect = h('select', {
    class: 'input', name: 'category',
    onchange: (event) => {
      newArea.hidden = event.target.value !== '__new';
      if (!newArea.hidden) newArea.focus();
    },
  },
    h('option', { value: '' }, t('No area')),
    [...AREAS, ...customAreas()].map((area) => h('option', { value: area, selected: area === current }, t(area))),
    h('option', { value: '__new' }, t('Add your own…')),
  );
  openDialog(goal ? t('Edit goal') : t('Add a goal'), () => [
    !goal && h('p', { class: 'muted' }, t('A goal is where you want to be by the end of the year. You do not check off a goal itself. You add small habits to it, and checking those off each day is what moves you toward it.')),
    !goal && examples,
    field(t('Goal'), h('input', { class: 'input', name: 'title', required: true, maxlength: 120, value: goal ? goal.title : '', placeholder: t('Run a half marathon') })),
    field(t('Area (optional)'), areaSelect, t('Goals are grouped by area on the Goals screen. Pick one, or choose "Add your own" to type a new one.')),
    newArea,
    h('div', { class: 'row' },
      h('div', { class: 'grow' }, field(t('Target number (optional)'), h('input', { class: 'input', name: 'target', type: 'number', min: '0', step: 'any', inputmode: 'decimal', value: goal && goal.target_value != null ? goal.target_value : '', placeholder: '21' }))),
      h('div', { class: 'grow' }, field(t('Unit'), h('input', { class: 'input', name: 'unit', maxlength: 20, value: goal && goal.unit ? goal.unit : '', placeholder: 'km' }))),
    ),
    h('p', { class: 'hint' }, goal
      ? t('The target is the finish line for a goal you can count, such as 21 km or 24 books. Leave it empty if your goal has no number.')
      : t('The target is the finish line for a goal you can count, such as 21 km or 24 books. Leave it empty if your goal has no number. To record progress later, tap "Update goal" on the goal\'s card.')),
    goal && field(t('Progress so far'), h('input', { class: 'input', name: 'current', type: 'number', min: '0', step: 'any', inputmode: 'decimal', value: goal.current_value }),
      t('Type your new total here whenever you make progress, then save. For example, change 8 to 10 after a 10 km run. Checking off habits does not change this number.')),
    h('p', { class: 'hint' }, t('Goals and their numbers are always private to you.')),
    exampleNote,
  ], async (data) => {
    const target = parseFloat(data.get('target'));
    const current = parseFloat(data.get('current'));
    const picked = data.get('category');
    const typed = (data.get('categoryNew') || '').trim();
    if (picked === '__new' && !typed) throw new Error(t('Type a name for your area, or pick one from the list.'));
    const row = {
      title: data.get('title').trim(),
      category: (picked === '__new' ? typed : picked) || null,
      target_value: target > 0 ? target : null,
      unit: data.get('unit').trim() || null,
    };
    if (goal) {
      row.current_value = current >= 0 ? current : 0;
      return sb.from('goals').update(row).eq('id', goal.id);
    }
    if (!example || !data.get('withHabits')) return sb.from('goals').insert(row);
    // Starting from an example: save the goal, then its habits linked to it.
    const saved = await sb.from('goals').insert(row).select('id').single();
    if (saved.error) return saved;
    const start = ymd(today());
    const added = await sb.from('habits').insert(example.habits.map((habit) => ({
      title: habit.title,
      kind: habit.kind === 'quit' ? 'quit' : 'build',
      cue: habit.cue || null,
      replacement: habit.replacement || null,
      goal_id: saved.data.id,
      days: habit.days,
      times_per_week: habit.times || null,
      start_date: start,
    })));
    if (added.error) return { error: new Error(t('Your goal was saved, but its habits were not. {0}', friendly(added.error))) };
    toast(t('Goal added with {0} habits.', example.habits.length));
    return added;
  }, goal ? [{
    label: t('Archive goal'),
    danger: true,
    run: () => confirm(t('Archive this goal? Its habits are kept.')) && run(() => sb.from('goals').update({ archived_at: new Date().toISOString() }).eq('id', goal.id), t('Goal archived.')),
  }] : []);
}

function habitDialog(habit, goalId) {
  const selectedGoal = habit ? habit.goal_id : goalId;
  const days = habit ? habit.days : [0, 1, 2, 3, 4, 5, 6];
  const overLimit = !habit && state.habits.length >= HABIT_SOFT_LIMIT;
  const isQuit = !!habit && habit.kind === 'quit';
  const titleInput = h('input', { class: 'input', name: 'title', required: true, maxlength: 120, value: habit ? habit.title : '', placeholder: isQuit ? t('No phone in bed') : t('Run 20 minutes') });
  const cueField = field(t('When will you do it?'), h('input', { class: 'input', name: 'cue', maxlength: 120, value: habit && habit.cue ? habit.cue : '', placeholder: t('After morning coffee') }));
  const replacementField = field(t('What will you do instead?'), h('input', { class: 'input', name: 'replacement', maxlength: 120, value: habit && habit.replacement ? habit.replacement : '', placeholder: t('Read 5 pages') }), t('Each day you confirm that you stayed clear.'));
  cueField.hidden = isQuit;
  replacementField.hidden = !isQuit;
  // Show the question that fits the kind of habit.
  function syncKind(event) {
    const quit = event.target.value === 'quit';
    cueField.hidden = quit;
    replacementField.hidden = !quit;
    titleInput.placeholder = quit ? t('No phone in bed') : t('Run 20 minutes');
    // Quit habits are confirmed day by day, so they keep fixed days.
    frequencyField.hidden = quit;
    measureField.hidden = quit;
    if (quit) {
      setFrequency('days');
      targetRow.hidden = true;
    } else {
      targetRow.hidden = !measureField.querySelector('[value="number"]').checked;
    }
  }
  const hasTarget = !!habit && habit.target_count != null;
  const weekly = !!habit && habit.times_per_week != null;
  const targetRow = h('div', { class: 'row' },
    h('div', { class: 'grow' }, field(t('Daily target'), h('input', { class: 'input', name: 'target', type: 'number', min: '0', step: 'any', inputmode: 'decimal', value: hasTarget ? num(habit.target_count) : '', placeholder: '8' }))),
    h('div', { class: 'grow' }, field(t('Unit'), h('input', { class: 'input', name: 'unit', maxlength: 20, value: habit && habit.unit ? habit.unit : '', placeholder: 'glasses' }))),
  );
  targetRow.hidden = !hasTarget;
  const daysField = h('div', { class: 'field' },
    h('span', { class: 'legend' }, t('Days')),
    h('div', { class: 'days', role: 'group', 'aria-label': t('Days of the week') },
      WEEK_ORDER.map((day) => h('label', {},
        h('input', { type: 'checkbox', name: 'days', value: day, checked: days.includes(day), 'aria-label': DAY_NAMES[day] }),
        DAY_LETTERS[day],
      )),
    ),
  );
  const timesField = field(t('Times a week'), h('input', { class: 'input', name: 'times', type: 'number', min: '1', max: '7', step: '1', inputmode: 'numeric', value: weekly ? habit.times_per_week : 3 }), t('Any days count. The week runs Monday to Sunday.'));
  daysField.hidden = weekly;
  timesField.hidden = !weekly;
  const frequencyDays = h('input', { type: 'radio', name: 'frequency', value: 'days', checked: !weekly, onchange: () => setFrequency('days') });
  const frequencyWeekly = h('input', { type: 'radio', name: 'frequency', value: 'weekly', checked: weekly, onchange: () => setFrequency('weekly') });
  function setFrequency(value) {
    frequencyDays.checked = value === 'days';
    frequencyWeekly.checked = value === 'weekly';
    daysField.hidden = value === 'weekly';
    timesField.hidden = value !== 'weekly';
  }
  const frequencyField = h('div', { class: 'field' },
    h('span', { class: 'legend' }, t('How often?')),
    h('div', { class: 'choice', role: 'radiogroup', 'aria-label': t('How often?') },
      h('label', {}, frequencyDays, t('On set days')),
      h('label', {}, frequencyWeekly, t('Times a week')),
    ),
  );
  frequencyField.hidden = isQuit;
  const measureField = h('div', { class: 'field' },
    h('span', { class: 'legend' }, t('How do you measure it?')),
    h('div', { class: 'choice', role: 'radiogroup', 'aria-label': t('How do you measure it?') },
      h('label', {}, h('input', { type: 'radio', name: 'measure', value: 'yesno', checked: !hasTarget, onchange: () => { targetRow.hidden = true; } }), t('Done or not')),
      h('label', {}, h('input', { type: 'radio', name: 'measure', value: 'number', checked: hasTarget, onchange: () => { targetRow.hidden = false; } }), t('A number')),
    ),
    h('p', { class: 'hint' }, h('span', { class: 'strong' }, t('Done or not: ')), t('one tap marks the day done. Best for simple habits like making the bed.')),
    h('p', { class: 'hint' }, h('span', { class: 'strong' }, t('A number: ')), t('you set a daily amount, like 8 glasses or 20 minutes. You log how much you did, and the day is done when you reach the amount.')),
  );
  openDialog(habit ? t('Edit habit') : t('Add a habit'), () => [
    !habit && h('p', { class: 'muted' }, t('A habit is a small action you repeat. It appears on the Today screen on the days you pick, and you tap it there to check it off. Link it to a goal to see the two together.')),
    overLimit && h('p', { class: 'notice' }, t('You already have {0} active habits. A short list is easier to keep up.', state.habits.length)),
    h('div', { class: 'field' },
      h('span', { class: 'legend' }, t('What kind of habit?')),
      h('div', { class: 'choice', role: 'radiogroup', 'aria-label': t('What kind of habit?') },
        h('label', {}, h('input', { type: 'radio', name: 'kind', value: 'build', checked: !isQuit, onchange: syncKind }), t('Build')),
        h('label', {}, h('input', { type: 'radio', name: 'kind', value: 'quit', checked: isQuit, onchange: syncKind }), t('Quit')),
      ),
      h('p', { class: 'hint' }, h('span', { class: 'strong' }, t('Build: ')), t('something you want to do more of, like running or reading. You check it off on the days you do it.')),
      h('p', { class: 'hint' }, h('span', { class: 'strong' }, t('Quit: ')), t('something you want to stop, like scrolling in bed. Each day you confirm that you stayed clear, and you name what you will do instead.')),
    ),
    field(t('Habit'), titleInput, t('Keep it small enough to do on a bad day.')),
    cueField,
    replacementField,
    field(t('Start date'), h('input', { class: 'input', name: 'start', type: 'date', required: true, max: ymd(today()), value: habit && habit.start_date ? habit.start_date : ymd(today()) }), t('Set an earlier date to fill in days you have already done.')),
    field(t('Goal'), h('select', { class: 'input', name: 'goal' },
      h('option', { value: '' }, t('No goal')),
      state.goals.map((goal) => h('option', { value: goal.id, selected: goal.id === selectedGoal }, goal.title)),
    )),
    (measureField.hidden = isQuit, measureField),
    (targetRow.hidden = isQuit || !hasTarget, targetRow),
    frequencyField,
    daysField,
    timesField,
  ], (data) => {
    const isWeeklyChoice = data.get('kind') !== 'quit' && data.get('frequency') === 'weekly';
    const picked = isWeeklyChoice ? [0, 1, 2, 3, 4, 5, 6] : data.getAll('days').map(Number);
    if (!picked.length) throw new Error(t('Pick at least one day.'));
    const times = parseInt(data.get('times'), 10);
    if (isWeeklyChoice && !(times >= 1 && times <= 7)) throw new Error(t('Times a week must be between 1 and 7.'));
    const wantsNumber = data.get('kind') !== 'quit' && data.get('measure') === 'number';
    const target = parseFloat(data.get('target'));
    if (wantsNumber && !(target > 0)) throw new Error(t('Type a daily target above 0, or choose "Done or not".'));
    const start = data.get('start');
    if (!start || start > ymd(today())) throw new Error(t('Pick a start date that is today or earlier.'));
    const kind = data.get('kind') === 'quit' ? 'quit' : 'build';
    const row = {
      title: data.get('title').trim(),
      kind,
      cue: kind === 'build' ? data.get('cue').trim() || null : null,
      replacement: kind === 'quit' ? data.get('replacement').trim() || null : null,
      goal_id: data.get('goal') || null,
      days: picked,
      times_per_week: isWeeklyChoice ? times : null,
      target_count: wantsNumber ? target : null,
      unit: wantsNumber ? data.get('unit').trim() || null : null,
      start_date: start,
    };
    return habit ? sb.from('habits').update(row).eq('id', habit.id) : sb.from('habits').insert(row);
  }, habit ? [{
    label: t('Archive habit'),
    danger: true,
    run: () => confirm(t('Archive this habit? Its history is kept.')) && run(() => sb.from('habits').update({ archived_at: new Date().toISOString() }).eq('id', habit.id), t('Habit archived.')),
  }] : []);
}

// Sets a new password for the signed-in person. Used after a reset link and
// from the account card. The password goes straight to Supabase.
function passwordDialog() {
  openDialog(t('Set a new password'), () => [
    field(t('New password'), h('input', { class: 'input', name: 'password', type: 'password', required: true, minlength: 8, autocomplete: 'new-password' }), t('At least 8 characters.')),
    field(t('Type it again'), h('input', { class: 'input', name: 'again', type: 'password', required: true, minlength: 8, autocomplete: 'new-password' })),
  ], async (data) => {
    if (data.get('password') !== data.get('again')) throw new Error(t('The two passwords do not match.'));
    const { error } = await sb.auth.updateUser({ password: data.get('password') });
    if (error) throw error;
    toast(t('Your password has been changed.'));
  });
}

// Changes the address used to sign in. Depending on the project's settings the
// change is immediate, or it waits until a link sent to the new address is opened.
function emailDialog() {
  openDialog(t('Change your email'), () => [
    field(t('New email address'), h('input', { class: 'input', name: 'email', type: 'email', required: true, autocomplete: 'email' }), t('You currently sign in with {0}.', state.user.email || t('no email'))),
  ], async (data) => {
    const email = data.get('email').trim();
    if (email.toLowerCase() === (state.user.email || '').toLowerCase()) throw new Error(t('That is already your email address.'));
    const { data: result, error } = await sb.auth.updateUser({ email }, { emailRedirectTo: `${location.origin}${location.pathname}` });
    if (error) throw error;
    const changed = result && result.user && (result.user.email || '').toLowerCase() === email.toLowerCase();
    if (changed) state.user = result.user;
    toast(changed ? t('Your email address has been changed.') : t('Check {0} for a link to confirm the change. Until then you keep signing in with your current address.', email));
  }, [], { submitLabel: t('Change email') });
}

// Permanently deletes the signed-in person's account and everything in it.
function deleteAccountDialog() {
  const ownsShared = state.groups.some((group) => group.owner_id === state.user.id && state.members.some((m) => m.group_id === group.id && m.user_id !== state.user.id));
  openDialog(t('Delete your account'), () => [
    h('p', {}, t('This permanently deletes your account and everything in it: your goals, habits, check-ins, notes, reviews and photo. It cannot be undone.')),
    ownsShared && h('p', { class: 'notice' }, t('Groups you own that have other members are handed to the longest-standing member. Groups with only you in them are deleted.')),
    field(t('Type DELETE to confirm'), h('input', { class: 'input', name: 'confirm', required: true, autocomplete: 'off', autocapitalize: 'characters' })),
  ], async (data) => {
    if (data.get('confirm').trim().toUpperCase() !== 'DELETE') throw new Error(t('Type the word DELETE to confirm.'));
    // The photo goes first, while the account can still remove it. If that fails, nothing is deleted.
    const photo = state.profile ? state.profile.avatar_path : null;
    if (photo) {
      const removed = await sb.storage.from('avatars').remove([photo]);
      if (removed.error) throw new Error(t('Your photo could not be removed, so nothing was deleted. {0}', friendly(removed.error)));
    }
    const { error } = await sb.rpc('delete_my_account');
    if (error) {
      // The account is still here but its photo is gone: clear the link so nothing points at a missing file.
      if (photo) await sb.from('profiles').update({ avatar_path: null }).eq('id', state.user.id);
      throw error;
    }
    try { await sb.auth.signOut({ scope: 'local' }); } catch { /* the account is already gone */ }
    setUser(null);
    toast(t('Your account has been deleted.'));
  }, [], { submitLabel: t('Delete my account'), danger: true });
}

function nameDialog() {
  openDialog(t('Your nickname'), () => [
    field(t('Nickname'), h('input', { class: 'input', name: 'name', required: true, maxlength: 60, value: state.profile ? state.profile.display_name : '' }), t('This is what your group sees. It does not have to be your real name.')),
  ], (data) => sb.from('profiles').update({ display_name: data.get('name').trim() }).eq('id', state.user.id));
}

// Only the person who started a group can rename it. The invite link and code stay the same.
function groupNameDialog(group) {
  openDialog(t('Rename group'), () => [
    field(t('Group name'), h('input', { class: 'input', name: 'name', required: true, maxlength: 60, value: group.name }), t('Everyone in the group sees the new name. Your invite link keeps working.')),
  ], async (data) => {
    const name = data.get('name').trim();
    if (!name) return { error: new Error(t('Enter a group name.')) };
    const result = await sb.from('groups').update({ name }).eq('id', group.id);
    if (!result.error) toast(t('Group renamed.'));
    return result;
  });
}

// ---------- Screens ----------

function emptyState(text, buttonLabel, onClick) {
  return h('div', { class: 'empty' },
    h('p', { class: 'muted' }, text),
    buttonLabel && h('button', { class: 'btn primary', type: 'button', onclick: onClick }, buttonLabel),
  );
}

function todayScreen() {
  const now = today();
  const day = viewDay();
  const isToday = day.getTime() === now.getTime();
  const key = ymd(day);
  const earliest = state.loadedFrom ? parseYmd(state.loadedFrom) : now;
  const shown = state.habits.filter((habit) => isPlanned(habit, day) && !pausedOn(habit.id, key));
  const pausedNow = state.habits.filter((habit) => pausedOn(habit.id, key));
  const counted = shown.filter((habit) => countsOn(habit, day, doneSet(habit.id), skipSet(habit.id)));
  const doneCount = counted.filter((habit) => doneSet(habit.id).has(key)).length;
  const dateLabel = day.toLocaleDateString(LOCALE, { weekday: 'short', month: 'short', day: 'numeric' });
  const go = (target) => { state.viewDay = target.getTime() === now.getTime() ? null : target; render(); };

  const monday = mondayOf(day);
  const week = WEEK_ORDER.map((dow, i) => {
    const weekDay = addDays(monday, i);
    const dayKey = ymd(weekDay);
    const planned = state.habits.filter((habit) => countsOn(habit, weekDay, doneSet(habit.id), skipSet(habit.id)));
    const done = planned.filter((habit) => doneSet(habit.id).has(dayKey)).length;
    const isNow = weekDay.getTime() === now.getTime();
    const isPast = weekDay < now;
    const isFuture = weekDay > now;
    let cls = 'c';
    // Today fills in like any other day once it is kept; until then it carries the "today" colour.
    if (!isFuture && planned.length && done / planned.length >= 0.6) cls += ' full';
    else if (!isFuture && done > 0) cls += ' part';
    else if (isNow) cls += ' now';
    if (weekDay.getTime() === day.getTime()) cls += ' sel';
    return h('button', {
      class: 'weekday', type: 'button', disabled: isFuture || weekDay < earliest,
      'aria-pressed': String(weekDay.getTime() === day.getTime()),
      'aria-label': `${DAY_NAMES[dow]}: ${isFuture ? t('not yet') : t('{0} of {1} done', done, planned.length)}`,
      onclick: () => go(weekDay),
    },
      h('span', { class: `d${isNow ? ' now' : ''}` }, DAY_LETTERS[dow]),
      h('span', { class: cls }, isFuture ? '' : done),
    );
  });

  const noteInput = h('input', {
    class: 'input', id: 'note', type: 'text', maxlength: 500, value: state.notes.get(key) || '',
    placeholder: t('What helped, or what got in the way?'),
    onchange: (event) => saveNote(key, event.target.value),
  });

  const inChallenge = shown.filter((habit) => challengeOfHabit(habit.id));
  // Challenges the person joined that have not started yet: shown so they can see the join worked.
  const comingUp = isToday ? state.challenges.filter((item) => item.status === 'upcoming' && item.me && !item.me.has_left) : [];
  const building = shown.filter((habit) => habit.kind !== 'quit' && !isWeekly(habit) && !inChallenge.includes(habit));
  const anyDay = shown.filter((habit) => habit.kind !== 'quit' && isWeekly(habit));
  const quitting = shown.filter((habit) => habit.kind === 'quit');
  const showChallenges = inChallenge.length > 0 || comingUp.length > 0;
  const reorderButton = state.habits.length > 1
    ? h('button', { class: 'btn ghost small', type: 'button', onclick: reorderDialog }, t('Reorder'))
    : null;
  const habitRow = (habit) => {
    const isQuit = habit.kind === 'quit';
    const weekly = isWeekly(habit);
    const counts = habit.target_count != null;
    const done = doneSet(habit.id).has(key);
    const skipped = skipSet(habit.id).has(key);
    const missed = isToday && !done && !skipped ? missedRun(habit, doneSet(habit.id), now, skipSet(habit.id)) : 0;
    const week = weekly ? weekProgress(habit, doneSet(habit.id), day) : null;
    const metThisWeek = weekly && !done && week.done >= week.planned;
    const short = weekly && isToday && !done ? lastWeekShort(habit, doneSet(habit.id), now, skipSet(habit.id)) : null;
    const amount = counts ? amountOn(habit.id, key) : 0;
    const unit = habit.unit ? ` ${habit.unit}` : '';
    const goal = habit.goal_id ? state.goals.find((item) => item.id === habit.goal_id) : null;
    const details = [];
    if (counts) details.push(t('{0} of {1}{2}', num(amount), num(habit.target_count), unit));
    if (weekly) details.push(t('{0} of {1} this week', week.done, week.planned));
    if (isQuit) details.push(habit.replacement ? t('Instead: {0}', habit.replacement) : t('Tap to confirm you stayed clear'));
    else if (habit.cue) details.push(habit.cue);
    const challenge = challengeOfHabit(habit.id);
    if (challenge && isToday) {
      details.push(t('Day {0} of {1}', challenge.day_number, challenge.length_days));
      const doneToday = challenge.members.filter((member) => member.today_done && member.user_id !== state.user.id).map((member) => state.profiles.get(member.user_id) || t('Member'));
      if (doneToday.length) details.push(t('Done today: {0}', nameList(doneToday)));
    }
    return h('div', { class: 'habit-row' },
      h('button', {
        class: `habit${skipped ? ' skipped' : ''}${metThisWeek ? ' met' : ''}`, type: 'button', 'aria-pressed': String(done),
        'aria-label': isQuit ? `${habit.title}: ${done ? t('stayed clear') : t('not confirmed')}` : counts ? t('{0}: {1} of {2}{3}. Type an amount', habit.title, num(amount), num(habit.target_count), unit) : null,
        onclick: () => (counts ? amountDialog(habit, day) : toggleCheckin(habit, key)),
      },
        h('span', { class: 'box' }, icon(skipped ? 'skip' : 'check', 16, 2.5)),
        h('span', { class: 'grow' },
          h('span', { class: 'name' }, habit.title),
          details.length > 0 && h('span', { class: 'cue' }, details.join(' · ')),
          goal && h('span', { class: 'goal-tag' }, icon('goals', 13, 2), h('span', {}, goal.title)),
          challenge && h('span', { class: 'goal-tag' }, icon('flag', 13, 2), h('span', {}, challenge.name)),
        ),
        skipped && h('span', { class: 'badge neutral' }, t('Skipped')),
        metThisWeek && h('span', { class: 'badge neutral' }, t('Week done')),
        short && h('span', { class: 'badge warning' }, t('Last week {0} of {1}', short.done, short.target)),
        missed > 0 && h('span', { class: 'badge warning' }, `${isQuit ? t('Not logged') : t('Missed')} ${missed} ${tn(missed, 'day')}`),
      ),
      counts && h('button', { class: 'more step', type: 'button', 'aria-label': t('One less for {0}', habit.title), disabled: amount <= 0, onclick: () => setAmount(habit, key, amount - 1) }, icon('minus', 20, 2)),
      counts && h('button', { class: 'more step', type: 'button', 'aria-label': t('One more for {0}', habit.title), onclick: () => setAmount(habit, key, amount + 1) }, icon('plus', 20, 2)),
      h('button', { class: 'more menu', type: 'button', 'aria-label': t('More options for {0}', habit.title), onclick: () => habitMenu(habit, day) }, icon('moreV', 18, 2)),
    );
  };

  return h('main', { class: 'screen' },
    h('div', { class: 'hero' },
      h('div', { class: 'row between' },
        h('p', { class: 'label' }, t('{0} · Week {1}', dateLabel, isoWeek(day))),
        h('div', { class: 'daynav' },
          helpButton(LANG !== 'en'), // longer date lines need the room
          h('button', { class: 'navbtn', type: 'button', 'aria-label': t('Previous day'), disabled: addDays(day, -1) < earliest, onclick: () => go(addDays(day, -1)) }, icon('prev', 22, 2)),
          h('button', { class: 'navbtn', type: 'button', 'aria-label': t('Next day'), disabled: isToday, onclick: () => go(addDays(day, 1)) }, icon('next', 22, 2)),
        ),
      ),
      h('div', { class: 'head' },
        h('h1', { class: 'title' }, isToday ? t('Today') : DAY_NAMES[day.getDay()]),
        counted.length ? h('p', { class: 'count' }, h('b', {}, doneCount), h('span', { class: 'muted' }, t('of {0} done', counted.length))) : null,
      ),
      counted.length > 0 && counted.length <= 8 && h('div', { class: 'segments', role: 'img', 'aria-label': t('{0} of {1} habits done', doneCount, counted.length) },
        counted.map((_, i) => h('span', { class: i < doneCount ? 'on' : '' })),
      ),
      !isToday && h('button', { class: 'btn small backtoday', type: 'button', onclick: () => go(now) }, t('Back to today')),
    ),
    isToday && reviewDue(now) && h('section', { class: 'card' },
      h('div', {},
        h('h2', { class: 'card-title' }, t('Review your week')),
        h('p', { class: 'small muted' }, t('Five minutes: see how the week went and pick one thing to change.')),
      ),
      h('button', { class: 'btn primary', type: 'button', onclick: () => reviewDialog(reviewWeek(now)) }, t('Start the review')),
    ),
    showChallenges && h('section', { class: 'stack' },
      h('h2', { class: 'label' }, t('Group challenge')),
      inChallenge.map(habitRow),
      comingUp.map((challenge) => h('div', { class: 'paused-row' },
        h('span', { class: 'grow' },
          h('span', { class: 'strong' }, challenge.habit_title),
          h('span', { class: 'hint' }, t('Starts {0}', challengeDate(challenge.start_day)), ' · ', challenge.name),
        ),
        h('span', { class: 'badge neutral' }, t('You are in')),
      )),
    ),
    (building.length > 0 || !showChallenges || reorderButton) && h('section', { class: 'stack' },
      h('div', { class: 'row between' },
        h('h2', { class: 'label' }, t('Habits')),
        reorderButton,
      ),
      !state.habits.length && emptyState(t('No habits yet. Start with one goal and one small habit.'), t('Set up a goal'), () => { state.tab = 'goals'; render(); }),
      state.habits.length > 0 && !building.length && h('p', { class: 'muted' }, pausedNow.length && pausedNow.length === state.habits.length ? t('All your habits are paused.') : isToday ? t('Nothing is scheduled for today.') : t('Nothing was scheduled for this day.')),
      building.map(habitRow),
    ),
    anyDay.length > 0 && h('section', { class: 'stack' },
      h('h2', { class: 'label' }, t('Any day this week')),
      anyDay.map(habitRow),
    ),
    quitting.length > 0 && h('section', { class: 'stack' },
      h('h2', { class: 'label' }, t('Staying clear of')),
      quitting.map(habitRow),
    ),
    pausedNow.length > 0 && h('section', { class: 'stack' },
      h('div', { class: 'row between' },
        h('h2', { class: 'label' }, t('Paused')),
        isToday && pausedNow.length > 1 && h('button', { class: 'btn ghost small', type: 'button', onclick: () => resumeHabits(pausedNow) }, t('Resume all')),
      ),
      pausedNow.map((habit) => {
        const ends = pausesOn(habit.id, key).map((row) => row.end_day);
        const until = ends.includes(null) || !ends.length ? null : ends.sort().pop();
        return h('div', { class: 'paused-row' },
          h('span', { class: 'grow' },
            h('span', { class: 'strong' }, habit.title),
            h('span', { class: 'hint' }, until
              ? t('Back on {0}', addDays(parseYmd(until), 1).toLocaleDateString(LOCALE, { weekday: 'short', month: 'short', day: 'numeric' }))
              : t('Until you resume it')),
          ),
          isToday && h('button', { class: 'btn secondary small', type: 'button', 'aria-label': t('Resume {0}', habit.title), onclick: () => resumeHabits([habit]) }, t('Resume')),
        );
      }),
    ),
    state.habits.length > 0 && h('section', { class: 'stack' },
      h('h2', { class: 'label' }, isToday ? t('This week') : t('That week')),
      h('div', { class: 'week' }, week),
      h('p', { class: 'hint' }, t('A filled day is a kept day: at least 60% of its habits done. Today stays yellow until you keep it. Tap a day to check off something you forgot.')),
    ),
    h('div', { class: 'field' },
      h('label', { for: 'note' }, isToday ? t('One line about today') : t('One line about this day')),
      noteInput,
    ),
  );
}

function habitLine(habit) {
  const progress = weekProgress(habit, doneSet(habit.id), today(), skipSet(habit.id));
  return h('button', { class: 'line', type: 'button', onclick: () => habitDialog(habit), 'aria-label': t('Edit habit: {0}', habit.title) },
    h('span', { class: 'name' }, habit.title),
    h('span', { class: 'row', style: 'gap: 8px' },
      pausedOn(habit.id, ymd(today())) && h('span', { class: 'badge neutral' }, t('Paused')),
      habit.kind === 'quit' && h('span', { class: 'badge neutral' }, t('Quit')),
      h('span', { class: 'meta' }, t('{0} of {1} this week', progress.done, progress.planned)),
    ),
  );
}

function goalsScreen() {
  const goalIds = new Set(state.goals.map((goal) => goal.id));
  const loose = state.habits.filter((habit) => !goalIds.has(habit.goal_id));
  const count = (n, word) => `${n} ${tn(n, word)}`;

  // Goals are grouped by area: the built-in areas first, then the person's own, then goals with none.
  const showAreas = state.goals.some((goal) => goal.category);
  const names = [...AREAS, ...customAreas()].filter((area) => state.goals.some((goal) => goal.category === area));
  const areaGroups = names.map((name) => ({ name, goals: state.goals.filter((goal) => goal.category === name) }));
  const unsorted = state.goals.filter((goal) => !goal.category);
  if (unsorted.length) areaGroups.push({ name: t('No area'), goals: unsorted });

  const goalCard = (goal) => {
    const habits = state.habits.filter((habit) => habit.goal_id === goal.id);
    const hasTarget = goal.target_value != null;
    const percent = hasTarget ? Math.min(100, Math.round((goal.current_value / goal.target_value) * 100)) : 0;
    const unit = goal.unit ? ` ${goal.unit}` : '';
    return h('section', { class: 'card' },
      h('h3', { class: 'card-title' }, goal.title),
      hasTarget && h('div', { class: 'progress' },
        h('div', { class: 'bar', role: 'img', 'aria-label': t('{0}% of the way', percent) }, h('i', { style: `width: ${percent}%` })),
        h('span', { class: 'small strong' }, t('{0} of {1}{2}', Number(goal.current_value), Number(goal.target_value), unit)),
      ),
      h('hr', { class: 'divider' }),
      h('div', {},
        habits.map(habitLine),
        !habits.length && h('p', { class: 'small muted' }, t('No habits linked to this goal yet.')),
      ),
      h('div', { class: 'row between' },
        h('button', { class: 'btn ghost small', type: 'button', onclick: () => habitDialog(null, goal.id) }, icon('plus', 18), t('Add habit')),
        h('button', { class: 'btn ghost small', type: 'button', onclick: () => goalDialog(goal) }, hasTarget ? t('Update goal') : t('Edit goal')),
      ),
    );
  };

  return h('main', { class: 'screen' },
    h('div', { class: 'row between pagehead' },
      h('div', { class: 'grow' },
        h('p', { class: 'label' }, `${count(state.goals.length, 'goal')} · ${count(state.habits.length, 'habit')}`),
        h('h1', { class: 'title' }, t('Your goals')),
      ),
      helpButton(),
    ),
    h('div', { class: 'stack' },
      h('button', { class: 'btn primary block', type: 'button', onclick: () => goalDialog(null) }, icon('plus'), t('Add a goal')),
      h('button', { class: 'btn secondary block', type: 'button', onclick: () => habitDialog(null, null) }, icon('plus'), t('Add a habit without a goal')),
    ),
    !state.goals.length && !state.habits.length && emptyState(t('Pick one goal for the year, then add a small habit that moves it forward.')),
    h('div', { class: 'stack-lg' },
      areaGroups.map((group) => [
        showAreas && h('h2', { class: 'area-head' }, t(group.name)),
        group.goals.map(goalCard),
      ]),
      loose.length > 0 && showAreas && h('h2', { class: 'area-head' }, t('Not linked to a goal')),
      loose.length > 0 && h('section', { class: 'card' },
        h('h2', { class: 'card-title' }, t('Other habits')),
        h('div', {}, loose.map(habitLine)),
      ),
    ),
  );
}

// Habits that existed at some point in the week starting on `monday`.
function habitsInWeek(monday) {
  const sunday = addDays(monday, 6);
  return state.habits.filter((habit) => habitStart(habit) <= sunday);
}

// Offer the review from Sunday to Tuesday, until it has been saved.
function reviewDue(now) {
  if (![0, 1, 2].includes(now.getDay())) return false;
  const monday = reviewWeek(now);
  return !state.reviews.has(ymd(monday)) && habitsInWeek(monday).length > 0;
}

function weekLabel(monday) {
  const options = { month: 'short', day: 'numeric' };
  return t('{0} to {1}', monday.toLocaleDateString(LOCALE, options), addDays(monday, 6).toLocaleDateString(LOCALE, options));
}

function reviewDialog(monday) {
  const now = today();
  const key = ymd(monday);
  const saved = state.reviews.get(key) || {};
  const habits = habitsInWeek(monday);
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i)).filter((day) => day <= now);
  const scores = days.map((day) => dayScore(state.habits, doneSet, skipSet, day));
  const counted = scores.filter((score) => score.planned > 0).length;
  const kept = scores.filter((score) => score.kept).length;
  const lines = habits.map((habit) => ({ habit, ...weekProgress(habit, doneSet(habit.id), monday, skipSet(habit.id)) }));
  const ranked = lines.filter((line) => line.planned > 0).map((line) => ({ ...line, share: line.done / line.planned })).sort((x, y) => y.share - x.share);
  const strongest = ranked.length > 1 && ranked[0].share > ranked[ranked.length - 1].share ? ranked[0] : null;
  const weakest = strongest ? ranked[ranked.length - 1] : null;
  const notes = days.map((day) => ({ day, text: state.notes.get(ymd(day)) })).filter((note) => note.text);
  // The first review of a month also asks what to do with each habit.
  const monthly = now.getDate() <= 7 && state.habits.length > 0;
  const area = (name, label, placeholder) => field(label, h('textarea', { class: 'input area', name, maxlength: 1000, rows: 2, placeholder }, saved[name] || ''));

  openDialog(t('Week of {0}', weekLabel(monday)), () => [
    h('div', { class: 'stack' },
      h('p', {}, h('span', { class: 'strong' }, t('{0} of {1} days kept. ', kept, counted)), h('span', { class: 'muted' }, t('A day is kept when at least 60% of its habits are done.'))),
      lines.map((line) => h('div', { class: 'shared-line' },
        h('span', { style: 'overflow-wrap: anywhere' }, line.habit.title),
        h('span', { class: 'small muted', style: 'white-space: nowrap' }, t('{0} of {1}', line.done, line.planned)),
      )),
      strongest && h('p', { class: 'small' }, h('span', { class: 'strong' }, t('Strongest: ')), strongest.habit.title),
      weakest && h('p', { class: 'small' }, h('span', { class: 'strong' }, t('Needs attention: ')), weakest.habit.title),
    ),
    notes.length > 0 && h('div', { class: 'stack' },
      h('p', { class: 'label' }, t('Your notes this week')),
      notes.map((note) => h('p', { class: 'small', style: 'overflow-wrap: anywhere' }, h('span', { class: 'strong' }, `${DAY_NAMES[note.day.getDay()].slice(0, 3)}: `), note.text)),
    ),
    area('worked', t('What worked?'), t('Running right after coffee')),
    area('blocked', t('What got in the way?'), t('Late nights')),
    area('next_change', t('One change for next week'), t('Lay out my shoes the night before')),
    monthly && h('div', { class: 'stack' },
      h('p', { class: 'label' }, t('Monthly reset')),
      h('p', { class: 'hint' }, t('A new month is a good time to keep, shrink or drop each habit.')),
      state.habits.map((habit) => field(habit.title, h('select', { class: 'input', name: `reset-${habit.id}` },
        h('option', { value: 'keep' }, t('Keep as it is')),
        h('option', { value: 'shrink' }, t('Make it smaller')),
        h('option', { value: 'drop' }, t('Drop it (history is kept)')),
      ))),
    ),
    h('p', { class: 'hint' }, t('Reviews are private. They are never shared with a group.')),
  ], async (data) => {
    const text = (name) => (data.get(name) || '').trim() || null;
    const result = await sb.from('reviews').upsert({
      user_id: state.user.id, week_start: key,
      worked: text('worked'), blocked: text('blocked'), next_change: text('next_change'),
      updated_at: new Date().toISOString(),
    });
    if (result.error) throw result.error;
    if (monthly) {
      const dropped = state.habits.filter((habit) => data.get(`reset-${habit.id}`) === 'drop').map((habit) => habit.id);
      if (dropped.length) {
        const archive = await sb.from('habits').update({ archived_at: new Date().toISOString() }).in('id', dropped);
        if (archive.error) throw archive.error;
      }
      shrinkQueue.push(...state.habits.filter((habit) => data.get(`reset-${habit.id}`) === 'shrink').map((habit) => habit.id));
    }
    toast(t('Review saved.'));
  });
}

// The month calendar: one row per habit, one square per day of the month.
function monthView(first, now) {
  const year = first.getFullYear();
  const month = first.getMonth();
  const count = daysInMonth(year, month);
  const columns = `grid-template-columns: repeat(${count}, minmax(0, 1fr))`;
  const strip = (cells, label) => h('div', { class: 'strip', style: columns, role: 'img', 'aria-label': label },
    cells.map((cell) => h('span', { class: `c ${cell}` })));
  const numbers = h('div', { class: 'strip nums', style: columns, 'aria-hidden': 'true' },
    Array.from({ length: count }, (_, i) => h('span', {}, i === 0 || (i + 1) % 5 === 0 ? i + 1 : '')));

  const kept = keptMonthCells(state.habits, doneSet, skipSet, year, month, now);
  const keptDone = kept.filter((cell) => cell === 'done').length;
  const keptCounted = keptDone + kept.filter((cell) => cell === 'missed').length;

  const rows = state.habits.map((habit) => {
    const cells = monthCells(habit, doneSet(habit.id), year, month, now, skipSet(habit.id));
    // A day with some of a daily amount logged, but not all of it, shows as part done.
    if (habit.target_count != null) {
      cells.forEach((cell, i) => {
        if ((cell === 'missed' || cell === 'today') && amountOn(habit.id, ymd(new Date(year, month, i + 1))) > 0) cells[i] = 'partial';
      });
    }
    const done = cells.filter((cell) => cell === 'done').length;
    const planned = done + cells.filter((cell) => cell === 'missed' || cell === 'partial').length;
    const summary = isWeekly(habit) ? `${done} ${tn(done, 'time')}` : t('{0} of {1} days', done, planned);
    return h('div', { class: 'stack', style: 'gap: 6px' },
      h('div', { class: 'shared-line' },
        h('span', { class: 'heading-sm', style: 'overflow-wrap: anywhere' }, habit.title),
        h('span', { class: 'small muted', style: 'white-space: nowrap' }, summary),
      ),
      strip(cells, t('{0}: {1} in this month', habit.title, summary)),
    );
  });

  return [
    h('p', { class: 'stats' },
      h('span', {}, keptCounted ? [h('b', { class: 'big' }, t('{0} of {1}', keptDone, keptCounted)), t(' days kept')] : t('Nothing counted yet this month')),
    ),
    h('div', { class: 'card' },
      numbers,
      h('div', { class: 'stack', style: 'gap: 6px' },
        h('div', { class: 'shared-line' },
          h('span', { class: 'heading-sm' }, t('All habits')),
          h('span', { class: 'small muted', style: 'white-space: nowrap' }, t('kept days')),
        ),
        strip(kept, t('All habits: {0} of {1} days kept in this month', keptDone, keptCounted)),
      ),
      h('hr', { class: 'divider' }),
      rows,
    ),
    h('div', { class: 'legend' },
      h('span', {}, h('i', { class: 'c done' }), t('Done')),
      h('span', {}, h('i', { class: 'c partial' }), t('Part done')),
      h('span', {}, h('i', { class: 'c missed' }), t('Missed')),
      h('span', {}, h('i', { class: 'c skipped' }), t('Skipped')),
      h('span', {}, h('i', { class: 'c today' }), t('Today')),
      h('span', {}, h('i', { class: 'c ahead' }), t('Not planned or ahead')),
    ),
    h('p', { class: 'hint' }, t('Each row is one habit and each square is one day of the month. In the "All habits" row, a filled day is a kept day: at least 60% of that day\'s habits done.')),
  ];
}

function yearScreen() {
  const now = today();
  const all = state.yearHabit === 'all';
  const habit = all ? null : state.habits.find((item) => item.id === state.yearHabit);
  const monthly = state.calendarView === 'month';
  // Months can be browsed back to the earliest one whose check-ins are loaded.
  const earliest = state.loadedFrom ? parseYmd(state.loadedFrom) : now;
  const minOffset = (earliest.getFullYear() - now.getFullYear()) * 12 + (earliest.getMonth() - now.getMonth());
  if (state.monthOffset > 0 || state.monthOffset < minOffset) state.monthOffset = 0;
  const shown = new Date(now.getFullYear(), now.getMonth() + state.monthOffset, 1);
  const monthName = shown.toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' });
  const move = (step) => () => { state.monthOffset += step; render(); };
  // The Year view can go back to the year of the first habit.
  const minYear = earliest.getFullYear() - now.getFullYear();
  if (state.yearOffset > 0 || state.yearOffset < minYear) state.yearOffset = 0;
  const year = now.getFullYear() + state.yearOffset;
  const thisYear = state.yearOffset === 0;
  const jan1 = new Date(year, 0, 1);
  const yearEnd = thisYear ? now : new Date(year, 11, 31);
  const moveYear = (step) => () => { state.yearOffset += step; render(); };
  const head = h('div', { class: 'stack' },
    h('div', { class: 'row between' },
      h('div', { class: 'grow' },
        h('p', { class: 'label' }, monthly || thisYear ? t('Day {0} of {1}', dayOfYear(now), daysInYear(now.getFullYear())) : t('A past year')),
        h('h1', { class: 'title' }, monthly ? monthName : String(year)),
      ),
      monthly && h('div', { class: 'daynav', style: 'margin: 0' },
        helpButton(true),
        h('button', { class: 'navbtn', type: 'button', 'aria-label': t('Previous month'), disabled: state.monthOffset <= minOffset, onclick: move(-1) }, icon('prev', 22, 2)),
        h('button', { class: 'navbtn', type: 'button', 'aria-label': t('Next month'), disabled: state.monthOffset >= 0, onclick: move(1) }, icon('next', 22, 2)),
      ),
      !monthly && minYear >= 0 && helpButton(),
      !monthly && minYear < 0 && h('div', { class: 'daynav', style: 'margin: 0' },
        helpButton(true),
        h('button', { class: 'navbtn', type: 'button', 'aria-label': t('Previous year'), disabled: state.yearOffset <= minYear, onclick: moveYear(-1) }, icon('prev', 22, 2)),
        h('button', { class: 'navbtn', type: 'button', 'aria-label': t('Next year'), disabled: thisYear, onclick: moveYear(1) }, icon('next', 22, 2)),
      ),
    ),
    h('div', { class: 'switch', role: 'group', 'aria-label': t('Calendar view') },
      h('button', { type: 'button', 'aria-pressed': String(monthly), onclick: () => { state.calendarView = 'month'; render(); } }, t('Month')),
      h('button', { type: 'button', 'aria-pressed': String(!monthly), onclick: () => { state.calendarView = 'year'; render(); } }, t('Year')),
    ),
  );
  if (!state.habits.length || (!monthly && !all && !habit)) {
    return h('main', { class: 'screen' }, head,
      emptyState(t('Your calendar fills in here, one square per day, once you have a habit.'), t('Set up a goal'), () => { state.tab = 'goals'; render(); }));
  }
  const monthParts = monthly ? monthView(shown, now) : null;
  const wholeYear = all || !habit;
  const stats = wholeYear
    ? keptStats(state.habits, doneSet, skipSet, jan1, yearEnd)
    : streakStats(habit, doneSet(habit.id), jan1, yearEnd, skipSet(habit.id));
  // The best streak is counted over the whole history, so it does not restart on 1 January.
  const allTime = wholeYear
    ? keptStats(state.habits, doneSet, skipSet, earliest, now)
    : streakStats(habit, doneSet(habit.id), earliest, now, skipSet(habit.id));
  const rows = wholeYear
    ? keptCells(state.habits, doneSet, skipSet, year, now)
    : yearCells(habit, doneSet(habit.id), year, now, skipSet(habit.id));
  const cells = [h('span', {})];
  MONTHS.forEach((letter, m) => cells.push(h('span', { class: `m${thisYear && m === now.getMonth() ? ' now' : ''}` }, letter)));
  rows.forEach((row, i) => {
    const d = i + 1;
    cells.push(h('span', { class: 'n' }, d === 1 || d % 5 === 0 ? d : ''));
    row.forEach((cell) => cells.push(h('span', { class: cell === 'none' ? '' : `c ${cell}` })));
  });
  const rateLabel = all ? t(' of days kept') : stats.unit === 'week' ? t(' of weekly targets') : t(' of days');
  const reviewMonday = reviewWeek(now);
  // A review needs a week that had habits in it. A new account waits for its first one.
  const canReview = state.reviews.has(ymd(reviewMonday)) || habitsInWeek(reviewMonday).length > 0;
  const firstStart = state.habits.map(habitStart).sort((x, y) => x - y)[0];
  const firstReview = firstStart && addDays(mondayOf(firstStart), 6);
  const reviewNote = canReview ? t('Next up: {0}.', weekLabel(reviewMonday))
    : firstReview ? t('Your first review opens on {0}, at the end of your first week.', firstReview.toLocaleDateString(LOCALE, { weekday: 'long', month: 'short', day: 'numeric' }))
      : t('Add a habit, and your first review opens at the end of that week.');
  const reviews = [...state.reviews.entries()].sort((x, y) => (x[0] < y[0] ? 1 : -1));

  return h('main', { class: 'screen' },
    head,
    monthParts || [
    h('div', { class: 'chips' },
      h('button', { class: 'chip', type: 'button', 'aria-pressed': String(all), onclick: () => { state.yearHabit = 'all'; render(); } }, t('All habits')),
      state.habits.map((item) => h('button', {
        class: 'chip', type: 'button', 'aria-pressed': String(!all && item.id === habit.id),
        onclick: () => { state.yearHabit = item.id; render(); },
      }, item.title)),
    ),
    h('p', { class: 'stats' },
      h('span', {}, stats.rate == null ? t('Nothing counted yet') : [h('b', { class: 'big' }, `${stats.rate}%`), rateLabel]),
      h('span', {}, t('Best streak '), h('b', {}, `${allTime.best} ${tn(allTime.best, allTime.unit)}`)),
    ),
    h('div', { class: 'card', style: 'padding: 12px 12px 12px 8px' },
      h('div', { class: 'year', role: 'img', 'aria-label': t('One square per day of {0} for {1}: {2} of {3} counted', year, all ? t('all habits') : habit.title, stats.done, stats.total) }, cells),
    ),
    h('div', { class: 'legend' },
      h('span', {}, h('i', { class: 'c done' }), all ? t('Kept') : t('Done')),
      h('span', {}, h('i', { class: 'c missed' }), all ? t('Not kept') : t('Missed')),
      !all && h('span', {}, h('i', { class: 'c skipped' }), t('Skipped')),
      h('span', {}, h('i', { class: 'c today' }), t('Today')),
      h('span', {}, h('i', { class: 'c ahead' }), t('Not planned or ahead')),
    ),
    all && h('p', { class: 'hint' }, t('A day is kept when at least 60% of that day\'s habits are done.')),
    ],
    h('section', { class: 'card' },
      h('div', {},
        h('h2', { class: 'card-title' }, t('Weekly reviews')),
        h('p', { class: 'small muted' }, reviewNote),
      ),
      canReview && h('button', { class: 'btn secondary', type: 'button', onclick: () => reviewDialog(reviewMonday) }, state.reviews.has(ymd(reviewMonday)) ? t('Edit this review') : t('Review this week')),
      reviews.map(([weekStart, review]) => h('details', { class: 'review' },
        h('summary', {}, t('Week of {0}', weekLabel(parseYmd(weekStart)))),
        h('div', { class: 'stack' },
          review.worked && h('p', { class: 'small', style: 'overflow-wrap: anywhere' }, h('span', { class: 'strong' }, t('Worked: ')), review.worked),
          review.blocked && h('p', { class: 'small', style: 'overflow-wrap: anywhere' }, h('span', { class: 'strong' }, t('Got in the way: ')), review.blocked),
          review.next_change && h('p', { class: 'small', style: 'overflow-wrap: anywhere' }, h('span', { class: 'strong' }, t('Change: ')), review.next_change),
          !review.worked && !review.blocked && !review.next_change && h('p', { class: 'small muted' }, t('Saved without notes.')),
        ),
      )),
    ),
  );
}

// A group invite also carries the sharer's own invite code, so someone new can sign up with it.
function inviteLink(group) {
  const mine = state.profile && state.profile.invite_code ? `&invite=${state.profile.invite_code}` : '';
  return `${location.origin}${location.pathname}?join=${group.invite_code}${mine}`;
}

// The group that goes out with the app invite. Only when the person shares their progress,
// so the invite never brings someone into a group where they would see nothing.
function inviteGroup() {
  if (!state.profile || !state.profile.share_progress || !state.groups.length) return null;
  if (state.inviteGroupId === 'none') return null;
  return state.groups.find((group) => group.id === state.inviteGroupId)
    || state.groups.find((group) => group.owner_id === state.user.id)
    || state.groups[0];
}

function appInviteLink() {
  const group = inviteGroup();
  const join = group ? `&join=${group.invite_code}` : '';
  return `${location.origin}${location.pathname}?invite=${state.profile ? state.profile.invite_code : ''}${join}`;
}

// Says which group, if any, the invite link also invites people to.
function inviteGroupNote() {
  if (!state.groups.length) return null;
  if (!state.profile || !state.profile.share_progress) {
    return h('p', { class: 'hint' }, t('Switch on "Share my progress" on the Group tab and your invite will also ask people to join your group.'));
  }
  const group = inviteGroup();
  const select = h('select', {
    class: 'input',
    onchange: (event) => { state.inviteGroupId = event.target.value; render(); },
  },
    state.groups.map((item) => h('option', { value: item.id, selected: group && group.id === item.id }, item.name)),
    h('option', { value: 'none', selected: !group }, t('No group, just the app')),
  );
  return field(t('Also invite them to your group'), select,
    group ? t('After they sign up, they are asked if they want to join "{0}".', group.name) : t('They will only be invited to the app.'));
}

// The message people send with their invite. The link is added after it.
const INVITE_MESSAGE = [
  t("I've started using Habit journal to keep up with my goals this year, and I'd like you to join me."),
  '',
  t('• Finally finish the goal you keep putting off, one small step a day.'),
  t('• Build habits that stick, because you never have to rely on remembering.'),
  t("• You won't be doing it alone. We'll keep each other going all year."),
  t("• It's much harder to quit when friends are showing up next to you."),
  '',
  t("It's invite-only, and this link has my code:"),
].join('\n');

// Copies the whole invite, message and link, ready to paste into an email or chat.
async function copyInviteMessage() {
  const message = `${INVITE_MESSAGE}\n${appInviteLink()}`;
  try {
    await navigator.clipboard.writeText(message);
    toast(t('Invite copied. Paste it into an email or message.'));
  } catch {
    prompt(t('Copy this invite:'), message);
  }
}

async function shareAppInvite() {
  const link = appInviteLink();
  try {
    if (navigator.share) await navigator.share({ title: 'Habit journal', text: INVITE_MESSAGE, url: link });
    else {
      await navigator.clipboard.writeText(link);
      toast(t('Invite link copied.'));
    }
  } catch (error) {
    if (error && error.name !== 'AbortError') prompt(t('Copy this invite link:'), link);
  }
}

async function copyInviteCode() {
  const code = state.profile ? state.profile.invite_code : '';
  try {
    await navigator.clipboard.writeText(code);
    toast(t('Invite code copied.'));
  } catch {
    prompt(t('Copy this invite code:'), code);
  }
}

// The invite for one group: the same message as the app invite, with the group named in it.
function groupInviteMessage(group) {
  const lines = INVITE_MESSAGE.split('\n');
  lines[lines.length - 1] = t('It\'s invite-only. This link has my code and takes you to my group, "{0}":', group.name);
  return lines.join('\n');
}

// Choose how to send a group invite: share it, copy the whole message, or copy just the link.
function groupInviteDialog(group) {
  const link = inviteLink(group);
  const message = groupInviteMessage(group);
  const close = () => dialog.close();
  const copy = async (text, done) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(done);
      close();
    } catch {
      prompt(t('Copy this:'), text);
    }
  };
  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: t('Join {0} on Habit journal', group.name), text: message, url: link });
        close();
      } else {
        await copy(`${message}\n${link}`, t('Invite copied. Paste it into an email or message.'));
      }
    } catch (error) {
      if (error && error.name !== 'AbortError') prompt(t('Copy this invite:'), `${message}\n${link}`);
    }
  };
  const dialog = h('dialog', {},
    h('div', { class: 'stack-lg' },
      h('div', {},
        h('h2', { class: 'card-title' }, t('Invite to {0}', group.name)),
        h('p', { class: 'small muted' }, t('New people sign up with your code, then get asked to join this group. People who already have an account are asked to join it too.')),
      ),
      h('div', { class: 'invite-text', 'aria-label': t('Invite message') }, `${message}\n${link}`),
      h('div', { class: 'stack' },
        h('button', { class: 'btn primary block', type: 'button', onclick: share }, t('Share invite')),
        h('div', { class: 'row' },
          h('button', { class: 'btn secondary grow', type: 'button', onclick: () => copy(`${message}\n${link}`, t('Invite copied. Paste it into an email or message.')) }, t('Copy invite')),
          h('button', { class: 'btn secondary grow', type: 'button', onclick: () => copy(link, t('Invite link copied.')) }, t('Copy link')),
        ),
        h('p', { class: 'hint' }, t('"Copy invite" copies the message above with your link. "Copy link" copies only the link.')),
        group.owner_id === state.user.id && h('button', {
          class: 'btn ghost block', type: 'button',
          onclick: async () => {
            if (!confirm(t('Make a new invite link for "{0}"? The old link and code stop working for anyone who has not joined yet.', group.name))) return;
            if (await run(() => sb.rpc('new_group_invite', { p_group: group.id }), t('New invite link made. The old one no longer works.'))) { close(); refresh(); }
          },
        }, t('Make a new invite link')),
      ),
      h('div', { class: 'actions' }, h('button', { class: 'btn ghost', type: 'button', onclick: close }, t('Close'))),
    ),
  );
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

function percent(value) {
  return value == null ? '–' : `${value}%`;
}

function progressRow(userId, name, row, hiddenText) {
  const count = state.habitCounts ? state.habitCounts.get(userId) : null;
  const stat = (label, value) => h('div', { class: 'stat' }, h('b', {}, percent(value)), h('span', {}, label));
  return h('div', { class: 'member' },
    h('div', { class: 'row', style: 'gap: 8px' },
      avatar(userId, name, 32),
      h('p', { class: 'heading-sm grow', style: 'overflow-wrap: anywhere' },
        name,
        row && count != null && h('span', { class: 'habit-count' }, ' ', t('({0} today)', `${count} ${tn(count, 'habit')}`)),
      ),
    ),
    row
      ? h('div', { class: 'statrow' }, stat(t('Today'), row.day_pct), stat(t('This week'), row.week_pct), stat(t('This month'), row.month_pct))
      : h('p', { class: 'small muted' }, hiddenText),
  );
}

// The streak a group keeps alive together: it grows on each day that every
// sharing member keeps their day.
function streakBlock(streak) {
  if (!streak || streak.sharing_today < 2) {
    return h('p', { class: 'small muted' }, t('A group streak starts once two members share their progress.'));
  }
  const days = (n) => `${n} ${tn(n, 'day')}`;
  return h('div', { class: 'streak' },
    h('div', {},
      h('p', { class: 'label' }, t('Group streak')),
      h('p', { class: 'streak-num' }, days(streak.current_streak)),
    ),
    h('div', { class: 'small', style: 'text-align: right' },
      h('p', {}, t('{0} of {1} have kept today', streak.kept_today, streak.sharing_today)),
      h('p', { class: 'muted' }, t('Best: {0}', days(streak.best_streak))),
    ),
  );
}

// Ideas for a group name: some motivating, some funny.
const GROUP_NAMES = [
  t('Small Steps Crew'), t('Snooze Button Survivors'), t('The 1% Club'), t('Accountabilibuddies'),
  t('Streak Squad'), t('Couch to Legends'), t('No Zero Days'), t('Team Just Five Minutes'),
  t('The Consistency Club'), t('Tick Box Bandits'), t('Better by Friday'), t('Tomorrow Starts Today'),
];

function groupScreen() {
  const me = state.user.id;
  const sharing = !!(state.profile && state.profile.share_progress);

  const createForm = h('form', {
    class: 'stack',
    onsubmit: async (event) => {
      event.preventDefault();
      const form = event.target;
      if (form.dataset.busy) return;
      const name = new FormData(form).get('name').trim();
      if (!name) return;
      form.dataset.busy = '1';
      const ok = await run(() => sb.from('groups').insert({ name }), t('Group created.'));
      delete form.dataset.busy;
      if (ok) refresh();
    },
  },
    field(t('Start a group'), h('input', { class: 'input', name: 'name', required: true, maxlength: 60, placeholder: t('Group name') }),
      t('Need a name? Tap an idea to use it. You can still change it.')),
    h('div', { class: 'chips' },
      [0, 1, 2, 3].map((offset) => {
        const idea = GROUP_NAMES[(state.nameIdeas + offset) % GROUP_NAMES.length];
        return h('button', {
          class: 'chip', type: 'button',
          onclick: (event) => {
            const input = event.target.closest('form').elements.name;
            input.value = idea;
            input.focus();
          },
        }, idea);
      }),
      h('button', {
        class: 'chip', type: 'button',
        onclick: () => { state.nameIdeas = (state.nameIdeas + 4) % GROUP_NAMES.length; render(); },
      }, t('More ideas')),
    ),
    h('button', { class: 'btn secondary', type: 'submit' }, t('Create group')),
  );
  const joinForm = h('form', {
    class: 'stack',
    onsubmit: async (event) => {
      event.preventDefault();
      const form = event.target;
      if (form.dataset.busy) return;
      const code = new FormData(form).get('code').trim();
      if (!code) return;
      form.dataset.busy = '1';
      const ok = await run(() => sb.rpc('join_group', { code }), t('You joined the group.'));
      delete form.dataset.busy;
      if (ok) refresh();
    },
  },
    field(t('Join with an invite code'), h('input', { class: 'input code', name: 'code', required: true, maxlength: 40, autocapitalize: 'none', autocomplete: 'off', placeholder: t('Invite code') })),
    h('button', { class: 'btn secondary', type: 'submit' }, t('Join group')),
  );

  const loadNotice = state.groupError && h('section', { class: 'card' },
    h('p', {}, t("We couldn't load your groups just now. Your own journal is not affected.")),
    h('button', { class: 'btn secondary', type: 'button', onclick: refresh }, t('Try again')),
  );
  const groupCards = state.groups.map((group) => {
    const memberIds = state.members.filter((m) => m.group_id === group.id).map((m) => m.user_id);
    const others = memberIds.filter((id) => id !== me);
    return h('section', { class: 'card' },
      h('div', { class: 'row between' },
        h('div', { class: 'grow' },
          h('p', { class: 'label green' }, `${memberIds.length} ${tn(memberIds.length, 'member')}`),
          h('h2', { class: 'card-title' }, group.name),
        ),
        group.owner_id === me && h('button', { class: 'btn ghost small', type: 'button', 'aria-label': t('Rename {0}', group.name), onclick: () => groupNameDialog(group) }, t('Rename')),
        h('button', { class: 'btn secondary small', type: 'button', 'aria-label': t('Invite people to {0}', group.name), onclick: () => groupInviteDialog(group) }, t('Invite')),
      ),
      h('p', { class: 'small muted' }, t('Invite code: '), h('span', { class: 'code' }, group.invite_code)),
      streakBlock(state.streaks.get(group.id)),
      challengeBlocks(group),
      h('button', { class: 'btn secondary block', type: 'button', onclick: () => startChallengeDialog(group) }, t('Start a group challenge')),
      h('hr', { class: 'divider' }),
      progressRow(me, t('{0} (you)', state.profile ? state.profile.display_name : t('You')), state.progress.get(me), ''),
      (() => {
        const from = [...new Set(state.cheers.filter((cheer) => cheer.group_id === group.id && cheer.to_user === me && cheer.day === ymd(today())).map((cheer) => state.profiles.get(cheer.from_user) || t('Member')))];
        return from.length > 0 && h('p', { class: 'cheered' }, t('👏 {0} cheered you on today', nameList(from)));
      })(),
      !sharing && h('p', { class: 'small muted' }, t('Only you can see your numbers. Switch sharing on below to show them to the group.')),
      others.map((id) => {
        const name = state.profiles.get(id) || t('Member');
        return [
          progressRow(id, name, state.progress.get(id), t('Progress not shared.')),
          h('div', { class: 'row between' },
            (() => {
              const cheered = state.cheers.some((cheer) => cheer.group_id === group.id && cheer.from_user === me && cheer.to_user === id && cheer.day === ymd(today()));
              return h('button', {
                class: 'btn secondary small', type: 'button', disabled: cheered,
                'aria-label': cheered ? t('You cheered {0} on today', name) : t('Cheer {0} on', name),
                onclick: (event) => { event.target.disabled = true; sendCheer(group, id, name); },
              }, cheered ? t('👏 Cheered today') : t('👏 Cheer on'));
            })(),
            group.owner_id === me && h('button', {
              class: 'btn ghost small', type: 'button', 'aria-label': t('Remove {0} from {1}', name, group.name),
              onclick: async () => {
                if (!confirm(t('Remove {0} from "{1}"? They can rejoin with the invite link unless you also make a new one.', name, group.name))) return;
                if (await run(() => sb.from('group_members').delete().eq('group_id', group.id).eq('user_id', id), t('{0} was removed.', name))) refresh();
              },
            }, t('Remove from group')),
          ),
        ];
      }),
      !others.length && h('p', { class: 'small muted' }, t('No one else has joined yet. Send the invite link to get started.')),
      h('div', { class: 'row between' },
        h('span', {}),
        h('button', {
          class: 'btn danger small', type: 'button',
          onclick: async () => {
            const isOwner = group.owner_id === me;
            const message = isOwner ? t('Delete this group for everyone?') : t('Leave this group?');
            if (!confirm(message)) return;
            const action = isOwner
              ? () => sb.from('groups').delete().eq('id', group.id)
              : () => sb.from('group_members').delete().eq('group_id', group.id).eq('user_id', me);
            if (await run(action, isOwner ? t('Group deleted.') : t('You left the group.'))) refresh();
          },
        }, group.owner_id === me ? t('Delete group') : t('Leave group')),
      ),
    );
  });

  const sharingCard = h('section', { class: 'card' },
    h('label', { class: 'check' },
      h('input', {
        type: 'checkbox', checked: sharing,
        onchange: async (event) => {
          const share = event.target.checked;
          if (await run(() => sb.rpc('set_sharing', { p_share: share, p_today: ymd(today()) }), share ? t('Your progress is now shared.') : t('Your progress is now private.'))) refresh();
          else event.target.checked = !share;
        },
      }),
      h('span', {},
        h('span', { class: 'strong' }, t('Share my progress with my groups')),
        h('span', { class: 'hint' }, t('Members see three percentages (today, this week and this month) and how many habits you have today. Your kept days also count toward the group streak. They never see what your habits, goals or notes are.')),
      ),
    ),
    h('hr', { class: 'divider' }),
    h('div', { class: 'stack' },
      h('h2', { class: 'card-title' }, t('What your group sees')),
      h('p', { class: 'small muted' }, sharing
        ? t('This is how you appear to other members right now.')
        : t('This is how you appear to other members right now, with sharing switched off.')),
      h('div', { class: 'preview', 'aria-label': t('Preview of how other members see you') },
        progressRow(me, state.profile ? state.profile.display_name : t('You'), sharing ? state.progress.get(me) : null, t('Progress not shared.')),
      ),
    ),
    h('div', { class: 'stack' },
      h('p', { class: 'heading-sm' }, t('Members can see')),
      h('ul', { class: 'plain' },
        h('li', {}, t('Your nickname and photo')),
        h('li', {}, sharing ? t('Your three percentages (today, this week and this month) and how many habits you have today') : t('Nothing about your progress while sharing is off')),
        h('li', {}, sharing ? t('How many members have kept today, as a count that includes you') : t('You are left out of the group streak while sharing is off')),
      ),
      h('p', { class: 'heading-sm' }, t('Members never see')),
      h('ul', { class: 'plain' },
        h('li', {}, t('Your habits and goals, or their names')),
        h('li', {}, t('Which habit you checked off, skipped or missed on any day')),
        h('li', {}, t('Your notes and weekly reviews')),
        h('li', {}, t('Your email address')),
      ),
      h('p', { class: 'hint' }, t('One thing to know: with only two or three habits, your percentage for a day shows how many of them you did, though never which ones.')),
    ),
  );

  return h('main', { class: 'screen' },
    h('div', { class: 'row between pagehead' },
      h('div', { class: 'grow' },
        h('p', { class: 'label' }, t('Private by default')),
        h('h1', { class: 'title' }, t('Group')),
      ),
      helpButton(),
    ),
    loadNotice,
    !state.groups.length && h('p', { class: 'muted' }, t('Compare progress with people you invite. They see how much of your plan you completed, never what your habits are.')),
    h('div', { class: 'stack-lg' }, groupCards, sharingCard),
    h('section', { class: 'card' }, createForm, h('hr', { class: 'divider' }), joinForm),
  );
}

function profileScreen() {
  const me = state.user.id;
  const name = state.profile ? state.profile.display_name : '';
  const hasPhoto = !!(state.profile && state.profile.avatar_path);
  const picker = h('input', {
    class: 'visually-hidden', type: 'file', accept: 'image/*',
    onchange: (event) => { const file = event.target.files[0]; event.target.value = ''; uploadPhoto(file); },
  });
  return h('main', { class: 'screen' },
    h('div', { class: 'row between pagehead' },
      h('div', { class: 'grow' },
        h('p', { class: 'label' }, t('Your account')),
        h('h1', { class: 'title' }, t('Profile')),
      ),
      helpButton(),
    ),
    h('section', { class: 'card' },
      h('div', { class: 'row', style: 'gap: 16px' },
        avatar(me, name, 88),
        h('div', { class: 'grow stack' },
          h('label', { class: 'btn secondary small' }, hasPhoto ? t('Change photo') : t('Add a photo'), picker),
          hasPhoto && h('button', { class: 'btn ghost small', type: 'button', onclick: removePhoto }, t('Remove photo')),
        ),
      ),
      h('p', { class: 'hint' }, t('After picking a picture you choose which part of it to show. Only you and the members of your groups can see it.')),
    ),
    h('section', { class: 'card' },
      h('div', { class: 'row between' },
        h('div', { class: 'grow' },
          h('p', { class: 'label' }, t('Nickname')),
          h('p', { class: 'strong', style: 'overflow-wrap: anywhere' }, name),
        ),
        h('button', { class: 'btn ghost small', type: 'button', onclick: nameDialog }, t('Edit')),
      ),
      h('hr', { class: 'divider' }),
      h('div', { class: 'row between' },
        h('div', { class: 'grow' },
          h('p', { class: 'label' }, t('Email')),
          h('p', { style: 'overflow-wrap: anywhere' }, state.user.email || ''),
        ),
        h('button', { class: 'btn ghost small', type: 'button', 'aria-label': t('Change email'), onclick: emailDialog }, t('Change')),
      ),
      h('hr', { class: 'divider' }),
      h('div', { class: 'row between' },
        h('div', { class: 'grow' },
          h('p', { class: 'label' }, t('Password')),
          h('p', { class: 'small muted' }, t('Set a new password for signing in.')),
        ),
        h('button', { class: 'btn ghost small', type: 'button', 'aria-label': t('Change password'), onclick: passwordDialog }, t('Change')),
      ),
    ),
    h('section', { class: 'card' },
      h('div', {},
        h('h2', { class: 'card-title' }, t('Invite people')),
        h('p', { class: 'small muted' }, t('This app is invite-only. Someone needs your code to create an account.')),
      ),
      h('div', { class: 'invite-code', 'aria-label': t('Your invite code') }, state.profile && state.profile.invite_code ? state.profile.invite_code : ''),
      h('button', { class: 'btn primary block', type: 'button', onclick: shareAppInvite }, t('Share invite')),
      h('div', { class: 'row' },
        h('button', { class: 'btn secondary grow', type: 'button', onclick: copyInviteMessage }, t('Copy invite')),
        h('button', { class: 'btn secondary grow', type: 'button', onclick: copyInviteCode }, t('Copy code')),
      ),
      h('button', {
        class: 'btn ghost block', type: 'button',
        onclick: async () => {
          if (!confirm(t('Get a new invite code? Your old code and any invite links you already sent stop working for new sign-ups.'))) return;
          if (await run(() => sb.rpc('new_my_invite_code'), t('You have a new invite code. The old one no longer works.'))) refresh();
        },
      }, t('Get a new code')),
      h('p', { class: 'hint' }, t('"Copy invite" copies a short message with your link, ready to paste into an email or chat.')),
      inviteGroupNote(),
      h('hr', { class: 'divider' }),
      h('div', { class: 'stack' },
        h('p', { class: 'heading-sm' }, state.referrals.length === 1 ? t('1 person has joined with your code') : t('{0} people have joined with your code', state.referrals.length)),
        state.referrals.map((person) => h('div', { class: 'shared-line' },
          h('span', { style: 'overflow-wrap: anywhere' }, person.display_name),
          h('span', { class: 'small muted', style: 'white-space: nowrap' }, t('Joined {0}', new Date(person.joined_at).toLocaleDateString(LOCALE, { month: 'short', day: 'numeric', year: 'numeric' }))),
        )),
        !state.referrals.length && h('p', { class: 'small muted' }, t('When someone signs up with your code, they will be listed here.')),
      ),
    ),
    reminderCard(),
    canInstall() && h('section', { class: 'card' },
      h('div', {},
        h('h2', { class: 'card-title' }, t('Add to Home Screen')),
        h('p', { class: 'small muted' }, t('Open Habit Journal like an app, straight from your phone\'s Home Screen.')),
      ),
      h('button', { class: 'btn secondary', type: 'button', style: 'align-self: flex-start', onclick: installDialog }, t('Add to Home Screen')),
    ),
    h('section', { class: 'card' },
      field(t('Language'), h('select', { class: 'input', onchange: (event) => setLanguage(event.target.value) },
        LANGUAGES.map(([code, label]) => h('option', { value: code, selected: code === LANG }, label)),
      ), t('The app reloads in the language you pick.')),
    ),
    h('button', { class: 'btn secondary block', type: 'button', onclick: signOut }, t('Sign out')),
    h('section', { class: 'card' },
      h('div', {},
        h('h2', { class: 'card-title' }, t('Delete account')),
        h('p', { class: 'small muted' }, t('Permanently removes your account and all of your data.')),
      ),
      h('button', { class: 'btn danger', type: 'button', style: 'align-self: flex-start', onclick: deleteAccountDialog }, t('Delete my account')),
    ),
  );
}

// Asks for an email address and sends a link to set a new password.
function forgotScreen() {
  const submit = h('button', { class: 'btn primary block', type: 'submit' }, t('Send reset link'));
  const errorBox = h('p', { class: 'error', hidden: true });
  const back = () => { state.authMode = 'signin'; render(); };
  const form = h('form', {
    class: 'stack-lg',
    onsubmit: async (event) => {
      event.preventDefault();
      const email = new FormData(event.target).get('email').trim();
      submit.disabled = true;
      errorBox.hidden = true;
      let error;
      try {
        ({ error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}${location.pathname}` }));
      } catch (caught) {
        error = caught;
      }
      if (error) {
        errorBox.textContent = friendly(error);
        errorBox.hidden = false;
        submit.disabled = false;
        return;
      }
      // The same message whether or not the address has an account, so nobody can probe for accounts.
      state.authMessage = t('If {0} has an account, a link to set a new password is on its way. It can take a few minutes.', email);
      state.authMode = 'signin';
      render();
    },
  },
    field(t('Email'), h('input', { class: 'input', name: 'email', type: 'email', required: true, autocomplete: 'email' }), t('We will email you a link to set a new password.')),
    errorBox,
    submit,
    h('button', { class: 'btn ghost block', type: 'button', onclick: back }, t('Back to sign in')),
  );
  return h('main', { class: 'screen auth' },
    h('img', { class: 'mark', src: 'icon.svg', alt: '' }),
    h('div', {},
      h('h1', { class: 'title' }, t('Reset your password')),
      h('p', { class: 'muted' }, t('Type the email address you signed up with.')),
    ),
    form,
  );
}

function authScreen() {
  if (state.authMode === 'forgot') return forgotScreen();
  const creating = state.authMode === 'signup';
  const submit = h('button', { class: 'btn primary block', type: 'submit' }, creating ? t('Create account') : t('Sign in'));
  const errorBox = h('p', { class: 'error', hidden: true });
  const form = h('form', {
    class: 'stack-lg',
    onsubmit: async (event) => {
      event.preventDefault();
      const data = new FormData(event.target);
      const email = data.get('email').trim();
      const password = data.get('password');
      submit.disabled = true;
      errorBox.hidden = true;
      state.authMessage = null;
      let result;
      try {
        if (creating) {
          const invite = data.get('invite').trim().toUpperCase();
          const check = await sb.rpc('check_invite', { code: invite });
          if (check.error) throw check.error;
          if (!check.data) throw new Error(t('That invite code is not valid. Ask the person who invited you to check it.'));
          result = await sb.auth.signUp({
            email, password,
            options: { data: { display_name: data.get('name').trim(), invite_code: invite }, emailRedirectTo: `${location.origin}${location.pathname}` },
          });
          if (!result.error) storageSet('pendingInvite', null);
          if (!result.error && !result.data.session) {
            state.authMessage = t('Check {0} for a link to confirm your account, then sign in.', email);
            state.authMode = 'signin';
            render();
            return;
          }
        } else {
          result = await sb.auth.signInWithPassword({ email, password });
        }
      } catch (error) {
        result = { error };
      }
      if (result.error) {
        // Show the problem in place so the person does not have to retype anything.
        errorBox.textContent = friendly(result.error);
        errorBox.hidden = false;
        submit.disabled = false;
      }
    },
  },
    creating && field(t('Invite code'), h('input', { class: 'input code upper', name: 'invite', required: true, maxlength: 20, autocomplete: 'off', autocapitalize: 'characters', value: storageGet('pendingInvite') || '' }), t('This app is invite-only. Ask a member for their code or invite link.')),
    creating && field(t('Nickname'), h('input', { class: 'input', name: 'name', required: true, maxlength: 60, autocomplete: 'nickname' }), t('This is what your group sees. It does not have to be your real name.')),
    field(t('Email'), h('input', { class: 'input', name: 'email', type: 'email', required: true, autocomplete: 'email' })),
    field(t('Password'), h('input', { class: 'input', name: 'password', type: 'password', required: true, minlength: 8, autocomplete: creating ? 'new-password' : 'current-password' }), creating && t('At least 8 characters.')),
    errorBox,
    state.authMessage && h('p', { class: 'notice' }, state.authMessage),
    submit,
    !creating && h('button', { class: 'btn ghost block', type: 'button', onclick: () => { state.authMode = 'forgot'; state.authMessage = null; render(); } }, t('Forgot password?')),
    h('div', { class: 'langs', role: 'group', 'aria-label': 'Language / Język' },
      LANGUAGES.map(([code, label]) => h('button', { class: 'btn ghost small', type: 'button', 'aria-pressed': String(code === LANG), onclick: () => { if (code !== LANG) setLanguage(code); } }, label)),
    ),
  );
  const pick = (mode) => () => { state.authMode = mode; state.authMessage = null; render(); };

  return h('main', { class: 'screen auth' },
    h('img', { class: 'mark', src: 'icon.svg', alt: '' }),
    h('div', {},
      h('h1', { class: 'title' }, 'Habit journal'),
      h('p', { class: 'muted' }, t('Set your goals for the year and check in on the small habits that get you there.')),
    ),
    storageGet('pendingJoin') && h('p', { class: 'notice' }, t('You were invited to a group. Sign in or create an account to join it.')),
    h('div', { class: 'switch', role: 'group', 'aria-label': t('Sign in or create an account') },
      h('button', { type: 'button', 'aria-pressed': String(!creating), onclick: pick('signin') }, t('Sign in')),
      h('button', { type: 'button', 'aria-pressed': String(creating), onclick: pick('signup') }, t('Create account')),
    ),
    form,
  );
}

// ---------- Shell ----------

const TABS = [
  ['today', t('Today'), todayScreen],
  ['goals', t('Goals'), goalsScreen],
  ['year', t('Calendar'), yearScreen],
  ['group', t('Group'), groupScreen],
  ['profile', t('Profile'), profileScreen],
];

function render() {
  if (document.querySelector('dialog[open]')) return; // do not redraw under an open form
  if (state.booting) return; // keep the loading line until we know whether someone is signed in
  if (!state.user) {
    app.replaceChildren(authScreen());
    return;
  }
  if (state.loading) {
    app.replaceChildren(h('p', { class: 'loading' }, t('Loading your journal…')));
    return;
  }
  if (state.loadError) {
    // Nothing could be loaded. Say so plainly, so it is not mistaken for an empty account.
    app.replaceChildren(h('main', { class: 'screen' },
      h('div', { class: 'card stack-lg', style: 'margin-top: 48px' },
        h('div', {},
          h('h1', { class: 'card-title' }, t("We couldn't load your journal")),
          h('p', { class: 'muted' }, t('Your goals and habits are safe. This is usually a connection problem.')),
          h('p', { class: 'small muted' }, state.loadError),
        ),
        h('button', { class: 'btn primary block', type: 'button', onclick: loadEverything }, t('Try again')),
        h('button', { class: 'btn ghost block', type: 'button', onclick: signOut }, t('Sign out')),
      ),
    ));
    return;
  }
  const current = TABS.find(([id]) => id === state.tab) || TABS[0];
  app.replaceChildren(
    current[2](),
    h('nav', { class: 'tabs', 'aria-label': t('Main') },
      TABS.map(([id, label]) => h('button', {
        class: 'tab', type: 'button', 'aria-current': id === current[0] ? 'page' : null,
        onclick: () => { state.tab = id; render(); window.scrollTo(0, 0); },
      }, icon(id), label)),
    ),
  );
}

// Signs out everywhere; if the server cannot be reached, still signs out on this device.
async function signOut() {
  try {
    const { error } = await sb.auth.signOut();
    if (error) throw error;
  } catch {
    try { await sb.auth.signOut({ scope: 'local' }); } catch { toast(t("We couldn't sign you out. Check your connection and try again.")); }
  }
}

function setUser(user) {
  const previous = state.user ? state.user.id : null;
  const next = user ? user.id : null;
  state.user = user || null;
  if (previous === next) {
    if (!next) render();
    return;
  }
  if (next) loadEverything();
  else {
    Object.assign(state, { profile: null, goals: [], habits: [], checkins: new Map(), skips: new Map(), pauses: [], paused: new Map(), cheers: [], challenges: [], reminder: null, pushHere: false, amounts: new Map(), notes: new Map(), reviews: new Map(), viewDay: null, groups: [], members: [], progress: new Map(), habitCounts: new Map(), streaks: new Map(), avatars: new Map(), referrals: [], tab: 'today', loading: true, loadError: null, groupError: false });
    storageSet('pendingJoin', null); // an unanswered group invite does not carry over to the next person on this device
    render();
  }
}

// An invite link looks like ?join=<code>. Remember the code until the person is signed in.
// An app invite link looks like ?invite=<code>: it opens the sign-up form with the code filled in.
const params = new URLSearchParams(location.search);
const joinCode = params.get('join');
const inviteCode = params.get('invite');
if (joinCode) storageSet('pendingJoin', joinCode);
if (inviteCode) {
  storageSet('pendingInvite', inviteCode.trim().toUpperCase().slice(0, 20));
  state.authMode = 'signup';
}
if (joinCode || inviteCode) history.replaceState(null, '', location.pathname);

// A password-reset link brings the person back signed in, and the app then asks for the new password.
let resetPending = /[#&?]type=recovery/.test(location.hash) || /[?&]type=recovery/.test(location.search);

sb.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') resetPending = true;
  // Defer so no other Supabase call runs inside the auth callback.
  setTimeout(() => {
    state.booting = false;
    setUser(session ? session.user : null);
    if (event === 'USER_UPDATED') render();
    if (resetPending && session && !document.querySelector('dialog[open]')) {
      resetPending = false;
      passwordDialog();
    }
  }, 0);
});

// Roll over to the new day when the app comes back to the foreground.
let shownDay = ymd(today());
function rollOverDay() {
  if (document.visibilityState !== 'visible' || !state.user) return;
  const nowDay = ymd(today());
  if (nowDay !== shownDay) {
    shownDay = nowDay;
    state.viewDay = null;
    refresh();
  }
}
document.addEventListener('visibilitychange', rollOverDay);
setInterval(rollOverDay, 60000); // also catches midnight while the app stays open

render();
