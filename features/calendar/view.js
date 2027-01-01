// Calendar: the day hour by hour first, then the week or the month.
// Routes: #/calendar (today), #/calendar/day/<date>, #/calendar/week/<date>, #/calendar/month/<YYYY-MM>.
// The events are the ones added in the app (store.js, saved on this phone). Outlook events
// will join them in allEvents() once the Outlook calendar is connected.
import { el, formatDay, svg, todayISO } from "../../js/ui.js";
import { fab, openSheet, segment } from "../../js/sheet.js";
import * as store from "./store.js";

const HOUR_PX = { day: 56, week: 44 }; // height of one hour in the grid
const MIN_BLOCK = 22;                  // minutes: shortest block drawn, so short events stay readable
const FIRST_HOUR = 7;                  // days other than today open at 7:00

// ---- Dates (YYYY-MM-DD strings, read as local dates on the phone) -------------------------

const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const mondayOf = (s) => addDays(s, -((parse(s).getDay() + 6) % 7)); // weeks start on Monday
const addMonths = (key, n) => { const [y, m] = key.split("-").map(Number); return iso(new Date(y, m - 1 + n, 1)).slice(0, 7); };
const minutesOf = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const clock = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
const timeOf = (d) => clock(d.getHours() * 60 + d.getMinutes());
const nowMinutes = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const monthName = (s, style = "long") => parse(s).toLocaleDateString("en-GB", { month: style });

export const isValidDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parse(s)) === s;

// ---- Events, in one shape for every source -----------------------------------------------
// {id, source, title, location, allDay, start: Date, end: Date}; an all-day event runs from
// midnight to the next midnight.

function allEvents() {
  return store.getEvents().map(fromMine);
}

function fromMine(e) {
  const at = (t) => { const d = parse(e.date); const m = minutesOf(t); d.setHours(Math.floor(m / 60), m % 60); return d; };
  return {
    id: e.id, source: "mine", title: e.title, location: e.location, allDay: e.allDay,
    start: e.allDay ? parse(e.date) : at(e.start),
    end: e.allDay ? parse(addDays(e.date, 1)) : at(e.end),
  };
}

// What happens on one day: all-day events, and timed ones as minutes from midnight (cut at the
// day's edges, for an event that runs over midnight).
function eventsOn(events, day) {
  const dayStart = parse(day);
  const dayEnd = parse(addDays(day, 1));
  const here = events.filter((e) => e.start < dayEnd && e.end > dayStart);
  return {
    allDay: here.filter((e) => e.allDay).sort((a, b) => a.title.localeCompare(b.title)),
    timed: here.filter((e) => !e.allDay).map((e) => ({
      e,
      from: e.start > dayStart ? e.start.getHours() * 60 + e.start.getMinutes() : 0,
      to: e.end < dayEnd ? e.end.getHours() * 60 + e.end.getMinutes() : 24 * 60,
    })),
  };
}

// Events that overlap sit side by side: each gets a column (col) out of the columns its group
// of overlapping events needs (cols).
function layout(items) {
  items.sort((a, b) => a.from - b.from || b.to - a.to);
  let group = [];
  let columns = []; // the minute where each column is free again
  let groupEnd = -1;
  const close = () => { for (const it of group) it.cols = columns.length; group = []; columns = []; };
  for (const it of items) {
    const bottom = Math.max(it.to, it.from + MIN_BLOCK);
    if (it.from >= groupEnd) close();
    let col = columns.findIndex((free) => free <= it.from);
    if (col < 0) { col = columns.length; columns.push(bottom); } else columns[col] = bottom;
    it.col = col;
    group.push(it);
    groupEnd = Math.max(groupEnd, bottom);
  }
  close();
  return items;
}

// ---- Screen -------------------------------------------------------------------------------

