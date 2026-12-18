// ============================================================
// ANBROS PFO & PCO Record Builder — Core Application Logic
// ============================================================
const STORAGE_SETTINGS_KEY = "anbros_records_settings_v5";
const STORAGE_THEME_KEY    = "anbros_records_theme_v5";
const STORAGE_DATA_PREFIX  = "anbros_records_data_v5_";
const STORAGE_NAME_PREFIX  = "anbros_records_filename_v5_";

// 2D Grid Definition for Smart Arrow Navigation
const COL_GROUPS = [
  ["date", "time", "line"],      // Col 0
  ["prevWoNo", "prevProd"],      // Col 1
  ["nextWoNo", "nextProd"],      // Col 2
  ["powderName"],                // Col 3
  ["lotNo"],                     // Col 4
  ["unitWt1"],                   // Col 5
  ["qty25kg"],                   // Col 6
  ["qtyBag"],                    // Col 7
  ["qtyBin"],                    // Col 8
  ["comp"],                      // Col 9
  ["unitWt2"],                   // Col 10
  ["qtyAfter"],                  // Col 11
  ["pfoLot"],                    // Col 12
  ["remarks"]                    // Col 13
];
const FIELD_ORDER = COL_GROUPS.flat();

// Fields that stay mixed/lowercase (everything else auto-UPPERCASES)
const NON_UPPER_FIELDS = new Set(["remarks", "time", "line", "date"]);

let settings = loadSettings();
let currentFormKey = null; // "pfo" | "pco" | null (Homepage)
let pendingFormKey = null; // Used by Resume/New modal
let rowsData = [];
let templateCache = { pfo: null, pco: null };
let manualFilenameEdited = false;
let activeSettingsTab = "pfo";

// ============================================================
// STORAGE HELPERS
// ============================================================
function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_SETTINGS_KEY) || "null");
    if (!saved) return deepClone(DEFAULT_SETTINGS);
    return {
      pfo: { ...DEFAULT_SETTINGS.pfo, ...(saved.pfo || {}) },
      pco: { ...DEFAULT_SETTINGS.pco, ...(saved.pco || {}) },
      shared: { ...DEFAULT_SETTINGS.shared, ...(saved.shared || {}) }
    };
  } catch {
    return deepClone(DEFAULT_SETTINGS);
  }
}

function saveSettings() {
  localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
  applyFillColor();
}

function getFormSettings(formKey = currentFormKey) {
  return settings[formKey] || settings.pfo;
}

function getTodayStr() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function createEmptyRow(active = false, formKey = currentFormKey) {
  if (!active) {
    return {
      active: false,
      date: "", time: "", line: "",
      prevWoNo: "", prevProd: "",
      nextWoNo: "", nextProd: "",
      powderName: "", lotNo: "",
      unitWt1: "", qty25kg: "", qtyBag: "", qtyBin: "",
      comp: "", compManual: false,
      unitWt2: "", qtyAfter: "",
      pfoLot: "", remarks: ""
    };
  }
  const fs = getFormSettings(formKey);
  return {
    active: true,
    date: getTodayStr(),
    time: "",
    line: "",
    prevWoNo: (fs.woPrefix || "").toUpperCase(),
    prevProd: "",
    nextWoNo: (fs.woPrefix || "").toUpperCase(),
    nextProd: "",
    powderName: (fs.powderName || "").toUpperCase(),
    lotNo: (fs.lotNo || "").toUpperCase(),
    unitWt1: (fs.unitWt || "").toUpperCase(),
    qty25kg: "",
    qtyBag: "",
    qtyBin: "",
    comp: "",
    compManual: false,
    unitWt2: (fs.unitWt || "").toUpperCase(),
    qtyAfter: "",
    pfoLot: (fs.lotPrefix || "").toUpperCase(),
    remarks: fs.remarks || ""
  };
}

function createFreshRows(formKey) {
  return [
    createEmptyRow(true, formKey),
    createEmptyRow(false, formKey),
    createEmptyRow(false, formKey),
    createEmptyRow(false, formKey),
    createEmptyRow(false, formKey)
  ];
}

function loadRowsForForm(formKey) {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_DATA_PREFIX + formKey) || "null");
    if (Array.isArray(saved) && saved.length === 5) return saved;
  } catch {}
  return createFreshRows(formKey);
}

function saveRowsForForm(formKey = currentFormKey) {
  if (!formKey) return;
  localStorage.setItem(STORAGE_DATA_PREFIX + formKey, JSON.stringify(rowsData));
  const fnEl = document.getElementById("fileNameInput");
  if (fnEl) {
    localStorage.setItem(STORAGE_NAME_PREFIX + formKey, JSON.stringify({
      value: fnEl.value,
      manual: manualFilenameEdited
    }));
  }
}

// Check if a form has user-entered edits (not just an untouched fresh row 1)
function getSavedDraftInfo(formKey) {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_DATA_PREFIX + formKey) || "null");
    if (!Array.isArray(saved) || saved.length !== 5) return { hasDraft: false };

    const fs = getFormSettings(formKey);
    const activeRows = saved.filter(r => r.active);
    const lots = extractLotNumbersFromRows(saved, formKey);

    let modified = activeRows.length > 1 || lots.length > 0;
    if (!modified && activeRows.length === 1) {
      const r = activeRows[0];
      if (
        (r.time || "").trim() ||
        (r.line || "").trim() ||
        (r.prevProd || "").trim() ||
        (r.nextProd || "").trim() ||
        (r.qty25kg || "").trim() ||
        (r.qtyBag || "").trim() ||
        (r.qtyBin || "").trim() ||
        (r.qtyAfter || "").trim() ||
        (r.comp || "").trim() ||
        (r.prevWoNo || "").trim().toUpperCase() !== (fs.woPrefix || "").trim().toUpperCase() ||
        (r.nextWoNo || "").trim().toUpperCase() !== (fs.woPrefix || "").trim().toUpperCase() ||
        (r.powderName || "").trim().toUpperCase() !== (fs.powderName || "").trim().toUpperCase() ||
        (r.lotNo || "").trim().toUpperCase() !== (fs.lotNo || "").trim().toUpperCase()
      ) {
        modified = true;
      }
    }

    return {
      hasDraft: modified,
      activeCount: activeRows.length,
      lots
    };
  } catch {
    return { hasDraft: false };
  }
}

function applyFillColor() {
  document.documentElement.style.setProperty("--fill-color", settings.shared.textColor || "#0077D4");
}

function showToast(msg, type = "") {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.className = "toast show " + type;
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => { el.className = "toast"; }, 3400);
}

// ============================================================
// TIME AM/PM & 24-HOUR AUTO-CONVERTER (Format: "10:15 pm")
// ============================================================
function detectAmPm(str) {
  const m = String(str || "").trim().match(/(am|pm)$/i);
  return m ? m[1].toLowerCase() : "";
}

function normalizeTime24To12(raw) {
  let s = String(raw || "").trim();
  if (!s) return "";

  const ampmMatch = s.match(/^(.*?)\s*(am|pm)$/i);
  if (ampmMatch) {
    let base = ampmMatch[1].trim().replace(".", ":");
    const suf = ampmMatch[2].toLowerCase();
    const hm = base.match(/^(\d{1,2}):(\d{2})$/);
    if (hm) {
      let h = parseInt(hm[1], 10);
      if (h > 12 && h <= 23) h = h - 12;
      if (h === 0) h = 12;
      return `${h}:${hm[2]} ${suf}`;
    }
    const m4 = base.match(/^(\d{2})(\d{2})$/);
    if (m4) {
      let h = parseInt(m4[1], 10);
      if (h > 12 && h <= 23) h = h - 12;
      if (h === 0) h = 12;
      return `${h}:${m4[2]} ${suf}`;
    }
    if (/^\d{1,2}$/.test(base)) {
      let h = parseInt(base, 10);
      if (h > 12 && h <= 23) h = h - 12;
      if (h === 0) h = 12;
      return `${h}:00 ${suf}`;
    }
    return `${base} ${suf}`;
  }

  // 24-hour format with colon or dot: "13:00", "13.00", "09:30", "00:15"
  const m24 = s.match(/^(\d{1,2})[.:](\d{2})$/);
  if (m24) {
    const h = parseInt(m24[1], 10);
    const min = m24[2];
    if (h >= 13 && h <= 23) return `${h - 12}:${min} pm`;
    if (h === 0) return `12:${min} am`;
    if (h === 12) return `12:${min} pm`;
    if (m24[1].length === 2 && m24[1].startsWith("0") && h >= 1 && h <= 9) {
      return `${h}:${min} am`;
    }
    return `${h}:${min}`;
  }

  // Compact 4-digit 24-hour format: "1300", "0930"
  const m4 = s.match(/^(\d{2})(\d{2})$/);
  if (m4) {
    const h = parseInt(m4[1], 10);
    const min = m4[2];
    if (h >= 0 && h <= 23 && parseInt(min, 10) <= 59) {
      if (h === 0) return `12:${min} am`;
      if (h < 12) return `${h}:${min} am`;
      if (h === 12) return `12:${min} pm`;
      return `${h - 12}:${min} pm`;
    }
  }

  return s;
}

