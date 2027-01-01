// Tasks: the to-do list and the goals, in two sections of the same tab.
// Routes: #/tasks (to-do), #/tasks/goals (goals), #/tasks/goals/<id> (one goal and its steps).
// Drawn as the System's mission window. Ticking an item makes its diamond burst and strikes it
// through, then it moves down to the Done block; an achieved goal takes the whole screen.
// Everything is saved on this phone only (see store.js).
import { el, formatDay, svg, todayISO } from "../../js/ui.js";
import { fab, openSheet, segment } from "../../js/sheet.js";
import { sparksAt } from "../../js/fx.js";
import { celebrate } from "./celebrate.js";
import * as store from "./store.js";

const MOVE_DELAY = 700; // ms the struck-through row stays in place before moving to Done
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---- Tasks screen (to-do and goals) -------------------------------------------------------

export function renderTasks(root, section = "todo") {
  const goals = section === "goals";
  setTabTarget(goals ? "#/tasks/goals" : "#/tasks");

  const body = el("div", { class: "tasks-body" });
  const segmented = el("nav", { class: "segmented", "aria-label": "Tasks sections" },
    segment("#/tasks", "To-do", !goals),
    segment("#/tasks/goals", "Goals", goals));

  let arriving = null; // id of the item that just moved, so it can fade in at its new place
  let timer = 0;

  function draw() {
    clearTimeout(timer);
    const items = goals ? store.getGoals() : store.getTodos();
    const { open, done } = store.split(items);
    // To-dos with a day come first, soonest first; the ones without a day follow.
    if (!goals) open.sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
    const row = goals ? goalRow : todoRow;
    const children = [];
    if (items.length) children.push(windowHead(goals ? "Goals" : "To-do", done.length, items.length));
    if (open.length) {
      children.push(el("ul", { class: "task-list" }, ...open.map((item) => row(item))));
    }
    if (done.length) {
      const clear = el("button", { class: "text-button", type: "button" }, "Clear");
      clear.addEventListener("click", () => {
        const what = goals ? "achieved goals" : "done tasks";
        if (!confirm(`Remove the ${done.length} ${what} from the list?`)) return;
        if (goals) store.clearDoneGoals(); else store.clearDoneTodos();
        draw();
      });
      children.push(el("section", { class: "done-block", "aria-label": goals ? "Achieved" : "Done" },
        el("div", { class: "block-head" },
          el("h2", { class: "section-title" }, `${goals ? "Achieved" : "Done"} · ${done.length}`),
          clear),
        el("ul", { class: "task-list" }, ...done.map((item) => row(item)))));
    }
    // Nothing to do: no window at all.
    body.replaceChildren(...(children.length ? [el("section", { class: "sys-window missions" }, ...children)] : []));
    arriving = null;
  }

  // Tick or untick: save at once, strike through on screen, then move the row.
  function toggle(item, rowNode, flip) {
    flip(item.id);
    arriving = item.id;
    if (!item.done || reduceMotion()) { draw(); return; } // unticking moves straight back
    strike(rowNode);
    clearTimeout(timer);
    timer = setTimeout(draw, MOVE_DELAY);
  }

  function todoRow(todo) {
    const node = el("li", { class: rowClass(todo, arriving) });
    const check = checkButton(todo);
    check.addEventListener("click", () => toggle(todo, node, store.toggleTodo));
    const late = Boolean(todo.due && !todo.done && todo.due < todayISO());
    const text = el("button", { class: "task-body", type: "button", "aria-label": `Edit “${todo.text}”` },
      el("span", { class: "task-text" }, el("span", { class: "strike" }, todo.text)),
      todo.due ? el("span", { class: `task-meta${late ? " is-late" : ""}` }, dayLabel(todo.due)) : null);
    text.addEventListener("click", () => editTodoSheet(root, todo, draw));
    node.append(check, text);
    return node;
  }

  function goalRow(goal) {
    const node = el("li", { class: `${rowClass(goal, arriving)} goal-row` });
    const check = checkButton(goal);
    check.addEventListener("click", () => {
      toggle(goal, node, store.toggleGoal);
      if (goal.done) celebrate(goal.text);
    });
    const doneSteps = goal.steps.filter((s) => s.done).length;
    const meta = [dueLabel(goal), goal.steps.length ? `${doneSteps}/${goal.steps.length} steps` : null]
      .filter(Boolean);
    node.append(check,
      el("a", { class: "task-body", href: `#/tasks/goals/${goal.id}` },
        el("span", { class: "task-text" }, el("span", { class: "strike" }, goal.text)),
        meta.length ? el("span", { class: `task-meta${isLate(goal) ? " is-late" : ""}` }, meta.join(" · ")) : null,
        goal.steps.length ? progressBar(doneSteps, goal.steps.length) : null,
        chevron()));
    return node;
  }

  const add = fab(goals ? "Add a goal" : "Add a task", () => {
    if (goals) {
      openSheet(root, {
        title: "New goal",
        fields: [
          { name: "text", label: "Goal", placeholder: "What do you want to achieve?" },
          { name: "due", label: "Target date (optional)", type: "date" },
        ],
        submitLabel: "Add goal",
        onSubmit: ({ text, due }) => {
          const goal = store.addGoal(text, due);
          // Straight to the new goal, where its steps are added.
          if (goal) location.hash = `#/tasks/goals/${goal.id}`;
        },
      });
    } else {
      openSheet(root, {
        title: "New task",
        fields: [
          { name: "text", label: "Task", placeholder: "What do you need to do?", hideLabel: true },
          { name: "due", label: "Day (optional)", type: "date" },
        ],
        submitLabel: "Add",
        keepOpen: true, // the day stays filled in, to add several tasks for the same day
        onSubmit: ({ text, due }) => {
          const todo = store.addTodo(text, due);
          draw();
          return todo ? `Added “${todo.text}”. Add another or close.` : "";
        },
      });
    }
  });

  root.replaceChildren(
    el("header", { class: "tasks-header" }, el("h1", { class: "page-title" }, "Tasks"), segmented),
    body, add);
  draw();
}

