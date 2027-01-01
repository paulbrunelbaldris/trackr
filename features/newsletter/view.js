// The newsletter recap feature: the latest recap (News tab), with past recaps folded away at its foot,
// and one past day.
// Text from the data is always inserted with textContent, never as HTML.
import { getJSON } from "../../js/data.js";
import { el, formatDay, todayISO } from "../../js/ui.js";

const SECTIONS = ["Markets", "Economy", "Artificial Intelligence", "Mergers & Acquisitions", "Private Capital", "World"];

export const loadIndex = () => getJSON("newsletter/index.json");
export const loadDay = (date) => getJSON(`newsletter/${date}.json`);

// The newest recap, with a note when it is not from today. Past recaps wait, folded, below the stories;
// showPast opens them and scrolls there (used when coming back from a past day).
export async function renderToday(root, { showPast = false } = {}) {
  const index = await loadIndex();
  if (!index.length) {
    root.replaceChildren(
      el("h1", { class: "page-title" }, "No recaps yet"),
      el("p", { class: "lede" }, "The first recap appears here after the next morning run, at 8:15."),
    );
    return;
  }
  const latest = index[0];
  const record = await loadDay(latest.date);
  const note = latest.date === todayISO()
    ? null
    : `No new newsletters today. This is the latest recap, from ${formatDay(latest.date, { weekday: true })}.`;
  renderDay(root, record, note);
  const past = pastRecaps(index.slice(1), showPast);
  if (past) {
    root.append(past);
    if (showPast) requestAnimationFrame(() => past.scrollIntoView({ block: "start" }));
  }
}

export async function renderArchivedDay(root, date) {
  renderDay(root, await loadDay(date), null, true);
}

function renderDay(root, record, note, withBackLink = false) {
  const stories = record.stories.filter((s) => SECTIONS.includes(s.section));
  const minutes = readingMinutes(stories);
  const children = [];

  const expand = el("button", { class: "text-button", type: "button" }, "Expand all");
  expand.addEventListener("click", () => {
    const open = expand.textContent === "Expand all";
    root.querySelectorAll("details.story").forEach((d) => { d.open = open; });
    expand.textContent = open ? "Collapse all" : "Expand all";
  });

  if (withBackLink) children.push(el("a", { class: "back-link", href: "#/today/past" }, "Past recaps"));
  children.push(
    el("h1", { class: "page-title" }, formatDay(record.date, { weekday: true })),
    el("div", { class: "meta-row" },
      el("p", { class: "lede" },
        `${stories.length} ${stories.length === 1 ? "story" : "stories"}, about ${minutes} ${minutes === 1 ? "minute" : "minutes"} to read`),
      stories.length ? expand : null),
  );
  if (note) children.push(el("p", { class: "notice" }, note));

  for (const section of SECTIONS) {
    const inSection = stories
      .filter((s) => s.section === section)
      .sort((a, b) => b.importance - a.importance);
    if (!inSection.length) continue;
    children.push(
      el("section", { class: "recap-section", "aria-label": section },
        el("h2", { class: "section-title" }, section),
        ...inSection.map(storyItem)),
    );
  }
  root.replaceChildren(...children);
}

function storyItem(story) {
  return el("details", { class: "story" },
    el("summary", {},
      el("span", { class: "headline" }, story.headline),
      chevron()),
    el("div", { class: "story-body" },
      el("p", { class: "summary" }, ...glossed(story.summary)),
      story.why_it_matters
        ? el("p", { class: "why" }, el("strong", {}, "Why it matters "), story.why_it_matters)
        : null,
      el("p", { class: "source" },
        `From ${story.newsletter} (${story.source}), ${formatDay(story.newsletter_date)}`),
    ),
  );
}

// "the Fed (the US central bank)" -> the explanation becomes a vocabulary gloss.
function glossed(text) {
  const parts = [];
  let last = 0;
  for (const match of text.matchAll(/\(([^()]+)\)/g)) {
    parts.push(text.slice(last, match.index));
    parts.push(el("span", { class: "gloss" },
      el("span", { class: "visually-hidden" }, "("), match[1], el("span", { class: "visually-hidden" }, ")")));
    last = match.index + match[0].length;
  }
  parts.push(text.slice(last));
  return parts;
}

function chevron() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("chevron");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M4 6l4 4 4-4");
  svg.append(path);
  return svg;
}

// The earlier recaps, closed by default so the latest recap stays the whole page.
function pastRecaps(days, open) {
  if (!days.length) return null;
  const rows = days.map((day) =>
    el("li", {},
      el("a", { class: "archive-row", href: `#/day/${day.date}` },
        el("span", { class: "archive-date" }, formatDay(day.date, { weekday: true })),
        el("span", { class: "archive-meta" },
          `${day.stories} ${day.stories === 1 ? "story" : "stories"}, ${day.minutes} min`))));
  return el("details", { class: "past-recaps", open: open ? "" : null },
    el("summary", {},
      el("span", {}, `Past recaps · ${days.length}`),
      chevron()),
    el("ul", { class: "archive-list" }, ...rows));
}

function readingMinutes(stories) {
  const words = stories.reduce((n, s) =>
    n + `${s.headline} ${s.summary} ${s.why_it_matters || ""}`.split(/\s+/).length, 0);
  return Math.max(1, Math.round(words / 200));
}