function applyAmPmToTime(raw, suffix) {
  let s = String(raw || "").trim();
  if (!s) return "";
  s = s.replace(/\s*(am|pm)$/i, "").trim().replace(".", ":");
  const hm = s.match(/^(\d{1,2}):(\d{2})$/);
  if (hm) {
    let h = parseInt(hm[1], 10);
    if (h > 12 && h <= 23) h = h - 12;
    if (h === 0) h = 12;
    s = `${h}:${hm[2]}`;
  } else if (/^(\d{2})(\d{2})$/.test(s)) {
    const m4 = s.match(/^(\d{2})(\d{2})$/);
    let h = parseInt(m4[1], 10);
    if (h > 12 && h <= 23) h = h - 12;
    if (h === 0) h = 12;
    s = `${h}:${m4[2]}`;
  } else if (/^\d{1,2}$/.test(s)) {
    let h = parseInt(s, 10);
    if (h > 12 && h <= 23) h = h - 12;
    if (h === 0) h = 12;
    s = `${h}:00`;
  }
  return `${s} ${suffix.toLowerCase()}`;
}

// ============================================================
// POWDER COMPOSITION (Omits GL / configured prefixes, UPPERCASE)
// ============================================================
function stripIgnoredPrefixes(token) {
  let out = String(token || "").trim().toUpperCase();
  if (!out) return "";
  const list = String(settings.shared.ignorePrefixes || "")
    .split(",")
    .map(p => p.trim())
    .filter(Boolean);

  for (const pref of list) {
    const escPref = pref.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`^${escPref}[\\s\\-_]*`, "i");
    if (re.test(out)) {
      const stripped = out.replace(re, "").trim();
      if (stripped.length > 0) out = stripped;
    }
  }
  return out;
}

function computeComposition(powderName, prevProd) {
  const parts = [];
  const addTokens = (str, stripPrefixes = false) => {
    if (!str) return;
    str.split("+").map(s => s.trim()).filter(Boolean).forEach(rawTok => {
      const tok = (stripPrefixes ? stripIgnoredPrefixes(rawTok) : rawTok).toUpperCase();
      if (!tok) return;
      if (!parts.some(p => p === tok)) parts.push(tok);
    });
  };
  addTokens(powderName, false);
  addTokens(prevProd, true);
  return parts.join(" + ");
}

function stackPlusVertically(str) {
  const clean = (str || "").trim();
  if (!clean) return "";
  if (!clean.includes("+")) return clean;
  return clean.split("+").map(s => s.trim()).filter(Boolean).join("\n+\n");
}

// ============================================================
// LOT NAMING (PFO / PCO) & FLEXIBLE COPY FROM ANY ROW
// ============================================================
function extractLotNumbersFromRows(rows, formKey) {
  const cfg = FORM_CONFIGS[formKey];
  const re = new RegExp(`^${cfg.lotCode}[-\\s]*`, "i");
  const nums = [];
  rows.forEach(r => {
    if (!r.active) return;
    const raw = (r.pfoLot || "").trim().toUpperCase();
    if (!raw) return;
    const stripped = raw.replace(re, "").trim();
    if (stripped.length > 0) nums.push(stripped);
  });
  return nums;
}

function extractCurrentLotNumbers() {
  if (!currentFormKey) return [];
  return extractLotNumbersFromRows(rowsData, currentFormKey);
}

function generateAutoFileName() {
  if (!currentFormKey) return "";
  const cfg = FORM_CONFIGS[currentFormKey];
  const nums = extractCurrentLotNumbers();
  if (nums.length === 0) return "";
  if (nums.length === 1) return `${cfg.filePrefix} - ${cfg.lotCode}-${nums[0]}`;
  if (nums.length === 2) return `${cfg.filePrefix} - ${cfg.lotCode}-${nums[0]} & ${nums[1]}`;
  const first = nums[0];
  const middle = nums.slice(1, -1).join(" , ");
  const last = nums[nums.length - 1];
  return `${cfg.filePrefix} - ${cfg.lotCode}-${first} , ${middle} & ${last}`;
}

function updateAutoFileName(force = false) {
  const input = document.getElementById("fileNameInput");
  if (!input) return;
  if (!manualFilenameEdited || force) {
    const auto = generateAutoFileName();
    if (auto || force) input.value = auto;
  }
}

function clearRow(idx) {
  rowsData[idx] = createEmptyRow(idx === 0, currentFormKey);
  saveRowsForForm();
  renderTable();
  updateAutoFileName();
}

function getNextAutoLot(fallbackLot) {
  const fs = getFormSettings();
  let maxVal = -1;
  let bestPrefix = (fs.lotPrefix || "PFO-").toUpperCase();
  let bestLen = 4;

  rowsData.forEach(r => {
    if (!r.active) return;
    const m = (r.pfoLot || "").trim().toUpperCase().match(/^(.*?)(\d+)$/);
    if (m) {
      const v = parseInt(m[2], 10);
      if (v > maxVal) {
        maxVal = v;
        bestPrefix = m[1];
        bestLen = m[2].length;
      }
    }
  });

  if (maxVal >= 0) {
    return bestPrefix + String(maxVal + 1).padStart(bestLen, "0");
  }
  return (fallbackLot || bestPrefix).toUpperCase();
}

function copyFromRow(srcIdx, destIdx) {
  if (srcIdx === destIdx || srcIdx < 0 || srcIdx > 4) return;
  const src = rowsData[srcIdx];
  if (!src.active) {
    showToast(`Row ${srcIdx + 1} is empty.`, "error");
    return;
  }
  const clone = { ...src, active: true };
  clone.pfoLot = getNextAutoLot(src.pfoLot);
  rowsData[destIdx] = clone;
  saveRowsForForm();
  renderTable();
  updateAutoFileName();
  showToast(`Copied Row ${srcIdx + 1} → Row ${destIdx + 1}`, "success");
}

// ============================================================
// NAVIGATION: HOMEPAGE <-> EDITOR & RESUME/NEW MODAL
// ============================================================
function renderHomepage() {
  currentFormKey = null;
  if (window.location.hash) {
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }

  document.getElementById("homeView").classList.remove("hidden");
  document.getElementById("editorView").classList.add("hidden");
  document.getElementById("editorActions").classList.add("hidden");
  document.getElementById("homeActions").classList.remove("hidden");

  document.getElementById("brandTitle").textContent = "ANBROS Record Builder";
  document.getElementById("brandSub").textContent = "ANBROS INDUSTRIES(S) PTE LTD • Flush Out (PFO) & Change Over (PCO)";

  ["pfo", "pco"].forEach(key => {
    const info = getSavedDraftInfo(key);
    const badge = document.getElementById(key === "pfo" ? "pfoDraftBadge" : "pcoDraftBadge");
    if (info.hasDraft) {
      const lotText = info.lots.length
        ? `${FORM_CONFIGS[key].lotCode}-${info.lots.join(", ")}`
        : `${info.activeCount} active row${info.activeCount > 1 ? "s" : ""}`;
      badge.className = "draft-badge";
      badge.textContent = `💾 Saved draft: ${lotText}`;
    } else {
      badge.className = "draft-badge empty";
      badge.textContent = "✨ Fresh blank form ready";
    }
  });
}