function editTodoSheet(root, todo, redraw) {
  openSheet(root, {
    title: "Edit task",
    fields: [
      { name: "text", label: "Task", value: todo.text, hideLabel: true },
      { name: "due", label: "Day (optional)", type: "date", value: todo.due || "" },
    ],
    submitLabel: "Save",
    onSubmit: ({ text, due }) => { store.editTodo(todo.id, text, due); redraw(); },
    onDelete: () => { store.deleteTodo(todo.id); redraw(); },
    deleteLabel: "Delete task",
  });
}

// ---- One goal and its steps ---------------------------------------------------------------

export function renderGoal(root, goalId) {
  if (!store.findGoal(goalId)) { location.replace("#/tasks/goals"); return; }
  setTabTarget("#/tasks/goals");

  const content = el("div", { class: "goal-screen" });
  let arriving = null;
  let timer = 0;

  function draw() {
    clearTimeout(timer);
    const goal = store.findGoal(goalId);
    if (!goal) { location.replace("#/tasks/goals"); return; }
    const { open, done } = store.split(goal.steps);
    const total = goal.steps.length;

    const edit = el("button", { class: "text-button", type: "button" }, "Edit goal");
    edit.addEventListener("click", () => editGoalSheet(root, goal, draw));

    const stepRow = (step) => {
      const node = el("li", { class: rowClass(step, arriving) });
      const check = checkButton(step);
      check.addEventListener("click", () => {
        store.toggleStep(goal.id, step.id);
        arriving = step.id;
        if (!step.done || reduceMotion()) { draw(); return; }
        strike(node);
        clearTimeout(timer);
        timer = setTimeout(draw, MOVE_DELAY);
      });
      const text = el("button", { class: "task-body", type: "button", "aria-label": `Edit “${step.text}”` },
        el("span", { class: "task-text" }, el("span", { class: "strike" }, step.text)));
      text.addEventListener("click", () => editStepSheet(root, goal, step, draw));
      node.append(check, text);
      return node;
    };

    // A goal is marked achieved with its circle in the Goals list; here it only says so.
    const achieved = goal.done && goal.doneAt
      ? el("p", { class: "notice achieved" }, `Achieved on ${formatDay(goal.doneAt.slice(0, 10))}. Well done.`)
      : null;

    // (replaceChildren would print a missing piece as the word "null", so drop those first)
    content.replaceChildren(...[
      el("a", { class: "back-link", href: "#/tasks/goals" }, "Goals"),
      el("h1", { class: `page-title goal-title${goal.done ? " is-done" : ""}` }, el("span", { class: "strike" }, goal.text)),
      el("div", { class: "meta-row" },
        el("p", { class: `lede${isLate(goal) ? " is-late" : ""}` }, dueLabel(goal, true) || "No target date"),
        edit),
      total ? el("section", { class: "sys-window missions goal-steps", "aria-label": "Steps" },
        windowHead("Steps", done.length, total),
        open.length ? el("ul", { class: "task-list" }, ...open.map(stepRow)) : null,
        done.length ? el("ul", { class: "task-list done-steps" }, ...done.map(stepRow)) : null) : null,
      achieved,
    ].filter(Boolean));
    arriving = null;
  }

  const add = fab("Add a step", () => openSheet(root, {
    title: "New step",
    fields: [{ name: "text", label: "Step", placeholder: "A step towards this goal", hideLabel: true }],
    submitLabel: "Add",
    keepOpen: true,
    onSubmit: ({ text }) => {
      const step = store.addStep(goalId, text);
      draw();
      return step ? `Added “${step.text}”. Add another or close.` : "";
    },
  }));

  root.replaceChildren(content, add);
  draw();
}

