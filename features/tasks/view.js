// Tasks: the to-do list and the goals, in two sections of the same tab.
// Routes: #/tasks (to-do), #/tasks/goals (goals), #/tasks/goals/<id> (one goal and its steps).
// Ticking an item strikes it through, then it moves down to the Done block.
// Everything is saved on this phone only (see store.js).
import { el, formatDay, svg, todayISO } from "../../js/ui.js";
import * as store from "./store.js";

const MOVE_DELAY = 700; // ms the struck-through row stays in place before moving to Done
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---- Tasks screen (to-do and goals) -------------------------------------------------------

export function renderTasks(root, section = "todo") {
  const goals = section === "goals";
  setTabTarget(goals ? "#/tasks/goals" : "#/tasks");

  const lede = el("p", { class: "lede" });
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
    lede.textContent = goals
      ? countLine(open.length, "in progress", done.length, "achieved")
      : countLine(open.length, "to do", done.length, "done");

    const row = goals ? goalRow : todoRow;
    const children = [];
    if (open.length) {
      children.push(el("ul", { class: "task-list" }, ...open.map((item) => row(item))));
    } else {
      children.push(el("p", { class: "empty" }, goals
        ? (done.length ? "All your goals are achieved. Tap + to set a new one." : "No goals yet. Tap + to add one.")
        : (done.length ? "All done. Tap + to add a task." : "Nothing to do. Tap + to add a task.")));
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
    body.replaceChildren(...children);
    arriving = null;
  }

  // Tick or untick: save at once, strike through on screen, then move the row.
  function toggle(item, rowNode, flip) {
    flip(item.id);
    arriving = item.id;
    if (!item.done || reduceMotion()) { draw(); return; } // unticking moves straight back
    rowNode.classList.add("is-done", "is-ticking");
    rowNode.querySelector(".check").setAttribute("aria-pressed", "true");
    clearTimeout(timer);
    timer = setTimeout(draw, MOVE_DELAY);
  }

  function todoRow(todo) {
    const node = el("li", { class: rowClass(todo, arriving) });
    const check = checkButton(todo);
    check.addEventListener("click", () => toggle(todo, node, store.toggleTodo));
    const text = el("button", { class: "task-body", type: "button", "aria-label": `Edit “${todo.text}”` },
      el("span", { class: "task-text" }, el("span", { class: "strike" }, todo.text)));
    text.addEventListener("click", () => editTodoSheet(root, todo, draw));
    node.append(check, text);
    return node;
  }

  function goalRow(goal) {
    const node = el("li", { class: `${rowClass(goal, arriving)} goal-row` });
    const check = checkButton(goal);
    check.addEventListener("click", () => toggle(goal, node, store.toggleGoal));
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
        fields: [{ name: "text", label: "Task", placeholder: "What do you need to do?", hideLabel: true }],
        submitLabel: "Add",
        keepOpen: true,
        onSubmit: ({ text }) => {
          const todo = store.addTodo(text);
          draw();
          return todo ? `Added “${todo.text}”. Add another or close.` : "";
        },
      });
    }
  });

  root.replaceChildren(
    el("header", { class: "tasks-header" }, el("h1", { class: "page-title" }, "Tasks"), lede, segmented),
    body, add);
  draw();
}

function editTodoSheet(root, todo, redraw) {
  openSheet(root, {
    title: "Edit task",
    fields: [{ name: "text", label: "Task", value: todo.text, hideLabel: true }],
    submitLabel: "Save",
    onSubmit: ({ text }) => { store.editTodo(todo.id, text); redraw(); },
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
        node.classList.add("is-done", "is-ticking");
        check.setAttribute("aria-pressed", "true");
        clearTimeout(timer);
        timer = setTimeout(draw, MOVE_DELAY);
      });
      const text = el("button", { class: "task-body", type: "button", "aria-label": `Edit “${step.text}”` },
        el("span", { class: "task-text" }, el("span", { class: "strike" }, step.text)));
      text.addEventListener("click", () => editStepSheet(root, goal, step, draw));
      node.append(check, text);
      return node;
    };

    // Achieving the goal: prominent once every step is done (or when it has no steps).
    let achieve;
    if (goal.done) {
      const undo = el("button", { class: "text-button", type: "button" }, "Mark as not achieved");
      undo.addEventListener("click", () => { store.toggleGoal(goal.id); draw(); });
      achieve = el("div", { class: "achieved" },
        el("p", { class: "notice" }, `Achieved on ${formatDay(goal.doneAt.slice(0, 10))}. Well done.`), undo);
    } else {
      const ready = done.length === total;
      const button = el("button", { class: `button${ready ? "" : " secondary"}`, type: "button" }, "Mark goal as achieved");
      button.addEventListener("click", () => {
        if (!ready && !confirm(`${open.length} of ${total} steps are still open. Mark the goal as achieved anyway?`)) return;
        store.toggleGoal(goal.id);
        draw();
      });
      achieve = button;
    }

    content.replaceChildren(
      el("a", { class: "back-link", href: "#/tasks/goals" }, "Goals"),
      el("h1", { class: `page-title goal-title${goal.done ? " is-done" : ""}` }, el("span", { class: "strike" }, goal.text)),
      el("div", { class: "meta-row" },
        el("p", { class: `lede${isLate(goal) ? " is-late" : ""}` }, dueLabel(goal, true) || "No target date"),
        edit),
      total ? el("div", { class: "goal-progress" },
        progressBar(done.length, total),
        el("p", { class: "hint" }, `${done.length} of ${total} steps done`)) : null,
      el("section", { class: "goal-steps", "aria-label": "Steps" },
        el("h2", { class: "section-title" }, "Steps"),
        total ? null : el("p", { class: "empty" }, "No steps yet. Tap + to add the first one."),
        open.length ? el("ul", { class: "task-list" }, ...open.map(stepRow)) : null,
        done.length ? el("ul", { class: "task-list done-steps" }, ...done.map(stepRow)) : null),
      achieve,
    );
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

