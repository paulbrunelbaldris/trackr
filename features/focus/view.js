// The Focus feature: YouTube and Instagram opened in Safari, where the Trackr filters
// (scripts/*.user.js, run by the free Userscripts extension) hide Shorts and Reels.
// The sites refuse to be shown inside another page, so the tiles open Safari.
import { el } from "../../js/ui.js";

const SETUP_KEY = "focus.setup";
const USERSCRIPTS_APP = "https://apps.apple.com/app/id1463298887";
const SCRIPTS = new URL("./features/focus/scripts/", document.baseURI);

const SITES = [
  { name: "YouTube", url: "https://m.youtube.com/", hidden: "Shorts", glyph: "play" },
  { name: "Instagram", url: "https://www.instagram.com/", hidden: "Reels", glyph: "camera" },
];

const GLYPHS = {
  play: '<rect x="3" y="5.5" width="18" height="13" rx="3.5"/><path d="M10.25 9.4v5.2l4.5-2.6z"/>',
  camera: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r="0.6"/>',
};

// From the app installed on the Home Screen, a normal link opens an in-app browser where
// Safari extensions may not run. "x-safari-https://" opens a real Safari tab (iOS 17+).
const inInstalledApp = navigator.standalone === true;
function safariLink(url) {
  return inInstalledApp ? url.replace(/^https:\/\//, "x-safari-https://") : url;
}

function svg(name, className) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  node.setAttribute("viewBox", "0 0 24 24");
  node.setAttribute("aria-hidden", "true");
  node.setAttribute("class", className);
  node.innerHTML = GLYPHS[name] || name; // constant markup from this file, never from data
  return node;
}

function outLink(url, attrs, ...children) {
  return el("a", { href: safariLink(url), target: "_blank", rel: "noopener", ...attrs }, ...children);
}

function siteTile(site) {
  return outLink(site.url, { class: "focus-tile" },
    svg(site.glyph, "focus-glyph"),
    el("span", { class: "focus-name" }, site.name),
    el("span", { class: "focus-filter" },
      el("span", { class: "visually-hidden" }, "Without "),
      el("s", { class: "focus-struck" }, site.hidden),
      el("span", { class: "focus-where" }, "Opens in Safari")),
    svg('<path d="M9 6l6 6-6 6"/>', "focus-go"));
}

function loadDone() {
  try { return new Set(JSON.parse(localStorage.getItem(SETUP_KEY)) || []); } catch { return new Set(); }
}
function saveDone(done) {
  localStorage.setItem(SETUP_KEY, JSON.stringify([...done]));
}

const STEPS = [
  {
    id: "app",
    title: "Install Userscripts",
    body: () => [
      el("p", {}, "A free Safari extension that runs the two Trackr filters."),
      // A plain link: the App Store app opens it directly.
      el("a", { href: USERSCRIPTS_APP, target: "_blank", rel: "noopener", class: "button secondary" }, "Open the App Store"),
    ],
  },
  {
    id: "enable",
    title: "Turn it on in Safari",
    body: () => [
      el("p", {}, "In the iPhone's Settings, open Apps, then Safari, then Extensions. Turn on Userscripts and set it to Allow on youtube.com and instagram.com."),
    ],
  },
  {
    id: "scripts",
    title: "Add the two filters",
    body: () => [
      el("p", {}, "Each button opens a filter in Safari. There, tap the puzzle icon in the address bar, choose Userscripts, then Install."),
      el("div", { class: "row" },
        outLink(new URL("youtube-no-shorts.user.js", SCRIPTS).href, { class: "button secondary" }, "YouTube filter"),
        outLink(new URL("instagram-no-reels.user.js", SCRIPTS).href, { class: "button secondary" }, "Instagram filter")),
    ],
  },
  {
    id: "delete",
    title: "Delete the YouTube and Instagram apps",
    body: () => [
      el("p", {}, "Without them, links open in Safari, where the filters work."),
    ],
  },
  {
    id: "check",
    title: "Sign in and check",
    body: () => [
      el("p", {}, "Open each site from the buttons above and sign in once. Home should show no Shorts, and Instagram no Reels tab."),
    ],
  },
];

function setupList() {
  const done = loadDone();
  const count = el("span", { class: "setup-count" });
  const details = el("details", { class: "setup" },
    el("summary", {},
      el("span", { class: "setup-title" }, "Set up once"),
      count,
      svg('<path d="M6 9l6 6 6-6"/>', "chevron")));
  const list = el("ol", { class: "setup-steps" });

  const refresh = () => {
    count.textContent = done.size === STEPS.length ? "Done" : `${done.size} of ${STEPS.length} done`;
  };

  for (const step of STEPS) {
    const box = el("input", { type: "checkbox", id: `step-${step.id}` });
    box.checked = done.has(step.id);
    box.addEventListener("change", () => {
      if (box.checked) done.add(step.id); else done.delete(step.id);
      saveDone(done);
      refresh();
    });
    list.append(el("li", { class: "setup-step" },
      box,
      el("div", { class: "setup-text" },
        el("label", { for: box.id }, step.title),
        ...step.body())));
  }

  details.append(list);
  details.open = done.size < STEPS.length;
  refresh();
  return details;
}

export function renderFocus(root) {
  root.replaceChildren(
    el("h1", { class: "page-title" }, "Focus"),
    el("p", { class: "lede" }, "Watch what you came for. Open YouTube and Instagram from here, with short videos filtered out."),
    el("div", { class: "focus-tiles" }, ...SITES.map(siteTile)),
    setupList(),
    el("p", { class: "hint focus-note" },
      "If Shorts or Reels come back, the site has changed its layout. In Safari, tap the puzzle icon, choose Userscripts and update the filters."),
  );
}