function handleHomeCardClick(formKey) {
  const info = getSavedDraftInfo(formKey);
  if (info.hasDraft) {
    pendingFormKey = formKey;
    const cfg = FORM_CONFIGS[formKey];
    document.getElementById("resumeModalTitle").textContent = `${cfg.shortCode} — ${cfg.title}`;
    const lotSummary = info.lots.length
      ? `<strong>Saved Lot(s):</strong> ${cfg.lotCode}-${info.lots.join(", ")}<br>`
      : "";
    document.getElementById("resumeSummary").innerHTML = `
      You have previously entered details saved locally for <strong>${cfg.title}</strong>.<br>
      ${lotSummary}<strong>Active Rows:</strong> ${info.activeCount} of 5
    `;
    document.getElementById("resumeModal").classList.add("open");
  } else {
    openEditor(formKey, false);
  }
}

function openEditor(formKey, resetFirst = false) {
  currentFormKey = formKey;
  const cfg = FORM_CONFIGS[formKey];

  // Keep hash in URL so refreshing stays right inside this form without clearing!
  if (window.location.hash !== `#${formKey}`) {
    history.replaceState(null, "", `#${formKey}`);
  }

  if (resetFirst) {
    rowsData = createFreshRows(formKey);
    manualFilenameEdited = false;
    localStorage.setItem(STORAGE_DATA_PREFIX + formKey, JSON.stringify(rowsData));
    localStorage.removeItem(STORAGE_NAME_PREFIX + formKey);
    document.getElementById("fileNameInput").value = "";
  } else {
    rowsData = loadRowsForForm(formKey);
    try {
      const savedFn = JSON.parse(localStorage.getItem(STORAGE_NAME_PREFIX + formKey) || "null");
      if (savedFn && typeof savedFn.value === "string") {
        document.getElementById("fileNameInput").value = savedFn.value;
        manualFilenameEdited = Boolean(savedFn.manual);
      } else {
        document.getElementById("fileNameInput").value = "";
        manualFilenameEdited = false;
      }
    } catch {
      document.getElementById("fileNameInput").value = "";
      manualFilenameEdited = false;
    }
  }

  document.getElementById("homeView").classList.add("hidden");
  document.getElementById("editorView").classList.remove("hidden");
  document.getElementById("homeActions").classList.add("hidden");
  document.getElementById("editorActions").classList.remove("hidden");

  document.getElementById("brandTitle").textContent = `${cfg.title} (${cfg.shortCode})`;
  document.getElementById("brandSub").textContent = `ANBROS INDUSTRIES(S) PTE LTD • ${cfg.docNo}`;
  document.getElementById("btnAutoName").textContent = `✨ Auto-Name from ${cfg.shortCode}`;
  document.getElementById("fileNameInput").placeholder = `Enter ${cfg.shortCode} number in table to auto-name…`;

  // Update dynamic table headers
  document.getElementById("thCol1").innerHTML = cfg.headers.col1;
  document.getElementById("thGroup1").textContent = cfg.headers.group1;
  document.getElementById("thGroup2").textContent = cfg.headers.group2;
  document.getElementById("thGroup3").textContent = cfg.headers.group3;
  document.getElementById("thSigCol").innerHTML = cfg.headers.sigCol;
  document.getElementById("thLotCol").innerHTML = cfg.headers.lotCol;

  renderTable();
  updateAutoFileName();
  autoLoadTemplate(formKey);
}

// ============================================================
// FOCUS & SMART ARROW NAVIGATION
// ============================================================
function focusField(rowIdx, fieldName, cursorMode = "default") {
  const sel = `[data-row="${rowIdx}"][data-field="${fieldName}"]`;
  const el = document.querySelector(sel);
  if (!el) return;
  el.focus();
  if (el.tagName === "INPUT" && el.type === "text") {
    if (cursorMode === "start") {
      el.setSelectionRange(0, 0);
    } else if (cursorMode === "end") {
      const len = el.value.length;
      el.setSelectionRange(len, len);
    } else if (fieldName === "unitWt1" || fieldName === "unitWt2" || fieldName === "date") {
      el.select();
    } else {
      const len = el.value.length;
      el.setSelectionRange(len, len);
    }
  } else if (el.tagName === "TEXTAREA") {
    if (cursorMode === "start") {
      el.setSelectionRange(0, 0);
    } else {
      const len = el.value.length;
      el.setSelectionRange(len, len);
    }
  }
}

function ensureRowActiveAndFocus(rowIdx, fieldName, cursorMode = "default") {
  if (rowIdx < 0 || rowIdx > 4) return;
  if (!rowsData[rowIdx].active) {
    rowsData[rowIdx] = createEmptyRow(true, currentFormKey);
    saveRowsForForm();
    renderTable();
  }
  requestAnimationFrame(() => focusField(rowIdx, fieldName, cursorMode));
}

function moveNextField(rowIdx, currentField) {
  const pos = FIELD_ORDER.indexOf(currentField);
  if (pos >= 0 && pos < FIELD_ORDER.length - 1) {
    focusField(rowIdx, FIELD_ORDER[pos + 1]);
  } else if (rowIdx < 4) {
    ensureRowActiveAndFocus(rowIdx + 1, "date");
  }
}

function findGridPos(fieldName) {
  for (let c = 0; c < COL_GROUPS.length; c++) {
    const s = COL_GROUPS[c].indexOf(fieldName);
    if (s >= 0) return { col: c, sub: s };
  }
  return null;
}

function handleSmartArrows(e, rowIdx, fieldName, el) {
  const key = e.key;
  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(key)) return false;

  const pos = findGridPos(fieldName);
  if (!pos) return false;

  const isText = el.tagName === "INPUT" || el.tagName === "TEXTAREA";
  const val = isText ? (el.value || "") : "";
  const selStart = isText ? el.selectionStart : 0;
  const selEnd = isText ? el.selectionEnd : 0;

  if (key === "ArrowLeft") {
    if (isText && !(selStart === 0 && selEnd === 0)) return false;
    if (pos.col > 0) {
      e.preventDefault();
      const targetGroup = COL_GROUPS[pos.col - 1];
      const targetSub = Math.min(pos.sub, targetGroup.length - 1);
      focusField(rowIdx, targetGroup[targetSub], "end");
      return true;
    }
  }

  if (key === "ArrowRight") {
    if (isText && !(selStart === val.length && selEnd === val.length)) return false;
    if (pos.col < COL_GROUPS.length - 1) {
      e.preventDefault();
      const targetGroup = COL_GROUPS[pos.col + 1];
      const targetSub = Math.min(pos.sub, targetGroup.length - 1);
      focusField(rowIdx, targetGroup[targetSub], "start");
      return true;
    }
  }

  if (key === "ArrowUp") {
    if (el.tagName === "TEXTAREA" && val.slice(0, selStart).includes("\n")) return false;
    e.preventDefault();
    const curGroup = COL_GROUPS[pos.col];
    if (pos.sub > 0) {
      focusField(rowIdx, curGroup[pos.sub - 1], "end");
    } else if (rowIdx > 0) {
      ensureRowActiveAndFocus(rowIdx - 1, curGroup[curGroup.length - 1], "end");
    }
    return true;
  }

  if (key === "ArrowDown") {
    if (el.tagName === "TEXTAREA" && val.slice(selEnd).includes("\n")) return false;
    e.preventDefault();
    const curGroup = COL_GROUPS[pos.col];
    if (pos.sub < curGroup.length - 1) {
      focusField(rowIdx, curGroup[pos.sub + 1], "end");
    } else if (rowIdx < 4) {
      ensureRowActiveAndFocus(rowIdx + 1, curGroup[0], "end");
    }
    return true;
  }

  return false;
}

