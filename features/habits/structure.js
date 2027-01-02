// The habit areas and their habits, as drawn in the Habits skill tree.
// Add an area or a habit here and the tree places it on its own.
// `days` (1 = Monday … 7 = Sunday) are the days a habit is for: its window then shows the week and
// a button to mark it as done. Habits without `days` are designed later, one by one (e.g. the gym
// routine for Training); for now their window has only their emblem and name.
// `link` adds a button to another tab. An id is also the key of the saved days: don't change it.
// `color` is the area's aura, seen once it is opened. Icons are 24×24 stroke paths.
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];

export const AREAS = [
  {
    id: "sport",
    name: "Sport",
    color: "#FF7A5C",
    icon: "M13 3L5 13.5h6L10 21l8.5-11h-6z",
    habits: [
      { id: "training", name: "Training", icon: "M7 7v10M4 9.5v5M17 7v10M20 9.5v5M7 12h10" },
      { id: "running", name: "Running", icon: "M16.8 4.5a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0zM13.2 8.5l-3.2 5 3.8 2.5-1 5M10 13.5L8.5 17H4.5M13.2 8.5L9 8l-2.5 3M13.2 8.5l2.5 3 3.3.3" },
    ],
  },
  {
    id: "wellbeing",
    name: "Wellbeing",
    color: "#45E0B4",
    icon: "M12 19c-4 0-7-3-7-7 3 0 5 1.5 7 4 2-2.5 4-4 7-4 0 4-3 7-7 7zM12 16c-1.6-2.2-1.6-6.2 0-9.5 1.6 3.3 1.6 7.3 0 9.5z",
    habits: [
      { id: "meditation", name: "Meditation", icon: "M14 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM12 9.5v4.5M12 9.5c-2.2.4-3.4 2.6-4.2 5.5M12 9.5c2.2.4 3.4 2.6 4.2 5.5M4.5 18.5c3-3.2 12-3.2 15 0M4.5 18.5c3 1.8 12 1.8 15 0" },
      { id: "stretching", name: "Stretching", icon: "M13.8 5a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 0 1 3.6 0zM12 9v5.5M12 9.5L6.5 5M12 9.5L17.5 5M12 14.5l-5 6M12 14.5l5 6" },
    ],
  },
  {
    id: "reading",
    name: "Reading",
    color: "#5CB8FF",
    icon: "M12 6.5C10 5 7 4.5 4 5v12.5c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5V19",
    habits: [
      { id: "briefing", name: "Briefing", label: "Morning briefing", days: EVERY_DAY, link: { label: "Open News", href: "#/today" }, icon: "M5 5h14v14H5zM8 9h8M8 12.5h8M8 16h4" },
      { id: "book", name: "Book", days: EVERY_DAY, icon: "M6 4.5h11.5v15h-10A1.5 1.5 0 0 1 6 18zM6 18a1.5 1.5 0 0 1 1.5-1.5h10M9.5 8.5H14" },
    ],
  },
  {
    id: "music",
    name: "Music",
    color: "#B08CFF",
    icon: "M9.5 17V6.5l9-2V15M9.5 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM18.5 15a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z",
    habits: [
      { id: "singing", name: "Singing", icon: "M12 3.5A2.5 2.5 0 0 1 14.5 6v5a2.5 2.5 0 0 1-5 0V6A2.5 2.5 0 0 1 12 3.5zM6.5 11a5.5 5.5 0 0 0 11 0M12 16.5v4M9 20.5h6" },
      { id: "guitar", name: "Guitar", icon: "M13 11l6.5-6.5M18 3l3 3M12.4 9.8c-1.6-1.2-3.6-.6-4.2 1-.4 1-1 1.3-2 1.5-2.6.6-3.4 3.6-1.4 5.8l1.3 1.3c2.2 2 5.2 1.2 5.8-1.4.2-1 .5-1.6 1.5-2 1.6-.6 2.2-2.6 1-4.2zM8.2 14.6l1.3 1.3" },
    ],
  },
  {
    id: "supplements",
    name: "Supplements",
    color: "#FFC457",
    icon: "M10.3 18.3l8-8a3.3 3.3 0 0 0-4.6-4.6l-8 8a3.3 3.3 0 0 0 4.6 4.6zM9.7 9.7l4.6 4.6",
    habits: [
      { id: "vitamin-d", name: "Vitamin D", days: EVERY_DAY, icon: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" },
      { id: "creatine", name: "Creatine", days: EVERY_DAY, icon: "M7 8v10.5a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V8M5.5 4h13v4h-13zM7 12.5h10M7 16.5h10" },
    ],
  },
  {
    id: "skincare",
    name: "Skincare",
    color: "#FF85C8",
    icon: "M12 3.5c3 3.6 5.5 6.8 5.5 10a5.5 5.5 0 0 1-11 0c0-3.2 2.5-6.4 5.5-10zM9.3 13.8a2.8 2.8 0 0 0 2.2 2.7",
    habits: [
      { id: "cream", name: "Cream", days: EVERY_DAY, icon: "M4.5 11h15v6a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3zM6 7.5h12V11H6zM9 4.5h6" },
      { id: "exfoliator", name: "Exfoliator", days: [3, 6], icon: "M10.5 4c.7 4.5 2 5.8 6.5 6.5-4.5.7-5.8 2-6.5 6.5-.7-4.5-2-5.8-6.5-6.5 4.5-.7 5.8-2 6.5-6.5zM18 15.5c.3 1.9.9 2.4 2.5 2.7-1.6.3-2.2.9-2.5 2.6-.3-1.7-.9-2.3-2.5-2.6 1.6-.3 2.2-.8 2.5-2.7z" },
    ],
  },
];

export const findArea = (id) => AREAS.find((area) => area.id === id);
export const findHabit = (area, id) => area?.habits.find((habit) => habit.id === id);
