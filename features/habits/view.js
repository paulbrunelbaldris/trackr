// Habits: a skill tree. Each area (Sport, Wellbeing, …) is a crystal linked to the core in the
// centre; tapping one throws the camera at it and its habits shoot out as diamonds; tapping a
// habit dives through it into its own window.
// Routes: #/habits (whole tree), #/habits/<area> (zoomed in), #/habits/<area>/<habit>.
// The three are one scene that stays on screen: changing route only moves the camera.
// The tree is painted on a canvas; invisible buttons on top take the taps (and VoiceOver).
import { el, formatDay, svg, todayISO } from "../../js/ui.js";
import { COLORS, Scene, clamp01, crystal, ease, glow, lerp, reduceMotion, seal, span, sparksAt } from "../../js/fx.js";
import { AREAS, findArea, findHabit } from "./structure.js";
import * as store from "./store.js";

// The tree has its own coordinates ("world units"), with the core at 0,0.
const CORE_R = 30;
const HUB_R = 46;
const SUB_R = 43;
const SUB_DIST = 168;               // from an area to its habits
const RING = { rx: 196, ry: 320 };  // where the areas sit around the core (portrait phone)
const DIVE_ZOOM = 9;                // how far the camera goes through a habit

// Timings in ms
const WAKE = 900;    // the first time the tree appears
const RETURN = 320;  // the next times
const ZOOM = 650;
const ZOOM_OUT = 420;
const CHARGE = 270;  // a habit gathers energy…
const IMPACT = 60;   // …everything stops for an instant…
const DIVE = 560;    // …and the camera goes through it
const RISE = 350;    // back out of a habit
const GILD = 620;    // a habit done today turns to gold, and its line to the area with it…
const GILD_AREA = 1200; // …then the area, once all its habits are, and its line to the core

let current = null;    // the scene on screen
let wokenUp = false;   // the full wake-up plays once per launch of the app

// Back in the app, perhaps on another day than when it was left.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && current?.node.isConnected) current.newDay();
});

export function renderHabits(root, areaId = null) {
  if (areaId && !findArea(areaId)) { location.replace("#/habits"); return; }
  show(root, areaId, null);
}

export function renderHabit(root, areaId, habitId) {
  const area = findArea(areaId);
  const habit = findHabit(area, habitId);
  if (!habit) { location.replace(area ? `#/habits/${area.id}` : "#/habits"); return; }
  show(root, areaId, habitId);
}

function show(root, areaId, habitId) {
  if (current && root.contains(current.node)) current.go(areaId, habitId);
  else current = buildTree(root, areaId, habitId);
}

const weekdayName = (iso) => formatDay(iso, { weekday: true }).split(" ")[0];

// ---- Layout -------------------------------------------------------------------------------

function layout() {
  return AREAS.map((area, i) => {
    const angle = -Math.PI / 2 + (i * Math.PI * 2) / AREAS.length;
    const x = Math.cos(angle) * RING.rx;
    const y = Math.sin(angle) * RING.ry;
    // Habits always fan out above their area (its name is below), so every area looks the
    // same once opened.
    const up = -Math.PI / 2;
    const n = area.habits.length;
    const spread = n > 1 ? (Math.min(200, 56 + 32 * (n - 1)) * Math.PI) / 180 : 0;
    const subs = area.habits.map((habit, j) => {
      const a = up - spread / 2 + (n > 1 ? (spread * j) / (n - 1) : 0);
      return { habit, x: x + Math.cos(a) * SUB_DIST, y: y + Math.sin(a) * SUB_DIST };
    });
    return { area, x, y, subs, open: 0, done: false, gold: 0 }; // gold: 0 blue, 1 all gold
  });
}

function boxAround(points, padX, padTop, padBottom) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs) - padX;
  const y = Math.min(...ys) - padTop;
  return { x, y, w: Math.max(...xs) + padX - x, h: Math.max(...ys) + padBottom - y };
}

// ---- The scene ----------------------------------------------------------------------------