// ============================================================
// RENDER TABLE
// ============================================================
function esc(v) {
  return String(v || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderTable() {
  const tbody = document.getElementById("tableBody");
  tbody.innerHTML = "";
  const fs = getFormSettings();

  rowsData.forEach((r, idx) => {
    const tr = document.createElement("tr");
    if (!r.active) tr.className = "row-inactive";

    const curAmPm = detectAmPm(r.time);

    let copyOpts = `<option value="">Copy…</option>`;
    for (let s = 0; s < 5; s++) {
      if (s === idx) continue;
      const lbl = rowsData[s].active ? `From R${s + 1}` : `From R${s + 1} (empty)`;
      copyOpts += `<option value="${s}">${lbl}</option>`;
    }

    const showQuickRem = !r.remarks.trim();

    tr.innerHTML = `
      <td>
        <div class="row-ctrl">
          <span class="row-badge">${idx + 1}</span>
          <select class="mini-select" data-act="copyFrom" data-row="${idx}" title="Copy any row into Row ${idx + 1}">
            ${copyOpts}
          </select>
          <button type="button" class="mini-btn clr" data-act="clear" data-row="${idx}" title="Clear Row ${idx + 1}">Clr</button>
        </div>
      </td>
      <td>
        <div class="dtl-stack">
          <div class="dtl-item">
            <span class="dtl-lbl">Date:</span>
            <input type="text" class="cell-input" data-row="${idx}" data-field="date" value="${esc(r.date)}" placeholder="DD/MM/YYYY" />
          </div>
          <div class="dtl-item">
            <span class="dtl-lbl">Time:</span>
            <div class="time-row">
              <input type="text" class="cell-input" data-row="${idx}" data-field="time" value="${esc(r.time)}" placeholder="10:15 pm" />
              <div class="ampm-group">
                <button type="button" class="ampm-pill ${curAmPm === 'am' ? 'active' : ''}" data-row="${idx}" data-ampm="am" tabindex="-1">am</button>
                <button type="button" class="ampm-pill ${curAmPm === 'pm' ? 'active' : ''}" data-row="${idx}" data-ampm="pm" tabindex="-1">pm</button>
              </div>
            </div>
          </div>
          <div class="dtl-item">
            <span class="dtl-lbl">Line:</span>
            <div class="line-bubbles" tabindex="0" data-row="${idx}" data-field="line">
              <button type="button" class="line-pill ${r.line === 'Line 1' ? 'active' : ''}" data-row="${idx}" data-line="Line 1" tabindex="-1">L1</button>
              <button type="button" class="line-pill ${r.line === 'Line 2' ? 'active' : ''}" data-row="${idx}" data-line="Line 2" tabindex="-1">L2</button>
            </div>
          </div>
        </div>
      </td>
      <td>
        <div class="wo-stack">
          <input type="text" class="cell-input align-left" data-row="${idx}" data-field="prevWoNo" value="${esc(r.prevWoNo)}" placeholder="${esc(fs.woPrefix)}XXX" />
          <div class="wo-divider"></div>
          <input type="text" class="cell-input align-left" data-row="${idx}" data-field="prevProd" value="${esc(r.prevProd)}" placeholder="GL-WPC" />
        </div>
      </td>
      <td>
        <div class="wo-stack">
          <input type="text" class="cell-input align-left" data-row="${idx}" data-field="nextWoNo" value="${esc(r.nextWoNo)}" placeholder="${esc(fs.woPrefix)}XXX" />
          <div class="wo-divider"></div>
          <input type="text" class="cell-input align-left" data-row="${idx}" data-field="nextProd" value="${esc(r.nextProd)}" placeholder="GL SMP" />
        </div>
      </td>
      <td>
        <input type="text" class="cell-input" data-row="${idx}" data-field="powderName" value="${esc(r.powderName)}" placeholder="${esc(fs.powderName)}" />
      </td>
      <td>
        <input type="text" class="cell-input" data-row="${idx}" data-field="lotNo" value="${esc(r.lotNo)}" placeholder="${esc(fs.lotNo)}" />
      </td>
      <td>
        <input type="text" class="cell-input" data-row="${idx}" data-field="unitWt1" value="${esc(r.unitWt1)}" placeholder="${esc(fs.unitWt)}" />
      </td>
      <td>
        <input type="text" class="cell-input" data-row="${idx}" data-field="qty25kg" value="${esc(r.qty25kg)}" placeholder="NA" />
      </td>
      <td>
        <input type="text" class="cell-input" data-row="${idx}" data-field="qtyBag" value="${esc(r.qtyBag)}" placeholder="NA" />
      </td>
      <td>
        <input type="text" class="cell-input" data-row="${idx}" data-field="qtyBin" value="${esc(r.qtyBin)}" placeholder="NA" />
      </td>
      <td>
        <textarea class="cell-textarea" rows="3" data-row="${idx}" data-field="comp" placeholder="AUTO">${esc(r.comp)}</textarea>
      </td>
      <td>
        <input type="text" class="cell-input" data-row="${idx}" data-field="unitWt2" value="${esc(r.unitWt2)}" placeholder="${esc(fs.unitWt)}" />
      </td>
      <td>
        <input type="text" class="cell-input" data-row="${idx}" data-field="qtyAfter" value="${esc(r.qtyAfter)}" placeholder="04" />
      </td>
      <td>
        <div class="sig-blank">Manual<br>Sign Later</div>
      </td>
      <td>
        <input type="text" class="cell-input" data-row="${idx}" data-field="pfoLot" value="${esc(r.pfoLot)}" placeholder="${esc(fs.lotPrefix)}XXXX" />
      </td>
      <td>
        <textarea class="cell-textarea align-left" rows="4" data-row="${idx}" data-field="remarks" placeholder="Remarks…">${esc(r.remarks)}</textarea>
        ${showQuickRem ? `<button type="button" class="quick-chip" data-act="quickRem" data-row="${idx}">↺ Default</button>` : ""}
      </td>
    `;

    tbody.appendChild(tr);
  });

  bindTableEvents();
}

function bindTableEvents() {
  const fs = getFormSettings();

  document.querySelectorAll("[data-act='copyFrom']").forEach(sel => {
    sel.onchange = () => {
      const destIdx = parseInt(sel.dataset.row, 10);
      const srcIdx = parseInt(sel.value, 10);
      sel.value = "";
      if (!isNaN(srcIdx)) copyFromRow(srcIdx, destIdx);
    };
  });

  document.querySelectorAll("[data-act='clear']").forEach(b => {
    b.onclick = () => clearRow(parseInt(b.dataset.row, 10));
  });

  document.querySelectorAll("[data-act='quickRem']").forEach(b => {
    b.onclick = () => {
      const idx = parseInt(b.dataset.row, 10);
      if (!rowsData[idx].active) rowsData[idx] = createEmptyRow(true, currentFormKey);
      rowsData[idx].remarks = fs.remarks;
      saveRowsForForm();
      renderTable();
    };
  });

  document.querySelectorAll(".ampm-pill").forEach(btn => {
    btn.onclick = () => {
      const idx = parseInt(btn.dataset.row, 10);
      const suf = btn.dataset.ampm;
      if (!rowsData[idx].active) rowsData[idx] = createEmptyRow(true, currentFormKey);
      if (!rowsData[idx].time.trim()) {
        showToast("Enter time digits first (e.g. 10:15), then tap am/pm.", "error");
        focusField(idx, "time");
        return;
      }
      rowsData[idx].time = applyAmPmToTime(rowsData[idx].time, suf);
      saveRowsForForm();
      renderTable();
      requestAnimationFrame(() => focusField(idx, "line"));
    };
  });

  document.querySelectorAll(".line-pill").forEach(btn => {
    btn.onclick = () => {
      const idx = parseInt(btn.dataset.row, 10);
      if (!rowsData[idx].active) rowsData[idx] = createEmptyRow(true, currentFormKey);
      rowsData[idx].line = btn.dataset.line;
      saveRowsForForm();
      renderTable();
      requestAnimationFrame(() => focusField(idx, "prevWoNo", "end"));
    };
  });

  document.querySelectorAll(".line-bubbles").forEach(box => {
    box.addEventListener("keydown", (e) => {
      const idx = parseInt(box.dataset.row, 10);
      if (handleSmartArrows(e, idx, "line", box)) return;

      if (e.key === "1") {
        e.preventDefault();
        if (!rowsData[idx].active) rowsData[idx] = createEmptyRow(true, currentFormKey);
        rowsData[idx].line = "Line 1";
        saveRowsForForm();
        renderTable();
        requestAnimationFrame(() => focusField(idx, "prevWoNo", "end"));
      } else if (e.key === "2") {
        e.preventDefault();
        if (!rowsData[idx].active) rowsData[idx] = createEmptyRow(true, currentFormKey);
        rowsData[idx].line = "Line 2";
        saveRowsForForm();
        renderTable();
        requestAnimationFrame(() => focusField(idx, "prevWoNo", "end"));
      } else if (e.key === "Enter") {
        e.preventDefault();
        focusField(idx, "prevWoNo", "end");
      }
    });
  });

  document.querySelectorAll(".cell-input, .cell-textarea").forEach(el => {
    el.addEventListener("focus", () => {
      const idx = parseInt(el.dataset.row, 10);
      const field = el.dataset.field;
      if (!rowsData[idx].active) {
        rowsData[idx] = createEmptyRow(true, currentFormKey);
        saveRowsForForm();
        renderTable();
        requestAnimationFrame(() => focusField(idx, field));
      }
    });

    el.addEventListener("input", () => {
      const idx = parseInt(el.dataset.row, 10);
      const field = el.dataset.field;
      rowsData[idx].active = true;

      // Auto-UPPERCASE for every field except remarks, time, line, date
      let val = el.value;
      if (!NON_UPPER_FIELDS.has(field)) {
        const up = val.toUpperCase();
        if (up !== val) {
          const s = el.selectionStart;
          const ePos = el.selectionEnd;
          el.value = up;
          el.setSelectionRange(s, ePos);
          val = up;
        }
      }
      rowsData[idx][field] = val;

      if (field === "time") {
        const suf = detectAmPm(val);
        const rowTr = el.closest("tr");
        if (rowTr) {
          rowTr.querySelectorAll(".ampm-pill").forEach(b => {
            b.classList.toggle("active", b.dataset.ampm === suf);
          });
        }
      }

      if (field === "comp") {
        rowsData[idx].compManual = val.trim().length > 0;
      }
      if (field === "prevProd" || field === "powderName") {
        if (!rowsData[idx].compManual) {
          const autoComp = computeComposition(rowsData[idx].powderName, rowsData[idx].prevProd);
          rowsData[idx].comp = autoComp;
          const compEl = document.querySelector(`[data-row="${idx}"][data-field="comp"]`);
          if (compEl) compEl.value = autoComp;
        }
      }
      if (field === "pfoLot") {
        updateAutoFileName();
      }
      saveRowsForForm();
    });

    el.addEventListener("blur", () => {
      const idx = parseInt(el.dataset.row, 10);
      const field = el.dataset.field;
      if (field === "time" && el.value.trim()) {
        const converted = normalizeTime24To12(el.value);
        if (converted !== el.value) {
          el.value = converted;
          rowsData[idx].time = converted;
          saveRowsForForm();
          const suf = detectAmPm(converted);
          const rowTr = el.closest("tr");
          if (rowTr) {
            rowTr.querySelectorAll(".ampm-pill").forEach(b => {
              b.classList.toggle("active", b.dataset.ampm === suf);
            });
          }
        }
      }
    });

    el.addEventListener("keydown", (e) => {
      const idx = parseInt(el.dataset.row, 10);
      const field = el.dataset.field;

      if (handleSmartArrows(e, idx, field, el)) return;

      // Quick 'a' / 'p' shortcut in Time field
      if (field === "time" && (e.key === "a" || e.key === "A" || e.key === "p" || e.key === "P")) {
        if (/\d/.test(el.value)) {
          e.preventDefault();
          const suf = (e.key.toLowerCase() === "a") ? "am" : "pm";
          const formatted = applyAmPmToTime(el.value, suf);
          el.value = formatted;
          rowsData[idx].time = formatted;
          saveRowsForForm();
          renderTable();
          requestAnimationFrame(() => focusField(idx, "line"));
          return;
        }
      }

      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        if (field === "time" && el.value.trim()) {
          const converted = normalizeTime24To12(el.value);
          el.value = converted;
          rowsData[idx].time = converted;
          saveRowsForForm();
          const suf = detectAmPm(converted);
          const rowTr = el.closest("tr");
          if (rowTr) {
            rowTr.querySelectorAll(".ampm-pill").forEach(b => {
              b.classList.toggle("active", b.dataset.ampm === suf);
            });
          }
        }
        if (!el.value.trim()) {
          if (field === "date") { el.value = getTodayStr(); rowsData[idx].date = el.value; }
          if (field === "unitWt1") { el.value = fs.unitWt.toUpperCase(); rowsData[idx].unitWt1 = el.value; }
          if (field === "unitWt2") { el.value = fs.unitWt.toUpperCase(); rowsData[idx].unitWt2 = el.value; }
          if (field === "powderName") { el.value = fs.powderName.toUpperCase(); rowsData[idx].powderName = el.value; }
          if (field === "lotNo") { el.value = fs.lotNo.toUpperCase(); rowsData[idx].lotNo = el.value; }
          saveRowsForForm();
        }
        moveNextField(idx, field);
      }
    });
  });
}

// ============================================================
// TEMPLATE LOADING (Auto-fetch from templates/ + Manual fallback)
// ============================================================
async function autoLoadTemplate(formKey) {
  const pill = document.getElementById("tplStatus");
  const cfg = FORM_CONFIGS[formKey];
  if (templateCache[formKey]) {
    pill.textContent = "✅ Template Ready";
    pill.className = "status-pill";
    return;
  }
  pill.textContent = "⏳ Loading template…";
  pill.className = "status-pill warn";
  try {
    const res = await fetch(cfg.templatePath);
    if (!res.ok) throw new Error("HTTP " + res.status);
    templateCache[formKey] = new Uint8Array(await res.arrayBuffer());
    pill.textContent = "✅ Template Ready";
    pill.className = "status-pill";
  } catch {
    pill.textContent = `⚠️ Select ${cfg.templateName}`;
    pill.className = "status-pill warn";
  }
}

document.getElementById("tplStatus").onclick = () => document.getElementById("tplFileInput").click();
document.getElementById("tplFileInput").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file || !currentFormKey) return;
  templateCache[currentFormKey] = new Uint8Array(await file.arrayBuffer());
  const pill = document.getElementById("tplStatus");
  pill.textContent = "✅ " + file.name;
  pill.className = "status-pill";
  showToast("Template PDF loaded!", "success");
  e.target.value = "";
};

