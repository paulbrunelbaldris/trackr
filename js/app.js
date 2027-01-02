// App shell: tabs, routing (#/today, #/today/past, #/day/<date>, #/habits…, #/tasks…, #/calendar…, #/settings), settings, errors.
// Each feature renders into <main id="view">; new features add a route and a tab.
// Routes with needsData read the private repo and ask for the access key first.
import { CONFIG } from "./config.js";
import { DataError, clearToken, getToken, needsToken, setToken } from "./data.js";
import { el, todayISO } from "./ui.js";
import { exportBackup, readBackup, restoreBackup } from "./backup.js";
import { loadIndex, renderArchivedDay, renderToday } from "../features/newsletter/view.js";
import { renderHabit, renderHabits } from "../features/habits/view.js";
import { renderGoal, renderTasks } from "../features/tasks/view.js";
import { isValidDate, lastView, renderCalendar } from "../features/calendar/view.js";

const view = document.getElementById("view");
const SYSTEM_BACKGROUND = "#060B1A"; // as --paper in [data-world="system"]

const routes = [
  { pattern: /^#\/today$/, tab: "today", needsData: true, render: (root) => renderToday(root) },
  { pattern: /^#\/today\/past$/, tab: "today", needsData: true, render: (root) => renderToday(root, { showPast: true }) },
  { pattern: /^#\/day\/(\d{4}-\d{2}-\d{2})$/, tab: "today", needsData: true, render: (root, m) => renderArchivedDay(root, m[1]) },
  { pattern: /^#\/habits$/, tab: "habits", render: (root) => renderHabits(root) },
  { pattern: /^#\/habits\/([a-z-]+)$/, tab: "habits", render: (root, m) => renderHabits(root, m[1]) },
  { pattern: /^#\/habits\/([a-z-]+)\/([a-z-]+)$/, tab: "habits", render: (root, m) => renderHabit(root, m[1], m[2]) },
  { pattern: /^#\/tasks$/, tab: "tasks", render: (root) => renderTasks(root, "todo") },
  { pattern: /^#\/tasks\/goals$/, tab: "tasks", render: (root) => renderTasks(root, "goals") },
  { pattern: /^#\/tasks\/goals\/([\w-]+)$/, tab: "tasks", render: (root, m) => renderGoal(root, m[1]) },
  { pattern: /^#\/calendar$/, tab: "calendar", render: (root) => renderCalendar(root, lastView(), todayISO()) },
  { pattern: /^#\/calendar\/(agenda|day|3day|month)\/(\d{4}-\d{2}-\d{2})$/, tab: "calendar", render: (root, m) => calendarRoute(root, m[1], m[2]) },
  { pattern: /^#\/settings$/, tab: "settings", render: (root) => renderSettings(root) },
];

async function route() {
  const hash = location.hash || "#/today";
  const match = routes.map((r) => ({ r, m: hash.match(r.pattern) })).find((x) => x.m);
  if (!match) { location.replace("#/today"); return; }
  setActiveTab(match.r.tab);
  view.setAttribute("aria-busy", "true");
  try {
    if (match.r.needsData && needsToken()) {
      renderConnect(view);
    } else {
      await match.r.render(view, match.m);
    }
  } catch (err) {
    renderError(view, err);
  } finally {
    view.removeAttribute("aria-busy");
    window.scrollTo(0, 0);
  }
}

// A date that doesn't exist (e.g. 2027-02-31) goes back to today.
function calendarRoute(root, mode, date) {
  if (!isValidDate(date)) { location.replace("#/calendar"); return; }
  renderCalendar(root, mode, date);
}

function setActiveTab(tab) {
  document.querySelectorAll(".tab").forEach((link) => {
    if (link.dataset.tab === tab) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  // Habits and Tasks live in the "System" world: dark and blue, whatever the iPhone's mode.
  const system = tab === "habits" || tab === "tasks";
  if (system) document.body.dataset.world = "system"; else delete document.body.dataset.world;
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    meta.dataset.own ||= meta.content;
    meta.content = system ? SYSTEM_BACKGROUND : meta.dataset.own;
  });
}

function renderConnect(root) {
  root.replaceChildren(
    el("h1", { class: "page-title" }, "Connect your recaps"),
    el("p", { class: "lede" },
      "Your recaps are kept in your private GitHub repository. Add a read-only access key once and this phone will remember it."),
    el("a", { class: "button", href: "#/settings" }, "Add access key"),
  );
}

function renderError(root, err) {
  const kind = err instanceof DataError ? err.kind : "server";
  const messages = {
    "no-token": ["Connect your recaps", "Add your access key in Settings to load the recaps."],
    auth: ["Access key not accepted", "GitHub rejected the saved key. It may have been deleted or have expired. Add a new one in Settings."],
    missing: ["Recaps not found",
      CONFIG.dataMode === "github"
        ? `Check that the access key can read the repository ${CONFIG.repo}, or wait for the first morning run.`
        : "No recap files in data/newsletter yet. Run python -m newsletter.recap --publish --dry-run."],
    offline: ["You're offline", "This page isn't saved on the phone yet. It will load when you're back online."],
    server: ["Something went wrong", err.message || "Try again in a moment."],
  };
  const [title, text] = messages[kind] || messages.server;
  const retry = el("button", { class: "button", type: "button" }, "Try again");
  retry.addEventListener("click", route);
  const showSettings = kind === "auth" || kind === "missing" || kind === "no-token";
  root.replaceChildren(
    el("h1", { class: "page-title" }, title),
    el("p", { class: "lede" }, text),
    showSettings ? el("a", { class: "button", href: "#/settings" }, "Open Settings") : retry,
  );
}

async function renderSettings(root) {
  const input = el("input", {
    id: "token", type: "password", autocomplete: "off", autocapitalize: "off", spellcheck: "false",
    placeholder: "github_pat_…", value: getToken(),
  });
  const status = el("p", { class: "field-status", role: "status" });
  const save = el("button", { class: "button", type: "submit" }, "Save key");
  const remove = el("button", { class: "text-button", type: "button" }, "Remove key");
  const form = el("form", { class: "field" },
    el("label", { for: "token" }, "Access key"),
    input,
    el("p", { class: "hint" },
      `A fine-grained GitHub token with read-only access to Contents of ${CONFIG.repo}. It stays on this phone.`),
    el("div", { class: "row" }, save, remove),
    status);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!input.value.trim()) { status.textContent = "Paste a key first."; return; }
    setToken(input.value);
    status.textContent = "Checking the key…";
    try {
      await loadIndex();
      status.textContent = "Key saved. Your recaps are ready.";
    } catch (err) {
      status.textContent = err instanceof DataError && err.kind === "offline"
        ? "Key saved. It will be checked when you're online."
        : "Key saved, but GitHub didn't accept it. Check that it can read the repository.";
    }
  });
  remove.addEventListener("click", () => {
    clearToken();
    input.value = "";
    status.textContent = "Key removed from this phone.";
  });

  const update = el("button", { class: "button secondary", type: "button" }, "Check for updates");
  const updateStatus = el("p", { class: "field-status", role: "status" });
  update.addEventListener("click", async () => {
    updateStatus.textContent = "Checking…";
    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      await registration?.update();
      updateStatus.textContent = registration?.installing || registration?.waiting
        ? "New version found. The app will restart in a moment."
        : "You have the latest version. New recaps load each time you open News.";
    } catch {
      updateStatus.textContent = "Couldn't check. Try again when you're online.";
    }
  });

  // Backup: tasks, goals, calendar events and habits live only on this phone, so keep a copy in Files.
  const exportButton = el("button", { class: "button secondary", type: "button" }, "Export backup");
  const importButton = el("button", { class: "button secondary", type: "button" }, "Import backup");
  const fileInput = el("input", { type: "file", accept: "application/json,.json", class: "visually-hidden", tabindex: "-1" });
  const backupStatus = el("p", { class: "field-status", role: "status" });
  exportButton.addEventListener("click", async () => {
    const name = `trackr-backup-${todayISO()}.json`;
    const file = new File([exportBackup()], name, { type: "application/json" });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] }); // on the iPhone: "Save to Files"
      } else {
        const link = el("a", { href: URL.createObjectURL(file), download: name });
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      }
      backupStatus.textContent = "Backup ready.";
    } catch (err) {
      backupStatus.textContent = err?.name === "AbortError" ? "" : "Couldn't export the backup.";
    }
  });
  importButton.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file) return;
    try {
      const backup = readBackup(await file.text());
      const what = backup.habits ? "tasks, goals, calendar events and habits"
        : backup.calendar ? "tasks, goals and calendar events" : "tasks and goals";
      if (!confirm(`Replace the ${what} on this phone with the ones in this backup?`)) return;
      const { todos, goals, events } = restoreBackup(backup);
      backupStatus.textContent = events === undefined
        ? `Backup restored: ${todos} tasks and ${goals} goals.`
        : `Backup restored: ${todos} tasks, ${goals} goals and ${events} events${backup.habits ? ", and your habits" : ""}.`;
    } catch (err) {
      backupStatus.textContent = err.message || "Couldn't read this file.";
    }
  });

  root.replaceChildren(
    el("h1", { class: "page-title" }, "Settings"),
    el("section", { class: "settings-group", "aria-label": "GitHub access" },
      el("h2", { class: "section-title" }, "GitHub access"),
      CONFIG.dataMode === "local"
        ? el("p", { class: "hint" }, "Development mode: reading data from the project folder, no key needed.")
        : form),
    el("section", { class: "settings-group", "aria-label": "Backup" },
      el("h2", { class: "section-title" }, "Backup"),
      el("p", { class: "hint" },
        "Your tasks, goals, calendar events and habits are saved only on this phone. Export a copy now and then (e.g. to Files), and import it if you reinstall the app."),
      el("div", { class: "row" }, exportButton, importButton),
      fileInput,
      backupStatus),
    el("section", { class: "settings-group", "aria-label": "App" },
      el("h2", { class: "section-title" }, "App"),
      el("div", { class: "row" }, update),
      updateStatus,
      el("p", { class: "hint" }, `Version ${CONFIG.version}. Recaps are prepared every morning at 8:15 (9:15 in summer).`)),
  );
}

window.addEventListener("hashchange", route);
route();

if ("serviceWorker" in navigator) {
  // When a new version takes over, reload once so the new app files are shown right away
  // (not on the very first install, when there was no version before).
  const hadVersion = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadVersion || reloading) return;
    reloading = true;
    location.reload();
  });
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
// Ask the phone to keep this app's data (the saved key and recaps) instead of clearing it.
navigator.storage?.persist?.().catch(() => {});
