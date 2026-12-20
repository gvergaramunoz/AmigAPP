import { loginWithGoogle, logoutUser, watchAuth, subscribeUserData, saveUserData } from "./firebase.js";
import { state, MOOD_META, loadLocalTheme, applyTheme } from "./state.js";
import { renderCharts } from "./charts.js";
import { renderReport, buildReportText, buildGoogleCalendarUrl } from "./report.js";

const $ = (id) => document.getElementById(id);

async function showToast(msg) {
  const toast = document.createElement("ion-toast");
  toast.message = msg;
  toast.duration = 2000;
  toast.position = "bottom";
  document.body.appendChild(toast);
  await toast.present();
}

function setSyncStatus(text) {
  const badge = $("sync-badge");
  if (badge) badge.textContent = text;
}

function getEffectiveName() {
  return state.profile?.nickname?.trim() || state.user?.displayName || state.user?.email || "Usuario";
}

function renderProfile() {
  if (!state.user) return;
  const effectiveName = getEffectiveName();
  if ($("profile-display-name")) $("profile-display-name").textContent = effectiveName;
  if ($("profile-email")) $("profile-email").textContent = state.user.email || "";
  if ($("drawer-name")) $("drawer-name").textContent = effectiveName;
  if ($("drawer-email")) $("drawer-email").textContent = state.user.email || "";

  if (state.user.photoURL) {
    if ($("profile-avatar")) {
      $("profile-avatar").src = state.user.photoURL;
      $("profile-avatar").classList.remove("hidden");
    }
    if ($("drawer-avatar")) {
      $("drawer-avatar").src = state.user.photoURL;
      $("drawer-avatar").classList.remove("hidden");
    }
  }

  if ($("profile-nickname")) $("profile-nickname").value = state.profile?.nickname || "";
  if ($("profile-psychologist")) $("profile-psychologist").value = state.profile?.psychologist || "";

  // KPIs opcionales
  if ($("profile-stat-total")) $("profile-stat-total").textContent = state.entries.length;

  const counts = {};
  state.entries.forEach((e) => { counts[e.mood] = (counts[e.mood] || 0) + 1; });
  const topKey = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
  if ($("profile-stat-mood")) {
    $("profile-stat-mood").textContent = topKey ? `${MOOD_META[topKey].emoji} ${MOOD_META[topKey].label}` : "—";
  }

  if ($("profile-stat-last")) {
    if (state.entries.length) {
      const latest = [...state.entries].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
      $("profile-stat-last").textContent = new Date(latest.createdAt).toLocaleDateString("es-CL", { day: "2-digit", month: "short" });
    } else {
      $("profile-stat-last").textContent = "—";
    }
  }
}

