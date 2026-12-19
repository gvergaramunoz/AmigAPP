import { loginWithGoogle, logoutUser, watchAuth, subscribeUserData, saveUserData } from "./firebase.js";
import { state, MOOD_META, loadLocalTheme, applyTheme } from "./state.js";
import { renderCharts } from "./charts.js";
import { renderReport, buildReportText, buildGoogleCalendarUrl } from "./report.js";

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 2500);
}

function setSyncStatus(text) {
  const badge = $("sync-badge");
  if (badge) badge.textContent = text;
}

function renderHistory() {
  const q = $("search-input").value.toLowerCase();
  const fMood = $("filter-mood").value;
  const list = state.entries
    .filter((e) => (fMood === "all" || e.mood === fMood))
    .filter((e) => !q || (e.note || "").toLowerCase().includes(q) || (e.tags || []).some((t) => t.toLowerCase().includes(q)))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  $("history-list").innerHTML = list.length
    ? list.map((e) => {
        const m = MOOD_META[e.mood] || MOOD_META.meh;
        const dt = new Date(e.createdAt).toLocaleString("es-CL", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
        const tags = (e.tags || []).map((t) => `<span class="tag-chip">${t}</span>`).join("");
        return `
          <div class="entry-item">
            <div>
              <div class="entry-meta">${dt} · ${m.emoji} ${m.label} · Intensidad ${e.intensity}/10</div>
              <p class="entry-note">${e.note || "(Sin nota)"}</p>
              <div>${tags}</div>
            </div>
            <button class="btn-danger" data-delete-id="${e.id}">Borrar</button>
          </div>`;
      }).join("")
    : `<p class="entry-meta">No hay registros que coincidan.</p>`;

  document.querySelectorAll("[data-delete-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.pendingDeleteId = btn.dataset.deleteId;
      $("confirm-modal").classList.add("open");
    });
  });
}

function renderSession() {
  const s = state.nextSession;
  const badge = $("session-countdown");
  const title = $("session-title");
  const meta = $("session-meta");
  const gcal = $("gcal-link-btn");

  if (!s || !s.date) {
    badge.textContent = "Sin programar";
    title.textContent = "Aún no tienes una sesión agendada";
    meta.textContent = "Programa tu próxima consulta para llevar el conteo de días y preparar tu reporte.";
    gcal.classList.add("hidden");
    return;
  }

  const target = new Date(`${s.date}T${s.time || "09:00"}`);
  const diffDays = Math.ceil((target.setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
  badge.textContent = diffDays === 0 ? "Hoy" : diffDays === 1 ? "Mañana" : diffDays > 1 ? `En ${diffDays} días` : "Pasada";

  const formattedDate = new Date(`${s.date}T${s.time || "09:00"}`).toLocaleString("es-CL", {
    weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit"
  });
  title.textContent = formattedDate;
  meta.textContent = `${s.mode === "online" ? "Online" : "Presencial"}${s.note ? " · " + s.note : ""}`;

  const url = buildGoogleCalendarUrl(s);
  if (url) { gcal.href = url; gcal.classList.remove("hidden"); } else { gcal.classList.add("hidden"); }
}

function renderAll() {
  renderHistory();
  renderSession();
  renderCharts(state.entries);
  renderReport(state.entries, $("report-range").value, state.user?.displayName);
}

async function persist() {
  if (!state.user) return;
  setSyncStatus("Guardando...");
  await saveUserData(state.user.uid, { entries: state.entries, nextSession: state.nextSession });
  setSyncStatus("Sincronizado");
}

// Theme initialization & toggles
applyTheme(loadLocalTheme());
["theme-toggle-btn", "login-theme-btn"].forEach((id) => {
  $(id).addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light";
    applyTheme(next);
    renderCharts(state.entries);
  });
});

// Auth listeners
$("google-login-btn").addEventListener("click", async () => {
  try {
    $("login-error").classList.add("hidden");
    await loginWithGoogle();
  } catch (err) {
    $("login-error").textContent = "Error al iniciar sesión: " + err.message;
    $("login-error").classList.remove("hidden");
  }
});

$("logout-btn").addEventListener("click", async () => {
  if (state.unsubscribe) state.unsubscribe();
  await logoutUser();
});

