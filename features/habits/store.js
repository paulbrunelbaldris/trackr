// Habits: which days each habit was done, kept only on this phone (localStorage).
// Nothing leaves the phone; Settings has an export/import backup (js/backup.js).
// Shape: { done: { "<habit id>": ["YYYY-MM-DD", …] } }   (days in order, never repeated)
// A habit's id is its key here, so it must stay the same and be unique across areas.
const KEY = "trackr.habits.v1";

let state = null;

function load() {
  if (state) return state;
  try {
    state = normalise(JSON.parse(localStorage.getItem(KEY) || "null"));
  } catch {
    state = normalise(null);
  }
  return state;
}

function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
}

const isObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);

// Accept only what the app knows, so a broken or foreign file can't break the screens.
function normalise(data) {
  const done = {};
  for (const [id, days] of Object.entries(isObject(data?.done) ? data.done : {})) {
    if (!/^[a-z-]+$/.test(id) || !Array.isArray(days)) continue;
    done[id] = [...new Set(days.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
  }
  return { done };
}

// ---- Done or not --------------------------------------------------------------------------

export const isDone = (id, date) => Boolean(load().done[id]?.includes(date));

export function toggle(id, date) {
  const days = load().done[id] || [];
  state.done[id] = days.includes(date) ? days.filter((d) => d !== date) : [...days, date].sort();
  save();
}

// ---- Which days a habit is for (habit.days in structure.js: 1 = Monday … 7 = Sunday) ------

const parse = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
const pad = (n) => String(n).padStart(2, "0");
const format = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const weekday = (iso) => parse(iso).getDay() || 7;
function addDays(iso, n) {
  const date = parse(iso);
  date.setDate(date.getDate() + n);
  return format(date);
}

export const isDue = (habit, date) => Boolean(habit.days?.includes(weekday(date)));

// The first day after `date` the habit is for.
export function nextDue(habit, date) {
  return [1, 2, 3, 4, 5, 6, 7].map((n) => addDays(date, n)).find((d) => isDue(habit, d));
}

// The seven days, Monday to Sunday, of the week of `date`.
export function weekOf(date) {
  const monday = addDays(date, 1 - weekday(date));
  return [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(monday, n));
}

// ---- Backup (see js/backup.js) -----------------------------------------------------------

export const snapshot = () => ({ done: load().done });
export const isSnapshot = (data) => isObject(data?.done);

// Replaces everything. Throws if the data isn't a habits backup.
export function restore(data) {
  if (!isSnapshot(data)) throw new Error("This file isn't a Trackr backup.");
  state = normalise(data);
  save();
}
