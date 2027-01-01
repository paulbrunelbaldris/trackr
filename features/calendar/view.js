// Calendar, laid out like a phone calendar app: the month and a view menu (Agenda, Day,
// 3 days, Month) at the top; under them the week (M T W T F S S) with the chosen day, which
// pulls down into a month picker that scrolls on through the months.
// Routes: #/calendar (the last view used, on today) and #/calendar/<view>/<date>,
// view = agenda | day | 3day | month.
// The events are the ones added in the app (store.js, saved on this phone). Outlook events
// will join them in allEvents() once the Outlook calendar is connected.
// To-dos and goals with a day (from Tasks) appear only in the Agenda, never in the hour grid.
import { el, formatDay, svg, todayISO } from "../../js/ui.js";
import { openSheet } from "../../js/sheet.js";
import * as tasks from "../tasks/store.js";
import * as store from "./store.js";

const VIEWS = ["agenda", "day", "3day", "month"];
const VIEW_KEY = "trackr.calendar.view";
const HOUR_PX = { day: 56, "3day": 48 }; // height of one hour in the grid
const MIN_BLOCK = 22;                     // minutes: shortest block drawn, so short events stay readable
const FIRST_HOUR = 7;                     // days other than today open at 7:00

export const lastView = () => {
  const v = localStorage.getItem(VIEW_KEY);
  return VIEWS.includes(v) ? v : "day";
};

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
const dateLabel = (s, options) => parse(s).toLocaleDateString("en-GB", options);
const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

export const isValidDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parse(s)) === s;

// "January", or "January 2028" outside the current year.
function monthTitle(day, today) {
  const month = dateLabel(day, { month: "long" });
  return day.slice(0, 4) === today.slice(0, 4) ? month : `${month} ${day.slice(0, 4)}`;
}

// "1 h 30", "45 min"
function duration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m}` : `${h} h`;
}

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
    })).sort((a, b) => a.from - b.from || b.to - a.to),
  };
}

// The days that have at least one event, for the dots in the month picker.
function busyDays(events) {
  const days = new Set();
  for (const e of events) {
    let d = iso(e.start);
    const last = iso(new Date(e.end.getTime() - 1));
    for (let i = 0; d <= last && i < 62; i++, d = addDays(d, 1)) days.add(d);
  }
  return days;
}

// Events that overlap sit side by side: each gets a column (col) out of the columns its group
// of overlapping events needs (cols).
function layout(items) {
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

export function renderCalendar(root, view, date, { keepScroll = false } = {}) {
  localStorage.setItem(VIEW_KEY, view); // the tab reopens this view
  const today = todayISO();
  const events = allEvents();
  const href = (v, d) => `#/calendar/${v}/${d}`;
  let current = date; // the day in view (moves while the agenda scrolls)

  const redraw = () => renderCalendar(root, view, date, { keepScroll: true });
  const openEvent = (e) => {
    if (e.source !== "mine") return;
    eventSheet(root, store.findEvent(e.id), null, afterSave);
  };
  const addAt = (day, startMin) => eventSheet(root, null, newDefaults(day, startMin), afterSave);

  const title = el("h1", { class: "page-title cal-title" }, monthTitle(date, today));
  const head = el("header", { class: "cal-head" },
    el("div", { class: "cal-top" }, title, viewMenuButton(root, view, () => current)));

  let picker = null;
  if (view !== "month") {
    picker = weekPicker({ date, view, today, events, href, title });
    head.append(picker.node);
  }

  let content;
  let shown; // the days on screen, to decide whether a saved event stays in view
  let prev; let next;
  if (view === "day" || view === "3day") {
    const n = view === "day" ? 1 : 3;
    shown = Array.from({ length: n }, (_, i) => addDays(date, i));
    head.append(columnHeads(shown, today));
    const allDayRow = allDayStrip(shown, events, openEvent);
    if (allDayRow) head.append(allDayRow);
    content = timeGrid(shown, view, today, events, openEvent, addAt);
    prev = href(view, addDays(date, -n));
    next = href(view, addDays(date, n));
  } else if (view === "month") {
    const key = date.slice(0, 7);
    head.append(letterRow("cal-letters month"));
    content = monthGrid(key, date, today, events, href);
    shown = (day) => day.slice(0, 7) === key;
    const monthStart = (k) => (k === today.slice(0, 7) ? today : `${k}-01`);
    prev = href(view, monthStart(addMonths(key, -1)));
    next = href(view, monthStart(addMonths(key, 1)));
  } else {
    const agenda = agendaList({
      start: date, today, events, openEvent,
      onDay: (day) => {
        current = day;
        picker.setDate(day);
        history.replaceState(null, "", href("agenda", day));
      },
      headHeight: () => head.offsetHeight,
    });
    content = agenda.node;
    shown = agenda.covers;
  }
  if (prev) onSwipe(content, prev, next);

  // After adding or editing: stay if the event is in view, else go to its day.
  function afterSave(day) {
    const inView = typeof shown === "function" ? shown(day) : shown.includes(day);
    if (inView) redraw(); else location.hash = href(view, day);
  }

  // No + button: an event is added by tapping an empty hour in Day or 3 days.
  const scrollY = window.scrollY;
  root.replaceChildren(head, content);

  // After the app shell's own scroll to the top: open the hours at now (today) or 7:00,
  // or the agenda at the chosen day.
  requestAnimationFrame(() => {
    if (keepScroll) { window.scrollTo(0, scrollY); return; }
    const top = (node) => node.getBoundingClientRect().top + window.scrollY - head.offsetHeight;
    if (view === "day" || view === "3day") {
      const minutes = shown.includes(today) ? Math.max(0, nowMinutes() - 60) : FIRST_HOUR * 60;
      window.scrollTo(0, Math.max(0, top(content) + (minutes * HOUR_PX[view]) / 60 - 8));
    } else if (view === "agenda") {
      const section = content.querySelector(`[data-date="${date}"]`);
      if (section) window.scrollTo(0, Math.max(0, top(section)));
    }
  });
}

