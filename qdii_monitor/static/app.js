const rowsEl = document.getElementById("resultRows");
const refreshBtn = document.getElementById("refreshBtn");
const updatedAtEl = document.getElementById("updatedAt");
const cycleInfoEl = document.getElementById("cycleInfo");
const metricCountEl = document.getElementById("metricCount");
const metricMaxEl = document.getElementById("metricMax");
const metricAlertsEl = document.getElementById("metricAlerts");
const metricSourceEl = document.getElementById("metricSource");
const searchInput = document.getElementById("searchInput");
const dateFilter = document.getElementById("dateFilter");
const assetFilter = document.getElementById("assetFilter");
const indexFilter = document.getElementById("indexFilter");
const symbolFilter = document.getElementById("symbolFilter");
const arbFilter = document.getElementById("arbFilter");
const newRowBtn = document.getElementById("newRowBtn");

let latestResults = [];
let latestPayload = null;
let editingCode = null;
let sortState = { field: "", direction: "desc" };
const STORAGE_KEY = "qdii-dashboard-edits-v2";
const OLD_STORAGE_KEY = "qdii-dashboard-edits-v1";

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

function getCustomRows(edits) {
  return Array.isArray(edits.__customRows) ? edits.__customRows : [];
}

function saveCustomRows(rows) {
  const edits = loadEdits();
  edits.__customRows = rows;
  saveEdits(edits);
}

function pct(value) {
  return `${(Number(value) * 100).toFixed(2)}%`;
}

function num(value, digits = 4) {
  return Number(value).toFixed(digits);
}

function parsePercent(value) {
  const text = String(value ?? "").replace("%", "").trim();
  if (!text) return 0;
  return Number(text) / 100;
}

function getMergedItem(item, edits) {
  const edit = edits[item.etf_code] || {};
  return {
    ...item,
    etf_code_display: edit.etf_code ?? item.etf_code_display ?? item.etf_code,
    index: edit.index ?? item.index,
    asset_class: edit.asset_class ?? item.asset_class,
    title: edit.title ?? item.title,
    us_symbol: edit.us_symbol ?? item.us_symbol,
    lof_limit: edit.lof_limit ?? item.lof_limit,
    estimated_nav: edit.estimated_nav ?? item.estimated_nav,
    position_percent: edit.position_percent ?? (item.position > 0 ? item.position * 100 : ""),
    etf_price: edit.etf_price ?? item.etf_price,
    us_change: edit.us_change ?? item.us_change,
    premium_rate: edit.premium_rate ?? item.premium_rate,
    arbitrage: edit.arbitrage ?? (Math.abs(item.premium_rate) >= item.threshold ? "观察" : "不可"),
    score: edit.score ?? item.score,
    nav_date: edit.nav_date ?? item.nav_date,
    timestamp: edit.timestamp ?? item.timestamp,
    is_custom: item.is_custom || false,
  };
}

function makeCustomRow() {
  const code = `NEW${Date.now()}`;
  return {
    timestamp: new Date().toISOString().slice(0, 19),
    etf_code: code,
    etf_code_display: code,
    etf_name: "",
    index: "",
    asset_class: "权益类",
    title: "",
    us_symbol: "",
    lof_limit: 0,
    estimated_nav: 0,
    position: 0,
    position_percent: "",
    etf_price: 0,
    us_change: 0,
    premium_rate: 0,
    arbitrage: "不可",
    score: 0,
    threshold: 0.01,
    nav_date: new Date().toISOString().slice(0, 10),
    is_custom: true,
  };
}

function rateClass(item) {
  if (Math.abs(Number(item.premium_rate)) >= item.threshold) return "watch";
  return Number(item.premium_rate) >= 0 ? "up" : "down";
}

function scoreClass(score) {
  if (Number(score) >= 40) return "high";
  if (Number(score) >= 15) return "mid";
  return "low";
}

function assetClassName(value) {
  if (value === "商品类") return "commodity";
  if (value === "债权类") return "bond";
  return "equity";
}

function arbitrageClass(value) {
  if (value === "可以") return "can";
  if (value === "观察") return "watch";
  if (value === "停止") return "stop";
  return "no";
}

function positionRowClass(item) {
  const current = Number(item.position_percent);
  const source = Number(item.position || 0) * 100;
  if (!current || !source) return "";
  if (current > source) return "position-up";
  if (current < source) return "position-down";
  return "position-flat";
}

function positionDisplay(item) {
  const value = Number(item.position_percent);
  if (!value) return "--";
  return `${value.toFixed(2)}%`;
}

