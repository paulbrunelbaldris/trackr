// The habit areas and their habits, as drawn in the Habits network.
// Add an area or a habit here and the network places it on its own.
// What happens when a habit is opened is designed later, habit by habit (e.g. the gym routine
// for Training); for now each one opens a placeholder screen, unless it has an href.
// Area colours live in styles.css (--sport, --wellbeing, …). Icons are 24×24 stroke paths.
export const AREAS = [
  {
    id: "sport",
    name: "Sport",
    icon: "M7 8v8M4.5 10v4M17 8v8M19.5 10v4M7 12h10",
    habits: [
      { id: "training", name: "Training", note: "Your gym routine will live here." },
      { id: "running", name: "Running" },
    ],
  },
  {
    id: "wellbeing",
    name: "Wellbeing",
    icon: "M12 19c-4 0-7-3-7-7 3 0 5 1.5 7 4 2-2.5 4-4 7-4 0 4-3 7-7 7zM12 16c-1.6-2.2-1.6-6.2 0-9.5 1.6 3.3 1.6 7.3 0 9.5z",
    habits: [
      { id: "meditation", name: "Meditation" },
      { id: "stretching", name: "Stretching" },
    ],
  },
  {
    id: "reading",
    name: "Reading",
    icon: "M12 6.5C10 5 7 4.5 4 5v12.5c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5V19",
    habits: [
      { id: "briefing", name: "Briefing", label: "Morning briefing", href: "#/today" },
      { id: "book", name: "Book" },
    ],
  },
  {
    id: "music",
    name: "Music",
    icon: "M9.5 17V6.5l9-2V15M9.5 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM18.5 15a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z",
    habits: [
      { id: "singing", name: "Singing" },
      { id: "guitar", name: "Guitar" },
    ],
  },
  {
    id: "supplements",
    name: "Supplements",
    icon: "M10.3 18.3l8-8a3.3 3.3 0 0 0-4.6-4.6l-8 8a3.3 3.3 0 0 0 4.6 4.6zM9.7 9.7l4.6 4.6",
    habits: [
      { id: "vitamin-d", name: "Vitamin D" },
      { id: "creatine", name: "Creatine" },
    ],
  },
  {
    id: "skincare",
    name: "Skincare",
    icon: "M12 3.5c3 3.6 5.5 6.8 5.5 10a5.5 5.5 0 0 1-11 0c0-3.2 2.5-6.4 5.5-10zM9.3 13.8a2.8 2.8 0 0 0 2.2 2.7",
    habits: [
      { id: "cream", name: "Cream" },
      { id: "exfoliator", name: "Exfoliator" },
    ],
  },
];

export const findArea = (id) => AREAS.find((area) => area.id === id);
export const findHabit = (area, id) => area?.habits.find((habit) => habit.id === id);
