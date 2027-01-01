// Pieces shared by the features that add and edit things: the round + button, the add / edit
// card and the segmented control (To-do · Goals, Day · Week · Month).
import { el, svg } from "./ui.js";

export function segment(href, text, current) {
  return el("a", { class: "seg", href, "aria-current": current ? "page" : null }, text);
}

export function fab(label, onClick) {
  const button = el("button", { class: "fab", type: "button", "aria-label": label },
    svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d: "M12 5v14M5 12h14" })));
  button.addEventListener("click", onClick);
  return button;
}

// A card that drops in at the top of the screen (above the iPhone keyboard) with a small form.
// fields: [{name, label, type ("text" | "date" | "time" | "checkbox"), value, placeholder, hideLabel, pair}]
//   The first field must be filled in. Consecutive fields with the same `pair` sit side by side.
//   A checkbox's value is true / false, every other field's a string.
// validate(values) may return an error line, which keeps the card open.
// setup({inputs, nodes}) runs once the card is built (e.g. to hide fields when a box is ticked).
// onSubmit(values) may return a status line; with keepOpen the card stays for the next entry.
// onDelete returning false keeps the card open (e.g. the person cancelled a confirm).
let sheetCount = 0;
export function openSheet(root, {
  title, fields, submitLabel, onSubmit, keepOpen = false, onDelete = null, deleteLabel = "Delete",
  validate = null, setup = null,
}) {
  const n = ++sheetCount;
  const inputs = {};
  const nodes = {};
  for (const f of fields) {
    const id = `sheet${n}-${f.name}`;
    if (f.type === "checkbox") {
      inputs[f.name] = el("input", { id, name: f.name, type: "checkbox", checked: f.value ? "" : null });
      nodes[f.name] = el("div", { class: "field field-check" }, inputs[f.name], el("label", { for: id }, f.label));
      continue;
    }
    const isText = !f.type || f.type === "text";
    inputs[f.name] = el("input", {
      id, name: f.name, type: f.type || "text", value: f.value || "", placeholder: f.placeholder || null,
      autocomplete: "off", maxlength: isText ? "300" : null,
      enterkeyhint: isText ? (keepOpen ? "enter" : "done") : null,
    });
    nodes[f.name] = el("div", { class: "field" },
      el("label", { for: id, class: f.hideLabel ? "visually-hidden" : null }, f.label), inputs[f.name]);
  }

  // Lay the fields out, pairing the ones that share `pair`.
  const laid = [];
  for (let i = 0; i < fields.length;) {
    let j = i + 1;
    while (fields[i].pair && fields[j]?.pair === fields[i].pair) j++;
    const group = fields.slice(i, j).map((f) => nodes[f.name]);
    laid.push(group.length > 1 ? el("div", { class: "field-pair" }, ...group) : group[0]);
    i = j;
  }

  const values = () => Object.fromEntries(Object.entries(inputs).map(
    ([k, input]) => [k, input.type === "checkbox" ? input.checked : input.value]));

  const first = inputs[fields[0].name];
  const status = el("p", { class: "field-status", role: "status" });
  const submit = el("button", { class: "button", type: "submit" }, submitLabel);
  const close = el("button", { class: "text-button", type: "button" }, "Close");
  const del = onDelete ? el("button", { class: "text-button danger", type: "button" }, deleteLabel) : null;
  const titleId = `sheet${n}-title`;
  const form = el("form", { class: "sheet-body" },
    el("h2", { class: "sheet-title", id: titleId }, title),
    ...laid,
    el("div", { class: "row sheet-actions" }, submit, del, close),
    status);
  const dialog = el("dialog", { class: "sheet", "aria-labelledby": titleId }, form);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!first.value.trim()) { status.textContent = "Write something first."; first.focus(); return; }
    const error = validate?.(values());
    if (error) { status.textContent = error; return; }
    const message = onSubmit(values());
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

  setup?.({ inputs, nodes });
  root.append(dialog);
  dialog.showModal();
  first.focus();
}
