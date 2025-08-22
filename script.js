/* ========= Utilities ========= */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const storageKey = "tmpro.tasks.v1";
const themeKey = "tmpro.theme";

const toastEl = $("#toast");
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  setTimeout(() => toastEl.classList.remove("show"), 1800);
}

function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function priorityScore(p) {
  return p === "high" ? 3 : p === "normal" ? 2 : 1;
}

/* ========= State ========= */
let tasks = JSON.parse(localStorage.getItem(storageKey) || "[]");

/* ========= Elements ========= */
const yearEl = $("#year");
const themeToggle = $("#themeToggle");
const clearAllBtn = $("#clearAll");
const exportBtn = $("#exportBtn");
const importInput = $("#importInput");

const addForm = $("#addForm");
const titleEl = $("#title");
const dueEl = $("#due");
const priorityEl = $("#priority");

const searchEl = $("#search");
const filterStatusEl = $("#filterStatus");
const filterPriorityEl = $("#filterPriority");
const sortByEl = $("#sortBy");

const listEl = $("#list");
const countTotal = $("#countTotal");
const countPending = $("#countPending");
const countCompleted = $("#countCompleted");
const progressEl = $("#progress");

/* ========= Theme ========= */
function applyTheme(mode) {
  const root = document.documentElement;
  if (mode === "light") root.classList.add("light");
  else root.classList.remove("light");
  localStorage.setItem(themeKey, mode);
  themeToggle.textContent = mode === "light" ? "🌙 Dark" : "☀ Light";
}
(function initTheme() {
  const saved = localStorage.getItem(themeKey);
  if (saved) applyTheme(saved);
  else {
    const prefersLight = window.matchMedia("(prefers-color-scheme: light)").matches;
    applyTheme(prefersLight ? "light" : "dark");
  }
})();
themeToggle.addEventListener("click", () => {
  const next = document.documentElement.classList.contains("light") ? "dark" : "light";
  applyTheme(next);
});

/* ========= Persistence ========= */
function save() {
  localStorage.setItem(storageKey, JSON.stringify(tasks));
}

/* ========= CRUD ========= */
function addTask({ title, due, priority }) {
  tasks.unshift({
    id: uid(),
    title: title.trim(),
    due: due || "",
    priority: priority || "normal",
    completed: false,
    createdAt: Date.now(),
    order: Date.now() // use for sorting/dragging
  });
  save();
  render();
  toast("Task added");
}

function deleteTask(id) {
  tasks = tasks.filter(t => t.id !== id);
  save(); render(); toast("Deleted");
}

function toggleTask(id) {
  const t = tasks.find(t => t.id === id);
  if (t) { t.completed = !t.completed; save(); render(); }
}

function updateTitle(id, nextTitle) {
  const t = tasks.find(t => t.id === id);
  if (t && nextTitle.trim()) {
    t.title = nextTitle.trim();
    save(); render(); toast("Updated");
  }
}

function updateMeta(id, { due, priority }) {
  const t = tasks.find(t => t.id === id);
  if (!t) return;
  if (typeof due !== "undefined") t.due = due;
  if (typeof priority !== "undefined") t.priority = priority;
  save(); render();
}

/* ========= Filters & Sort ========= */
function getFilteredSorted() {
  const q = searchEl.value.trim().toLowerCase();
  const fs = filterStatusEl.value;     // all|pending|completed
  const fp = filterPriorityEl.value;   // all|high|normal|low
  const sort = sortByEl.value;

  let arr = tasks.filter(t => t.title.toLowerCase().includes(q));
  if (fs !== "all") arr = arr.filter(t => (fs === "completed" ? t.completed : !t.completed));
  if (fp !== "all") arr = arr.filter(t => t.priority === fp);

  const cmp = {
    "created-desc": (a,b) => b.createdAt - a.createdAt,
    "created-asc":  (a,b) => a.createdAt - b.createdAt,
    "due-asc":      (a,b) => (a.due || "9999-12-31").localeCompare(b.due || "9999-12-31"),
    "due-desc":     (a,b) => (b.due || "0000-01-01").localeCompare(a.due || "0000-01-01"),
    "priority-desc":(a,b) => priorityScore(b.priority) - priorityScore(a.priority),
    "priority-asc": (a,b) => priorityScore(a.priority) - priorityScore(b.priority),
  }[sort] || ((a,b)=> b.order - a.order);

  arr.sort(cmp);
  return arr;
}