// mode: "day" | "week" | "month"; anchor: the date shown (for a month, any day in it).
export function renderCalendar(root, mode, anchor, { keepScroll = false } = {}) {
  const today = todayISO();
  const events = allEvents();
  const redraw = () => renderCalendar(root, mode, anchor, { keepScroll: true });

  let days; let title; let prev; let next; let content;
  if (mode === "day") {
    days = [anchor];
    title = formatDay(anchor, { weekday: true }) + yearIfOther(anchor, today);
    prev = `#/calendar/day/${addDays(anchor, -1)}`;
    next = `#/calendar/day/${addDays(anchor, 1)}`;
  } else if (mode === "week") {
    const monday = mondayOf(anchor);
    days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
    title = weekTitle(days[0], days[6]) + yearIfOther(days[6], today);
    prev = `#/calendar/week/${addDays(anchor, -7)}`;
    next = `#/calendar/week/${addDays(anchor, 7)}`;
  } else {
    const key = anchor.slice(0, 7);
    days = monthDays(key);
    title = `${monthName(anchor)} ${anchor.slice(0, 4)}`;
    prev = `#/calendar/month/${addMonths(key, -1)}`;
    next = `#/calendar/month/${addMonths(key, 1)}`;
  }
  const showsToday = mode === "month" ? today.slice(0, 7) === anchor.slice(0, 7) : days.includes(today);

  // The date the other views open on: the one shown, or today when it is in view.
  const focus = mode === "day" ? anchor : showsToday ? today : mode === "week" ? days[0] : `${anchor.slice(0, 7)}-01`;

  const openEvent = (e) => {
    if (e.source !== "mine") return;
    eventSheet(root, store.findEvent(e.id), null, afterSave);
  };
  // After adding or editing: stay if the event is in view, else go to its day.
  const afterSave = (date) => {
    const inView = mode === "month" ? date.slice(0, 7) === anchor.slice(0, 7) : days.includes(date);
    if (inView) redraw(); else location.hash = `#/calendar/day/${date}`;
  };
  const addAt = (date, startMin) => eventSheet(root, null, newDefaults(date, startMin), afterSave);

  const head = el("header", { class: "cal-head" },
    el("div", { class: "cal-top" },
      el("h1", { class: "page-title cal-title" }, title),
      el("div", { class: "cal-arrows" }, arrow(prev, "Previous", "M14.5 6l-6 6 6 6"), arrow(next, "Next", "M9.5 6l6 6-6 6"))),
    el("div", { class: "cal-bar" },
      el("nav", { class: "segmented three", "aria-label": "Calendar views" },
        segment(`#/calendar/day/${focus}`, "Day", mode === "day"),
        segment(`#/calendar/week/${focus}`, "Week", mode === "week"),
        segment(`#/calendar/month/${focus.slice(0, 7)}`, "Month", mode === "month")),
      showsToday ? null : el("a", { class: "text-button cal-today", href: todayHref(mode, today) }, "Today")));

  if (mode === "month") {
    content = monthGrid(days, anchor, today, events);
  } else {
    if (mode === "week") head.append(weekDayRow(days, today));
    const allDayRow = allDayStrip(days, events, mode, openEvent);
    if (allDayRow) head.append(allDayRow);
    content = timeGrid(days, mode, today, events, openEvent, addAt);
  }
  onSwipe(content, prev, next);

  const add = fab("Add an event", () => addAt(focus, null));
  const scrollY = window.scrollY;
  root.replaceChildren(head, content, add);

  // After the app shell's own scroll to the top: open the hours at now (today) or 7:00.
  requestAnimationFrame(() => {
    if (keepScroll) { window.scrollTo(0, scrollY); return; }
    if (mode === "month") return;
    const minutes = showsToday ? Math.max(0, nowMinutes() - 60) : FIRST_HOUR * 60;
    const gridTop = content.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, Math.max(0, gridTop + (minutes * HOUR_PX[mode]) / 60 - head.offsetHeight - 8));
  });
}

// ---- Day and week: the hour grid ----------------------------------------------------------

function timeGrid(days, mode, today, events, openEvent, addAt) {
  const hourPx = HOUR_PX[mode];
  const hours = el("div", { class: "cal-hours", "aria-hidden": "true" },
    ...Array.from({ length: 23 }, (_, i) =>
      el("span", { class: "cal-hour", style: `top:${(i + 1) * hourPx}px` }, clock((i + 1) * 60))));

  const columns = days.map((day) => {
    const col = el("div", { class: `cal-col${day === today ? " is-today" : ""}`, "data-date": day });
    for (const it of layout(eventsOn(events, day).timed)) col.append(eventBlock(it, mode, hourPx, openEvent));
    if (day === today) col.append(nowLine(hourPx));
    // Tapping an empty hour adds an event at that hour.
    col.addEventListener("click", (event) => {
      if (event.target !== col) return;
      const hour = Math.min(23, Math.floor(event.offsetY / hourPx));
      addAt(day, hour * 60);
    });
    return col;
  });

  return el("div", {
    class: `cal-grid cal-${mode}`, style: `--hour:${hourPx}px;--days:${days.length}`,
  }, hours, el("div", { class: "cal-cols" }, ...columns));
}