watchAuth((user) => {
  state.user = user;
  if (!user) {
    $("login-screen").classList.remove("hidden");
    $("app-shell").classList.add("hidden");
    return;
  }
  $("login-screen").classList.add("hidden");
  $("app-shell").classList.remove("hidden");
  $("user-name").textContent = user.displayName || user.email;
  if (user.photoURL) { $("user-avatar").src = user.photoURL; $("user-avatar").classList.remove("hidden"); }

  setSyncStatus("Conectando...");
  state.unsubscribe = subscribeUserData(
    user.uid,
    (data) => {
      state.entries = Array.isArray(data.entries) ? data.entries : [];
      state.nextSession = data.nextSession || null;
      setSyncStatus("Sincronizado");
      renderAll();
    },
    (err) => {
      setSyncStatus("Error de sync");
      showToast("Error al leer Firestore: " + err.message);
    }
  );
});

// Tabs
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    $(`tab-${btn.dataset.tab}`).classList.add("active");
    if (btn.dataset.tab === "trends") renderCharts(state.entries);
    if (btn.dataset.tab === "report") renderReport(state.entries, $("report-range").value, state.user?.displayName);
  });
});

$("go-report-btn").addEventListener("click", () => {
  document.querySelector('.tab-btn[data-tab="report"]').click();
});

// Mood & tags
document.querySelectorAll(".mood-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".mood-btn").forEach((b) => b.classList.remove("selected"));
    btn.classList.add("selected");
    state.selectedMood = btn.dataset.mood;
  });
});
document.querySelector('.mood-btn[data-mood="feliz"]').classList.add("selected");

$("intensity-range").addEventListener("input", (e) => { $("intensity-val").textContent = e.target.value; });

document.querySelectorAll(".tag-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const t = btn.dataset.tag;
    if (state.selectedTags.has(t)) { state.selectedTags.delete(t); btn.classList.remove("selected"); }
    else { state.selectedTags.add(t); btn.classList.add("selected"); }
  });
});

// Save Entry
$("save-entry-btn").addEventListener("click", async () => {
  const entry = {
    id: crypto.randomUUID(),
    mood: state.selectedMood,
    intensity: Number($("intensity-range").value),
    tags: Array.from(state.selectedTags),
    note: $("note-input").value.trim(),
    createdAt: new Date().toISOString()
  };
  state.entries.unshift(entry);
  $("note-input").value = "";
  state.selectedTags.clear();
  document.querySelectorAll(".tag-btn").forEach((b) => b.classList.remove("selected"));
  await persist();
  renderAll();
  showToast("Registro guardado");
});

// History search/filter & backup
$("search-input").addEventListener("input", renderHistory);
$("filter-mood").addEventListener("change", renderHistory);

$("export-json-btn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ entries: state.entries, nextSession: state.nextSession }, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `amigapp-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
});

$("import-json-input").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (Array.isArray(data.entries)) state.entries = data.entries;
    if (data.nextSession !== undefined) state.nextSession = data.nextSession;
    await persist();
    renderAll();
    showToast("Respaldo importado");
  } catch {
    showToast("Archivo JSON inválido");
  }
});

// Delete modal
$("confirm-cancel-btn").addEventListener("click", () => { state.pendingDeleteId = null; $("confirm-modal").classList.remove("open"); });
$("confirm-ok-btn").addEventListener("click", async () => {
  state.entries = state.entries.filter((e) => e.id !== state.pendingDeleteId);
  state.pendingDeleteId = null;
  $("confirm-modal").classList.remove("open");
  await persist();
  renderAll();
  showToast("Registro eliminado");
});

// Session modal
$("edit-session-btn").addEventListener("click", () => {
  const s = state.nextSession || {};
  $("session-date-input").value = s.date || "";
  $("session-time-input").value = s.time || "";
  $("session-mode-input").value = s.mode || "online";
  $("session-link-input").value = s.link || "";
  $("session-note-input").value = s.note || "";
  $("session-modal").classList.add("open");
});
$("session-cancel-btn").addEventListener("click", () => $("session-modal").classList.remove("open"));
$("session-clear-btn").addEventListener("click", async () => {
  state.nextSession = null;
  $("session-modal").classList.remove("open");
  await persist();
  renderSession();
  showToast("Sesión eliminada");
});
$("session-save-btn").addEventListener("click", async () => {
  state.nextSession = {
    date: $("session-date-input").value,
    time: $("session-time-input").value,
    mode: $("session-mode-input").value,
    link: $("session-link-input").value.trim(),
    note: $("session-note-input").value.trim()
  };
  $("session-modal").classList.remove("open");
  await persist();
  renderSession();
  showToast("Sesión guardada");
});

// Report controls
$("report-range").addEventListener("change", () => renderReport(state.entries, $("report-range").value, state.user?.displayName));
$("copy-report-btn").addEventListener("click", async () => {
  const text = buildReportText(state.entries, $("report-range").value, state.user?.displayName);
  await navigator.clipboard.writeText(text);
  showToast("Resumen copiado");
});
$("print-report-btn").addEventListener("click", () => window.print());