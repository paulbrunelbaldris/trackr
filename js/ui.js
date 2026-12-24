// Small helpers shared by every feature of the app.

// el("p", {class: "x"}, "text", childNode, null) -> <p class="x">text…</p>. Strings become text nodes.
export function el(tag, attrs = {}, ...children) {
  return fill(document.createElement(tag), attrs, children);
}

// The same for SVG drawings: svg("circle", {cx: 0, cy: 0, r: 4}).
export function svg(tag, attrs = {}, ...children) {
  return fill(document.createElementNS("http://www.w3.org/2000/svg", tag), attrs, children);
}

function fill(node, attrs, children) {
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== null && value !== undefined && value !== false) node.setAttribute(key, value);
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    node.append(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return node;
}

// "2026-12-23" -> "23 December" or, with weekday, "Wednesday 23 December".
export function formatDay(iso, { weekday = false } = {}) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const month = date.toLocaleDateString("en-GB", { month: "long" });
  const day = `${d} ${month}`;
  return weekday ? `${date.toLocaleDateString("en-GB", { weekday: "long" })} ${day}` : day;
}

// Today's date on this phone, as YYYY-MM-DD.
export function todayISO() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