function eventBlock(it, mode, hourPx, openEvent) {
  const { e } = it;
  const length = Math.max(it.to - it.from, MIN_BLOCK);
  const time = `${timeOf(e.start)}–${timeOf(e.end)}`;
  const short = length < 45;
  const node = el("button", {
    class: `cal-event src-${e.source}${short ? " is-short" : ""}`,
    type: "button",
    style: `top:${(it.from * hourPx) / 60}px;height:${(length * hourPx) / 60 - 2}px;`
      + `left:calc(${it.col} * 100% / ${it.cols});width:calc(100% / ${it.cols} - 2px)`,
    "aria-label": `${e.title}, ${time}${e.location ? `, ${e.location}` : ""}`,
  },
  el("span", { class: "ev-title" }, e.title),
  mode === "day" ? el("span", { class: "ev-meta" }, [time, e.location].filter(Boolean).join(" · ")) : null);
  node.addEventListener("click", () => openEvent(e));
  return node;
}

// A line at the current time, moved every minute while the calendar is on screen.
function nowLine(hourPx) {
  const line = el("div", { class: "cal-now", "aria-hidden": "true" });
  const place = () => { line.style.top = `${(nowMinutes() * hourPx) / 60}px`; };
  place();
  const timer = setInterval(() => { if (line.isConnected) place(); else clearInterval(timer); }, 60000);
  return line;
}

function allDayStrip(days, events, mode, openEvent) {
  const perDay = days.map((day) => eventsOn(events, day).allDay);
  if (!perDay.some((list) => list.length)) return null;
  const chip = (e) => {
    const b = el("button", { class: `cal-chip src-${e.source}`, type: "button", "aria-label": `${e.title}, all day` }, e.title);
    b.addEventListener("click", () => openEvent(e));
    return b;
  };
  return el("div", { class: `cal-allday cal-${mode}`, style: `--days:${days.length}` },
    el("span", { class: "cal-allday-label" }, "all day"),
    ...perDay.map((list) => el("div", { class: "cal-allday-cell" }, ...list.map(chip))));
}

function weekDayRow(days, today) {
  return el("div", { class: "cal-weekdays cal-week" },
    el("span"),
    ...days.map((day) => el("a", {
      class: `cal-wday${day === today ? " is-today" : ""}`, href: `#/calendar/day/${day}`,
      "aria-label": formatDay(day, { weekday: true }),
    },
    el("span", { class: "wday-name" }, parse(day).toLocaleDateString("en-GB", { weekday: "narrow" })),
    el("span", { class: "wday-num" }, String(parse(day).getDate())))));
}

// ---- Month --------------------------------------------------------------------------------

// Whole weeks (Monday to Sunday) covering the month.
function monthDays(key) {
  const first = `${key}-01`;
  const last = addDays(`${addMonths(key, 1)}-01`, -1);
  const days = [];
  for (let d = mondayOf(first); d <= last || days.length % 7; d = addDays(d, 1)) days.push(d);
  return days;
}

function monthGrid(days, anchor, today, events) {
  const key = anchor.slice(0, 7);
  const names = days.slice(0, 7).map((d) => el("span", { class: "cal-mname" },
    parse(d).toLocaleDateString("en-GB", { weekday: "narrow" })));
  const cells = days.map((day) => {
    const { allDay, timed } = eventsOn(events, day);
    const list = [...allDay, ...timed.sort((a, b) => a.from - b.from).map((t) => t.e)];
    const classes = ["cal-mday", day.slice(0, 7) !== key && "is-other", day === today && "is-today"].filter(Boolean);
    return el("a", {
      class: classes.join(" "), href: `#/calendar/day/${day}`,
      "aria-label": `${formatDay(day, { weekday: true })}${list.length ? `, ${list.length} event${list.length > 1 ? "s" : ""}` : ""}`,
    },
    el("span", { class: "mday-num" }, String(parse(day).getDate())),
    list.length ? el("span", { class: "mday-dots", "aria-hidden": "true" },
      ...list.slice(0, 3).map((e) => el("span", { class: `dot src-${e.source}` })),
      list.length > 3 ? el("span", { class: "more" }, "+") : null) : null);
  });
  return el("div", { class: "cal-month" },
    el("div", { class: "cal-mnames", "aria-hidden": "true" }, ...names),
    el("div", { class: "cal-mgrid" }, ...cells));
}

