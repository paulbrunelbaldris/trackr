// Habits: a network of neurons. Each area (Sport, Wellbeing, …) is a neuron linked to the
// centre; tapping one zooms the camera onto it and its habits grow out as smaller neurons.
// Routes: #/habits (whole network), #/habits/<area> (zoomed in), #/habits/<area>/<habit>.
// Only the structure exists for now: each habit opens a placeholder screen.
import { el, svg } from "../../js/ui.js";
import { AREAS, findArea, findHabit } from "./structure.js";

// The drawing lives in its own coordinate space ("world units"), centred on 0,0.
const CORE_R = 22;
const HUB_R = 44;
const SUB_R = 28;
const SUB_DIST = 150;               // from an area to its habits
const RING = { rx: 200, ry: 350 };  // where the areas sit around the centre (portrait phone)
const NUDGE = [[-6, -10], [10, 24], [-14, 8], [8, -18], [16, 4], [-10, 16]]; // keeps it organic
const ZOOM_MS = 620;

const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

let current = null; // the network on screen: { node, focus(areaId) }

export function renderHabits(root, areaId = null) {
  if (areaId && !findArea(areaId)) { location.replace("#/habits"); return; }
  // Moving between the whole network and an area only moves the camera.
  if (current && root.contains(current.node)) { current.focus(areaId); return; }
  current = buildNetwork(root, areaId);
}

export function renderHabit(root, areaId, habitId) {
  const area = findArea(areaId);
  const habit = findHabit(area, habitId);
  if (!habit) { location.replace(area ? `#/habits/${area.id}` : "#/habits"); return; }
  root.replaceChildren(
    el("a", { class: "back-link", href: `#/habits/${area.id}` }, area.name),
    el("h1", { class: "page-title habit-title", "data-area": area.id }, habit.label || habit.name),
    el("p", { class: "notice" },
      habit.note || "Coming soon. What happens when you open this habit is still to be designed."),
  );
}

// ---- Layout -------------------------------------------------------------------------------

function layout() {
  return AREAS.map((area, i) => {
    const angle = ((-135 + (i * 360) / AREAS.length) * Math.PI) / 180;
    const [nx, ny] = NUDGE[i % NUDGE.length];
    const x = Math.cos(angle) * RING.rx + nx;
    const y = Math.sin(angle) * RING.ry + ny;
    // Habits fan out on the far side of the area, away from the centre.
    const outward = Math.atan2(y, x);
    const n = area.habits.length;
    const spread = n > 1 ? (Math.min(200, 60 + 40 * (n - 1)) * Math.PI) / 180 : 0;
    const subs = area.habits.map((habit, j) => {
      const a = outward - spread / 2 + (n > 1 ? (spread * j) / (n - 1) : 0);
      return { habit, x: x + Math.cos(a) * SUB_DIST, y: y + Math.sin(a) * SUB_DIST };
    });
    return { area, x, y, subs };
  });
}

// A gently bent line from (x1,y1) to (x2,y2), like an axon rather than a ruler line.
function curve(x1, y1, x2, y2, bend) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const px = (-dy / len) * bend;
  const py = (dx / len) * bend;
  const c1 = [x1 + dx / 3 + px, y1 + dy / 3 + py];
  const c2 = [x1 + (2 * dx) / 3 - px, y1 + (2 * dy) / 3 - py];
  const f = (v) => v.toFixed(1);
  return `M${f(x1)} ${f(y1)}C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(x2)} ${f(y2)}`;
}

