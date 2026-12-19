import { MOOD_META } from "./state.js";

let moodChart = null;
let intensityChart = null;

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function renderCharts(entries) {
  const moodCanvas = document.getElementById("moodChart");
  const intensityCanvas = document.getElementById("intensityChart");
  if (!moodCanvas || !intensityCanvas || typeof Chart === "undefined") return;

  const textColor = cssVar("--chart-text") || "#94a3b8";
  const legendColor = cssVar("--chart-legend") || "#cbd5e1";
  const gridColor = cssVar("--chart-grid") || "rgba(51,65,85,0.4)";

  // 1. Mood distribution
  const counts = { feliz: 0, meh: 0, triste: 0, enojado: 0 };
  entries.forEach((e) => { if (counts[e.mood] !== undefined) counts[e.mood]++; });

  if (moodChart) moodChart.destroy();
  moodChart = new Chart(moodCanvas, {
    type: "doughnut",
    data: {
      labels: Object.keys(counts).map((k) => MOOD_META[k].label),
      datasets: [{
        data: Object.values(counts),
        backgroundColor: Object.keys(counts).map((k) => MOOD_META[k].color),
        borderWidth: 0
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom", labels: { color: legendColor } } }
    }
  });

  // 2. Intensity over time
  const sorted = [...entries].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)).slice(-20);
  if (intensityChart) intensityChart.destroy();
  intensityChart = new Chart(intensityCanvas, {
    type: "line",
    data: {
      labels: sorted.map((e) => new Date(e.createdAt).toLocaleDateString("es-CL", { day: "2-digit", month: "short" })),
      datasets: [{
        label: "Intensidad",
        data: sorted.map((e) => Number(e.intensity)),
        borderColor: "#6366f1",
        backgroundColor: "rgba(99, 102, 241, 0.18)",
        tension: 0.35,
        fill: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { min: 0, max: 10, ticks: { color: textColor }, grid: { color: gridColor } },
        x: { ticks: { color: textColor }, grid: { color: gridColor } }
      },
      plugins: { legend: { labels: { color: legendColor } } }
    }
  });

  // 3. Top triggers
  const triggerCounts = {};
  entries.forEach((e) => (e.tags || []).forEach((t) => { triggerCounts[t] = (triggerCounts[t] || 0) + 1; }));
  const topContainer = document.getElementById("top-triggers");
  if (topContainer) {
    const sortedTriggers = Object.entries(triggerCounts).sort((a, b) => b[1] - a[1]);
    topContainer.innerHTML = sortedTriggers.length
      ? sortedTriggers.map(([t, c]) => `<span class="tag-chip">${t} (${c})</span>`).join("")
      : `<p class="entry-meta">Aún no hay detonantes registrados.</p>`;
  }
}