// ---- Adding and editing -------------------------------------------------------------------

// A new event starts at the tapped hour, or at the next full hour today, or at 9:00.
function newDefaults(date, startMin) {
  let start = startMin;
  if (start === null) start = date === todayISO() ? Math.min(23, Math.floor(nowMinutes() / 60) + 1) * 60 : 9 * 60;
  return { date, allDay: false, start: clock(start), end: clock(Math.min(start + 60, 23 * 60 + 59)) };
}

function eventSheet(root, event, defaults, afterSave) {
  const v = event || defaults;
  openSheet(root, {
    title: event ? "Edit event" : "New event",
    fields: [
      { name: "title", label: "Title", value: v.title || "", placeholder: "What is it?", hideLabel: true },
      { name: "date", label: "Date", type: "date", value: v.date },
      { name: "allDay", label: "All day", type: "checkbox", value: v.allDay },
      { name: "start", label: "Starts", type: "time", value: v.start || "09:00", pair: "time" },
      { name: "end", label: "Ends", type: "time", value: v.end || "10:00", pair: "time" },
      { name: "location", label: "Place (optional)", value: v.location || "" },
    ],
    submitLabel: event ? "Save" : "Add",
    validate: store.problem,
    setup: ({ inputs, nodes }) => {
      const times = nodes.start.parentElement; // the Starts / Ends pair
      const sync = () => { times.hidden = inputs.allDay.checked; };
      inputs.allDay.addEventListener("change", sync);
      sync();
      // Moving the start moves the end too, keeping the event's length.
      let length = minutesOf(inputs.end.value || "10:00") - minutesOf(inputs.start.value || "09:00");
      inputs.start.addEventListener("change", () => {
        if (!inputs.start.value) return;
        inputs.end.value = clock(Math.min(minutesOf(inputs.start.value) + Math.max(length, 15), 23 * 60 + 59));
      });
      inputs.end.addEventListener("change", () => {
        if (inputs.start.value && inputs.end.value) length = minutesOf(inputs.end.value) - minutesOf(inputs.start.value);
      });
    },
    onSubmit: (values) => {
      if (event) store.editEvent(event.id, values); else store.addEvent(values);
      afterSave(values.date);
    },
    onDelete: event ? () => { store.deleteEvent(event.id); afterSave(event.date); } : null,
    deleteLabel: "Delete event",
  });
}

// ---- Pieces -------------------------------------------------------------------------------

function arrow(href, label, d) {
  return el("a", { class: "cal-arrow", href, "aria-label": label },
    svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d })));
}

function todayHref(mode, today) {
  return mode === "month" ? `#/calendar/month/${today.slice(0, 7)}` : `#/calendar/${mode}/${today}`;
}

// "4 – 10 January", or "28 Dec – 3 Jan" when the week spans two months.
function weekTitle(first, last) {
  const a = parse(first);
  const b = parse(last);
  if (a.getMonth() === b.getMonth()) return `${a.getDate()} – ${b.getDate()} ${monthName(last)}`;
  return `${a.getDate()} ${monthName(first, "short")} – ${b.getDate()} ${monthName(last, "short")}`;
}

const yearIfOther = (day, today) => (day.slice(0, 4) === today.slice(0, 4) ? "" : ` ${day.slice(0, 4)}`);

// A sideways swipe moves to the previous or next day, week or month.
function onSwipe(node, prev, next) {
  let x0 = null;
  let y0 = 0;
  node.addEventListener("touchstart", (event) => {
    x0 = event.touches[0].clientX;
    y0 = event.touches[0].clientY;
  }, { passive: true });
  node.addEventListener("touchend", (event) => {
    if (x0 === null) return;
    const dx = event.changedTouches[0].clientX - x0;
    const dy = event.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) location.hash = dx < 0 ? next : prev;
  }, { passive: true });
}
