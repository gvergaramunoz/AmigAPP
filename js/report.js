import { MOOD_META } from "./state.js";

export function filterByRange(entries, range) {
  if (range === "all") return [...entries];
  const days = Number(range);
  const cutoff = Date.now() - days * 86400000;
  return entries.filter((e) => new Date(e.createdAt).getTime() >= cutoff);
}

export function renderReport(entries, range, userName) {
  const list = filterByRange(entries, range).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const metaEl = document.getElementById("report-meta");
  const statsEl = document.getElementById("report-stats");
  const entriesEl = document.getElementById("report-entries");

  const label = range === "all" ? "Todo el historial" : `Últimos ${range} días`;
  metaEl.textContent = `Paciente: ${userName || "Usuario"} · Período: ${label} · Generado: ${new Date().toLocaleDateString("es-CL")}`;

  const avg = list.length ? (list.reduce((s, e) => s + Number(e.intensity), 0) / list.length).toFixed(1) : "0.0";
  const counts = {};
  list.forEach((e) => { counts[e.mood] = (counts[e.mood] || 0) + 1; });
  const topMoodKey = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
  const topMoodLabel = topMoodKey ? `${MOOD_META[topMoodKey].emoji} ${MOOD_META[topMoodKey].label}` : "—";

  statsEl.innerHTML = `
    <div class="stat-box"><div class="stat-val">${list.length}</div><div class="stat-lbl">Registros</div></div>
    <div class="stat-box"><div class="stat-val">${avg}/10</div><div class="stat-lbl">Intensidad promedio</div></div>
    <div class="stat-box"><div class="stat-val">${topMoodLabel}</div><div class="stat-lbl">Ánimo predominante</div></div>
  `;

  entriesEl.innerHTML = list.length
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
          </div>`;
      }).join("")
    : `<p class="entry-meta">No hay registros en este período.</p>`;
}

export function buildReportText(entries, range, userName) {
  const list = filterByRange(entries, range).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const lines = [
    `AmigAPP — Reporte de Seguimiento Emocional`,
    `Paciente: ${userName || "Usuario"}`,
    `Registros: ${list.length}`,
    `---`
  ];
  list.forEach((e) => {
    const m = MOOD_META[e.mood] || MOOD_META.meh;
    const dt = new Date(e.createdAt).toLocaleDateString("es-CL");
    lines.push(`[${dt}] ${m.label} (${e.intensity}/10) ${(e.tags || []).join(", ")} — ${e.note || ""}`);
  });
  return lines.join("\n");
}

export function buildGoogleCalendarUrl(session) {
  if (!session || !session.date || !session.time) return null;
  const start = new Date(`${session.date}T${session.time}`);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const fmt = (d) => d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: "Sesión de Psicología (AmigAPP)",
    dates: `${fmt(start)}/${fmt(end)}`,
    details: session.note || "Revisar reporte en AmigAPP",
    location: session.link || (session.mode === "online" ? "Online" : "Presencial")
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}