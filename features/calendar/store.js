// Calendar: the events I add in the app, kept only on this phone (localStorage).
// Nothing leaves the phone; Settings has an export/import backup (js/backup.js).
// Shape: { events: [{id, title, date "YYYY-MM-DD", allDay, start "HH:MM", end "HH:MM", location, createdAt}] }
// An all-day event has start and end null. A timed event ends on the same day, after it starts.
// (Outlook events, once connected, will come from the private repo and are never stored here.)
const KEY = "trackr.calendar.v1";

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

const now = () => new Date().toISOString();
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const clean = (text) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
const cleanDate = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || "") ? d : null);
const cleanTime = (t) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(t || "") ? t : null);

// Accept only what the app knows, so a broken or foreign file can't break the screens.
function normalise(data) {
  const events = (Array.isArray(data?.events) ? data.events : []).map((e) => {
    const start = cleanTime(e?.start);
    const end = cleanTime(e?.end);
    const timed = !e?.allDay && start && end && end > start;
    return {
      id: typeof e?.id === "string" && e.id ? e.id : newId(),
      title: clean(e?.title),
      date: cleanDate(e?.date),
      allDay: !timed,
      start: timed ? start : null,
      end: timed ? end : null,
      location: clean(e?.location),
      createdAt: typeof e?.createdAt === "string" ? e.createdAt : now(),
    };
  });
  return { events: events.filter((e) => e.title && e.date) };
}

// The checks the add / edit card shows before saving: an error line, or null when fine.
export function problem({ date, allDay, start, end }) {
  if (!cleanDate(date)) return "Choose a date.";
  if (allDay) return null;
  if (!cleanTime(start) || !cleanTime(end)) return "Choose a start and an end time.";
  if (end <= start) return "The end must be after the start.";
  return null;
}

function fields({ title, date, allDay, start, end, location }) {
  const timed = !allDay;
  return {
    title: clean(title),
    date: cleanDate(date),
    allDay: !timed,
    start: timed ? cleanTime(start) : null,
    end: timed ? cleanTime(end) : null,
    location: clean(location),
  };
}

// ---- Reading and changing -----------------------------------------------------------------

export const getEvents = () => load().events;
export const findEvent = (id) => load().events.find((e) => e.id === id);

export function addEvent(values) {
  const event = { id: newId(), ...fields(values), createdAt: now() };
  if (!event.title || problem(event)) return null;
  load().events.push(event);
  save();
  return event;
}

export function editEvent(id, values) {
  const event = findEvent(id);
  const changed = fields(values);
  if (!event || !changed.title || problem(changed)) return;
  Object.assign(event, changed);
  save();
}

export function deleteEvent(id) {
  const s = load();
  s.events = s.events.filter((e) => e.id !== id);
  save();
}

// ---- Backup (see js/backup.js) -----------------------------------------------------------

export const snapshot = () => ({ events: load().events });

export function restore(data) {
  if (!Array.isArray(data?.events)) throw new Error("This file isn't a Trackr backup.");
  state = normalise(data);
  save();
  return { events: state.events.length };
}