function editGoalSheet(root, goal, redraw) {
  openSheet(root, {
    title: "Edit goal",
    fields: [
      { name: "text", label: "Goal", value: goal.text },
      { name: "due", label: "Target date (optional)", type: "date", value: goal.due || "" },
    ],
    submitLabel: "Save",
    onSubmit: ({ text, due }) => { store.editGoal(goal.id, text, due); redraw(); },
    onDelete: () => {
      if (!confirm(`Delete “${goal.text}” and its steps?`)) return false;
      store.deleteGoal(goal.id);
      location.hash = "#/tasks/goals";
      return true;
    },
    deleteLabel: "Delete goal",
  });
}

function editStepSheet(root, goal, step, redraw) {
  openSheet(root, {
    title: "Edit step",
    fields: [{ name: "text", label: "Step", value: step.text, hideLabel: true }],
    submitLabel: "Save",
    onSubmit: ({ text }) => { store.editStep(goal.id, step.id, text); redraw(); },
    onDelete: () => { store.deleteStep(goal.id, step.id); redraw(); },
    deleteLabel: "Delete step",
  });
}

// ---- Pieces -------------------------------------------------------------------------------

// The Tasks tab reopens the section last shown.
function setTabTarget(href) {
  document.querySelector('.tab[data-tab="tasks"]')?.setAttribute("href", href);
}

// The top of a mission window: its name, how many are done and the bar that fills up.
function windowHead(name, done, total) {
  return el("header", { class: "window-head" },
    el("h2", { class: "window-title" }, name),
    el("span", { class: "window-count", "aria-hidden": "true" }, `${done}/${total}`),
    progressBar(done, total));
}

// The moment of ticking: the diamond bursts and a light runs over the text, striking it through.
function strike(row) {
  const check = row.querySelector(".check");
  row.classList.add("is-done", "is-ticking");
  check.setAttribute("aria-pressed", "true");
  // The window's count and bar move at once, without waiting for the row to go down.
  const head = row.closest(".missions").querySelector(".window-head");
  const [done, total] = head.querySelector(".window-count").textContent.split("/").map(Number);
  head.querySelector(".window-count").textContent = `${done + 1}/${total}`;
  head.querySelector(".progress-fill").style.width = `${((done + 1) / total) * 100}%`;
  const box = check.getBoundingClientRect();
  sparksAt(box.left + box.width / 2, box.top + box.height / 2);
}

function rowClass(item, arriving) {
  return `task${item.done ? " is-done" : ""}${item.id === arriving ? " is-arriving" : ""}`;
}

function checkButton(item) {
  return el("button", {
    class: "check", type: "button", "aria-pressed": item.done ? "true" : "false",
    "aria-label": item.done ? `Mark “${item.text}” as not done` : `Mark “${item.text}” as done`,
  }, svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d: "M6.5 12.5l3.6 3.6 7.4-8" })));
}

function progressBar(done, total) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return el("span", {
    class: "progress", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(total),
    "aria-valuenow": String(done), "aria-label": `${done} of ${total} done`,
  }, el("span", { class: "progress-fill", style: `width:${pct}%` }));
}

function chevron() {
  return svg("svg", { class: "row-chevron", viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d: "M9.5 6l6 6-6 6" }));
}

// The day a to-do is for: "Today", "Tomorrow", "Yesterday", a weekday this week, else "3 January".
function dayLabel(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const [ty, tm, td] = todayISO().split("-").map(Number);
  const diff = Math.round((new Date(y, m - 1, d) - new Date(ty, tm - 1, td)) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (diff > 1 && diff < 7) return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "long" });
  return formatDay(iso);
}

const isLate = (goal) => Boolean(goal.due && !goal.done && goal.due < todayISO());

function dueLabel(goal, long = false) {
  if (!goal.due) return null;
  const day = formatDay(goal.due);
  if (isLate(goal)) return long ? `Target date was ${day}` : `Was due ${day}`;
  return long ? `Target date: ${day}` : `By ${day}`;
}