// ---- The view menu ------------------------------------------------------------------------

const VIEW_LABEL = { agenda: "Agenda", day: "Day", "3day": "3 days", month: "Month" };

function viewIcon(view) {
  const frame = svg("rect", { x: "4", y: "4", width: "16", height: "16", rx: "3.5" });
  const inner = {
    agenda: [svg("path", { d: "M8 9h8M8 12h8M8 15h8" })],
    day: [svg("path", { d: "M8 8h8" }), svg("rect", { x: "8", y: "11", width: "8", height: "5", rx: "1" })],
    "3day": [svg("path", { d: "M9 8v8M12 8v8M15 8v8" })],
    month: [9, 12, 15].flatMap((x) => [10, 14].map((y) => svg("circle", { cx: String(x), cy: String(y), r: "0.9", class: "fill" }))),
  }[view];
  return svg("svg", { class: "view-icon", viewBox: "0 0 24 24", "aria-hidden": "true" }, frame, ...inner);
}

function viewMenuButton(root, view, currentDay) {
  const button = el("button", {
    class: "cal-viewbtn", type: "button", "aria-haspopup": "menu", "aria-expanded": "false",
    "aria-label": `View: ${VIEW_LABEL[view]}. Change view`,
  }, viewIcon(view));
  button.addEventListener("click", () => {
    const backdrop = el("div", { class: "cal-menu-backdrop" });
    const menu = el("div", { class: "cal-menu", role: "menu", "aria-label": "Calendar view" },
      ...VIEWS.map((v) => el("a", {
        class: "cal-menu-item", role: "menuitemradio", "aria-checked": v === view ? "true" : "false",
        href: `#/calendar/${v}/${currentDay()}`,
      },
      svg("svg", { class: "menu-check", viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d: "M6 12.5l4 4 8-9" })),
      viewIcon(v),
      el("span", {}, VIEW_LABEL[v]))));
    const close = () => { menu.remove(); backdrop.remove(); button.setAttribute("aria-expanded", "false"); };
    backdrop.addEventListener("click", close);
    menu.addEventListener("click", close);
    button.setAttribute("aria-expanded", "true");
    root.append(backdrop, menu);
  });
  return button;
}

// ---- The week, and the month picker it pulls down into ------------------------------------

function letterRow(className) {
  return el("div", { class: className, "aria-hidden": "true" }, ...LETTERS.map((l) => el("span", {}, l)));
}