// ============================================================
// NATIVE EDGE FREETEXT ANNOTATION PDF GENERATOR
// ============================================================
function hexToRgb01(hex) {
  const clean = (hex || "#0077D4").replace("#", "");
  const n = parseInt(clean.length === 3 ? clean.split("").map(c => c + c).join("") : clean, 16);
  return {
    r: ((n >> 16) & 255) / 255,
    g: ((n >> 8) & 255) / 255,
    b: (n & 255) / 255
  };
}

function pdfEscape(str) {
  return String(str).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function formatPdfDateNow() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `D:${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}+08'00'`;
}

function makeUuid() {
  if (crypto && crypto.randomUUID) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function wrapTextToLines(text, font, fontSize, maxWidth) {
  const rawLines = String(text).split(/\r?\n/);
  const out = [];
  rawLines.forEach(raw => {
    const words = raw.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return;
    let cur = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = cur + " " + words[i];
      if (font.widthOfTextAtSize(test, fontSize) <= maxWidth) {
        cur = test;
      } else {
        out.push(cur);
        cur = words[i];
      }
    }
    out.push(cur);
  });
  return out;
}

async function generatePDF() {
  if (!currentFormKey) return;
  const cfg = FORM_CONFIGS[currentFormKey];
  const lotNums = extractCurrentLotNumbers();

  if (lotNums.length === 0) {
    showToast(`Cannot download: Please enter at least one ${cfg.lotCode} number first.`, "error");
    return;
  }

  const tplBytes = templateCache[currentFormKey];
  if (!tplBytes) {
    showToast(`Template PDF not loaded. Click 'Select ${cfg.templateName}' at the top.`, "error");
    document.getElementById("tplFileInput").click();
    return;
  }

  try {
    const { PDFDocument, StandardFonts, PDFName, PDFString, PDFNumber, PDFArray } = PDFLib;
    const pdfDoc = await PDFDocument.load(tplBytes);
    const page = pdfDoc.getPages()[0];
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

    const { r, g, b } = hexToRgb01(settings.shared.textColor);
    const rStr = r.toFixed(6);
    const gStr = g.toFixed(6);
    const bStr = b.toFixed(6);
    const baseFontSize = Number(settings.shared.fontSize) || 10;
    const nowPdfDate = formatPdfDateNow();
    const pageH = cfg.pageHeight;

    let annots = page.node.lookup(PDFName.of("Annots"));
    if (!annots || !(annots instanceof PDFArray)) {
      annots = pdfDoc.context.obj([]);
      page.node.set(PDFName.of("Annots"), annots);
    }

    function addEdgeFreeText(x0, top, x1, bottom, rawText, opts = {}) {
      const textStr = String(rawText || "").trim();
      if (!textStr) return;

      const align = opts.align || "center";
      const cellW = x1 - x0;
      const cellH = bottom - top;
      const padX = opts.padX !== undefined ? opts.padX : (align === "left" ? 3.5 : 2.0);
      const maxTextW = Math.max(8, cellW - padX * 2);

      let fontSize = opts.fontSize || baseFontSize;
      let lines = opts.wrap
        ? wrapTextToLines(textStr, font, fontSize, maxTextW)
        : textStr.split(/\r?\n/).map(s => s.trim()).filter(Boolean);

      if (lines.length === 0) return;

      let maxLineW = Math.max(...lines.map(l => font.widthOfTextAtSize(l, fontSize)));
      while (maxLineW > maxTextW && fontSize > 6.5) {
        fontSize -= 0.4;
        if (opts.wrap) lines = wrapTextToLines(textStr, font, fontSize, maxTextW);
        maxLineW = Math.max(...lines.map(l => font.widthOfTextAtSize(l, fontSize)));
      }

      let leading = fontSize * 1.15;
      while (lines.length * leading > cellH - 2 && fontSize > 6.5) {
        fontSize -= 0.4;
        leading = fontSize * 1.15;
      }

      maxLineW = Math.max(...lines.map(l => font.widthOfTextAtSize(l, fontSize)));
      const boxW = Math.min(cellW - (align === "left" ? padX : 0), maxLineW + 4);
      const boxH = Math.min(cellH, lines.length * leading + 2);

      const cyTopDown = (top + bottom) / 2;
      const cyPdf = pageH - cyTopDown;

      let rx1, rx2;
      if (align === "left") {
        rx1 = x0 + padX;
        rx2 = Math.min(x1 - 1, rx1 + boxW);
      } else {
        const cx = (x0 + x1) / 2;
        rx1 = cx - boxW / 2;
        rx2 = cx + boxW / 2;
      }
      const ry1 = cyPdf - boxH / 2;
      const ry2 = cyPdf + boxH / 2;
      const actualBoxW = Math.max(4, rx2 - rx1);

      const streamLines = [
        "q",
        `${rStr} ${gStr} ${bStr} rg`,
        `${rStr} ${gStr} ${bStr} RG`,
        "BT",
        `/Helv ${fontSize.toFixed(4)} Tf`
      ];

      const ascent = fontSize * 0.72;
      const totalBlockH = (lines.length - 1) * leading + ascent;
      const firstBaselineY = (boxH + totalBlockH) / 2 - ascent;

      lines.forEach((line, i) => {
        const lw = font.widthOfTextAtSize(line, fontSize);
        const lx = align === "left" ? 0 : Math.max(0, (actualBoxW - lw) / 2);
        const ly = firstBaselineY - i * leading;
        streamLines.push(`1 0 0 1 ${lx.toFixed(3)} ${ly.toFixed(3)} Tm`);
        streamLines.push(`(${pdfEscape(line)}) Tj`);
      });

      streamLines.push("ET", "Q");
      const apStreamContent = streamLines.join("\n") + "\n";

      const apStream = pdfDoc.context.flateStream(apStreamContent, {
        Type: PDFName.of("XObject"),
        Subtype: PDFName.of("Form"),
        FormType: PDFNumber.of(1),
        BBox: pdfDoc.context.obj([0, 0, Number(actualBoxW.toFixed(3)), Number(boxH.toFixed(3))]),
        Matrix: pdfDoc.context.obj([1, 0, 0, 1, 0, 0]),
        Resources: pdfDoc.context.obj({ Font: { Helv: font.ref } })
      });
      const apStreamRef = pdfDoc.context.register(apStream);

      const daStr = `${leading.toFixed(6)} TL /Helv ${fontSize.toFixed(6)} Tf ${rStr} ${gStr} ${bStr} rg ${rStr} ${gStr} ${bStr} RG `;
      const contentsText = lines.join("\n");

      const annotDict = pdfDoc.context.obj({
        Type: PDFName.of("Annot"),
        Subtype: PDFName.of("FreeText"),
        IT: PDFName.of("FreeTextTypewriter"),
        Rect: [Number(rx1.toFixed(3)), Number(ry1.toFixed(3)), Number(rx2.toFixed(3)), Number(ry2.toFixed(3))],
        Contents: PDFString.of(contentsText),
        DA: PDFString.of(daStr),
        Q: PDFNumber.of(align === "left" ? 0 : 1),
        C: [Number(rStr), Number(gStr), Number(bStr)],
        CA: PDFNumber.of(1),
        F: PDFNumber.of(4),
        BS: { Type: PDFName.of("Border"), S: PDFName.of("S"), W: PDFNumber.of(0) },
        NM: PDFString.of(makeUuid()),
        CreationDate: PDFString.of(nowPdfDate),
        M: PDFString.of(nowPdfDate),
        Rotate: PDFNumber.of(0),
        P: page.ref,
        AP: { N: apStreamRef }
      });

      annots.push(pdfDoc.context.register(annotDict));
    }

    const col = cfg.colX;
    const up = (v) => String(v || "").trim().toUpperCase();

    rowsData.forEach((row, idx) => {
      if (!row.active) return;
      const rb = cfg.rowBounds[idx];

      // Date, Time ("10:15 pm"), Line ("Line 1") — Center-aligned
      addEdgeFreeText(col.dtl[0], rb.dateTop, col.dtl[1], rb.dateBot, row.date, { fontSize: Math.min(baseFontSize, 9.5), align: "center" });
      addEdgeFreeText(col.dtl[0], rb.timeTop, col.dtl[1], rb.timeBot, normalizeTime24To12(row.time), { fontSize: Math.min(baseFontSize, 9.5), align: "center" });
      addEdgeFreeText(col.dtl[0], rb.lineTop, col.dtl[1], rb.lineBot, row.line, { fontSize: Math.min(baseFontSize, 9.5), align: "center" });

      // Previous W/O & Next W/O — UPPERCASE, Left-aligned, vertically centered
      const prevCombined = [up(row.prevWoNo), up(row.prevProd)].filter(Boolean).join("\n");
      addEdgeFreeText(col.prevWo[0], rb.top, col.prevWo[1], rb.bottom, prevCombined, { fontSize: Math.min(baseFontSize, 8.5), align: "left", padX: 3.5 });

      const nextCombined = [up(row.nextWoNo), up(row.nextProd)].filter(Boolean).join("\n");
      addEdgeFreeText(col.nextWo[0], rb.top, col.nextWo[1], rb.bottom, nextCombined, { fontSize: Math.min(baseFontSize, 8.5), align: "left", padX: 3.5 });

      // Powder Name — UPPERCASE, Center-aligned, vertical stacking on '+'
      addEdgeFreeText(col.powder[0], rb.top, col.powder[1], rb.bottom, stackPlusVertically(up(row.powderName)), { fontSize: Math.min(baseFontSize, 9.5), align: "center" });

      // Lot No. & Unit Wt — UPPERCASE, Center-aligned
      addEdgeFreeText(col.lotNo[0], rb.top, col.lotNo[1], rb.bottom, up(row.lotNo), { fontSize: Math.min(baseFontSize, 9.5), align: "center" });
      addEdgeFreeText(col.unitWt1[0], rb.top, col.unitWt1[1], rb.bottom, up(row.unitWt1), { fontSize: Math.min(baseFontSize, 10), align: "center" });

      // Qty locations — UPPERCASE, Center-aligned, blank -> NA on active row
      addEdgeFreeText(col.qty25kg[0], rb.top, col.qty25kg[1], rb.bottom, up(row.qty25kg) || "NA", { fontSize: Math.min(baseFontSize, 9.5), align: "center" });
      addEdgeFreeText(col.qtyBag[0], rb.top, col.qtyBag[1], rb.bottom, up(row.qtyBag) || "NA", { fontSize: Math.min(baseFontSize, 9), align: "center" });
      addEdgeFreeText(col.qtyBin[0], rb.top, col.qtyBin[1], rb.bottom, up(row.qtyBin) || "NA", { fontSize: Math.min(baseFontSize, 9), align: "center" });

      // Powder Composition — UPPERCASE, Center-aligned, vertical stacking on '+'
      const compRaw = up(row.comp) || computeComposition(row.powderName, row.prevProd);
      addEdgeFreeText(col.comp[0], rb.top, col.comp[1], rb.bottom, stackPlusVertically(compRaw), { fontSize: Math.min(baseFontSize, 8.8), align: "center" });

      // After Unit Wt & Qty — UPPERCASE, Center-aligned
      addEdgeFreeText(col.unitWt2[0], rb.top, col.unitWt2[1], rb.bottom, up(row.unitWt2), { fontSize: Math.min(baseFontSize, 10), align: "center" });
      addEdgeFreeText(col.qtyAfter[0], rb.top, col.qtyAfter[1], rb.bottom, up(row.qtyAfter), { fontSize: Math.min(baseFontSize, 10), align: "center" });

      // Lot No. (PFO / PCO) — UPPERCASE, Center-aligned
      addEdgeFreeText(col.pfoLot[0], rb.top, col.pfoLot[1], rb.bottom, up(row.pfoLot), { fontSize: Math.min(baseFontSize, 9), align: "center" });

      // Remarks — Mixed/lowercase preserved, Left-aligned, vertically centered
      addEdgeFreeText(col.remarks[0], rb.top, col.remarks[1], rb.bottom, row.remarks, { fontSize: Math.min(baseFontSize, 8.5), align: "left", wrap: true, padX: 3.0 });
    });

    const outBytes = await pdfDoc.save();
    const blob = new Blob([outBytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);

    let fileName = document.getElementById("fileNameInput").value.trim() || generateAutoFileName();
    fileName = fileName.replace(/[\\/:*?"<>|]/g, "-").replace(/\.pdf$/i, "") + ".pdf";

    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    showToast(`Downloaded ${fileName}`, "success");
  } catch (err) {
    console.error(err);
    showToast("Failed to generate PDF: " + err.message, "error");
  }
}

// ============================================================
// RE-IMPORT SAVED PDF BACK INTO CURRENT FORM
// ============================================================
document.getElementById("btnImportPdf").onclick = () => document.getElementById("importPdfInput").click();
document.getElementById("importPdfInput").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file || !currentFormKey) return;
  try {
    const cfg = FORM_CONFIGS[currentFormKey];
    const col = cfg.colX;
    const { PDFDocument, PDFName, PDFArray, PDFDict } = PDFLib;
    const buf = await file.arrayBuffer();
    const pdfDoc = await PDFDocument.load(buf);
    const page = pdfDoc.getPages()[0];
    const annots = page.node.lookup(PDFName.of("Annots"));

    const imported = [
      createEmptyRow(false, currentFormKey),
      createEmptyRow(false, currentFormKey),
      createEmptyRow(false, currentFormKey),
      createEmptyRow(false, currentFormKey),
      createEmptyRow(false, currentFormKey)
    ];

    if (annots && annots instanceof PDFArray) {
      for (let i = 0; i < annots.size(); i++) {
        const annot = annots.lookup(i);
        if (!(annot instanceof PDFDict)) continue;
        const subtype = annot.get(PDFName.of("Subtype"));
        if (!subtype || subtype.toString() !== "/FreeText") continue;

        const rectObj = annot.lookup(PDFName.of("Rect"));
        const contentsObj = annot.lookup(PDFName.of("Contents"));
        if (!rectObj || !(rectObj instanceof PDFArray) || !contentsObj) continue;

        const rx1 = rectObj.get(0).asNumber();
        const ry1 = rectObj.get(1).asNumber();
        const rx2 = rectObj.get(2).asNumber();
        const ry2 = rectObj.get(3).asNumber();
        const cx = (rx1 + rx2) / 2;
        const cyTopDown = cfg.pageHeight - (ry1 + ry2) / 2;

        let text = typeof contentsObj.decodeText === "function"
          ? contentsObj.decodeText()
          : contentsObj.toString().replace(/^\(|\)$/g, "");
        text = text.trim();
        if (!text) continue;

        const rowIdx = cfg.rowBounds.findIndex(rb => cyTopDown >= rb.top - 2 && cyTopDown <= rb.bottom + 2);
        if (rowIdx < 0) continue;

        const row = imported[rowIdx];
        row.active = true;
        const rb = cfg.rowBounds[rowIdx];
        const inCol = (c) => cx >= c[0] - 2 && cx <= c[1] + 2;

        if (inCol(col.dtl)) {
          if (cyTopDown < rb.timeTop - 4) row.date = text;
          else if (cyTopDown < rb.lineTop - 4) row.time = normalizeTime24To12(text);
          else row.line = /2/.test(text) ? "Line 2" : /1/.test(text) ? "Line 1" : text;
        } else if (inCol(col.prevWo)) {
          const lines = text.split(/\r?\n/).map(s => s.trim().toUpperCase()).filter(Boolean);
          row.prevWoNo = lines[0] || "";
          row.prevProd = lines.slice(1).join(" ");
        } else if (inCol(col.nextWo)) {
          const lines = text.split(/\r?\n/).map(s => s.trim().toUpperCase()).filter(Boolean);
          row.nextWoNo = lines[0] || "";
          row.nextProd = lines.slice(1).join(" ");
        } else if (inCol(col.powder)) {
          row.powderName = text.replace(/\s*\n\s*/g, " ").replace(/\s*\+\s*/g, "+").trim().toUpperCase();
        } else if (inCol(col.lotNo)) {
          row.lotNo = text.toUpperCase();
        } else if (inCol(col.unitWt1)) {
          row.unitWt1 = text.toUpperCase();
        } else if (inCol(col.qty25kg)) {
          row.qty25kg = text.toUpperCase();
        } else if (inCol(col.qtyBag)) {
          row.qtyBag = text.toUpperCase();
        } else if (inCol(col.qtyBin)) {
          row.qtyBin = text.toUpperCase();
        } else if (inCol(col.comp)) {
          row.comp = text.replace(/\s*\n\s*/g, " ").replace(/\s*\+\s*/g, " + ").trim().toUpperCase();
          row.compManual = true;
        } else if (inCol(col.unitWt2)) {
          row.unitWt2 = text.toUpperCase();
        } else if (inCol(col.qtyAfter)) {
          row.qtyAfter = text.toUpperCase();
        } else if (inCol(col.pfoLot)) {
          row.pfoLot = text.toUpperCase();
        } else if (inCol(col.remarks)) {
          row.remarks = text.replace(/\r?\n/g, " ");
        }
      }
    }

    if (!imported.some(r => r.active)) {
      showToast("No editable text annotations found in this PDF.", "error");
    } else {
      rowsData = imported;
      document.getElementById("fileNameInput").value = file.name.replace(/\.pdf$/i, "");
      manualFilenameEdited = false;
      saveRowsForForm();
      renderTable();
      showToast("Imported saved PDF entries!", "success");
    }
  } catch (err) {
    console.error(err);
    showToast("Could not import PDF: " + err.message, "error");
  }
  e.target.value = "";
};

// ============================================================
// SETTINGS MODAL (Tabbed: PFO Defaults | PCO Defaults | Shared)
// ============================================================
function switchSettingsTab(tab) {
  activeSettingsTab = tab;
  document.querySelectorAll(".tab-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.tab === tab);
  });
  document.getElementById("tabPfo").classList.toggle("hidden", tab !== "pfo");
  document.getElementById("tabPco").classList.toggle("hidden", tab !== "pco");
  document.getElementById("tabShared").classList.toggle("hidden", tab !== "shared");
}