function renderHistory() {
  const listEl = $("history-list");
  if (!listEl) return;

  const q = ($("search-input")?.value || "").toLowerCase();
  const fMood = $("filter-mood")?.value || "all";

  const list = state.entries
    .filter((e) => (fMood === "all" || e.mood === fMood))
    .filter((e) => !q || (e.note || "").toLowerCase().includes(q) || (e.tags || []).some((t) => t.toLowerCase().includes(q)))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  listEl.innerHTML = list.length
    ? list.map((e) => {
      const m = MOOD_META[e.mood] || MOOD_META.meh;
      const dt = new Date(e.createdAt).toLocaleString("es-CL", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
      const tags = (e.tags || []).map((t) => `<ion-chip size="small" outline="true"><ion-label>${t}</ion-label></ion-chip>`).join("");
      return `
          <ion-card>
            <ion-card-header>
              <ion-card-subtitle>${dt} · Intensidad ${e.intensity}/10</ion-card-subtitle>
              <ion-card-title>${m.emoji} ${m.label}</ion-card-title>
            </ion-card-header>
            <ion-card-content>
              <p style="margin-bottom: 8px;">${e.note || "(Sin nota)"}</p>
              <div style="margin-bottom: 8px;">${tags}</div>
              <ion-button size="small" fill="clear" color="danger" data-delete-id="${e.id}">
                Borrar
              </ion-button>
            </ion-card-content>
          </ion-card>`;
    }).join("")
    : `<p style="opacity: 0.7; text-align: center; margin-top: 24px;">No hay registros que coincidan.</p>`;

  listEl.querySelectorAll("[data-delete-id]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.deleteId;
      if ($("confirm-modal")) {
        state.pendingDeleteId = id;
        $("confirm-modal").classList.add("open");
      } else {
        if (confirm("¿Borrar este registro?")) {
          state.entries = state.entries.filter((e) => e.id !== id);
          await persist();
          renderAll();
          showToast("Registro eliminado");
        }
      }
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
    if (badge) badge.textContent = "Sin programar";
    if (title) title.textContent = "Sin programar";
    if (meta) meta.textContent = "Agenda tu próxima consulta para llevar el conteo.";
    gcal?.classList.add("hidden");
    return;
  }

  const target = new Date(`${s.date}T${s.time || "09:00"}`);
  const diffDays = Math.ceil((target.setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
  if (badge) badge.textContent = diffDays === 0 ? "Hoy" : diffDays === 1 ? "Mañana" : diffDays > 1 ? `En ${diffDays} días` : "Pasada";

  const formattedDate = new Date(`${s.date}T${s.time || "09:00"}`).toLocaleString("es-CL", {
    weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit"
  });
  if (title) title.textContent = formattedDate;
  if (meta) meta.textContent = `${s.mode === "online" ? "Online" : "Presencial"}${s.note ? " · " + s.note : ""}`;

  const url = buildGoogleCalendarUrl(s);
  if (gcal) {
    if (url) { gcal.href = url; gcal.classList.remove("hidden"); }
    else { gcal.classList.add("hidden"); }
  }
}

function renderAll() {
  renderProfile();
  renderHistory();
  renderSession();
  const range = $("report-range")?.value || "all";
  renderReport(state.entries, range, getEffectiveName());
  if ($("moodChart") && $("intensityChart")) {
    renderCharts(state.entries);
  }
}

async function persist() {
  if (!state.user) return;
  setSyncStatus("Guardando...");
  await saveUserData(state.user.uid, {
    entries: state.entries,
    nextSession: state.nextSession,
    profile: state.profile || {}
  });
  setSyncStatus("Sincronizado");
}

function toggleTheme() {
  const next = document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light";
  applyTheme(next);
  if ($("moodChart")) renderCharts(state.entries);
}

// Theme init
applyTheme(loadLocalTheme());
["theme-toggle-btn", "login-theme-btn", "profile-theme-btn"].forEach((id) => {
  $(id)?.addEventListener("click", toggleTheme);
});

// Auth listeners
$("google-login-btn")?.addEventListener("click", async () => {
  try {
    $("login-error")?.classList.add("hidden");
    await loginWithGoogle();
  } catch (err) {
    if ($("login-error")) {
      $("login-error").textContent = "Error al iniciar sesión: " + err.message;
      $("login-error").classList.remove("hidden");
    }
  }
});

$("logout-btn")?.addEventListener("click", async () => {
  if (state.unsubscribe) state.unsubscribe();
  await logoutUser();
});

watchAuth((user) => {
  state.user = user;
  if (!user) {
    $("login-screen")?.classList.remove("hidden");
    $("app-shell")?.classList.add("hidden");
    return;
  }
  $("login-screen")?.classList.add("hidden");
  $("app-shell")?.classList.remove("hidden");

  setSyncStatus("Conectando...");
  state.unsubscribe = subscribeUserData(
    user.uid,
    (data) => {
      state.entries = Array.isArray(data.entries) ? data.entries : [];
      state.nextSession = data.nextSession || null;
      state.profile = data.profile || {};
      setSyncStatus("Sincronizado");
      renderAll();
    },
    (err) => {
      setSyncStatus("Error de sync");
      showToast("Error al leer Firestore: " + err.message);
    }
  );
});

// Refrescar gráficos y reporte al cambiar de pestaña en Ionic
document.querySelector("ion-tabs")?.addEventListener("ionTabsDidChange", (e) => {
  const tab = e.detail?.tab;
  if (tab === "trends") {
    setTimeout(() => renderCharts(state.entries), 150);
  }
  if (tab === "report") {
    const range = $("report-range")?.value || "all";
    renderReport(state.entries, range, getEffectiveName());
  }
  if (tab === "profile") renderProfile();
  if (tab === "history") renderHistory();
});

// Profile save
$("save-profile-btn")?.addEventListener("click", async () => {
  state.profile = {
    nickname: ($("profile-nickname")?.value || "").trim(),
    psychologist: ($("profile-psychologist")?.value || "").trim()
  };
  await persist();
  renderAll();
  showToast("Perfil actualizado");
});

// Mood & tags
document.querySelectorAll(".mood-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".mood-btn").forEach((b) => {
      b.classList.remove("selected");
      b.setAttribute("fill", "outline");
    });
    btn.classList.add("selected");
    btn.setAttribute("fill", "solid");
    state.selectedMood = btn.dataset.mood;
  });
});

const defaultMoodBtn = document.querySelector('.mood-btn[data-mood="feliz"]');
if (defaultMoodBtn) {
  defaultMoodBtn.classList.add("selected");
  defaultMoodBtn.setAttribute("fill", "solid");
}

$("intensity-range")?.addEventListener("ionInput", (e) => {
  if ($("intensity-val")) $("intensity-val").textContent = e.detail.value;
});

document.querySelectorAll(".tag-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const t = btn.dataset.tag;
    if (state.selectedTags.has(t)) {
      state.selectedTags.delete(t);
      btn.classList.remove("selected");
      btn.removeAttribute("color");
    } else {
      state.selectedTags.add(t);
      btn.classList.add("selected");
      btn.setAttribute("color", "primary");
    }
  });
});

// Save Entry
$("save-entry-btn")?.addEventListener("click", async () => {
  const entry = {
    id: crypto.randomUUID(),
    mood: state.selectedMood || "feliz",
    intensity: Number($("intensity-range")?.value || 5),
    tags: Array.from(state.selectedTags),
    note: ($("note-input")?.value || "").trim(),
    createdAt: new Date().toISOString()
  };
  state.entries.unshift(entry);
  if ($("note-input")) $("note-input").value = "";
  state.selectedTags.clear();
  document.querySelectorAll(".tag-btn").forEach((b) => {
    b.classList.remove("selected");
    b.removeAttribute("color");
  });
  await persist();
  renderAll();
  showToast("Registro guardado");
});

// History search (ion-searchbar usa ionInput)
$("search-input")?.addEventListener("ionInput", renderHistory);
$("search-input")?.addEventListener("ionClear", renderHistory);
$("filter-mood")?.addEventListener("change", renderHistory);

// Report copy
$("report-range")?.addEventListener("change", () => {
  renderReport(state.entries, $("report-range").value, getEffectiveName());
});
$("copy-report-btn")?.addEventListener("click", async () => {
  const range = $("report-range")?.value || "all";
  const text = buildReportText(state.entries, range, getEffectiveName());
  await navigator.clipboard.writeText(text);
  showToast("Resumen copiado");
});