function weekPicker({ date, view, today, events, href, title }) {
  let selected = date;
  const span = view === "3day" ? 3 : 1;
  const strip = el("div", { class: "cal-strip" });
  const panel = el("div", { class: "cal-panel", hidden: "" });
  const handle = el("button", {
    class: "cal-handle", type: "button", "aria-label": "Show the whole month", "aria-expanded": "false",
  }, el("span"));
  const node = el("div", { class: "cal-picker" }, letterRow("cal-letters"), strip, panel, handle);

  const dayLink = (day, extra = "") => {
    const classes = [extra,
      day === selected && "is-selected",
      day === today && "is-today",
      span > 1 && day > selected && day < addDays(selected, span) && "in-range"].filter(Boolean);
    return el("a", {
      class: classes.join(" "), href: href(view, day), "aria-label": formatDay(day, { weekday: true }),
      "aria-current": day === selected ? "date" : null,
    }, el("span", { class: "num" }, String(parse(day).getDate())));
  };

  function drawStrip() {
    const monday = mondayOf(selected);
    strip.replaceChildren(...Array.from({ length: 7 }, (_, i) => dayLink(addDays(monday, i), "cal-sday")));
  }
  drawStrip();

  // The month picker: weeks one after another from a year back to two years ahead. The title
  // follows the month in view, and the other months' days are dimmed.
  let built = false;
  let shownMonth = null;
  let ticking = false;
  function buildPanel() {
    const busy = busyDays(events);
    const key = selected.slice(0, 7);
    const first = mondayOf(`${addMonths(key, -12)}-01`);
    const end = `${addMonths(key, 25)}-01`;
    const weeks = [];
    for (let monday = first; monday < end; monday = addDays(monday, 7)) {
      weeks.push(el("div", { class: "cal-pweek" }, ...Array.from({ length: 7 }, (_, i) => {
        const day = addDays(monday, i);
        const link = dayLink(day, "cal-pday");
        link.dataset.month = day.slice(0, 7);
        link.dataset.date = day;
        if (busy.has(day)) link.append(el("span", { class: "dot", "aria-hidden": "true" }));
        return link;
      })));
    }
    panel.replaceChildren(...weeks);
    panel.addEventListener("scroll", () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => { ticking = false; followMonth(); });
    }, { passive: true });
    built = true;
  }
  // The month of the week a third of the way down the picker.
  function followMonth() {
    const row = panel.querySelector(".cal-pweek");
    if (!row) return;
    const index = Math.floor((panel.scrollTop + panel.clientHeight / 3) / row.offsetHeight);
    const week = panel.children[Math.min(index, panel.children.length - 1)];
    setMonth(week.children[3].dataset.month); // its Thursday
  }
  function setMonth(key) {
    if (key === shownMonth) return;
    shownMonth = key;
    title.textContent = monthTitle(`${key}-01`, today);
    for (const link of panel.querySelectorAll(".cal-pday")) link.classList.toggle("is-other", link.dataset.month !== key);
  }

  function open() {
    if (!built) buildPanel();
    strip.hidden = true;
    panel.hidden = false;
    handle.setAttribute("aria-expanded", "true");
    handle.setAttribute("aria-label", "Hide the month");
    const key = selected.slice(0, 7);
    const firstOfMonth = panel.querySelector(`[data-date="${key}-01"]`);
    panel.scrollTop = firstOfMonth ? firstOfMonth.parentElement.offsetTop - panel.offsetTop : 0;
    shownMonth = null;
    setMonth(key);
  }
  function close() {
    panel.hidden = true;
    strip.hidden = false;
    handle.setAttribute("aria-expanded", "false");
    handle.setAttribute("aria-label", "Show the whole month");
    title.textContent = monthTitle(selected, today);
  }
  const isOpen = () => !panel.hidden;
  handle.addEventListener("click", () => (isOpen() ? close() : open()));

  // On the week: swipe sideways for the previous / next week, pull down for the month.
  // On the open picker's handle: push up to close it.
  let x0 = null;
  let y0 = 0;
  node.addEventListener("touchstart", (event) => {
    if (panel.contains(event.target)) { x0 = null; return; }
    x0 = event.touches[0].clientX;
    y0 = event.touches[0].clientY;
  }, { passive: true });
  node.addEventListener("touchend", (event) => {
    if (x0 === null) return;
    const dx = event.changedTouches[0].clientX - x0;
    const dy = event.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx)) {
      if (dy > 0 && !isOpen()) open();
      else if (dy < 0 && isOpen()) close();
    } else if (!isOpen() && Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) {
      location.hash = href(view, addDays(selected, dx < 0 ? 7 : -7));
    }
  }, { passive: true });

  return {
    node,
    // The agenda moves the chosen day as it scrolls.
    setDate(day) {
      if (day === selected) return;
      selected = day;
      drawStrip();
      if (!isOpen()) title.textContent = monthTitle(day, today);
    },
  };
}