function openSettings() {
  // PFO fields
  document.getElementById("pfoWoPrefix").value = settings.pfo.woPrefix;
  document.getElementById("pfoLotPrefix").value = settings.pfo.lotPrefix;
  document.getElementById("pfoPowderName").value = settings.pfo.powderName;
  document.getElementById("pfoLotNo").value = settings.pfo.lotNo;
  document.getElementById("pfoUnitWt").value = settings.pfo.unitWt;
  document.getElementById("pfoRemarks").value = settings.pfo.remarks;

  // PCO fields
  document.getElementById("pcoWoPrefix").value = settings.pco.woPrefix;
  document.getElementById("pcoLotPrefix").value = settings.pco.lotPrefix;
  document.getElementById("pcoPowderName").value = settings.pco.powderName;
  document.getElementById("pcoLotNo").value = settings.pco.lotNo;
  document.getElementById("pcoUnitWt").value = settings.pco.unitWt;
  document.getElementById("pcoRemarks").value = settings.pco.remarks;

  // Shared fields
  document.getElementById("setIgnorePrefixes").value = settings.shared.ignorePrefixes || "";
  document.getElementById("setFontSize").value = settings.shared.fontSize;
  setModalColor(settings.shared.textColor);

  switchSettingsTab(currentFormKey || "pfo");
  document.getElementById("settingsModal").classList.add("open");
}