function segment(href, text, current) {
  return el("a", { class: "seg", href, "aria-current": current ? "page" : null }, text);
}

// The Tasks tab reopens the section last shown.
function setTabTarget(href) {
  document.querySelector('.tab[data-tab="tasks"]')?.setAttribute("href", href);
}

function countLine(open, openWord, done, doneWord) {
  if (!open && !done) return "Your list is empty.";
  return `${open} ${openWord} · ${done} ${doneWord}`;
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
    "aria-valuenow": String(done), "aria-label": `${done} of ${total} steps done`,
  }, el("span", { class: "progress-fill", style: `width:${pct}%` }));
}

function chevron() {
  return svg("svg", { class: "row-chevron", viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d: "M9.5 6l6 6-6 6" }));
}

const isLate = (goal) => Boolean(goal.due && !goal.done && goal.due < todayISO());

function dueLabel(goal, long = false) {
  if (!goal.due) return null;
  const day = formatDay(goal.due);
  if (isLate(goal)) return long ? `Target date was ${day}` : `Was due ${day}`;
  return long ? `Target date: ${day}` : `By ${day}`;
}

function fab(label, onClick) {
  const button = el("button", { class: "fab", type: "button", "aria-label": label },
    svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d: "M12 5v14M5 12h14" })));
  button.addEventListener("click", onClick);
  return button;
}

// A card that drops in at the top of the screen (above the iPhone keyboard) with a small form.
// onSubmit(values) may return a status line; with keepOpen the card stays for the next entry.
// onDelete returning false keeps the card open (e.g. the person cancelled a confirm).
let sheetCount = 0;
function openSheet(root, { title, fields, submitLabel, onSubmit, keepOpen = false, onDelete = null, deleteLabel = "Delete" }) {
  const n = ++sheetCount;
  const inputs = {};
  const fieldNodes = fields.map((f) => {
    const id = `sheet${n}-${f.name}`;
    const input = el("input", {
      id, name: f.name, type: f.type || "text", value: f.value || "", placeholder: f.placeholder || null,
      autocomplete: "off", maxlength: f.type === "date" ? null : "300",
      enterkeyhint: f.type === "date" ? null : (keepOpen ? "enter" : "done"),
    });
    inputs[f.name] = input;
    return el("div", { class: "field" },
      el("label", { for: id, class: f.hideLabel ? "visually-hidden" : null }, f.label), input);
  });
  const first = inputs[fields[0].name];
  const status = el("p", { class: "field-status", role: "status" });
  const submit = el("button", { class: "button", type: "submit" }, submitLabel);
  const close = el("button", { class: "text-button", type: "button" }, "Close");
  const del = onDelete ? el("button", { class: "text-button danger", type: "button" }, deleteLabel) : null;
  const titleId = `sheet${n}-title`;
  const form = el("form", { class: "sheet-body" },
    el("h2", { class: "sheet-title", id: titleId }, title),
    ...fieldNodes,
    el("div", { class: "row sheet-actions" }, submit, del, close),
    status);
  const dialog = el("dialog", { class: "sheet", "aria-labelledby": titleId }, form);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!first.value.trim()) { status.textContent = "Write something first."; first.focus(); return; }
    const values = Object.fromEntries(Object.entries(inputs).map(([k, input]) => [k, input.value]));
    const message = onSubmit(values);
    if (keepOpen) {
      first.value = "";
      status.textContent = message || "";
      first.focus();
    } else {
      dialog.close();
    }
  });
  close.addEventListener("click", () => dialog.close());
  del?.addEventListener("click", () => { if (onDelete() !== false) dialog.close(); });
  // Tapping outside the card closes it.
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => dialog.remove());

  root.append(dialog);
  dialog.showModal();
  first.focus();
}