function renderDisplayRow(item) {
  return `
    <tr class="${positionRowClass(item)}" data-code="${item.etf_code}">
      <td><strong>${item.etf_code_display}</strong></td>
      <td>${item.index}</td>
      <td><span class="asset ${assetClassName(item.asset_class)}">${item.asset_class}</span></td>
      <td class="title-cell">${item.title}</td>
      <td>${item.us_symbol}</td>
      <td>${num(item.lof_limit, 2)}</td>
      <td>${num(item.estimated_nav)}</td>
      <td><span class="position-value">${positionDisplay(item)}</span></td>
      <td>${num(item.etf_price)}</td>
      <td>${pct(item.us_change)}</td>
      <td><span class="rate ${rateClass(item)}">${pct(item.premium_rate)}</span></td>
      <td><span class="arb-badge ${arbitrageClass(item.arbitrage)}">${item.arbitrage}</span></td>
      <td><span class="score ${scoreClass(item.score)}">${num(item.score, 2)}</span></td>
      <td class="ops-cell">
        <button class="link-btn share-row" type="button" data-code="${item.etf_code}">分享</button>
        <button class="link-btn edit-row" type="button" data-code="${item.etf_code}">编辑</button>
        <button class="link-btn danger delete-row" type="button" data-code="${item.etf_code}">删除</button>
      </td>
    </tr>
  `;
}

function inputCell(name, value, type = "text", extra = "") {
  return `<td><input class="row-input" data-field="${name}" type="${type}" value="${String(value ?? "").replaceAll('"', "&quot;")}" ${extra}></td>`;
}

function renderEditRow(item) {
  return `
    <tr class="editing" data-code="${item.etf_code}">
      ${inputCell("etf_code", item.etf_code_display)}
      ${inputCell("index", item.index)}
      <td>
        <select class="row-input" data-field="asset_class">
          ${["权益类", "商品类", "债权类"].map((value) => `<option value="${value}" ${item.asset_class === value ? "selected" : ""}>${value}</option>`).join("")}
        </select>
      </td>
      ${inputCell("title", item.title)}
      ${inputCell("us_symbol", item.us_symbol)}
      ${inputCell("lof_limit", item.lof_limit, "number", 'step="0.01"')}
      ${inputCell("estimated_nav", item.estimated_nav, "number", 'step="0.0001"')}
      ${inputCell("position_percent", item.position_percent, "number", 'step="0.01" placeholder="百分比"')}
      ${inputCell("etf_price", item.etf_price, "number", 'step="0.0001"')}
      ${inputCell("us_change_percent", Number(item.us_change) * 100, "number", 'step="0.01"')}
      ${inputCell("premium_rate_percent", Number(item.premium_rate) * 100, "number", 'step="0.01"')}
      <td>
        <select class="row-input" data-field="arbitrage">
          ${["不可", "可以", "观察", "停止"].map((value) => `<option value="${value}" ${item.arbitrage === value ? "selected" : ""}>${value}</option>`).join("")}
        </select>
      </td>
      ${inputCell("score", item.score, "number", 'step="0.01"')}
      <td class="ops-cell">
        <button class="link-btn save-row" type="button" data-code="${item.etf_code}">保存</button>
        <button class="link-btn cancel-row" type="button">取消</button>
      </td>
    </tr>
  `;
}

function getVisibleResults(payload) {
  const assetOrder = { "权益类": 0, "商品类": 1, "债权类": 2 };
  const edits = loadEdits();
  latestResults = [...(payload.results || []), ...getCustomRows(edits)];
  const query = searchInput.value.trim().toLowerCase();
  return latestResults
    .filter((item) => !edits[item.etf_code]?.deleted)
    .map((item) => getMergedItem(item, edits))
    .filter((item) => {
      if (!query) return true;
      const fields = [
        item.etf_code_display,
        item.index,
        item.asset_class,
        item.title,
        item.us_symbol,
        item.etf_name,
        item.arbitrage,
        String(item.score),
        pct(item.premium_rate),
      ];
      return fields.some((field) => String(field || "").toLowerCase().includes(query));
    })
    .filter((item) => !dateFilter.value || String(item.nav_date || item.timestamp || "").startsWith(dateFilter.value))
    .filter((item) => !assetFilter.value || item.asset_class === assetFilter.value)
    .filter((item) => !indexFilter.value || item.index === indexFilter.value)
    .filter((item) => !symbolFilter.value || item.us_symbol === symbolFilter.value)
    .filter((item) => !arbFilter.value || item.arbitrage === arbFilter.value)
    .sort((a, b) => {
      if (sortState.field) {
        const direction = sortState.direction === "asc" ? 1 : -1;
        const getters = {
          position: (item) => Number(item.position_percent) || 0,
          score: (item) => Number(item.score) || 0,
          premium: (item) => Number(item.premium_rate) || 0,
        };
        return (getters[sortState.field](a) - getters[sortState.field](b)) * direction;
      }
      const classRank = (assetOrder[a.asset_class] ?? 99) - (assetOrder[b.asset_class] ?? 99);
      if (classRank !== 0) return classRank;
      return Number(b.score) - Number(a.score);
    });
}