function setModalColor(hex) {
  document.getElementById("setTextColor").value = hex;
  document.getElementById("setColorHex").textContent = hex.toUpperCase();
  document.querySelectorAll(".swatch-btn").forEach(b => {
    b.classList.toggle("selected", b.dataset.color.toUpperCase() === hex.toUpperCase());
  });
}

document.querySelectorAll(".tab-btn").forEach(b => {
  b.onclick = () => switchSettingsTab(b.dataset.tab);
});
document.querySelectorAll(".swatch-btn").forEach(b => {
  b.onclick = () => setModalColor(b.dataset.color);
});
document.getElementById("setTextColor").oninput = (e) => setModalColor(e.target.value);

document.getElementById("btnSettings").onclick = openSettings;
document.getElementById("btnHomeSettings").onclick = openSettings;
document.getElementById("btnCloseSettings").onclick = () => document.getElementById("settingsModal").classList.remove("open");
document.getElementById("settingsModal").onclick = (e) => {
  if (e.target.id === "settingsModal") e.target.classList.remove("open");
};

document.getElementById("btnSaveSettings").onclick = () => {
  settings = {
    pfo: {
      woPrefix: document.getElementById("pfoWoPrefix").value.trim().toUpperCase(),
      lotPrefix: document.getElementById("pfoLotPrefix").value.trim().toUpperCase(),
      powderName: document.getElementById("pfoPowderName").value.trim().toUpperCase(),
      lotNo: document.getElementById("pfoLotNo").value.trim().toUpperCase(),
      unitWt: document.getElementById("pfoUnitWt").value.trim().toUpperCase(),
      remarks: document.getElementById("pfoRemarks").value.trim()
    },
    pco: {
      woPrefix: document.getElementById("pcoWoPrefix").value.trim().toUpperCase(),
      lotPrefix: document.getElementById("pcoLotPrefix").value.trim().toUpperCase(),
      powderName: document.getElementById("pcoPowderName").value.trim().toUpperCase(),
      lotNo: document.getElementById("pcoLotNo").value.trim().toUpperCase(),
      unitWt: document.getElementById("pcoUnitWt").value.trim().toUpperCase(),
      remarks: document.getElementById("pcoRemarks").value.trim()
    },
    shared: {
      ignorePrefixes: document.getElementById("setIgnorePrefixes").value.trim().toUpperCase(),
      fontSize: parseFloat(document.getElementById("setFontSize").value) || 10,
      textColor: document.getElementById("setTextColor").value
    }
  };
  saveSettings();
  document.getElementById("settingsModal").classList.remove("open");
  if (currentFormKey) renderTable();
  showToast("Settings saved!", "success");
};

