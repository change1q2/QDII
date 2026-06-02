const rowsEl = document.getElementById("resultRows");
const refreshBtn = document.getElementById("refreshBtn");
const updatedAtEl = document.getElementById("updatedAt");
const cycleInfoEl = document.getElementById("cycleInfo");
const metricCountEl = document.getElementById("metricCount");
const metricMaxEl = document.getElementById("metricMax");
const metricAlertsEl = document.getElementById("metricAlerts");
const metricSourceEl = document.getElementById("metricSource");
const searchInput = document.getElementById("searchInput");

let latestResults = [];
let latestPayload = null;
const STORAGE_KEY = "qdii-dashboard-edits-v1";

function loadEdits() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

function saveEdits(edits) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(edits));
}

function updateEdit(code, patch) {
  const edits = loadEdits();
  edits[code] = { ...(edits[code] || {}), ...patch };
  saveEdits(edits);
}

function positionDisplay(item, edits) {
  const saved = edits[item.etf_code]?.position;
  if (saved !== undefined && saved !== "") return `${Number(saved).toFixed(2)}%`;
  if (item.position > 0) return pct(item.position);
  return "--";
}
function pct(value) {
  return `${(Number(value) * 100).toFixed(2)}%`;
}

function num(value, digits = 4) {
  return Number(value).toFixed(digits);
}

function rateClass(item) {
  if (Math.abs(item.premium_rate) >= item.threshold) return "watch";
  return item.premium_rate >= 0 ? "up" : "down";
}

function scoreClass(score) {
  if (score >= 40) return "high";
  if (score >= 15) return "mid";
  return "low";
}

function renderSnapshot(payload) {
  latestPayload = payload;
  const assetOrder = { "权益类": 0, "商品类": 1, "债权类": 2 };
  latestResults = payload.results || [];
  const edits = loadEdits();
  const query = searchInput.value.trim().toLowerCase();
  const results = latestResults.filter((item) => {
    if (!query) return true;
    const fields = [
      item.etf_code,
      item.index,
      item.asset_class,
      item.title,
      item.us_symbol,
      item.etf_name,
      String(item.score),
      pct(item.premium_rate),
    ];
    return fields.some((field) => String(field || "").toLowerCase().includes(query));
  }).sort((a, b) => {
    const classRank = (assetOrder[a.asset_class] ?? 99) - (assetOrder[b.asset_class] ?? 99);
    if (classRank !== 0) return classRank;
    return b.score - a.score;
  });
  rowsEl.innerHTML = results.map((item) => `
    <tr>
      <td><strong>${item.etf_code}</strong></td>
      <td>${item.index}</td>
      <td><span class="asset ${item.asset_class === "商品类" ? "commodity" : item.asset_class === "债权类" ? "bond" : "equity"}">${item.asset_class}</span></td>
      <td class="title-cell">${item.title}</td>
      <td>${item.us_symbol}</td>
      <td>${num(item.lof_limit, 2)}</td>
      <td>${num(item.estimated_nav)}</td>
      <td>
        <div class="position-cell" data-code="${item.etf_code}" data-default="${item.position > 0 ? (item.position * 100).toFixed(2) : ""}">
          <span class="position-value">${positionDisplay(item, edits)}</span>
          <button class="icon-btn edit-position" type="button" title="编辑仓位" aria-label="${item.etf_code} 编辑仓位">编辑</button>
        </div>
      </td>
      <td>${num(item.etf_price)}</td>
      <td>${pct(item.us_change)}</td>
      <td><span class="rate ${rateClass(item)}">${pct(item.premium_rate)}</span></td>
      <td>
        <div class="arb-control">
          <select
            class="arb-select"
            data-code="${item.etf_code}"
            aria-label="${item.etf_code} 可否套利"
            style="background-color:${edits[item.etf_code]?.arbitrageColor || ""}"
          >
            ${["不可", "可以", "观察", "停止"].map((option) => {
              const value = edits[item.etf_code]?.arbitrage || (Math.abs(item.premium_rate) >= item.threshold ? "观察" : "不可");
            return `<option value="${option}" ${value === option ? "selected" : ""}>${option}</option>`;
            }).join("")}
          </select>
          <input
            class="arb-color"
            type="color"
            value="${edits[item.etf_code]?.arbitrageColor || "#ffffff"}"
            data-code="${item.etf_code}"
            title="自定义颜色"
            aria-label="${item.etf_code} 套利状态颜色"
          >
        </div>
      </td>
      <td><span class="score ${scoreClass(item.score)}">${num(item.score, 2)}</span></td>
    </tr>
  `).join("");

  const max = results.reduce((best, item) => Math.max(best, item.premium_rate), -Infinity);
  const alerts = results.filter((item) => Math.abs(item.premium_rate) >= item.threshold).length;
  metricCountEl.textContent = results.length;
  metricMaxEl.textContent = Number.isFinite(max) ? pct(max) : "--";
  metricAlertsEl.textContent = alerts;
  metricSourceEl.textContent = payload.data_source === "live" ? "Live" : "Mock";

  const timestamp = results[0]?.timestamp || new Date().toISOString();
  updatedAtEl.textContent = new Date(timestamp).toLocaleString("zh-CN", { hour12: false });
  cycleInfoEl.textContent = `${payload.refresh_interval}s`;
}

function rerenderCurrent() {
  if (latestPayload) renderSnapshot(latestPayload);
}

async function loadDashboard() {
  refreshBtn.disabled = true;
  try {
    const snapshot = await fetch("/api/snapshot").then((response) => response.json());
    renderSnapshot(snapshot);
  } finally {
    refreshBtn.disabled = false;
  }
}

refreshBtn.addEventListener("click", loadDashboard);
searchInput.addEventListener("input", rerenderCurrent);
rowsEl.addEventListener("input", (event) => {
  if (event.target.classList.contains("arb-color")) {
    updateEdit(event.target.dataset.code, { arbitrageColor: event.target.value });
    const select = event.target.closest(".arb-control")?.querySelector(".arb-select");
    if (select) select.style.backgroundColor = event.target.value;
  }
});
rowsEl.addEventListener("change", (event) => {
  if (event.target.classList.contains("arb-select")) {
    updateEdit(event.target.dataset.code, { arbitrage: event.target.value });
  }
});
rowsEl.addEventListener("click", (event) => {
  const editButton = event.target.closest(".edit-position");
  if (!editButton) return;
  const cell = editButton.closest(".position-cell");
  const code = cell.dataset.code;
  const edits = loadEdits();
  const currentValue = edits[code]?.position ?? cell.dataset.default ?? "";
  cell.innerHTML = `
    <input
      class="position-input"
      type="number"
      min="0"
      step="0.01"
      value="${currentValue}"
      data-code="${code}"
      aria-label="${code} 仓位"
    >
  `;
  cell.querySelector(".position-input").focus();
});
rowsEl.addEventListener("keydown", (event) => {
  if (!event.target.classList.contains("position-input") || event.key !== "Enter") return;
  const input = event.target;
  const code = input.dataset.code;
  updateEdit(code, { position: input.value });
  rerenderCurrent();
});

loadDashboard();