function setSelectOptions(select, values) {
  const current = select.value;
  select.innerHTML = `<option value="">全部</option>${values.map((value) => `<option value="${value}">${value}</option>`).join("")}`;
  if (values.includes(current)) select.value = current;
}

function refreshFilterOptions(results) {
  setSelectOptions(assetFilter, [...new Set(results.map((item) => item.asset_class).filter(Boolean))]);
  setSelectOptions(indexFilter, [...new Set(results.map((item) => item.index).filter(Boolean))].sort());
  setSelectOptions(symbolFilter, [...new Set(results.map((item) => item.us_symbol).filter(Boolean))].sort());
}

function renderSnapshot(payload) {
  latestPayload = payload;
  localStorage.removeItem(OLD_STORAGE_KEY);
  const edits = loadEdits();
  const allMerged = [...(payload.results || []), ...getCustomRows(edits)]
    .filter((item) => !edits[item.etf_code]?.deleted)
    .map((item) => getMergedItem(item, edits));
  refreshFilterOptions(allMerged);
  const results = getVisibleResults(payload);
  rowsEl.innerHTML = results.map((item) => editingCode === item.etf_code ? renderEditRow(item) : renderDisplayRow(item)).join("");

  const max = results.reduce((best, item) => Math.max(best, Number(item.premium_rate)), -Infinity);
  const alerts = results.filter((item) => Math.abs(Number(item.premium_rate)) >= item.threshold).length;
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

function saveRow(code) {
  const row = rowsEl.querySelector(`tr[data-code="${code}"]`);
  const patch = {};
  row.querySelectorAll(".row-input").forEach((input) => {
    patch[input.dataset.field] = input.value;
  });
  const patchToSave = {
    etf_code: patch.etf_code,
    index: patch.index,
    asset_class: patch.asset_class,
    title: patch.title,
    us_symbol: patch.us_symbol,
    lof_limit: Number(patch.lof_limit),
    estimated_nav: Number(patch.estimated_nav),
    position_percent: patch.position_percent,
    etf_price: Number(patch.etf_price),
    us_change: parsePercent(patch.us_change_percent),
    premium_rate: parsePercent(patch.premium_rate_percent),
    arbitrage: patch.arbitrage,
    score: Number(patch.score),
  };
  const existing = latestResults.find((entry) => entry.etf_code === code);
  if (existing?.is_custom) {
    const rows = getCustomRows(loadEdits()).map((row) => row.etf_code === code ? { ...row, ...patchToSave, etf_code_display: patch.etf_code } : row);
    saveCustomRows(rows);
  } else {
    updateEdit(code, patchToSave);
  }
  editingCode = null;
  rerenderCurrent();
}

async function shareRow(code) {
  const edits = loadEdits();
  const item = getMergedItem(latestResults.find((entry) => entry.etf_code === code), edits);
  const text = `${item.etf_code_display} ${item.title} ${item.asset_class} ${item.us_symbol} 溢价率${pct(item.premium_rate)} 仓位${positionDisplay(item)} ${item.arbitrage}`;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    window.prompt("复制分享内容", text);
  }
}

refreshBtn.addEventListener("click", loadDashboard);
searchInput.addEventListener("input", rerenderCurrent);
[dateFilter, assetFilter, indexFilter, symbolFilter, arbFilter].forEach((control) => {
  control.addEventListener("change", rerenderCurrent);
});
document.querySelectorAll(".sort-btn").forEach((button) => {
  button.addEventListener("click", () => {
    const field = button.dataset.sort;
    sortState = {
      field,
      direction: sortState.field === field && sortState.direction === "desc" ? "asc" : "desc",
    };
    rerenderCurrent();
  });
});
newRowBtn.addEventListener("click", () => {
  const row = makeCustomRow();
  saveCustomRows([row, ...getCustomRows(loadEdits())]);
  editingCode = row.etf_code;
  rerenderCurrent();
});
rowsEl.addEventListener("click", (event) => {
  const target = event.target;
  const code = target.dataset.code;
  if (target.classList.contains("edit-row")) {
    editingCode = code;
    rerenderCurrent();
  }
  if (target.classList.contains("cancel-row")) {
    editingCode = null;
    rerenderCurrent();
  }
  if (target.classList.contains("save-row")) {
    saveRow(code);
  }
  if (target.classList.contains("delete-row")) {
    const existing = latestResults.find((entry) => entry.etf_code === code);
    if (existing?.is_custom) {
      saveCustomRows(getCustomRows(loadEdits()).filter((row) => row.etf_code !== code));
    } else {
      updateEdit(code, { deleted: true });
    }
    if (editingCode === code) editingCode = null;
    rerenderCurrent();
  }
  if (target.classList.contains("share-row")) {
    shareRow(code);
  }
});

rowsEl.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || !event.target.classList.contains("row-input")) return;
  const code = event.target.closest("tr").dataset.code;
  saveRow(code);
});

loadDashboard();