// ---- Day and 3 days: the hour grid --------------------------------------------------------

function columnHeads(days, today) {
  return el("div", { class: "cal-colheads", style: `--days:${days.length}` },
    el("span"),
    ...days.map((day) => el("span", { class: `cal-colhead${day === today ? " is-today" : ""}` },
      el("b", {}, String(parse(day).getDate())), " ", dateLabel(day, { weekday: "short" }))));
}

function timeGrid(days, view, today, events, openEvent, addAt) {
  const hourPx = HOUR_PX[view];
  const hours = el("div", { class: "cal-hours", "aria-hidden": "true" },
    ...Array.from({ length: 23 }, (_, i) =>
      el("span", { class: "cal-hour", style: `top:${(i + 1) * hourPx}px` }, clock((i + 1) * 60))));

  const columns = days.map((day) => {
    const col = el("div", { class: `cal-col${day === today ? " is-today" : ""}`, "data-date": day });
    for (const it of layout(eventsOn(events, day).timed)) col.append(eventBlock(it, view, hourPx, openEvent));
    if (day === today) col.append(nowLine(hourPx));
    // Tapping an empty hour adds an event at that hour.
    col.addEventListener("click", (event) => {
      if (event.target !== col) return;
      addAt(day, Math.min(23, Math.floor(event.offsetY / hourPx)) * 60);
    });
    return col;
  });

  return el("div", {
    class: `cal-grid cal-${view}`, style: `--hour:${hourPx}px;--days:${days.length}`,
  }, hours, el("div", { class: "cal-cols" }, ...columns));
}

function eventBlock(it, view, hourPx, openEvent) {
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
  view === "day" || !short ? el("span", { class: "ev-meta" }, [time, view === "day" ? e.location : null].filter(Boolean).join(" · ")) : null);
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

function allDayStrip(days, events, openEvent) {
  const perDay = days.map((day) => eventsOn(events, day).allDay);
  if (!perDay.some((list) => list.length)) return null;
  return el("div", { class: "cal-allday", style: `--days:${days.length}` },
    el("span", { class: "cal-allday-label" }, "all day"),
    ...perDay.map((list) => el("div", { class: "cal-allday-cell" }, ...list.map((e) => {
      const chip = el("button", { class: `cal-chip src-${e.source}`, type: "button", "aria-label": `${e.title}, all day` }, e.title);
      chip.addEventListener("click", () => openEvent(e));
      return chip;
    }))));
}

// ---- Month --------------------------------------------------------------------------------

function monthGrid(key, selected, today, events, href) {
  const first = `${key}-01`;
  const last = addDays(`${addMonths(key, 1)}-01`, -1);
  const days = [];
  for (let d = mondayOf(first); d <= last || days.length % 7; d = addDays(d, 1)) days.push(d);

  const cells = days.map((day) => {
    const { allDay, timed } = eventsOn(events, day);
    const list = [...allDay, ...timed.map((t) => t.e)];
    const classes = ["cal-mcell",
      day.slice(0, 7) !== key && "is-other", day === today && "is-today", day === selected && "is-selected"].filter(Boolean);
    return el("a", {
      class: classes.join(" "), href: href("day", day),
      "aria-label": `${formatDay(day, { weekday: true })}${list.length ? `, ${list.length} event${list.length > 1 ? "s" : ""}` : ""}`,
    },
    el("span", { class: "num" }, String(parse(day).getDate())),
    ...list.slice(0, 3).map((e) => el("span", { class: `mc-event src-${e.source}`, "aria-hidden": "true" }, e.title)),
    list.length > 3 ? el("span", { class: "mc-more", "aria-hidden": "true" }, `+${list.length - 3}`) : null);
  });
  return el("div", { class: "cal-month", style: `--weeks:${days.length / 7}` }, ...cells);
}

// ---- Agenda: day after day, only what is planned ------------------------------------------

// To-dos and goals from Tasks, by the day they are for (done ones too, struck through).
function tasksByDay() {
  const byDay = new Map();
  const put = (item, kind) => {
    if (!item.due) return;
    if (!byDay.has(item.due)) byDay.set(item.due, []);
    byDay.get(item.due).push({ item, kind });
  };
  tasks.getTodos().forEach((t) => put(t, "todo"));
  tasks.getGoals().forEach((g) => put(g, "goal"));
  return byDay;
}

