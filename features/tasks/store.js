// Tasks: the to-do list and the goals, kept only on this phone (localStorage).
// Nothing leaves the phone; Settings has an export/import backup.
// Shape: { todos: [{id, text, done, doneAt, createdAt}],
//          goals: [{id, text, due, done, doneAt, createdAt, steps: [{id, text, done, doneAt}]}] }
const KEY = "trackr.tasks.v1";

let state = null;

function load() {
  if (state) return state;
  try {
    state = normalise(JSON.parse(localStorage.getItem(KEY) || "null"));
  } catch {
    state = normalise(null);
  }
  return state;
}

function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
}

const now = () => new Date().toISOString();
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const clean = (text) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
const cleanDate = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || "") ? d : null);

// Accept only what the app knows, so a broken or foreign file can't break the screens.
function normalise(data) {
  const item = (x) => ({
    id: typeof x?.id === "string" && x.id ? x.id : newId(),
    text: clean(x?.text),
    done: Boolean(x?.done),
    doneAt: x?.done && typeof x?.doneAt === "string" ? x.doneAt : null,
    createdAt: typeof x?.createdAt === "string" ? x.createdAt : now(),
  });
  const list = (v) => (Array.isArray(v) ? v : []);
  return {
    todos: list(data?.todos).map(item).filter((t) => t.text),
    goals: list(data?.goals).map((g) => ({
      ...item(g),
      due: cleanDate(g?.due),
      steps: list(g?.steps).map(item).filter((s) => s.text),
    })).filter((g) => g.text),
  };
}

// ---- Reading ------------------------------------------------------------------------------

export const getTodos = () => load().todos;
export const getGoals = () => load().goals;
export const findGoal = (id) => load().goals.find((g) => g.id === id);

// Open items in the order they were added, done items newest first.
export function split(items) {
  const open = items.filter((x) => !x.done);
  const done = items.filter((x) => x.done).sort((a, b) => (b.doneAt || "").localeCompare(a.doneAt || ""));
  return { open, done };
}

// ---- To-do --------------------------------------------------------------------------------

export function addTodo(text) {
  const t = clean(text);
  if (!t) return null;
  const todo = { id: newId(), text: t, done: false, doneAt: null, createdAt: now() };
  load().todos.push(todo);
  save();
  return todo;
}

export function toggleTodo(id) { toggle(load().todos.find((t) => t.id === id)); }

export function editTodo(id, text) {
  const todo = load().todos.find((t) => t.id === id);
  const t = clean(text);
  if (todo && t) { todo.text = t; save(); }
}

export function deleteTodo(id) {
  const s = load();
  s.todos = s.todos.filter((t) => t.id !== id);
  save();
}

export function clearDoneTodos() {
  const s = load();
  s.todos = s.todos.filter((t) => !t.done);
  save();
}

// ---- Goals --------------------------------------------------------------------------------

export function addGoal(text, due) {
  const t = clean(text);
  if (!t) return null;
  const goal = { id: newId(), text: t, due: cleanDate(due), done: false, doneAt: null, createdAt: now(), steps: [] };
  load().goals.push(goal);
  save();
  return goal;
}

export function editGoal(id, text, due) {
  const goal = findGoal(id);
  const t = clean(text);
  if (goal && t) { goal.text = t; goal.due = cleanDate(due); save(); }
}

export function toggleGoal(id) { toggle(findGoal(id)); }

export function deleteGoal(id) {
  const s = load();
  s.goals = s.goals.filter((g) => g.id !== id);
  save();
}

export function clearDoneGoals() {
  const s = load();
  s.goals = s.goals.filter((g) => !g.done);
  save();
}

// ---- Steps of a goal ----------------------------------------------------------------------

export function addStep(goalId, text) {
  const goal = findGoal(goalId);
  const t = clean(text);
  if (!goal || !t) return null;
  const step = { id: newId(), text: t, done: false, doneAt: null, createdAt: now() };
  goal.steps.push(step);
  save();
  return step;
}

const findStep = (goalId, stepId) => findGoal(goalId)?.steps.find((s) => s.id === stepId);

export function toggleStep(goalId, stepId) { toggle(findStep(goalId, stepId)); }

export function editStep(goalId, stepId, text) {
  const step = findStep(goalId, stepId);
  const t = clean(text);
  if (step && t) { step.text = t; save(); }
}

export function deleteStep(goalId, stepId) {
  const goal = findGoal(goalId);
  if (!goal) return;
  goal.steps = goal.steps.filter((s) => s.id !== stepId);
  save();
}

function toggle(item) {
  if (!item) return;
  item.done = !item.done;
  item.doneAt = item.done ? now() : null;
  save();
}

// ---- Backup -------------------------------------------------------------------------------

export function exportData() {
  return JSON.stringify({ app: "trackr-tasks", version: 1, exportedAt: now(), ...load() }, null, 2);
}

// Replaces everything with the file's contents. Throws if the file isn't a Trackr tasks backup.
export function importData(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error("This file isn't a Trackr backup."); }
  if (data?.app !== "trackr-tasks" || !Array.isArray(data.todos) || !Array.isArray(data.goals)) {
    throw new Error("This file isn't a Trackr tasks backup.");
  }
  state = normalise(data);
  save();
  return { todos: state.todos.length, goals: state.goals.length };
}