/* ========= Render ========= */
function render() {
  // Stats
  const total = tasks.length;
  const completed = tasks.filter(t => t.completed).length;
  const pending = total - completed;
  countTotal.textContent = total;
  countPending.textContent = pending;
  countCompleted.textContent = completed;
  progressEl.style.width = total ? `${(completed/total)*100}%` : "0%";

  // List
  listEl.innerHTML = "";
  const view = getFilteredSorted();
  if (!view.length) {
    const li = document.createElement("li");
    li.className = "item";
    li.innerHTML = `<div class="title">No tasks match your filters.</div>`;
    listEl.append(li);
    return;
  }

  for (const t of view) {
    const li = document.createElement("li");
    li.className = "item" + (t.completed ? " completed" : "");
    li.draggable = true;
    li.dataset.id = t.id;

    li.innerHTML = `
      <div class="handle" title="Drag to reorder">⠿</div>
      <input class="checkbox" type="checkbox" ${t.completed ? "checked" : ""} aria-label="Complete task">
      <div class="title" data-id="${t.id}">
        <span class="title-text">${escapeHTML(t.title)}</span>
      </div>
      <div class="meta">
        <span class="badge ${t.priority === "high" ? "high": t.priority === "low" ? "low": ""}">${t.priority}</span>
        <input type="date" class="due-input" value="${t.due || ""}" title="Due date">
      </div>
      <div class="actions">
        <button class="icon-btn edit" title="Edit">✎</button>
        <button class="icon-btn del" title="Delete">🗑</button>
      </div>
    `;

    // Checkbox
    li.querySelector(".checkbox").addEventListener("change", () => toggleTask(t.id));

    // Edit inline title
    li.querySelector(".edit").addEventListener("click", () => beginEdit(li, t));
    li.querySelector(".title").addEventListener("dblclick", () => beginEdit(li, t));

    // Delete
    li.querySelector(".del").addEventListener("click", () => deleteTask(t.id));

    // Due changes
    li.querySelector(".due-input").addEventListener("change", (e) => {
      updateMeta(t.id, { due: e.target.value });
    });

    // Priority cycle on badge click
    li.querySelector(".badge").addEventListener("click", (e) => {
      const next = cyclePriority(t.priority);
      updateMeta(t.id, { priority: next });
      toast(`Priority: ${next}`);
    });

    // Drag & drop
    wireDrag(li);

    listEl.append(li);
  }
}

function escapeHTML(str) {
  return str.replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]));
}

function cyclePriority(p) {
  if (p === "normal") return "high";
  if (p === "high") return "low";
  return "normal";
}

/* ========= Inline Edit ========= */
function beginEdit(li, task) {
  const wrap = li.querySelector(".title");
  if (wrap.classList.contains("editing")) return;
  wrap.classList.add("editing");
  const input = document.createElement("input");
  input.value = task.title;
  wrap.innerHTML = "";
  wrap.append(input);
  input.focus();
  input.setSelectionRange(task.title.length, task.title.length);

  function done(cancel=false) {
    wrap.classList.remove("editing");
    if (!cancel && input.value.trim()) updateTitle(task.id, input.value);
    else render();
  }
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") done(false);
    if (e.key === "Escape") done(true);
  });
  input.addEventListener("blur", () => done(false));
}

/* ========= Drag & Drop ========= */
let dragId = null;
function wireDrag(li) {
  li.addEventListener("dragstart", () => {
    dragId = li.dataset.id;
    li.classList.add("dragging");
  });
  li.addEventListener("dragend", () => {
    dragId = null;
    li.classList.remove("dragging");
    save();
    render();
  });
  li.addEventListener("dragover", (e) => {
    e.preventDefault();
    const over = e.currentTarget;
    if (over.dataset.id === dragId) return;
    over.classList.add("over");

    const draggingIndex = tasks.findIndex(t => t.id === dragId);
    const overIndex = tasks.findIndex(t => t.id === over.dataset.id);
    if (draggingIndex === -1 || overIndex === -1) return;

    // Swap order values to visually reorder
    const temp = tasks[draggingIndex].order;
    tasks[draggingIndex].order = tasks[overIndex].order + (draggingIndex < overIndex ? -1 : +1);
    // Normalize order to keep numbers sane
    normalizeOrder();
    save();
    render();
  });
  li.addEventListener("dragleave", (e) => e.currentTarget.classList.remove("over"));
}
function normalizeOrder() {
  // Sort by order desc, then reassign descending numbers
  tasks.sort((a,b)=> b.order - a.order);
  let base = Date.now();
  for (const t of tasks) { t.order = base--; }
}

/* ========= Background Parallax ========= */
const parallax = (e) => {
  const cx = (e.clientX / window.innerWidth) - 0.5;
  const cy = (e.clientY / window.innerHeight) - 0.5;
  $$(".bg-blob").forEach((el, i) => {
    const k = (i+1) * 6;
    el.style.transform = `translate3d(${cx*k}vmin, ${cy*(-k)}vmin, 0)`;
  });
};
window.addEventListener("mousemove", parallax);

/* ========= Events ========= */
addForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const title = titleEl.value;
  if (!title.trim()) return toast("Please enter a task");
  addTask({ title, due: dueEl.value, priority: priorityEl.value });
  addForm.reset();
  titleEl.focus();
});
searchEl.addEventListener("input", render);
filterStatusEl.addEventListener("change", render);
filterPriorityEl.addEventListener("change", render);
sortByEl.addEventListener("change", render);

clearAllBtn.addEventListener("click", () => {
  if (!tasks.length) return;
  if (confirm("Clear all tasks? This cannot be undone.")) {
    tasks = [];
    save(); render(); toast("Cleared");
  }
});

/* ========= Export / Import ========= */
exportBtn.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  exportBtn.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast("Exported tasks.json");
});

importInput.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!Array.isArray(data)) throw new Error("Invalid file");
    // Minimal validation
    tasks = data.map(d => ({
      id: d.id || uid(),
      title: String(d.title || "").slice(0, 300),
      due: d.due || "",
      priority: ["high","normal","low"].includes(d.priority) ? d.priority : "normal",
      completed: !!d.completed,
      createdAt: d.createdAt || Date.now(),
      order: d.order || Date.now()
    }));
    save(); render(); toast("Imported");
    importInput.value = "";
  } catch (err) {
    console.error(err);
    toast("Import failed");
  }
});

/* ========= Init ========= */
(function init() {
  yearEl.textContent = new Date().getFullYear();
  if (!Array.isArray(tasks)) tasks = [];
  render();
})();