function buildTree(root, firstArea, firstHabit) {
  const nodes = layout();
  const still = reduceMotion();

  const back = el("button", { class: "tree-back", type: "button" },
    svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d: "M15 5l-7 7 7 7" })));
  const title = el("h1", { class: "page-title" });
  const header = el("header", { class: "tree-header" }, back, title);
  const canvas = el("canvas", { class: "tree-canvas", "aria-hidden": "true" });
  const taps = el("div", { class: "tree-taps" });
  const stage = el("div", { class: "tree" }, canvas, taps, header);
  root.replaceChildren(stage);

  let focusId = null;  // area on screen
  let inside = null;   // habit whose window is open
  let panel = null;    // that window
  const cam = { x: 0, y: 0, s: 1 };
  const view = { cx: 0, cy: 0, w: 0, h: 0 }; // the free space between the title and the tab bar
  let wake = 1;        // 0: dark, 1: the whole tree is lit
  let dim = 0;         // how much the other areas have stepped back
  let dive = 0;        // 0: looking at the tree, 1: inside a habit
  let diveAt = { x: 0, y: 0 };
  let aura = COLORS.system;
  let charge = 0;      // glow of the habit gathering energy
  let squash = 1;      // the tapped area gives way for an instant
  let flash = 0;
  let today = todayISO();

  const byId = (id) => nodes.find((n) => n.area.id === id);

  // ---- Invisible buttons over the crystals ----
  nodes.forEach((node) => {
    node.button = el("button", {
      class: "tree-tap", type: "button",
    });
    node.button.addEventListener("click", () => {
      location.hash = focusId === node.area.id ? "#/habits" : `#/habits/${node.area.id}`;
    });
    taps.append(node.button);
    node.subs.forEach((sub) => {
      sub.button = el("button", { class: "tree-tap", type: "button" });
      sub.button.addEventListener("click", () => { location.hash = `#/habits/${node.area.id}/${sub.habit.id}`; });
      taps.append(sub.button);
    });
  });

  // What the tree says about today: habits done, habits not for today, areas with all done.
  // Read from the store only here, not on every frame.
  function readToday() {
    today = todayISO();
    nodes.forEach((node) => {
      node.subs.forEach((sub) => {
        const { habit } = sub;
        sub.off = Boolean(habit.days) && !store.isDue(habit, today);
        sub.done = !sub.off && Boolean(habit.days) && store.isDone(habit.id, today);
        const state = sub.done ? ", done today" : sub.off ? ", not today" : "";
        sub.button.setAttribute("aria-label", (habit.label || habit.name) + state);
      });
      const due = node.subs.filter((sub) => sub.habit.days && !sub.off);
      node.done = due.length > 0 && due.every((sub) => sub.done);
      // Turning to gold waits until the tree is on screen (gild); going back to blue doesn't.
      for (const item of [node, ...node.subs]) {
        if (!item.done) item.gold = 0;
        else if (still) item.gold = 1;
      }
      node.button.setAttribute("aria-label",
        `${node.area.name}: ${node.area.habits.map((h) => h.name).join(", ")}${node.done ? ". All done today" : ""}`);
    });
  }

  // Habits just done turn to gold, one movement after another: the habit, its line to the area,
  // the area once all of today's are done, and its line to the core. It never blocks a tap.
  function gild(dt) {
    if (!dt || action || dive > 0) return;
    for (const node of nodes) {
      const mine = node.area.id === focusId;
      for (const sub of node.subs) {
        if (!sub.done || sub.gold >= 1) continue;
        if (sub.gold === 0 && mine) {
          const [x, y] = onScreen(sub.x, sub.y);
          scene.wave(x, y, { from: 20, to: 150, time: 620, color: COLORS.gold, width: 4, sides: 4 });
          scene.burst(x, y, { count: 30, speed: 0.5, color: COLORS.gold, life: 700 });
        }
        sub.gold = Math.min(1, sub.gold + dt / GILD);
      }
      if (!node.done || node.gold >= 1 || node.subs.some((sub) => sub.done && sub.gold < 1)) continue;
      if (node.gold === 0) {
        const [x, y] = onScreen(node.x, node.y);
        scene.wave(x, y, { from: HUB_R * cam.s, to: 340, time: 800, color: COLORS.gold, width: 6 });
        scene.wave(x, y, { from: 10, to: 200, time: 950, color: COLORS.ice, width: 3 });
        scene.burst(x, y, { count: 56, speed: 0.75, size: 2.5, color: COLORS.gold, life: 900 });
        scene.shake(0.45);
      }
      node.gold = Math.min(1, node.gold + dt / GILD_AREA);
      if (node.gold === 1) scene.wave(...onScreen(0, 0), { from: 10, to: 130, time: 700, color: COLORS.gold, sides: 4 });
    }
  }

  // A crystal that is turning, or has turned, to gold (t: 0 to 1).
  function drawCrystal(ctx, x, y, r, t, look) {
    const size = r * (1 + 0.2 * Math.sin(t * Math.PI));
    if (t < 1) crystal(ctx, x, y, size, look);
    if (t <= 0) return;
    crystal(ctx, x, y, size, { ...look, gold: true, opacity: look.opacity * t });
    if (t < 1) glow(ctx, x, y, size * 2, COLORS.ice, Math.sin(t * Math.PI) * look.opacity);
  }

  function placeButtons() {
    const put = (button, on, x, y, r) => {
      button.hidden = !on;
      if (!on) return;
      const target = focusId ? cameraFor(focusId) : cameraFor(null);
      const half = Math.max(30, r * target.s + 8);
      button.style.cssText = `left:${(view.cx + (x - target.x) * target.s - half).toFixed(1)}px;`
        + `top:${(view.cy + (y - target.y) * target.s - half).toFixed(1)}px;`
        + `width:${(half * 2).toFixed(1)}px;height:${(half * 2 + 24).toFixed(1)}px`; // + its name
    };
    nodes.forEach((node) => {
      const mine = node.area.id === focusId;
      put(node.button, !inside && (!focusId || mine), node.x, node.y, HUB_R);
      node.subs.forEach((sub) => put(sub.button, !inside && mine, sub.x, sub.y, SUB_R));
    });
  }

  // ---- Camera ----
  function cameraFor(areaId) {
    const node = areaId && byId(areaId);
    const box = node
      ? boxAround([node, ...node.subs], 72, 66, 84)
      : boxAround(nodes, 72, 60, 76);
    const s = Math.min(view.w / box.w, view.h / box.h, 1.35);
    return { x: box.x + box.w / 2, y: box.y + box.h / 2, s };
  }

  function resized(scene) {
    const top = header.getBoundingClientRect().bottom + 4;
    const bottom = (document.querySelector(".tabbar")?.getBoundingClientRect().top ?? scene.height) - 4;
    view.w = scene.width;
    view.h = Math.max(120, bottom - top);
    view.cx = scene.width / 2;
    view.cy = top + view.h / 2;
    stage.style.setProperty("--tree-top", `${top}px`);
    stage.style.setProperty("--tree-bottom", `${Math.max(0, scene.height - bottom)}px`);
    if (!action) Object.assign(cam, cameraFor(focusId));
    placeButtons();
  }

  // ---- Timeline: one movement at a time ----
  // step(ms) paints the movement at that moment; its last moment is where everything rests.
  // passThrough: a tap ends it and still counts (otherwise it only ends it).
  // marks: [[ms, fn]] things that happen on the way. done runs at the end, also when skipped.
  let action = null;
  function play(length, step, { marks = [], done = null, passThrough = false } = {}) {
    settle();
    if (still) { step(length); done?.(); redraw(); return; }
    action = { t: 0, length, step, marks: [...marks], done, passThrough };
    step(0);
  }
  function settle() { // leave the movement under way at its end, without what came after it
    if (!action) return;
    const { step, length } = action;
    action = null;
    step(length);
    charge = 0; flash = 0; squash = 1;
  }
  function skip() {
    const { done } = action;
    settle();
    scene.clear();
    scene.frozen = 0;
    done?.();
  }
  function advance(dt) {
    if (!action) return;
    const a = action;
    a.t = Math.min(a.length, a.t + dt);
    a.step(a.t);
    while (a.marks.length && a.marks[0][0] <= a.t) a.marks.shift()[1]();
    if (a.t >= a.length && action === a) { action = null; a.done?.(); }
  }
  const redraw = () => scene.render(0);

  // ---- Movements ----
  function wakeUp() {
    const first = !wokenUp && !focusId; // entering straight into an area is always quick
    const length = first ? WAKE : RETURN;
    wokenUp ||= first;
    play(length, (t) => { wake = t / length; }, {
      passThrough: true,
      marks: first ? [[120, () => scene.wave(...onScreen(0, 0), { from: 8, to: 260, time: 900, width: 2 })]] : [],
    });
  }

  function zoom(areaId) {
    const from = { ...cam };
    const to = cameraFor(areaId);
    const opens = nodes.map((n) => n.open);
    const dimFrom = dim;
    const length = areaId ? ZOOM : ZOOM_OUT;
    const lead = areaId ? 80 : 0; // the crystal gives way before the camera leaves
    const node = areaId && byId(areaId);
    if (node) aura = node.area.color;
    play(length, (t) => {
      const move = span(t, lead, length);
      const e = areaId ? ease.launch(move) : ease.inOut(move);
      cam.x = lerp(from.x, to.x, e);
      cam.y = lerp(from.y, to.y, e);
      cam.s = from.s * (to.s / from.s) ** e; // geometric, so the zoom feels even
      dim = lerp(dimFrom, areaId ? 1 : 0, ease.out(move));
      nodes.forEach((n, i) => {
        n.open = lerp(opens[i], n === node ? 1 : 0, n === node ? span(t, lead + 40, length) : ease.out(move));
      });
      squash = areaId ? 1 - 0.16 * Math.sin(span(t, 0, 200) * Math.PI) : 1;
    }, {
      marks: node ? [[lead, () => {
        const [x, y] = onScreen(node.x, node.y);
        scene.wave(x, y, { from: HUB_R * cam.s, to: 300, color: node.area.color, width: 4 });
        scene.burst(x, y, { count: 22, color: node.area.color });
        scene.shake(0.4);
      }]] : [],
    });
  }

  // Through a habit, into its window.
  function plunge(node, sub) {
    diveAt = sub;
    aura = node.area.color;
    const at = () => onScreen(sub.x, sub.y);
    play(CHARGE + DIVE, (t) => {
      const go = span(t, CHARGE, CHARGE + DIVE);
      charge = t < CHARGE ? ease.in(t / CHARGE) : 1 - go;
      flash = t < CHARGE ? 0 : (1 - go) ** 2 * 0.32;
      dive = ease.inOut(go);
    }, {
      marks: [
        [0, () => scene.gather(...at(), { time: CHARGE, color: aura })],
        [CHARGE, () => {
          const [x, y] = at();
          scene.freeze(IMPACT);
          scene.shake(0.8);
          scene.wave(x, y, { from: 20, to: 620, time: 620, color: COLORS.ice, width: 7, sides: 4 });
          scene.wave(x, y, { from: 10, to: 380, time: 760, color: aura, width: 4, sides: 4 });
          scene.burst(x, y, { count: 54, speed: 1.1, size: 2.6, color: aura, life: 700 });
        }],
        // The window starts to open while the camera is still arriving.
        [CHARGE + 250, () => openPanel(node, sub, true)],
      ],
      done: () => { dive = 1; if (!panel) openPanel(node, sub, false); },
    });
  }

  function rise(then) {
    closePanel(true);
    const from = dive;
    play(RISE, (t) => { dive = from * (1 - ease.inOut(t / RISE)); }, { done: then });
  }

  // ---- A habit's own window ----
  function openPanel(node, sub, animated) {
    closePanel(false);
    const { habit } = sub;
    const log = habit.days ? dayLog(node, habit) : [];
    panel = el("section", { class: `habit-panel${animated ? " is-opening" : ""}`, style: `--area:${node.area.color}`, "aria-labelledby": "habit-name" },
      el("div", { class: "sys-window habit-window" },
        svg("svg", { class: "habit-emblem", viewBox: "0 0 100 100", "aria-hidden": "true" },
          svg("path", { class: "emblem-edge", d: "M50 3l47 47-47 47L3 50z" }),
          svg("path", { class: "emblem-face", d: "M50 14l36 36-36 36-36-36z" }),
          svg("path", { class: "emblem-icon", d: habit.icon, transform: "translate(29 29) scale(1.75)" })),
        el("h2", { class: "habit-name", id: "habit-name" }, habit.label || habit.name)));
    panel.querySelector(".habit-window").append(...log);
    panel.classList.toggle("is-done", sub.done);
    stage.append(panel);
  }

  // The week, Monday to Sunday (a tap corrects a past day), and the button for today.
  function dayLog(node, habit) {
    const mark = store.isDue(habit, today) ? el("button", { class: "button habit-mark", type: "button" }) : null;
    const days = store.weekOf(today).map((date) => {
      const letter = el("span", { class: "week-letter", "aria-hidden": "true" }, weekdayName(date)[0]);
      const attrs = { class: `week-day${date === today ? " is-today" : ""}` };
      if (!store.isDue(habit, date)) return { date, node: el("span", attrs, letter) };
      const button = el("button", {
        ...attrs, type: "button", disabled: date > today ? "" : null,
        "aria-label": date === today ? "Today" : formatDay(date, { weekday: true }),
      }, letter, el("span", { class: "week-gem", "aria-hidden": "true" }));
      button.addEventListener("click", () => change(date, button.querySelector(".week-gem")));
      return { date, node: button, button };
    });
    mark?.addEventListener("click", () => change(today, mark));

    function sync() {
      days.forEach(({ date, button }) => button?.setAttribute("aria-pressed", String(store.isDone(habit.id, date))));
      if (!mark) return;
      const done = store.isDone(habit.id, today);
      mark.textContent = done ? "Done" : "Mark as done";
      mark.classList.toggle("is-done", done);
    }
    function change(date, source) {
      store.toggle(habit.id, date);
      readToday();
      sync();
      const done = store.isDone(habit.id, date);
      if (date === today) {
        panel.classList.remove("is-opening"); // its animation would hide the emblem's
        panel.classList.toggle("is-done", done);
      }
      if (!done || still) return;
      const box = source.getBoundingClientRect();
      sparksAt(box.left + box.width / 2, box.top + box.height / 2, COLORS.gold);
      if (date !== today) return;
      const emblem = panel.querySelector(".habit-emblem").getBoundingClientRect();
      const [x, y] = [emblem.left + emblem.width / 2, emblem.top + emblem.height / 2];
      scene.wave(x, y, { from: 40, to: 460, time: 700, color: COLORS.gold, width: 5, sides: 4 });
      scene.burst(x, y, { count: 40, speed: 0.9, size: 2.4, color: COLORS.gold, life: 800 });
    }
    sync();

    return [
      el("div", { class: "habit-week", role: "group", "aria-label": "This week" }, ...days.map((d) => d.node)),
      el("div", { class: "habit-actions" },
        mark || el("p", { class: "habit-next" }, `Next: ${weekdayName(store.nextDue(habit, today))}`),
        habit.link ? el("a", { class: "button habit-link", href: habit.link.href }, habit.link.label) : null),
    ];
  }

  function newDay() {
    if (today === todayISO()) return;
    readToday();
    if (panel && inside) openPanel(byId(focusId), inside, false);
    if (still) redraw();
  }
  function closePanel(animated) {
    const old = panel;
    panel = null;
    if (!old) return;
    if (!animated || still) { old.remove(); return; }
    old.classList.remove("is-opening");
    old.classList.add("is-closing");
    setTimeout(() => old.remove(), 200);
  }

  // ---- Going from one place to another ----
  function go(areaId, habitId, animated = true) {
    const wasInside = inside;
    newDay();
    if (areaId === focusId && habitId === (wasInside?.habit.id ?? null)) { settle(); closeStray(); return; }
    settle();
    const node = areaId ? byId(areaId) : null;
    const sub = habitId ? node.subs.find((s) => s.habit.id === habitId) : null;
    const sameArea = areaId === focusId;
    focusId = areaId;
    inside = sub;
    title.textContent = node ? node.area.name : "Habits";
    back.hidden = !node;
    back.setAttribute("aria-label", sub ? `Back to ${node.area.name}` : "Back to all areas");
    placeButtons();

    if (sub && animated && sameArea && !wasInside) { plunge(node, sub); return; }
    if (!sub && animated && wasInside) {
      // Out of the habit; further out too if the whole tree was asked for.
      rise(sameArea ? null : () => zoom(areaId));
      return;
    }
    if (!sub && animated) { closeStray(); zoom(areaId); return; }
    // No movement: straight there.
    Object.assign(cam, cameraFor(areaId));
    nodes.forEach((n) => { n.open = n === node ? 1 : 0; });
    dim = node ? 1 : 0;
    if (node) aura = node.area.color;
    dive = sub ? 1 : 0;
    if (sub) { diveAt = sub; openPanel(node, sub, false); } else closePanel(false);
    redraw();
  }
  // A dive interrupted halfway (e.g. going back during it) must not leave us inside.
  function closeStray() {
    if (inside) return;
    closePanel(false);
    dive = 0;
  }

  back.addEventListener("click", () => {
    location.hash = inside ? `#/habits/${focusId}` : "#/habits";
  });
  // A tap during a movement jumps to its end, wherever it lands.
  stage.addEventListener("click", (event) => {
    if (!action) return;
    const { passThrough } = action;
    skip();
    if (passThrough) return;
    event.stopPropagation();
    event.preventDefault();
  }, true);
  // Tapping empty space goes back a step.
  taps.addEventListener("click", (event) => {
    if (event.target === taps && focusId && !inside) location.hash = "#/habits";
  });

  // ---- Painting ----
  const shown = { x: 0, y: 0, s: 1 }; // the camera with the dive added
  const onScreen = (x, y) => [view.cx + (x - shown.x) * shown.s, view.cy + (y - shown.y) * shown.s];

  const stars = Array.from({ length: 80 }, () => ({
    x: Math.random(), y: Math.random(), depth: 0.08 + Math.random() ** 2 * 0.5, phase: Math.random() * 6.3,
  }));

  function drawStars(ctx, scene) {
    const { width: w, height: h } = scene;
    // Inside the dive, stars stretch into lines coming out of the centre.
    const rush = action && dive > 0 && dive < 1 ? Math.sin(dive * Math.PI) : 0;
    ctx.lineCap = "round";
    ctx.strokeStyle = COLORS.ice;
    ctx.fillStyle = COLORS.ice;
    for (const star of stars) {
      const wrap = (v, size) => ((v % size) + size) % size;
      const x = wrap(star.x * w - shown.x * star.depth * 0.9, w);
      const y = wrap(star.y * h - shown.y * star.depth * 0.9 - scene.time * star.depth * 0.012, h);
      const r = 0.5 + star.depth * 2.2;
      ctx.globalAlpha = (0.2 + star.depth) * (0.72 + 0.28 * Math.sin(scene.time / 900 + star.phase)) * (0.3 + 0.7 * wake);
      if (rush > 0.02) {
        const k = rush * (0.25 + star.depth);
        ctx.lineWidth = r;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (x - view.cx) * k, y + (y - view.cy) * k);
        ctx.stroke();
      } else {
        ctx.fillRect(x - r / 2, y - r / 2, r, r);
      }
    }
    ctx.globalAlpha = 1;
  }

  // A line of energy from a to b, lit up to `reach`, with a signal travelling along it.
  function drawLink(ctx, a, b, reach, opacity, color, signal, width = 1.25) {
    if (reach <= 0 || opacity <= 0.01) return;
    const x = lerp(a[0], b[0], reach);
    const y = lerp(a[1], b[1], reach);
    ctx.globalAlpha = opacity * 0.22;
    ctx.strokeStyle = color;
    ctx.lineWidth = width + 3.75;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(x, y); ctx.stroke();
    ctx.globalAlpha = opacity * 0.85;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (reach < 1) glow(ctx, x, y, 22, COLORS.ice, opacity);
    else if (signal >= 0 && signal <= 1) {
      glow(ctx, lerp(a[0], b[0], signal), lerp(a[1], b[1], signal), 13, COLORS.ice, opacity * Math.sin(signal * Math.PI));
    }
  }

  function drawName(ctx, text, x, y, opacity, size) {
    if (opacity <= 0.01) return;
    ctx.globalAlpha = opacity;
    ctx.font = `600 ${size}px "Chakra Petch", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.lineJoin = "round";
    ctx.lineWidth = 4;
    ctx.strokeStyle = COLORS.abyss;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = "#E6F1FF";
    ctx.fillText(text, x, y);
    ctx.globalAlpha = 1;
  }

  function paint(scene, dt) {
    advance(dt);
    gild(dt);
    const { ctx } = scene;
    const zoomed = cam.s * DIVE_ZOOM ** dive;
    const centre = clamp01(dive * 2.2);
    shown.s = zoomed;
    shown.x = lerp(cam.x, diveAt.x, centre);
    shown.y = lerp(cam.y, diveAt.y, centre);

    ctx.save();
    ctx.translate(...scene.shakeOffset());
    drawStars(ctx, scene);

    const tree = 1 - clamp01(dive * 1.5); // the tree is gone before the camera arrives
    if (tree > 0) drawTree(ctx, scene, tree);

    // Inside a habit: its seal turns slowly behind the window.
    if (dive > 0.3) {
      const e = span(dive, 0.3, 1);
      const size = Math.min(view.w * 0.62, view.h * 0.46) * lerp(0.35, 1, ease.out(e));
      glow(ctx, view.cx, view.cy, size * 1.5, aura, 0.34 * e);
      seal(ctx, view.cx, view.cy, size, scene.time / 9000 + (1 - e) * 2, aura, 0.5 * e);
    }

    scene.drawEffects(dt);
    if (flash > 0) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = flash;
      ctx.fillStyle = aura;
      ctx.fillRect(-20, -20, scene.width + 40, scene.height + 40);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      glow(ctx, ...onScreen(diveAt.x, diveAt.y), scene.height * 0.5, COLORS.ice, flash * 2.2);
    }
    ctx.restore();
  }

  function drawTree(ctx, scene, visible) {
    const { time } = scene;
    const core = onScreen(0, 0);
    const others = visible * (1 - dim * 0.86);
    const lit = ease.out(span(wake, 0, 0.35));
    const sealR = 128 * shown.s;

    glow(ctx, ...core, sealR * 1.5, COLORS.system, 0.3 * others * lit);
    seal(ctx, ...core, sealR * lerp(0.5, 1, lit), time / 14000, COLORS.system, 0.5 * others * lit);

    nodes.forEach((node, i) => {
      const mine = node.area.id === focusId;
      node.at = onScreen(node.x, node.y);
      const share = mine ? visible : others;
      const reach = ease.out(span(wake, 0.2 + i * 0.03, 0.6 + i * 0.03));
      // Each link sends a signal now and then, one area after another.
      const signal = ((time / 1100 + nodes.length - i) % (nodes.length * 1.2));
      if (node.gold < 1) drawLink(ctx, core, node.at, reach, others * 0.9, COLORS.system, signal);
      // All done today: the gold runs from the area to the core, then steps back with the rest
      // of the tree (inside an area it would look like a second line to one of its habits).
      const shine = lerp(share, others, span(node.gold, 0.85, 1));
      drawLink(ctx, node.at, core, Math.min(reach, span(node.gold, 0.3, 0.8)), shine * 0.95, COLORS.gold, signal, 2.5);
      const open = clamp01(node.open);
      if (open > 0) {
        node.subs.forEach((sub, j) => {
          // One habit after another, each going a little too far and settling.
          const t = span(open, j * 0.1, 0.9 + j * 0.1 / node.subs.length);
          const e = mine && action ? ease.back(t) : t;
          sub.grow = e;
          sub.at = onScreen(lerp(node.x, sub.x, e), lerp(node.y, sub.y, e));
          const there = clamp01(t * 1.6);
          const beat = (time / 1300 + j * 0.9) % 2.2;
          if (sub.gold < 1) drawLink(ctx, node.at, sub.at, there, share * clamp01(t * 2), COLORS.system, beat); // blue: only what is done looks gold
          drawLink(ctx, sub.at, node.at, Math.min(there, span(sub.gold, 0.4, 1)), share * clamp01(t * 2), COLORS.gold, beat, 2.5);
        });
      }
    });

    // The core: a small bright diamond that beats.
    const beat = 1 + 0.05 * Math.sin(time / 620);
    const coreR = CORE_R * shown.s * beat * lit;
    glow(ctx, ...core, coreR * 2.6, COLORS.ice, 0.75 * others * lit);
    crystal(ctx, ...core, coreR, { sides: 4, icon: "M12 7l5 5-5 5-5-5z", opacity: others * lit });

    nodes.forEach((node, i) => {
      const mine = node.area.id === focusId;
      const share = mine ? visible : others;
      const born = span(wake, 0.5 + i * 0.05, 0.75 + i * 0.05);
      const r = HUB_R * shown.s * (born < 1 ? ease.back(born) : 1) * (mine ? squash : 1);
      if (r <= 0) return;
      const [x, y] = node.at;
      const breathe = 0.85 + 0.15 * Math.sin(time / 1100 + i * 1.3);
      glow(ctx, x, y, r * 2.1, COLORS.system, 0.3 * share * breathe * (1 - node.gold));
      glow(ctx, x, y, r * 2.4, COLORS.gold, 0.5 * share * born * breathe * node.gold);
      if (mine) glow(ctx, x, y, r * 3.2, node.area.color, 0.6 * visible * dim * breathe);
      drawCrystal(ctx, x, y, r, span(node.gold, 0, 0.4), { sides: 6, icon: node.area.icon, opacity: share * born });
      // While the tree wakes up, each crystal lights up as the energy reaches it.
      if (born > 0 && born < 1) glow(ctx, x, y, r * 2.4, COLORS.ice, 1 - born);
      drawName(ctx, node.area.name, x, y + HUB_R * shown.s + 8, share * born * (mine ? 1 : 1 - dim), 16);

      if (node.open <= 0) return;
      node.subs.forEach((sub) => {
        if (sub.grow <= 0.02) return;
        const [sx, sy] = sub.at;
        const diving = sub === diveAt && (charge > 0 || dive > 0);
        const squeeze = diving ? 1 - 0.18 * charge * (dive > 0 ? 0 : 1) : 1;
        const subR = Math.max(0, SUB_R * shown.s * sub.grow * squeeze);
        const strength = share * (sub.off ? 0.4 : 1); // a habit not for today steps back
        glow(ctx, sx, sy, subR * 2.2, node.area.color, 0.45 * strength * breathe * (1 - sub.gold));
        glow(ctx, sx, sy, subR * 2.6, COLORS.gold, 0.7 * strength * breathe * sub.gold);
        drawCrystal(ctx, sx, sy, subR, span(sub.gold, 0, 0.7), { sides: 4, icon: sub.habit.icon, opacity: strength * clamp01(sub.grow) });
        if (diving) glow(ctx, sx, sy, subR * (1.6 + charge * 1.6), COLORS.ice, charge * visible);
        drawName(ctx, sub.habit.name, sx, sy + SUB_R * shown.s + 6, (sub.off ? 0.6 : 1) * share * clamp01(sub.grow * 2 - 1) * (diving ? 1 - charge : 1), 16);
      });
    });
  }

  readToday();
  // What was already done when the tree appears is gold from the start.
  nodes.forEach((node) => [node, ...node.subs].forEach((item) => { item.gold = item.done ? 1 : 0; }));
  const scene = new Scene(canvas, { draw: paint, resized });
  go(firstArea, firstHabit, false);
  title.textContent ||= "Habits";
  back.hidden = !firstArea;
  if (still) {
    // No loop: a still picture, redrawn once the lettering has loaded.
    document.fonts?.load('600 16px "Chakra Petch"').then(redraw, () => {});
  } else {
    scene.start();
    if (!firstHabit) wakeUp();
  }
  return { node: stage, go, newDay };
}
