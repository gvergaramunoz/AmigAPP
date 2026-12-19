export const MOOD_META = {
  feliz:   { label: "Feliz",   emoji: "😊", color: "#14b8a6" },
  meh:     { label: "Meh",     emoji: "😐", color: "#38bdf8" },
  triste:  { label: "Triste",  emoji: "😢", color: "#f59e0b" },
  enojado: { label: "Enojado", emoji: "😠", color: "#f43f5e" }
};

export const state = {
  user: null,
  entries: [],
  nextSession: null,
  selectedMood: "feliz",
  selectedTags: new Set(),
  pendingDeleteId: null,
  unsubscribe: null
};

export function loadLocalTheme() {
  const saved = localStorage.getItem("amigapp_theme");
  if (saved) return saved;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("amigapp_theme", theme);
  const icon = theme === "light" ? "🌙" : "☀️";
  const b1 = document.getElementById("theme-toggle-btn");
  const b2 = document.getElementById("login-theme-btn");
  if (b1) b1.textContent = icon;
  if (b2) b2.textContent = icon;
}