// A to-do or goal in the agenda: the circle ticks it (and strikes it through) as in Tasks,
// the text opens it in Tasks.
function taskRow({ item, kind }) {
  const row = el("div", { class: `task ag-task${item.done ? " is-done" : ""}` });
  const check = el("button", {
    class: "check", type: "button", "aria-pressed": item.done ? "true" : "false",
    "aria-label": item.done ? `Mark “${item.text}” as not done` : `Mark “${item.text}” as done`,
  }, svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d: "M6.5 12.5l3.6 3.6 7.4-8" })));
  check.addEventListener("click", () => {
    if (kind === "goal") tasks.toggleGoal(item.id); else tasks.toggleTodo(item.id);
    row.classList.toggle("is-done", item.done);
    row.classList.toggle("is-ticking", item.done);
    check.setAttribute("aria-pressed", item.done ? "true" : "false");
    check.setAttribute("aria-label", item.done ? `Mark “${item.text}” as not done` : `Mark “${item.text}” as done`);
  });
  row.append(check, el("span", { "aria-hidden": "true" }),
    el("a", { class: "ag-main", href: kind === "goal" ? `#/tasks/goals/${item.id}` : "#/tasks" },
      el("span", { class: "ag-title" }, el("span", { class: "strike" }, item.text)),
      el("span", { class: "ag-place" }, kind === "goal" ? "Goal" : "To-do")));
  return row;
}

function agendaList({ start, today, events, openEvent, onDay, headHeight }) {
  const tomorrow = addDays(today, 1);
  const dayTasks = tasksByDay();
  const list = el("div", { class: "agenda" });
  const sentinel = el("div", { class: "agenda-more", "aria-hidden": "true" });
  let first = addDays(start, -30);
  let last = addDays(first, -1);

  const dayHeading = (day) => {
    const name = dateLabel(day, { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
    const year = day.slice(0, 4) === today.slice(0, 4) ? "" : ` ${day.slice(0, 4)}`;
    const prefix = day === today ? "Today · " : day === tomorrow ? "Tomorrow · " : "";
    return `${prefix}${name}${year}`;
  };

  const eventRow = (e, from, to) => {
    const row = el("button", { class: `ag-event src-${e.source}`, type: "button" },
      el("span", { class: "ag-time" },
        e.allDay ? el("b", {}, "All day") : el("b", {}, timeOf(e.start)),
        e.allDay ? null : el("span", {}, duration(to - from))),
      el("span", { class: "ag-bar", "aria-hidden": "true" }),
      el("span", { class: "ag-main" },
        el("span", { class: "ag-title" }, e.title),
        e.location ? el("span", { class: "ag-place" }, e.location) : null));
    row.addEventListener("click", () => openEvent(e));
    return row;
  };

  const addRange = (n) => {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < n; i++) {
      last = addDays(last, 1);
      const { allDay, timed } = eventsOn(events, last);
      frag.append(el("section", { class: `ag-day${last === today ? " is-today" : ""}`, "data-date": last },
        el("h2", { class: "ag-heading" }, dayHeading(last)),
        ...allDay.map((e) => eventRow(e)),
        ...timed.map((t) => eventRow(t.e, t.from, t.to)),
        ...(dayTasks.get(last) || []).map(taskRow)));
    }
    list.insertBefore(frag, sentinel);
  };
  list.append(sentinel);
  addRange(30 + 120);

  // More days as the end comes near.
  const more = new IntersectionObserver((entries) => {
    if (entries.some((x) => x.isIntersecting)) addRange(60);
  }, { rootMargin: "600px" });
  more.observe(sentinel);

  // The week at the top follows the first day under the header.
  let ticking = false;
  let shownDay = start;
  const follow = () => {
    ticking = false;
    if (!list.isConnected) { window.removeEventListener("scroll", onScroll); more.disconnect(); return; }
    const line = headHeight() + 4;
    for (const section of list.children) {
      if (section.getBoundingClientRect().bottom > line) {
        const day = section.dataset.date;
        if (day && day !== shownDay) { shownDay = day; onDay(day); }
        return;
      }
    }
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(follow); } };
  // Start following once the agenda has been scrolled to the chosen day.
  setTimeout(() => window.addEventListener("scroll", onScroll, { passive: true }), 300);

  return { node: list, covers: (day) => day >= first && day <= last };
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

// A sideways swipe moves to the previous or next days or month.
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
