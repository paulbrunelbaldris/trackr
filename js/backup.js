// Backup of everything that lives only on this phone: tasks, goals, my calendar events and the
// days each habit was done.
// One JSON file (e.g. saved to Files). Older files with tasks only ("trackr-tasks") still import.
import * as tasks from "../features/tasks/store.js";
import * as calendar from "../features/calendar/store.js";
import * as habits from "../features/habits/store.js";

export function exportBackup() {
  return JSON.stringify({
    app: "trackr-backup",
    version: 3,
    exportedAt: new Date().toISOString(),
    tasks: tasks.snapshot(),
    calendar: calendar.snapshot(),
    habits: habits.snapshot(),
  }, null, 2);
}

// Reads a backup file without changing anything: what it holds, for the confirm question.
export function readBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error("This file isn't a Trackr backup."); }
  if (data?.app === "trackr-backup" && data.tasks && data.calendar) {
    return { tasks: data.tasks, calendar: data.calendar, habits: data.habits ?? null }; // no habits before version 3
  }
  if (data?.app === "trackr-tasks") return { tasks: data, calendar: null, habits: null }; // before the calendar
  throw new Error("This file isn't a Trackr backup.");
}

// Replaces what the file holds (an older file leaves what it doesn't have as it is).
// Checks every part before changing any, so a bad file changes nothing.
export function restoreBackup(backup) {
  if (!Array.isArray(backup.tasks?.todos) || !Array.isArray(backup.tasks?.goals)
      || (backup.calendar && !Array.isArray(backup.calendar.events))
      || (backup.habits && !habits.isSnapshot(backup.habits))) {
    throw new Error("This file isn't a Trackr backup.");
  }
  const counts = tasks.restore(backup.tasks);
  if (backup.calendar) Object.assign(counts, calendar.restore(backup.calendar));
  if (backup.habits) habits.restore(backup.habits);
  return counts; // { todos, goals, events? }
}