// Faint far-away neurons for texture, always in the same place.
function backgroundField(nodes) {
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const dots = [];
  const links = [];
  for (let i = 0; i < 26; i++) {
    const x = (rand() * 2 - 1) * 520;
    const y = (rand() * 2 - 1) * 640;
    // Keep clear of the real neurons and their habits.
    if (nodes.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + 45)) continue;
    dots.push(svg("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: (2.5 + rand() * 3).toFixed(1) }));
    const near = nodes.filter((p) => p.r === HUB_R && Math.hypot(p.x - x, p.y - y) < 250)[0];
    if (near) links.push(svg("path", { d: curve(x, y, near.x, near.y, 14) }));
  }
  return svg("g", { class: "field", "aria-hidden": "true" }, ...links, ...dots);
}

// ---- Drawing ------------------------------------------------------------------------------

function buildNetwork(root, initialArea) {
  const nodes = layout();
  const title = el("h1", { class: "page-title" });
  const lede = el("p", { class: "lede" });
  const back = el("button", { class: "neural-back", type: "button" }, "All areas");
  const stage = el("div", { class: "neural-stage" }, back);

  const axons = svg("g", { class: "axons", "aria-hidden": "true" });
  const pulses = svg("g", { class: "pulses", "aria-hidden": "true" });
  const subLayer = svg("g", { class: "subs" });
  const hubLayer = svg("g", { class: "hubs" });
  const core = svg("g", { class: "core", "aria-hidden": "true" },
    svg("circle", { class: "n-halo", r: CORE_R * 1.7 }),
    svg("circle", { class: "n-body", r: CORE_R }),
    label(0, CORE_R, "You", "n-label n-label--core"));

  const points = [{ x: 0, y: 0, r: CORE_R }];
  const hubs = [];
  const subs = [];
  const links = [];
  const motion = !reduceMotion();

  nodes.forEach(({ area, x, y, subs: habitNodes }, i) => {
    points.push({ x, y, r: HUB_R });
    const len = Math.hypot(x, y);
    const ux = x / len;
    const uy = y / len;
    const axonId = `axon-${area.id}`;
    const axon = svg("path", {
      id: axonId, class: "axon", "data-area": area.id,
      d: curve(ux * CORE_R, uy * CORE_R, x - ux * HUB_R, y - uy * HUB_R, i % 2 ? 22 : -22),
    });
    axons.append(axon);
    links.push(axon);

    if (motion) {
      // A slow signal travelling from the centre to the area, then a pause.
      const delay = `${(i * 1.7).toFixed(1)}s`;
      pulses.append(svg("circle", { class: "pulse", "data-area": area.id, r: 4, opacity: 0 },
        svg("animateMotion", { dur: "7s", begin: delay, repeatCount: "indefinite",
          keyPoints: "0;1;1", keyTimes: "0;0.3;1", calcMode: "linear" },
          svg("mpath", { href: `#${axonId}` })),
        svg("animate", { attributeName: "opacity", dur: "7s", begin: delay, repeatCount: "indefinite",
          values: "0;0.9;0.9;0;0", keyTimes: "0;0.04;0.26;0.3;1" })));
    }

    const hub = svg("g", {
      class: "hub", "data-area": area.id, role: "button", tabindex: "0",
      "aria-label": `${area.name}: ${area.habits.map((h) => h.name).join(", ")}`,
    },
      svg("circle", { class: "n-hit", cx: x, cy: y, r: HUB_R + 26 }),
      svg("circle", { class: "n-halo", cx: x, cy: y, r: HUB_R * 1.55 }),
      svg("circle", { class: "n-body", cx: x, cy: y, r: HUB_R }),
      svg("path", { class: "n-icon", d: area.icon,
        transform: `translate(${(x - 12 * 1.5).toFixed(1)} ${(y - 12 * 1.5).toFixed(1)}) scale(1.5)` }),
      label(x, y + HUB_R, area.name, "n-label n-label--hub"));
    hub.addEventListener("click", (event) => { event.stopPropagation(); toggle(area.id); });
    hub.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggle(area.id); }
    });
    hubLayer.append(hub);
    hubs.push(hub);

    habitNodes.forEach((s) => {
      points.push({ x: s.x, y: s.y, r: SUB_R });
      const dx = s.x - x;
      const dy = s.y - y;
      const d = Math.hypot(dx, dy);
      const dendrite = svg("path", {
        class: "dendrite", "data-area": area.id, pathLength: "1",
        d: curve(x + (dx / d) * HUB_R, y + (dy / d) * HUB_R, s.x - (dx / d) * SUB_R, s.y - (dy / d) * SUB_R, 10),
      });
      axons.append(dendrite);
      links.push(dendrite);
      // Folded up next to its area until the area is opened.
      const sub = svg("g", {
        class: "sub", "data-area": area.id,
        style: `--fold-x:${(-dx * 0.62).toFixed(1)}px;--fold-y:${(-dy * 0.62).toFixed(1)}px`,
      },
        svg("a", {
          class: "sub-link", href: s.habit.href || `#/habits/${area.id}/${s.habit.id}`,
          "aria-label": s.habit.label || s.habit.name,
        },
          svg("circle", { class: "n-hit", cx: s.x, cy: s.y, r: SUB_R + 22 }),
          svg("circle", { class: "n-halo", cx: s.x, cy: s.y, r: SUB_R * 1.6 }),
          svg("circle", { class: "n-ring", cx: s.x, cy: s.y, r: SUB_R }),
          svg("circle", { class: "n-dot", cx: s.x, cy: s.y, r: 7 }),
          label(s.x, s.y + SUB_R, s.habit.name, "n-label n-label--sub")));
      sub.querySelector("a").addEventListener("click", (event) => event.stopPropagation());
      subLayer.append(sub);
      subs.push(sub);
    });
  });

  const drawing = svg("svg", {
    class: "neural", preserveAspectRatio: "xMidYMid meet", role: "group", "aria-label": "Your habit areas",
  }, backgroundField(points), axons, pulses, subLayer, core, hubLayer);
  stage.append(drawing);
  root.replaceChildren(el("header", { class: "habits-header" }, title, lede), stage);

  // ---- Camera ----
  let focusId = null;
  let viewBox = null;
  let frame = 0;

  function overviewBox() {
    return boxAround(nodes.flatMap(({ x, y }) => [
      { x: x - HUB_R - 50, y: y - HUB_R - 24 }, { x: x + HUB_R + 50, y: y + HUB_R + 64 },
    ]), 0);
  }

  function areaBox(id) {
    const n = nodes.find((node) => node.area.id === id);
    const corners = [
      { x: n.x - HUB_R - 40, y: n.y - HUB_R - 30 }, { x: n.x + HUB_R + 40, y: n.y + HUB_R + 50 },
      ...n.subs.flatMap((s) => [
        { x: s.x - SUB_R - 62, y: s.y - SUB_R - 26 }, { x: s.x + SUB_R + 62, y: s.y + SUB_R + 52 },
      ]),
    ];
    return boxAround(corners, 0, 320);
  }

  // Widen the box to the stage's shape, so world units per screen pixel are known exactly.
  function fit(box) {
    const { width, height } = drawing.getBoundingClientRect();
    if (!width || !height) return box;
    const aspect = width / height;
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    let { w, h } = box;
    if (w / h < aspect) w = h * aspect; else h = w / aspect;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }

  function setView(box) {
    viewBox = box;
    drawing.setAttribute("viewBox", `${box.x.toFixed(2)} ${box.y.toFixed(2)} ${box.w.toFixed(2)} ${box.h.toFixed(2)}`);
    // Labels keep the same size on screen whatever the zoom (see .n-label in styles.css).
    const width = drawing.getBoundingClientRect().width || box.w;
    drawing.style.setProperty("--u", (box.w / width).toFixed(4));
  }

  function moveCamera(target) {
    cancelAnimationFrame(frame);
    if (!viewBox || reduceMotion()) { setView(target); return; }
    const from = viewBox;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / ZOOM_MS);
      const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      // Size changes geometrically, so zooming feels even all the way.
      const w = from.w * (target.w / from.w) ** e;
      const h = from.h * (target.h / from.h) ** e;
      const cx = from.x + from.w / 2 + (target.x + target.w / 2 - from.x - from.w / 2) * e;
      const cy = from.y + from.h / 2 + (target.y + target.h / 2 - from.y - from.h / 2) * e;
      setView({ x: cx - w / 2, y: cy - h / 2, w, h });
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  function focus(id, animate = true) {
    focusId = id;
    const area = id ? findArea(id) : null;
    stage.classList.toggle("is-zoomed", Boolean(id));
    drawing.classList.toggle("has-focus", Boolean(id));
    hubs.forEach((hub) => hub.classList.toggle("is-focus", hub.dataset.area === id));
    links.forEach((link) => link.classList.toggle("is-focus", link.dataset.area === id));
    subs.forEach((sub) => {
      const open = sub.dataset.area === id;
      sub.classList.toggle("is-open", open);
      const link = sub.querySelector("a");
      if (open) { link.removeAttribute("tabindex"); sub.removeAttribute("aria-hidden"); }
      else { link.setAttribute("tabindex", "-1"); sub.setAttribute("aria-hidden", "true"); }
    });
    back.tabIndex = id ? 0 : -1;
    title.textContent = area ? area.name : "Habits";
    lede.textContent = area ? "Tap a habit to open it." : "Tap an area to see its habits.";
    const box = fit(id ? areaBox(id) : overviewBox());
    if (animate) moveCamera(box); else setView(box);
  }

  function toggle(id) {
    location.hash = focusId === id ? "#/habits" : `#/habits/${id}`;
  }

  back.addEventListener("click", () => { location.hash = "#/habits"; });
  // Tapping empty space while zoomed in goes back to the whole network.
  drawing.addEventListener("click", () => { if (focusId) location.hash = "#/habits"; });
  new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    setView(fit(focusId ? areaBox(focusId) : overviewBox()));
  }).observe(drawing);

  focus(initialArea, false);
  return { node: drawing, focus };
}

function label(x, nodeBottom, text, cls) {
  // dy in em follows the label's on-screen size, so the gap under the circle stays even.
  return svg("text", { class: cls, x: x.toFixed(1), y: (nodeBottom + 4).toFixed(1), dy: "1em" }, text);
}

function boxAround(corners, pad, minSize = 0) {
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  let x = Math.min(...xs) - pad;
  let y = Math.min(...ys) - pad;
  let w = Math.max(...xs) + pad - x;
  let h = Math.max(...ys) + pad - y;
  if (w < minSize) { x -= (minSize - w) / 2; w = minSize; }
  if (h < minSize) { y -= (minSize - h) / 2; h = minSize; }
  return { x, y, w, h };
}