document.getElementById("btnResetDefaults").onclick = () => {
  settings = deepClone(DEFAULT_SETTINGS);
  saveSettings();
  openSettings();
  showToast("Restored factory defaults.", "success");
};

document.getElementById("btnCopyConfig").onclick = async () => {
  const snippet = "const DEFAULT_SETTINGS = " + JSON.stringify(settings, null, 2) + ";";
  try {
    await navigator.clipboard.writeText(snippet);
    showToast("Copied GitHub config snippet! Paste into js/config.js", "success");
  } catch {
    showToast("Copy failed — check browser permissions.", "error");
  }
};

// ============================================================
// RESUME / RESET MODAL & TOP CONTROLS
// ============================================================
document.getElementById("cardPfo").onclick = () => handleHomeCardClick("pfo");
document.getElementById("cardPco").onclick = () => handleHomeCardClick("pco");

document.getElementById("btnResumeContinue").onclick = () => {
  document.getElementById("resumeModal").classList.remove("open");
  if (pendingFormKey) openEditor(pendingFormKey, false);
};
document.getElementById("btnResumeNew").onclick = () => {
  document.getElementById("resumeModal").classList.remove("open");
  if (pendingFormKey) openEditor(pendingFormKey, true);
};
document.getElementById("btnCloseResume").onclick = () => {
  document.getElementById("resumeModal").classList.remove("open");
};
document.getElementById("resumeModal").onclick = (e) => {
  if (e.target.id === "resumeModal") e.target.classList.remove("open");
};

document.getElementById("btnHome").onclick = renderHomepage;
document.getElementById("btnDownload").onclick = generatePDF;

document.getElementById("btnAutoName").onclick = () => {
  manualFilenameEdited = false;
  const auto = generateAutoFileName();
  if (!auto) {
    const code = FORM_CONFIGS[currentFormKey]?.lotCode || "Lot";
    showToast(`Enter at least one ${code} number first to auto-name.`, "error");
  } else {
    updateAutoFileName(true);
    saveRowsForForm();
    showToast("Filename updated!", "success");
  }
};

document.getElementById("fileNameInput").addEventListener("input", () => {
  manualFilenameEdited = true;
  saveRowsForForm();
});

document.getElementById("btnReset").onclick = () => {
  if (!currentFormKey) return;
  const cfg = FORM_CONFIGS[currentFormKey];
  if (!confirm(`Reset all 5 rows of ${cfg.title} to a fresh form?`)) return;
  openEditor(currentFormKey, true);
  showToast(`${cfg.shortCode} form reset.`, "success");
};

// ============================================================
// MULTI-THEME SELECTOR (Synced between Home & Editor)
// ============================================================
function applyTheme(themeName) {
  document.documentElement.setAttribute("data-theme", themeName);
  localStorage.setItem(STORAGE_THEME_KEY, themeName);
  document.querySelectorAll(".theme-select").forEach(sel => {
    sel.value = themeName;
  });
}

document.querySelectorAll(".theme-select").forEach(sel => {
  sel.onchange = (e) => applyTheme(e.target.value);
});

// ============================================================
// BOOT (Respects #pfo / #pco on refresh so nothing is cleared!)
// ============================================================
(function init() {
  const savedTheme = localStorage.getItem(STORAGE_THEME_KEY) || "light";
  applyTheme(savedTheme);
  applyFillColor();

  const hash = (window.location.hash || "").replace("#", "").toLowerCase();
  if (hash === "pfo" || hash === "pco") {
    openEditor(hash, false);
  } else {
    renderHomepage();
  }
})();
