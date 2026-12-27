// ============================================================
// ANBROS Production Records Suite (v2) — Main App Controller
// ============================================================
const STORAGE_SETTINGS_KEY = "anbros_suite_settings";
const STORAGE_THEME_KEY    = "anbros_suite_theme";
const STORAGE_GH_KEY       = "anbros_suite_gh_admin_v1";
const STORAGE_STATE_PREFIX = "anbros_suite_state_";

// Automatic one-time migration so upgrading versions NEVER clears previously stored form values!
(function migrateLegacyStorage() {
  try {
    if (!localStorage.getItem(STORAGE_THEME_KEY)) {
      const oldT = localStorage.getItem("anbros_suite_theme_v2") || localStorage.getItem("anbros_suite_theme_v1");
      if (oldT) localStorage.setItem(STORAGE_THEME_KEY, oldT);
    }
    if (!localStorage.getItem(STORAGE_SETTINGS_KEY)) {
      for (const k of ["anbros_suite_settings_v5", "anbros_suite_settings_v4", "anbros_suite_settings_v3", "anbros_suite_settings_v2", "anbros_suite_settings_v1"]) {
        const v = localStorage.getItem(k);
        if (v) { localStorage.setItem(STORAGE_SETTINGS_KEY, v); break; }
      }
    }
    const formKeys = Object.keys(FORM_DEFS);
    formKeys.forEach(fk => {
      if (!localStorage.getItem(STORAGE_STATE_PREFIX + fk)) {
        for (const pref of ["anbros_suite_state_v5_", "anbros_suite_state_v4_", "anbros_suite_state_v3_", "anbros_suite_state_v2_", "anbros_suite_state_v1_"]) {
          const v = localStorage.getItem(pref + fk);
          if (v) { localStorage.setItem(STORAGE_STATE_PREFIX + fk, v); break; }
        }
      }
    });
  } catch (e) {
    console.warn("Storage migration skipped:", e);
  }
})();
const ADMIN_PASSWORD       = "Mohan";

const PFO_COL_GROUPS = [
  ["date", "time", "line"], ["prevWoNo", "prevProd"], ["nextWoNo", "nextProd"],
  ["powderName"], ["lotNo"], ["unitWt1"], ["qty25kg"], ["qtyBag"], ["qtyBin"],
  ["comp"], ["unitWt2"], ["qtyAfter"], ["pfoLot"], ["remarks"]
];
const PFO_FIELD_ORDER = PFO_COL_GROUPS.flat();
const PFO_NON_UPPER = new Set(["remarks", "time", "line", "date"]);
const PFO_NUM_FIELDS = new Set(["unitWt1", "qty25kg", "qtyBag", "qtyBin", "unitWt2", "qtyAfter"]);

let settings = loadLocalSettings();
let currentFormKey = null;
let pendingFormKey = null;
let formState = null;
let templateCache = {};
let previewBlobUrl = null;
let isGeneratingPdf = false;
let adminUnlocked = false;
let adminDraftSigs = {};
let adminDraftFormLabels = {};
let adminDraftTableHeaders = {};
let adminDraftOrder = [];

function deepClone(obj) { return JSON.parse(JSON.stringify(obj)); }
function esc(v) { return String(v || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function ph(key) { return esc((settings.placeholders && settings.placeholders[key] !== undefined) ? settings.placeholders[key] : (FALLBACK_SETTINGS.placeholders[key] || "")); }
function pf(key) { return (settings.prefixes && settings.prefixes[key] !== undefined) ? settings.prefixes[key] : (FALLBACK_SETTINGS.prefixes[key] || ""); }
function dn(key) { return (settings.docNames && settings.docNames[key]) ? settings.docNames[key] : (FORM_DEFS[key]?.filePrefix || ""); }
function fl(key) { const d = FORM_DEFS[key] || {}; const c = settings.formLabels?.[key] || {}; return { shortCode: c.shortCode || d.shortCode || key, title: c.title || d.title || key }; }
function th(formKey, colKey, fallback = "") { return esc(settings.tableHeaders?.[formKey]?.[colKey] || FALLBACK_SETTINGS.tableHeaders?.[formKey]?.[colKey] || fallback); }
function isSigEnabled(formKey) { return Boolean(settings.signatures?.enabledForms?.[formKey]); }
function hasSavedSig(name) { if (!name) return false; return Boolean(settings.signatures?.images?.[name] || Object.keys(settings.signatures?.images || {}).find(k => k.toLowerCase() === String(name).trim().toLowerCase())); }

function getDateFormatSpec(formatHint = "DD/MM/YYYY") {
  const hint = String(formatHint || "").trim();
  const isMonthYear = /^[\/\-.]\s*(MM|\d{1,2})\s*[\/\-.]\s*(YYYY|\d{4})/i.test(hint) || /e\.g\.\s*[\/\-.]\d{1,2}[\/\-.]\d{4}/i.test(hint);
  let sep = "/";
  if (hint.includes(".")) sep = ".";
  else if (hint.includes("-")) sep = "-";
  else if (hint.includes("/")) sep = "/";
  return { mode: isMonthYear ? "monthYear" : "full", sep };
}

function getBatchDateFormatHint() {
  const pref = String(pf("batch_date") || "").trim();
  if (pref && /^[\/\-.]/.test(pref)) return `${pref[0]}MM${pref[0]}YYYY`;
  const hint = String((settings.placeholders && settings.placeholders.batch_date) || FALLBACK_SETTINGS.placeholders.batch_date || "");
  if (hint.includes(".")) return ".MM.YYYY";
  if (hint.includes("-")) return "-MM-YYYY";
  return "/MM/YYYY";
}

function getFormDateFormatHint(formKey) {
  const rawPh = (k, fb) => (settings.placeholders && settings.placeholders[k] !== undefined) ? settings.placeholders[k] : (FALLBACK_SETTINGS.placeholders[k] || fb);
  if (formKey === "rm_balance") return rawPh("rmBal_date", "DD-MM-YYYY");
  if (formKey === "rm_reject") return rawPh("rmRej_date", "DD.MM.YYYY");
  if (formKey === "fg_reject") return rawPh("fgRej_date", "DD.MM.YYYY");
  if (formKey === "batch_l1") return getBatchDateFormatHint();
  if (formKey === "overtails") return rawPh("over_date", "DD/MM/YYYY");
  return rawPh("pfo_date", "DD/MM/YYYY");
}

function formatDateBySpec(dateObj, spec) {
  const d = dateObj instanceof Date && !isNaN(dateObj) ? dateObj : new Date();
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  if (spec.mode === "monthYear") return `${spec.sep}${mm}${spec.sep}${yyyy}`;
  return `${dd}${spec.sep}${mm}${spec.sep}${yyyy}`;
}

function parseDateBySpec(rawStr, spec) {
  const today = new Date();
  const s = String(rawStr || "").trim();
  if (!s) return new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (spec.mode === "monthYear") {
    const m = s.match(/(\d{1,2})\s*[\/\-.]\s*(\d{4})/);
    if (m) {
      const mo = Math.min(12, Math.max(1, parseInt(m[1], 10)));
      const yr = Math.min(2099, Math.max(1990, parseInt(m[2], 10)));
      return new Date(yr, mo - 1, 1);
    }
    return new Date(today.getFullYear(), today.getMonth(), 1);
  }
  const m = s.match(/(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{2,4})/);
  if (m) {
    const dy = Math.min(31, Math.max(1, parseInt(m[1], 10)));
    const mo = Math.min(12, Math.max(1, parseInt(m[2], 10)));
    let yr = parseInt(m[3], 10);
    if (yr < 100) yr += 2000;
    const maxDay = new Date(yr, mo, 0).getDate();
    return new Date(yr, mo - 1, Math.min(dy, maxDay));
  }
  return new Date(today.getFullYear(), today.getMonth(), today.getDate());
}

function getTodayStr(formatHint = "DD/MM/YYYY") {
  return formatDateBySpec(new Date(), getDateFormatSpec(formatHint));
}

function mergeSettings(base, incoming) {
  if (!incoming) return deepClone(base);
  const allKeys = Object.keys(FORM_DEFS);
  let order = Array.isArray(incoming.formOrder) ? incoming.formOrder.filter(k => FORM_DEFS[k]) : [...base.formOrder];
  allKeys.forEach(k => { if (!order.includes(k)) order.push(k); });
  return {
    configVersion: incoming.configVersion || base.configVersion || 5,
    formOrder: order,
    docNames: { ...base.docNames, ...(incoming.docNames || {}) },
    staff: {
      supervisors: incoming.staff?.supervisors || base.staff.supervisors,
      qc: incoming.staff?.qc || base.staff.qc,
      batchingLeaders: incoming.staff?.batchingLeaders || base.staff.batchingLeaders
    },
    chips: {
      rmRejectActions: incoming.chips?.rmRejectActions || base.chips.rmRejectActions,
      rmBalanceRemarks: incoming.chips?.rmBalanceRemarks || base.chips.rmBalanceRemarks,
      locations: incoming.chips?.locations || base.chips.locations
    },
    pfo: { ...base.pfo, ...(incoming.pfo || {}) },
    pco: { ...base.pco, ...(incoming.pco || {}) },
    fontSizes: { ...base.fontSizes, ...(incoming.fontSizes || {}) },
    prefixes: { ...base.prefixes, ...(incoming.prefixes || {}) },
    placeholders: { ...base.placeholders, ...(incoming.placeholders || {}) },
    signatures: {
      enabledForms: { ...base.signatures.enabledForms, ...(incoming.signatures?.enabledForms || {}) },
      images: { ...base.signatures.images, ...(incoming.signatures?.images || {}) }
    },
    formLabels: Object.keys(base.formLabels).reduce((acc, k) => {
      acc[k] = { ...base.formLabels[k], ...(incoming.formLabels?.[k] || {}) };
      return acc;
    }, {}),
    tableHeaders: Object.keys(base.tableHeaders).reduce((acc, k) => {
      acc[k] = { ...base.tableHeaders[k], ...(incoming.tableHeaders?.[k] || {}) };
      return acc;
    }, {}),
    shared: { ...base.shared, ...(incoming.shared || {}) }
  };
}

function loadLocalSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_SETTINGS_KEY) || "null");
    return mergeSettings(FALLBACK_SETTINGS, saved);
  } catch {
    return deepClone(FALLBACK_SETTINGS);
  }
}

function saveLocalSettings() {
  localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
  applyFillColor();
}

async function syncGlobalSettings(force = false) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  try {
    const res = await fetch(`./config/settings.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return false;
    const remote = await res.json();
    const remoteVer = Number(remote.configVersion || 0);
    const localVer = Number(settings.configVersion || 0);
    if (remoteVer > localVer || (force && remoteVer >= localVer)) {
      settings = mergeSettings(FALLBACK_SETTINGS, remote);
      saveLocalSettings();
      if (!force) {
        if (!currentFormKey) renderHomepage();
        else { renderSidebar(); renderCurrentFormBody(); }
        showToast("Synced latest Admin settings from GitHub!", "success");
      }
      return true;
    }
    return false;
  } catch {
    return false;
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
  window._toastTimer = setTimeout(() => { el.className = "toast"; }, 3600);
}

// ============================================================
// TIME & COMPOSITION HELPERS (PFO / PCO)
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
    if (hm) { let h = parseInt(hm[1], 10); if (h > 12 && h <= 23) h -= 12; if (h === 0) h = 12; return `${h}:${hm[2]} ${suf}`; }
    const m4 = base.match(/^(\d{2})(\d{2})$/);
    if (m4) { let h = parseInt(m4[1], 10); if (h > 12 && h <= 23) h -= 12; if (h === 0) h = 12; return `${h}:${m4[2]} ${suf}`; }
    if (/^\d{1,2}$/.test(base)) { let h = parseInt(base, 10); if (h > 12 && h <= 23) h -= 12; if (h === 0) h = 12; return `${h}:00 ${suf}`; }
    return `${base} ${suf}`;
  }
  const m24 = s.match(/^(\d{1,2})[.:](\d{2})$/);
  if (m24) {
    const h = parseInt(m24[1], 10), min = m24[2];
    if (h >= 13 && h <= 23) return `${h - 12}:${min} pm`;
    if (h === 0) return `12:${min} am`;
    if (h === 12) return `12:${min} pm`;
    if (m24[1].length === 2 && m24[1].startsWith("0") && h >= 1 && h <= 9) return `${h}:${min} am`;
    return `${h}:${min}`;
  }
  const m4 = s.match(/^(\d{2})(\d{2})$/);
  if (m4) {
    const h = parseInt(m4[1], 10), min = m4[2];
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
  let s = String(raw || "").trim().replace(/\s*(am|pm)$/i, "").trim().replace(".", ":");
  if (!s) return "";
  const hm = s.match(/^(\d{1,2}):(\d{2})$/);
  if (hm) { let h = parseInt(hm[1], 10); if (h > 12 && h <= 23) h -= 12; if (h === 0) h = 12; s = `${h}:${hm[2]}`; }
  else if (/^(\d{2})(\d{2})$/.test(s)) { const m4 = s.match(/^(\d{2})(\d{2})$/); let h = parseInt(m4[1], 10); if (h > 12 && h <= 23) h -= 12; if (h === 0) h = 12; s = `${h}:${m4[2]}`; }
  else if (/^\d{1,2}$/.test(s)) { let h = parseInt(s, 10); if (h > 12 && h <= 23) h -= 12; if (h === 0) h = 12; s = `${h}:00`; }
  return `${s} ${suffix.toLowerCase()}`;
}

function stripIgnoredPrefixes(token) {
  let out = String(token || "").trim().toUpperCase();
  if (!out) return "";
  String(settings.shared.ignorePrefixes || "").split(",").map(p => p.trim()).filter(Boolean).forEach(pref => {
    const escPref = pref.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`^${escPref}[\\s\\-_]*`, "i");
    if (re.test(out)) { const stripped = out.replace(re, "").trim(); if (stripped.length > 0) out = stripped; }
  });
  return out;
}

function computeComposition(powderName, prevProd) {
  const parts = [];
  const add = (str, strip) => {
    if (!str) return;
    str.split("+").map(s => s.trim()).filter(Boolean).forEach(raw => {
      const tok = (strip ? stripIgnoredPrefixes(raw) : raw).toUpperCase();
      if (tok && !parts.includes(tok)) parts.push(tok);
    });
  };
  add(powderName, false);
  add(prevProd, true);
  return parts.join(" + ");
}

// ============================================================
// FORM STATE FACTORIES & PERSISTENCE
// ============================================================
function createPfoPcoRow(active, formKey) {
  if (!active) {
    return {
      active: false, date: "", time: "", line: "",
      prevWoNo: "", prevProd: "", nextWoNo: "", nextProd: "",
      powderName: "", lotNo: "", unitWt1: "", qty25kg: "", qtyBag: "", qtyBin: "",
      comp: "", compManual: false, unitWt2: "", qtyAfter: "", pfoLot: "", remarks: "", sigSup: "", sigQc: ""
    };
  }
  const fs = settings[formKey] || settings.pfo;
  return {
    active: true, date: getTodayStr(getFormDateFormatHint(formKey)), time: "", line: "",
    prevWoNo: (fs.woPrefix || "").toUpperCase(), prevProd: "",
    nextWoNo: (fs.woPrefix || "").toUpperCase(), nextProd: "",
    powderName: (fs.powderName || "").toUpperCase(),
    lotNo: (fs.lotNo || "").toUpperCase(),
    unitWt1: PdfEngine.pad2Num((fs.unitWt || "").toUpperCase()),
    qty25kg: "", qtyBag: "", qtyBin: "",
    comp: "", compManual: false,
    unitWt2: PdfEngine.pad2Num((fs.unitWt || "").toUpperCase()),
    qtyAfter: "",
    pfoLot: (fs.lotPrefix || "").toUpperCase(),
    remarks: fs.remarks || "",
    sigSup: "", sigQc: ""
  };
}

function createBlankRowForType(type) {
  if (type === "rm_balance") return { sn: "", material: "", lotNo: "", good: "", damage: "", unitWt: pf("rmBal_unitWt"), totalWt: "", location: pf("rmBal_location") || "5P", remarks: pf("rmBal_remarks") };
  if (type === "rm_reject")  return { sn: "", desc: "", groupNo: "", lotNo: "", qty: "", unitWt: pf("rmRej_unitWt"), location: pf("rmRej_location") || "5P", defect: "", action: "" };
  if (type === "batch_l1")   return { groupNo: "", lotNo: "", desc: "", preWeigh: false, dosing: false, unitWt: pf("batch_unitWt"), qtyBag: "", totalAmt: "" };
  if (type === "fg_reject")  return { sn: "", lotNo: pf("fgRej_lot"), qty: "", unitWt: pf("fgRej_unitWt"), defect: "", action: "" };
  if (type === "overtails")  return { sn: "", date: "", shift: "", unitWt: pf("over_unitWt"), noBag: pf("over_noBag"), action: pf("over_action"), checkedSup: "", psoLot: pf("over_lot"), remarks: pf("over_remarks") };
  return {};
}

function createFreshState(formKey) {
  const cfg = FORM_DEFS[formKey];
  const woPref = settings.shared.woPrefix || "PRD26-0";
  if (cfg.type === "pfo_pco") {
    return {
      filename: "", manualFilename: false, meta: {},
      rows: [createPfoPcoRow(true, formKey), createPfoPcoRow(false, formKey), createPfoPcoRow(false, formKey), createPfoPcoRow(false, formKey), createPfoPcoRow(false, formKey)]
    };
  }
  if (cfg.type === "rm_balance") {
    return {
      filename: "", manualFilename: false,
      meta: { recordDate: getTodayStr(getFormDateFormatHint("rm_balance")), workOrder: pf("rmBal_wo") || woPref, product: pf("rmBal_product"), leader: "", supervisor: "", qc: "" },
      rows: Array.from({ length: 5 }, () => createBlankRowForType("rm_balance"))
    };
  }
  if (cfg.type === "rm_reject") {
    return {
      filename: "", manualFilename: false,
      meta: { date: getTodayStr(getFormDateFormatHint("rm_reject")), workOrder: pf("rmRej_wo"), poNo: pf("rmRej_po"), product: pf("rmRej_product"), regNo: pf("rmRej_reg"), handedBy: "", checkedQc: "" },
      rows: Array.from({ length: 4 }, () => createBlankRowForType("rm_reject"))
    };
  }
  if (cfg.type === "batch_l1") {
    return {
      filename: "", manualFilename: false,
      meta: {
        useBatchRange: false, batchFrom: pf("batch_from"), batchTo: pf("batch_to"),
        shiftNo: "1st Shift", batchDate: getTodayStr(getFormDateFormatHint("batch_l1")),
        workOrder: pf("batch_wo") || woPref, product: pf("batch_product"), prodCode: pf("batch_code"),
        sigLeader: "", sigVerifier: "",
        sigLeaderUseName: false, sigVerifierUseName: false
      },
      rows: Array.from({ length: 8 }, () => createBlankRowForType("batch_l1"))
    };
  }
  if (cfg.type === "fg_reject") {
    return {
      filename: "", manualFilename: false,
      meta: { date: getTodayStr(getFormDateFormatHint("fg_reject")), workOrder: pf("fgRej_wo") || woPref, product: pf("fgRej_product"), handedBy: "", verifiedQc: "" },
      rows: Array.from({ length: 4 }, () => createBlankRowForType("fg_reject"))
    };
  }
  if (cfg.type === "overtails") {
    return {
      filename: "", manualFilename: false,
      meta: { workOrder: pf("over_wo"), product: pf("over_product"), verifiedQc: "", approvedMgt: pf("over_approvedMgt") },
      rows: Array.from({ length: 4 }, () => createBlankRowForType("overtails"))
    };
  }
  return { filename: "", manualFilename: false, meta: {}, rows: [] };
}

function loadFormState(formKey) {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_STATE_PREFIX + formKey) || "null");
    if (saved && Array.isArray(saved.rows)) return saved;
  } catch {}
  return createFreshState(formKey);
}

function saveFormState(formKey = currentFormKey) {
  if (!formKey || !formState) return;
  localStorage.setItem(STORAGE_STATE_PREFIX + formKey, JSON.stringify(formState));
  refreshSidebarDraftBadge(formKey);
}

function refreshSidebarDraftBadge(formKey) {
  const btn = document.querySelector(`#sidebarFormsNav [data-nav-key="${formKey}"]`);
  if (!btn) return;
  const draft = getSavedDraftInfo(formKey);
  let pill = btn.querySelector(".nav-draft-pill");
  if (draft.hasDraft && !pill) {
    pill = document.createElement("span");
    pill.className = "nav-draft-pill";
    pill.textContent = "Draft";
    btn.appendChild(pill);
  } else if (!draft.hasDraft && pill) {
    pill.remove();
  }
}

function getSavedDraftInfo(formKey) {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_STATE_PREFIX + formKey) || "null");
    if (!saved || !Array.isArray(saved.rows)) return { hasDraft: false, label: "" };
    const cfg = FORM_DEFS[formKey];

    if (cfg.type === "pfo_pco") {
      const fs = settings[formKey] || settings.pfo;
      const active = saved.rows.filter(r => r.active);
      const lots = extractPfoPcoLots(saved.rows, formKey);
      let mod = active.length > 1 || lots.length > 0;
      if (!mod && active.length === 1) {
        const r = active[0];
        if ([r.time, r.line, r.prevProd, r.nextProd, r.qty25kg, r.qtyBag, r.qtyBin, r.qtyAfter, r.comp].some(v => String(v || "").trim()) ||
            (r.prevWoNo || "").trim().toUpperCase() !== (fs.woPrefix || "").toUpperCase()) {
          mod = true;
        }
      }
      return { hasDraft: mod, label: lots.length ? `${cfg.lotCode}-${lots.join(", ")}` : `${active.length} active row${active.length > 1 ? "s" : ""}` };
    }

    const fresh = createFreshState(formKey);
    const blankRow = createBlankRowForType(cfg.type);
    const filledRows = saved.rows.filter(r => Object.entries(r).some(([k, v]) => {
      if (k === "sn") return false;
      if (k === "preWeigh" || k === "dosing") return v === true;
      return String(v || "").trim() !== String(blankRow[k] || "").trim();
    }));
    const metaChanged = Object.entries(saved.meta || {}).some(([k, v]) => {
      if (k === "recordDate" || k === "date") return false;
      if (typeof v === "boolean") return v !== Boolean(fresh.meta[k]);
      return String(v || "").trim() !== String(fresh.meta[k] || "").trim();
    });

    if (filledRows.length > 0 || metaChanged) {
      const wo = (saved.meta?.workOrder || "").trim();
      const woDef = String(fresh.meta?.workOrder || "").trim();
      const lbl = (wo && wo !== woDef) ? wo : (filledRows.length > 0 ? `${filledRows.length} row${filledRows.length !== 1 ? "s" : ""} filled` : "Draft saved");
      return { hasDraft: true, label: lbl };
    }
    return { hasDraft: false, label: "" };
  } catch {
    return { hasDraft: false, label: "" };
  }
}

// ============================================================
// AUTO-NAMING FOR ALL 7 FORMS
// ============================================================
function extractPfoPcoLots(rows, formKey) {
  const cfg = FORM_DEFS[formKey];
  const re = new RegExp(`^${cfg.lotCode}[-\\s]*`, "i");
  const nums = [];
  rows.forEach(r => {
    if (!r.active) return;
    const raw = (r.pfoLot || "").trim().toUpperCase();
    if (!raw) return;
    const stripped = raw.replace(re, "").trim();
    if (stripped) nums.push(stripped);
  });
  return nums;
}

function generateAutoFileName(formKey = currentFormKey, state = formState) {
  if (!formKey || !state) return "";
  const cfg = FORM_DEFS[formKey];
  const docPrefix = dn(formKey);

  if (cfg.type === "pfo_pco") {
    const nums = extractPfoPcoLots(state.rows, formKey);
    if (nums.length === 0) return "";
    if (nums.length === 1) return `${docPrefix} - ${cfg.lotCode}-${nums[0]}`;
    if (nums.length === 2) return `${docPrefix} - ${cfg.lotCode}-${nums[0]} & ${nums[1]}`;
    return `${docPrefix} - ${cfg.lotCode}-${nums[0]} , ${nums.slice(1, -1).join(" , ")} & ${nums[nums.length - 1]}`;
  }
  if (cfg.type === "rm_balance") {
    const wo = (state.meta.workOrder || "").trim().toUpperCase();
    return wo ? `${docPrefix} ${wo}` : docPrefix;
  }
  if (cfg.type === "rm_reject") {
    const tag = (state.meta.workOrder || "").trim().toUpperCase() || (state.meta.poNo || "").trim().toUpperCase();
    return tag ? `${docPrefix} - ${tag}` : docPrefix;
  }
  if (cfg.type === "batch_l1") {
    const wo = (state.meta.workOrder || "").trim().toUpperCase();
    const m = wo.match(/(\d{4})$/);
    return m ? m[1] : (wo || docPrefix);
  }
  if (cfg.type === "fg_reject") {
    const wo = (state.meta.workOrder || "").trim().toUpperCase();
    return wo ? `${docPrefix} ${wo}` : docPrefix;
  }
  if (cfg.type === "overtails") {
    const nums = [];
    state.rows.forEach(r => {
      const stripped = (r.psoLot || "").trim().replace(/^PSO[-\s]*/i, "").trim();
      if (stripped) nums.push(stripped);
    });
    if (nums.length === 1) return `${docPrefix} - ${nums[0]}`;
    if (nums.length > 1) return `${docPrefix} - ${nums.join(" & ")}`;
    const wo = (state.meta.workOrder || "").trim().toUpperCase();
    return wo ? `${docPrefix} - ${wo}` : docPrefix;
  }
  return docPrefix;
}

function updateAutoFileName(force = false) {
  const input = document.getElementById("fileNameInput");
  if (!input || !formState) return;
  if (!formState.manualFilename || force) {
    const auto = generateAutoFileName();
    input.value = auto;
    formState.filename = auto;
    saveFormState();
  }
}

// ============================================================
// SIDEBAR & COLORFUL HOMEPAGE DASHBOARD
// ============================================================
function renderSidebar() {
  const nav = document.getElementById("sidebarFormsNav");
  nav.innerHTML = "";
  document.getElementById("navHome").classList.toggle("active", !currentFormKey);

  settings.formOrder.forEach(key => {
    const cfg = FORM_DEFS[key];
    if (!cfg) return;
    const draft = getSavedDraftInfo(key);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "nav-item" + (currentFormKey === key ? " active" : "");
    btn.dataset.navKey = key;
    btn.innerHTML = `
      <span class="nav-dot" style="background:${cfg.dotColor}"></span>
      <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(fl(key).shortCode)}</span>
      ${draft.hasDraft ? `<span class="nav-draft-pill">Draft</span>` : ""}
    `;
    btn.onclick = () => {
      if (window.innerWidth <= 820) document.getElementById("sidebar").classList.add("collapsed");
      if (currentFormKey === key) return;
      handleFormSelect(key);
    };
    nav.appendChild(btn);
  });
}

function renderHomepage(fromPopstate = false) {
  const isPop = fromPopstate === true;
  const wasInEditor = currentFormKey !== null;
  currentFormKey = null;
  formState = null;
  if (!isPop && wasInEditor) {
    history.pushState({ view: "home" }, "", window.location.pathname + window.location.search);
  } else if (!isPop && window.location.hash) {
    history.replaceState({ view: "home" }, "", window.location.pathname + window.location.search);
  }

  document.getElementById("homeView").classList.remove("hidden");
  document.getElementById("editorView").classList.add("hidden");
  document.getElementById("editorActions").classList.add("hidden");
  document.getElementById("homeActions").classList.remove("hidden");
  document.getElementById("topbarTitle").textContent = "Home";
  document.getElementById("topbarSub").textContent = "ANBROS INDUSTRIES(S) PTE LTD • Production & QC Records";

  const grid = document.getElementById("tileGrid");
  grid.innerHTML = "";

  let draftCount = 0;
  settings.formOrder.forEach(key => {
    const cfg = FORM_DEFS[key];
    if (!cfg) return;
    const draft = getSavedDraftInfo(key);
    if (draft.hasDraft) draftCount++;

    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = `dash-tile ${cfg.tileTheme}`;
    tile.innerHTML = `
      <div class="tile-watermark">${cfg.icon}</div>
      <div class="tile-body">
        <div class="tile-code">${esc(fl(key).shortCode)}</div>
        <div class="tile-title">${esc(fl(key).title)}</div>
        <div class="tile-doc">${esc(cfg.docNo)}</div>
        <div class="tile-draft">${draft.hasDraft
          ? `<span>💾 ${esc(draft.label)}</span><span class="tile-clear-draft" role="button" tabindex="0" title="Clear saved draft" data-clear-draft="${key}">✕</span>`
          : "✨ Ready"}</div>
      </div>
      <div class="tile-footer"><span>Open Form</span><span>➔</span></div>
    `;
    tile.onclick = (e) => {
      if (e.target.closest("[data-clear-draft]")) return;
      handleFormSelect(key);
    };
    const clearBtn = tile.querySelector("[data-clear-draft]");
    if (clearBtn) {
      const doClear = (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
        if (!confirm(`Clear saved draft for ${fl(key).title}?`)) return;
        localStorage.removeItem(STORAGE_STATE_PREFIX + key);
        renderHomepage(true);
        showToast(`Cleared draft for ${fl(key).shortCode}.`, "success");
      };
      clearBtn.onclick = doClear;
      clearBtn.onkeydown = (ev) => { if (ev.key === "Enter" || ev.key === " ") doClear(ev); };
    }
    grid.appendChild(tile);
  });

  const statsEl = document.getElementById("homeStats");
  if (statsEl) {
    statsEl.innerHTML = `
      <span class="stat-pill">📄 ${settings.formOrder.length} Forms</span>
      <span class="stat-pill ${draftCount > 0 ? 'has-drafts' : ''}">💾 ${draftCount} Saved Draft${draftCount === 1 ? '' : 's'}</span>
    `;
  }

  renderSidebar();
}

function handleFormSelect(formKey) {
  const info = getSavedDraftInfo(formKey);
  if (info.hasDraft) {
    pendingFormKey = formKey;
    const cfg = FORM_DEFS[formKey];
    document.getElementById("resumeModalTitle").textContent = `${fl(formKey).shortCode} — ${fl(formKey).title}`;
    document.getElementById("resumeSummary").innerHTML = `
      Saved details found locally for <strong>${esc(fl(formKey).title)}</strong>.<br>
      <strong>Saved Progress:</strong> ${esc(info.label)}
    `;
    document.getElementById("resumeModal").classList.add("open");
  } else {
    openEditor(formKey, true);
  }
}

function openEditor(formKey, resetFirst = false, fromPopstate = false, forceFreshTpl = false) {
  const prevKey = currentFormKey;
  currentFormKey = formKey;
  const cfg = FORM_DEFS[formKey];
  if (!fromPopstate && prevKey !== formKey) {
    if (window.location.hash !== `#${formKey}`) {
      history.pushState({ view: "editor", formKey }, "", `#${formKey}`);
    }
  }

  if (resetFirst) {
    formState = createFreshState(formKey);
    saveFormState(formKey);
  } else {
    formState = loadFormState(formKey);
  }

  document.getElementById("homeView").classList.add("hidden");
  document.getElementById("editorView").classList.remove("hidden");
  document.getElementById("homeActions").classList.add("hidden");
  document.getElementById("editorActions").classList.remove("hidden");
  document.getElementById("topbarTitle").textContent = `${fl(formKey).title} (${fl(formKey).shortCode})`;
  document.getElementById("topbarSub").textContent = `ANBROS INDUSTRIES(S) PTE LTD • ${cfg.docNo}`;

  const fnInput = document.getElementById("fileNameInput");
  fnInput.value = formState.filename || generateAutoFileName();
  fnInput.placeholder = `Enter filename for ${fl(formKey).shortCode}…`;

  renderSidebar();
  renderCurrentFormBody();
  updateAutoFileName();
  autoLoadTemplate(formKey, forceFreshTpl);
}

// ============================================================
// SCROLLABLE DATE PICKER & WHEEL POPOVER (ALL FORMS)
// ============================================================
const MONTH_NAMES_SHORT = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
let activeDatePopoverInput = null;
let datePopoverEl = null;

function dateInputHtml(attrs, value, placeholder, fmtHint, extraClass = "") {
  const cls = extraClass ? ` ${extraClass}` : "";
  return `<div class="date-input-wrap${cls}"><input type="text" ${attrs} data-date-input="1" data-date-fmt="${esc(fmtHint)}" value="${esc(value)}" placeholder="${esc(placeholder)}" title="Scroll mouse wheel to adjust date, or click 📅" /><button type="button" class="date-pick-btn" tabindex="-1" title="Open scrollable date picker">📅</button></div>`;
}

function closeDateWheelPopover() {
  if (datePopoverEl) datePopoverEl.classList.remove("open");
  activeDatePopoverInput = null;
}

function ensureDateWheelPopover() {
  if (datePopoverEl) return datePopoverEl;
  const el = document.createElement("div");
  el.id = "dateWheelPopover";
  el.className = "date-wheel-popover";
  document.body.appendChild(el);
  datePopoverEl = el;

  document.addEventListener("mousedown", (e) => {
    if (!datePopoverEl.classList.contains("open")) return;
    if (datePopoverEl.contains(e.target)) return;
    if (activeDatePopoverInput && activeDatePopoverInput.closest(".date-input-wrap")?.contains(e.target)) return;
    closeDateWheelPopover();
  });
  window.addEventListener("resize", () => {
    if (datePopoverEl.classList.contains("open")) closeDateWheelPopover();
  });
  return el;
}

function setDateInputValue(inp, dateObj, spec) {
  const formatted = formatDateBySpec(dateObj, spec);
  // Activate PFO/PCO row cleanly if needed before setting date
  if (currentFormKey && FORM_DEFS[currentFormKey]?.type === "pfo_pco" && inp.dataset.row !== undefined) {
    const rIdx = parseInt(inp.dataset.row, 10);
    if (!isNaN(rIdx) && formState?.rows?.[rIdx] && !formState.rows[rIdx].active) {
      formState.rows[rIdx] = createPfoPcoRow(true, currentFormKey);
      formState.rows[rIdx].date = formatted;
      saveFormState();
      renderCurrentFormBody();
      const freshInp = document.querySelector(`[data-row="${rIdx}"][data-field="date"]`);
      if (freshInp) activeDatePopoverInput = freshInp;
      return;
    }
  }
  inp.value = formatted;
  inp.dispatchEvent(new Event("input", { bubbles: true }));
}

function openDateWheelPopover(inp) {
  const pop = ensureDateWheelPopover();
  if (activeDatePopoverInput === inp && pop.classList.contains("open")) {
    closeDateWheelPopover();
    return;
  }
  activeDatePopoverInput = inp;

  const spec = getDateFormatSpec(inp.dataset.dateFmt || getFormDateFormatHint(currentFormKey));
  const parsed = parseDateBySpec(inp.value, spec);
  const state = {
    day: parsed.getDate(),
    month: parsed.getMonth() + 1,
    year: parsed.getFullYear()
  };

  const today = new Date();
  const minYear = Math.min(state.year, today.getFullYear()) - 5;
  const maxYear = Math.max(state.year, today.getFullYear()) + 5;
  const isMonthYear = spec.mode === "monthYear";

  const makeItemsHtml = (items, selectedVal) =>
    `<div class="dw-spacer"></div>` +
    items.map(it => `<button type="button" class="dw-item ${it.val === selectedVal ? "active" : ""}" data-dw-val="${it.val}">${esc(it.label)}</button>`).join("") +
    `<div class="dw-spacer"></div>`;

  const daysInMonth = (yr, mo) => new Date(yr, mo, 0).getDate();
  const buildDays = () => Array.from({ length: daysInMonth(state.year, state.month) }, (_, i) => ({ val: i + 1, label: String(i + 1).padStart(2, "0") }));
  const months = MONTH_NAMES_SHORT.map((name, i) => ({ val: i + 1, label: `${String(i + 1).padStart(2, "0")} ${name}` }));
  const years = Array.from({ length: maxYear - minYear + 1 }, (_, i) => ({ val: minYear + i, label: String(minYear + i) }));

  pop.innerHTML = `
    <div class="dw-head">
      <span>${isMonthYear ? "Scroll Month / Year" : "Scroll Date"}</span>
      <div class="dw-head-btns">
        <button type="button" class="btn btn-sm dw-today-btn">Today</button>
        <button type="button" class="btn btn-sm dw-close-btn" title="Close">✕</button>
      </div>
    </div>
    <div class="dw-col-labels ${isMonthYear ? "two-col" : ""}">
      ${isMonthYear ? "" : "<span>Day</span>"}<span>Month</span><span>Year</span>
    </div>
    <div class="dw-wheels ${isMonthYear ? "two-col" : ""}">
      <div class="dw-highlight"></div>
      ${isMonthYear ? "" : `<div class="dw-col" data-dw-col="day">${makeItemsHtml(buildDays(), state.day)}</div>`}
      <div class="dw-col" data-dw-col="month">${makeItemsHtml(months, state.month)}</div>
      <div class="dw-col" data-dw-col="year">${makeItemsHtml(years, state.year)}</div>
    </div>
    <div class="dw-foot">
      <small>Scroll wheel or tap</small>
      <button type="button" class="btn btn-primary btn-sm dw-done-btn">Done</button>
    </div>
  `;

  const ITEM_H = 32;
  const applyDate = () => {
    const maxD = daysInMonth(state.year, state.month);
    if (state.day > maxD) state.day = maxD;
    const dObj = new Date(state.year, state.month - 1, isMonthYear ? 1 : state.day);
    if (activeDatePopoverInput) setDateInputValue(activeDatePopoverInput, dObj, spec);
  };

  const scrollColToVal = (colEl, val, smooth = false) => {
    if (!colEl) return;
    const items = Array.from(colEl.querySelectorAll(".dw-item"));
    const idx = items.findIndex(b => parseInt(b.dataset.dwVal, 10) === val);
    if (idx < 0) return;
    items.forEach((b, i) => b.classList.toggle("active", i === idx));
    colEl.scrollTo({ top: idx * ITEM_H, behavior: smooth ? "smooth" : "auto" });
  };

  const refreshDaysCol = () => {
    const dayCol = pop.querySelector('[data-dw-col="day"]');
    if (!dayCol) return;
    const maxD = daysInMonth(state.year, state.month);
    if (state.day > maxD) state.day = maxD;
    dayCol.innerHTML = makeItemsHtml(buildDays(), state.day);
    bindColClicks(dayCol, "day");
    scrollColToVal(dayCol, state.day, false);
  };

  let suppressScroll = true;
  const bindColClicks = (colEl, colKey) => {
    colEl.querySelectorAll(".dw-item").forEach(btn => {
      btn.onclick = () => {
        const val = parseInt(btn.dataset.dwVal, 10);
        state[colKey] = val;
        if ((colKey === "month" || colKey === "year") && !isMonthYear) refreshDaysCol();
        suppressScroll = true;
        scrollColToVal(colEl, val, true);
        setTimeout(() => { suppressScroll = false; }, 180);
        applyDate();
      };
    });
  };

  pop.querySelectorAll(".dw-col").forEach(colEl => {
    const colKey = colEl.dataset.dwCol;
    bindColClicks(colEl, colKey);
    let timer = null;
    colEl.addEventListener("scroll", () => {
      if (suppressScroll) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const items = Array.from(colEl.querySelectorAll(".dw-item"));
        const idx = Math.min(items.length - 1, Math.max(0, Math.round(colEl.scrollTop / ITEM_H)));
        const picked = items[idx];
        if (!picked) return;
        const val = parseInt(picked.dataset.dwVal, 10);
        items.forEach((b, i) => b.classList.toggle("active", i === idx));
        if (state[colKey] !== val) {
          state[colKey] = val;
          if ((colKey === "month" || colKey === "year") && !isMonthYear) refreshDaysCol();
          applyDate();
        }
      }, 70);
    }, { passive: true });
  });

  pop.querySelector(".dw-today-btn").onclick = () => {
    const now = new Date();
    state.day = now.getDate();
    state.month = now.getMonth() + 1;
    state.year = now.getFullYear();
    suppressScroll = true;
    if (!isMonthYear) refreshDaysCol();
    scrollColToVal(pop.querySelector('[data-dw-col="month"]'), state.month, true);
    scrollColToVal(pop.querySelector('[data-dw-col="year"]'), state.year, true);
    setTimeout(() => { suppressScroll = false; }, 200);
    applyDate();
  };
  pop.querySelector(".dw-close-btn").onclick = closeDateWheelPopover;
  pop.querySelector(".dw-done-btn").onclick = closeDateWheelPopover;

  // Position near input within viewport
  pop.classList.add("open");
  const rect = (inp.closest(".date-input-wrap") || inp).getBoundingClientRect();
  const popW = pop.offsetWidth || 256;
  const popH = pop.offsetHeight || 270;
  let left = rect.left;
  if (left + popW > window.innerWidth - 10) left = Math.max(10, window.innerWidth - popW - 10);
  let top = rect.bottom + 6;
  if (top + popH > window.innerHeight - 10) top = Math.max(10, rect.top - popH - 6);
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;

  // Scroll wheels to initial values
  requestAnimationFrame(() => {
    scrollColToVal(pop.querySelector('[data-dw-col="day"]'), state.day, false);
    scrollColToVal(pop.querySelector('[data-dw-col="month"]'), state.month, false);
    scrollColToVal(pop.querySelector('[data-dw-col="year"]'), state.year, false);
    setTimeout(() => { suppressScroll = false; }, 120);
  });
}

function bindScrollableDates() {
  document.querySelectorAll("#editorBody [data-date-input]").forEach(inp => {
    const spec = getDateFormatSpec(inp.dataset.dateFmt || getFormDateFormatHint(currentFormKey));

    inp.addEventListener("wheel", (e) => {
      if (Math.abs(e.deltaY) < 1) return;
      e.preventDefault();
      const dir = e.deltaY < 0 ? 1 : -1;
      const cur = parseDateBySpec(inp.value, spec);
      if (!inp.value.trim()) {
        setDateInputValue(inp, cur, spec);
        return;
      }
      if (spec.mode === "monthYear") {
        if (e.shiftKey) cur.setFullYear(cur.getFullYear() + dir);
        else cur.setMonth(cur.getMonth() + dir);
      } else {
        if (e.shiftKey) cur.setMonth(cur.getMonth() + dir);
        else cur.setDate(cur.getDate() + dir);
      }
      setDateInputValue(inp, cur, spec);
    }, { passive: false });

    const btn = inp.closest(".date-input-wrap")?.querySelector(".date-pick-btn");
    if (btn) {
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        openDateWheelPopover(inp);
      };
    }
  });
}

// ============================================================
// DYNAMIC EDITOR RENDERER
// ============================================================
function renderCurrentFormBody() {
  closeDateWheelPopover();
  const host = document.getElementById("editorBody");
  const cfg = FORM_DEFS[currentFormKey];
  host.innerHTML = "";

  if (cfg.type === "pfo_pco") renderPfoPcoEditor(host, cfg);
  else if (cfg.type === "rm_balance") renderRmBalanceEditor(host, cfg);
  else if (cfg.type === "rm_reject") renderRmRejectEditor(host, cfg);
  else if (cfg.type === "batch_l1") renderBatchL1Editor(host, cfg);
  else if (cfg.type === "fg_reject") renderFgRejectEditor(host, cfg);
  else if (cfg.type === "overtails") renderOvertailsEditor(host, cfg);

  bindScrollableDates();
}

// ---------- 1 & 2. PFO / PCO EDITOR ----------
function renderPfoPcoEditor(host, cfg) {
  const fs = settings[currentFormKey] || settings.pfo;
  const pfoDateFmt = getFormDateFormatHint(currentFormKey);

  host.innerHTML = `
    <section class="sheet-card">
      <div class="sheet-header">
        <div class="meta">
          <strong>Auto-Save:</strong> Local storage enabled &bull;
          <strong>Auto-UPPERCASE:</strong> Active (except Remarks/Time/Line) &bull;
          <strong>2-Digit Numbers:</strong> Auto-padded
        </div>
        <div class="hint-bar">
          <span><kbd>Enter</kbd> Next cell</span>
          <span><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> Smart navigate</span>
          <span>Time: <kbd>a</kbd>/<kbd>p</kbd> or 24h</span>
          <span>Line: <kbd>1</kbd>/<kbd>2</kbd> &rarr; Prev W/O</span>
        </div>
      </div>
      <div class="table-scroll">
        <table class="record-table" style="min-width:1380px;">
          <colgroup>
            <col style="width:58px;"><col style="width:146px;"><col style="width:108px;"><col style="width:108px;">
            <col style="width:82px;"><col style="width:96px;"><col style="width:52px;"><col style="width:60px;">
            <col style="width:54px;"><col style="width:54px;"><col style="width:96px;"><col style="width:52px;">
            <col style="width:52px;"><col style="width:74px;"><col style="width:96px;"><col style="width:160px;">
          </colgroup>
          <thead>
            <tr>
              <th rowspan="3">#</th>
              <th rowspan="3">${th(currentFormKey,'col1')}</th>
              <th colspan="2">${th(currentFormKey,'group1')}</th>
              <th colspan="6">${th(currentFormKey,'group2')}</th>
              <th colspan="6">${th(currentFormKey,'group3')}</th>
            </tr>
            <tr>
              <th rowspan="2">${th(currentFormKey,'prevWo')}</th><th rowspan="2">${th(currentFormKey,'nextWo')}</th>
              <th rowspan="2">${th(currentFormKey,'powderName')}</th><th rowspan="2">${th(currentFormKey,'lotNo')}</th><th rowspan="2">${th(currentFormKey,'unitWt')}</th>
              <th colspan="3">Qty (bag) used at each location</th>
              <th rowspan="2">${th(currentFormKey,'comp')}</th><th rowspan="2">${th(currentFormKey,'unitWt')}</th><th rowspan="2">${th(currentFormKey,'qtyAfter')}</th>
              <th rowspan="2">${th(currentFormKey,'sig')}<br><small>${isSigEnabled(currentFormKey) ? '(E-Sign)' : '(Manual)'}</small></th><th rowspan="2">${th(currentFormKey,'lotCol')}</th><th rowspan="2">${th(currentFormKey,'remarks')}</th>
            </tr>
            <tr><th>*25kg<br>dumping</th><th>*Bulk<br>Bag</th><th>*Bulk<br>Bin</th></tr>
          </thead>
          <tbody id="pfoTbody"></tbody>
        </table>
      </div>
    </section>
  `;

  const tbody = document.getElementById("pfoTbody");
  formState.rows.forEach((r, idx) => {
    const tr = document.createElement("tr");
    if (!r.active) tr.className = "row-inactive";
    const curAmPm = detectAmPm(r.time);

    let copyOpts = `<option value="">Copy…</option>`;
    for (let s = 0; s < 5; s++) {
      if (s === idx) continue;
      copyOpts += `<option value="${s}">From R${s+1}${formState.rows[s].active ? "" : " (empty)"}</option>`;
    }

    tr.innerHTML = `
      <td>
        <div class="row-ctrl">
          <span class="row-badge">${idx + 1}</span>
          <select class="mini-select" data-act="copyFrom" data-row="${idx}">${copyOpts}</select>
          <button type="button" class="mini-btn clr" data-act="clear" data-row="${idx}">Clr</button>
        </div>
      </td>
      <td>
        <div class="dtl-stack">
          <div class="dtl-item"><span class="dtl-lbl">Date:</span>
            ${dateInputHtml(`class="cell-input" data-row="${idx}" data-field="date"`, r.date, ph("pfo_date"), pfoDateFmt, "compact")}
          </div>
          <div class="dtl-item"><span class="dtl-lbl">Time:</span>
            <div class="time-row">
              <input type="text" class="cell-input" data-row="${idx}" data-field="time" value="${esc(r.time)}" placeholder="${ph('pfo_time')}" />
              <div class="ampm-group">
                <button type="button" class="ampm-pill ${curAmPm === 'am' ? 'active' : ''}" data-row="${idx}" data-ampm="am" tabindex="-1">am</button>
                <button type="button" class="ampm-pill ${curAmPm === 'pm' ? 'active' : ''}" data-row="${idx}" data-ampm="pm" tabindex="-1">pm</button>
              </div>
            </div>
          </div>
          <div class="dtl-item"><span class="dtl-lbl">Line:</span>
            <div class="line-bubbles" tabindex="0" data-row="${idx}" data-field="line">
              <button type="button" class="line-pill ${r.line === 'Line 1' ? 'active' : ''}" data-row="${idx}" data-line="Line 1" tabindex="-1">L1</button>
              <button type="button" class="line-pill ${r.line === 'Line 2' ? 'active' : ''}" data-row="${idx}" data-line="Line 2" tabindex="-1">L2</button>
            </div>
          </div>
        </div>
      </td>
      <td><div class="wo-stack">
        <input type="text" class="cell-input align-left" data-row="${idx}" data-field="prevWoNo" value="${esc(r.prevWoNo)}" placeholder="${esc(fs.woPrefix)}XXX" />
        <div class="wo-divider"></div>
        <input type="text" class="cell-input align-left" data-row="${idx}" data-field="prevProd" value="${esc(r.prevProd)}" placeholder="${ph('pfo_prevProd')}" />
      </div></td>
      <td><div class="wo-stack">
        <input type="text" class="cell-input align-left" data-row="${idx}" data-field="nextWoNo" value="${esc(r.nextWoNo)}" placeholder="${esc(fs.woPrefix)}XXX" />
        <div class="wo-divider"></div>
        <input type="text" class="cell-input align-left" data-row="${idx}" data-field="nextProd" value="${esc(r.nextProd)}" placeholder="${ph('pfo_nextProd')}" />
      </div></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="powderName" value="${esc(r.powderName)}" placeholder="${esc(fs.powderName)}" /></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="lotNo" value="${esc(r.lotNo)}" placeholder="${esc(fs.lotNo)}" /></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="unitWt1" value="${esc(r.unitWt1)}" placeholder="${esc(fs.unitWt)}" /></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="qty25kg" value="${esc(r.qty25kg)}" placeholder="NA" /></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="qtyBag" value="${esc(r.qtyBag)}" placeholder="NA" /></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="qtyBin" value="${esc(r.qtyBin)}" placeholder="NA" /></td>
      <td><textarea class="cell-textarea" rows="3" data-row="${idx}" data-field="comp" placeholder="AUTO">${esc(r.comp)}</textarea></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="unitWt2" value="${esc(r.unitWt2)}" placeholder="${esc(fs.unitWt)}" /></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="qtyAfter" value="${esc(r.qtyAfter)}" placeholder="04" /></td>
      <td>${isSigEnabled(currentFormKey) ? `
        <div class="sig-select-stack">
          <select data-pfo-sig="sigSup" data-row="${idx}">
            <option value="">Sup…</option>
            ${(settings.staff.supervisors || []).map(n => `<option value="${esc(n)}" ${r.sigSup === n ? 'selected' : ''}>${esc(n)}${hasSavedSig(n) ? ' ✍️' : ''}</option>`).join("")}
          </select>
          <select data-pfo-sig="sigQc" data-row="${idx}">
            <option value="">QC…</option>
            ${(settings.staff.qc || []).map(n => `<option value="${esc(n)}" ${r.sigQc === n ? 'selected' : ''}>${esc(n)}${hasSavedSig(n) ? ' ✍️' : ''}</option>`).join("")}
          </select>
        </div>` : `<div class="sig-blank">Manual<br>Sign Later</div>`}</td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="pfoLot" value="${esc(r.pfoLot)}" placeholder="${esc(fs.lotPrefix)}XXXX" /></td>
      <td>
        <textarea class="cell-textarea align-left" rows="4" data-row="${idx}" data-field="remarks" placeholder="Remarks…">${esc(r.remarks)}</textarea>
        ${!r.remarks.trim() ? `<div class="chip-bar left"><button type="button" class="quick-chip" data-act="quickRem" data-row="${idx}">↺ Default</button></div>` : ""}
      </td>
    `;
    tbody.appendChild(tr);
  });

  bindPfoPcoEvents(fs);
}

function pfoFocus(rowIdx, fieldName, cursorMode = "default") {
  const el = document.querySelector(`[data-row="${rowIdx}"][data-field="${fieldName}"]`);
  if (!el) return;
  el.focus();
  if (el.tagName === "INPUT" && el.type === "text") {
    if (cursorMode === "start") el.setSelectionRange(0, 0);
    else if (cursorMode === "end") el.setSelectionRange(el.value.length, el.value.length);
    else if (fieldName === "unitWt1" || fieldName === "unitWt2" || fieldName === "date") el.select();
    else el.setSelectionRange(el.value.length, el.value.length);
  }
}

function handlePfoSmartArrows(e, rowIdx, fieldName, el) {
  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) return false;
  let col = -1, sub = -1;
  PFO_COL_GROUPS.forEach((g, ci) => { const si = g.indexOf(fieldName); if (si >= 0) { col = ci; sub = si; } });
  if (col < 0) return false;

  const isText = el.tagName === "INPUT" || el.tagName === "TEXTAREA";
  const val = isText ? (el.value || "") : "";
  const s0 = isText ? el.selectionStart : 0;
  const s1 = isText ? el.selectionEnd : 0;

  const activateAndFocus = (rIdx, fName, mode) => {
    if (!formState.rows[rIdx].active) { formState.rows[rIdx] = createPfoPcoRow(true, currentFormKey); saveFormState(); renderCurrentFormBody(); }
    requestAnimationFrame(() => pfoFocus(rIdx, fName, mode));
  };

  if (e.key === "ArrowLeft") {
    if (isText && !(s0 === 0 && s1 === 0)) return false;
    if (col > 0) { e.preventDefault(); const tg = PFO_COL_GROUPS[col - 1]; pfoFocus(rowIdx, tg[Math.min(sub, tg.length - 1)], "end"); return true; }
  }
  if (e.key === "ArrowRight") {
    if (isText && !(s0 === val.length && s1 === val.length)) return false;
    if (col < PFO_COL_GROUPS.length - 1) { e.preventDefault(); const tg = PFO_COL_GROUPS[col + 1]; pfoFocus(rowIdx, tg[Math.min(sub, tg.length - 1)], "start"); return true; }
  }
  if (e.key === "ArrowUp") {
    if (el.tagName === "TEXTAREA" && val.slice(0, s0).includes("\n")) return false;
    e.preventDefault();
    const cg = PFO_COL_GROUPS[col];
    if (sub > 0) pfoFocus(rowIdx, cg[sub - 1], "end");
    else if (rowIdx > 0) activateAndFocus(rowIdx - 1, cg[cg.length - 1], "end");
    return true;
  }
  if (e.key === "ArrowDown") {
    if (el.tagName === "TEXTAREA" && val.slice(s1).includes("\n")) return false;
    e.preventDefault();
    const cg = PFO_COL_GROUPS[col];
    if (sub < cg.length - 1) pfoFocus(rowIdx, cg[sub + 1], "end");
    else if (rowIdx < 4) activateAndFocus(rowIdx + 1, cg[0], "end");
    return true;
  }
  return false;
}

function bindPfoPcoEvents(fs) {
  document.querySelectorAll("[data-act='copyFrom']").forEach(sel => {
    sel.onchange = () => {
      const dest = parseInt(sel.dataset.row, 10), src = parseInt(sel.value, 10);
      sel.value = "";
      if (isNaN(src) || !formState.rows[src].active) return showToast("Source row is empty.", "error");
      const clone = { ...formState.rows[src], active: true };
      let maxV = -1, pref = (fs.lotPrefix || "PFO-").toUpperCase(), len = 4;
      formState.rows.forEach(r => {
        if (!r.active) return;
        const m = (r.pfoLot || "").trim().toUpperCase().match(/^(.*?)(\d+)$/);
        if (m && parseInt(m[2], 10) > maxV) { maxV = parseInt(m[2], 10); pref = m[1]; len = m[2].length; }
      });
      if (maxV >= 0) clone.pfoLot = pref + String(maxV + 1).padStart(len, "0");
      formState.rows[dest] = clone;
      saveFormState(); renderCurrentFormBody(); updateAutoFileName();
      showToast(`Copied Row ${src + 1} → Row ${dest + 1}`, "success");
    };
  });

  document.querySelectorAll("[data-pfo-sig]").forEach(sel => {
    sel.onchange = () => {
      const idx = parseInt(sel.dataset.row, 10);
      if (!formState.rows[idx].active) formState.rows[idx] = createPfoPcoRow(true, currentFormKey);
      formState.rows[idx][sel.dataset.pfoSig] = sel.value;
      saveFormState();
    };
  });

  document.querySelectorAll("[data-act='clear']").forEach(b => {
    b.onclick = () => {
      const idx = parseInt(b.dataset.row, 10);
      formState.rows[idx] = createPfoPcoRow(idx === 0, currentFormKey);
      saveFormState(); renderCurrentFormBody(); updateAutoFileName();
    };
  });

  document.querySelectorAll("[data-act='quickRem']").forEach(b => {
    b.onclick = () => {
      const idx = parseInt(b.dataset.row, 10);
      if (!formState.rows[idx].active) formState.rows[idx] = createPfoPcoRow(true, currentFormKey);
      formState.rows[idx].remarks = fs.remarks;
      saveFormState(); renderCurrentFormBody();
    };
  });

  document.querySelectorAll(".ampm-pill").forEach(btn => {
    btn.onclick = () => {
      const idx = parseInt(btn.dataset.row, 10), suf = btn.dataset.ampm;
      if (!formState.rows[idx].active) formState.rows[idx] = createPfoPcoRow(true, currentFormKey);
      if (!formState.rows[idx].time.trim()) { showToast("Enter time digits first.", "error"); return pfoFocus(idx, "time"); }
      formState.rows[idx].time = applyAmPmToTime(formState.rows[idx].time, suf);
      saveFormState(); renderCurrentFormBody();
      requestAnimationFrame(() => pfoFocus(idx, "line"));
    };
  });

  document.querySelectorAll(".line-pill").forEach(btn => {
    btn.onclick = () => {
      const idx = parseInt(btn.dataset.row, 10);
      if (!formState.rows[idx].active) formState.rows[idx] = createPfoPcoRow(true, currentFormKey);
      formState.rows[idx].line = btn.dataset.line;
      saveFormState(); renderCurrentFormBody();
      requestAnimationFrame(() => pfoFocus(idx, "prevWoNo", "end"));
    };
  });

  document.querySelectorAll(".line-bubbles").forEach(box => {
    box.addEventListener("keydown", (e) => {
      const idx = parseInt(box.dataset.row, 10);
      if (handlePfoSmartArrows(e, idx, "line", box)) return;
      if (e.key === "1" || e.key === "2") {
        e.preventDefault();
        if (!formState.rows[idx].active) formState.rows[idx] = createPfoPcoRow(true, currentFormKey);
        formState.rows[idx].line = e.key === "1" ? "Line 1" : "Line 2";
        saveFormState(); renderCurrentFormBody();
        requestAnimationFrame(() => pfoFocus(idx, "prevWoNo", "end"));
      } else if (e.key === "Enter") { e.preventDefault(); pfoFocus(idx, "prevWoNo", "end"); }
    });
  });

  document.querySelectorAll("#pfoTbody .cell-input, #pfoTbody .cell-textarea").forEach(el => {
    el.addEventListener("focus", () => {
      const idx = parseInt(el.dataset.row, 10), field = el.dataset.field;
      if (!formState.rows[idx].active) {
        formState.rows[idx] = createPfoPcoRow(true, currentFormKey);
        saveFormState(); renderCurrentFormBody();
        requestAnimationFrame(() => pfoFocus(idx, field));
      }
    });
    el.addEventListener("input", () => {
      const idx = parseInt(el.dataset.row, 10), field = el.dataset.field;
      let val = el.value;
      if (!PFO_NON_UPPER.has(field)) {
        const up = val.toUpperCase();
        if (up !== val) { const s = el.selectionStart, eP = el.selectionEnd; el.value = up; el.setSelectionRange(s, eP); val = up; }
      }
      formState.rows[idx].active = true;
      formState.rows[idx][field] = val;
      if (field === "comp") formState.rows[idx].compManual = val.trim().length > 0;
      if ((field === "prevProd" || field === "powderName") && !formState.rows[idx].compManual) {
        const autoComp = computeComposition(formState.rows[idx].powderName, formState.rows[idx].prevProd);
        formState.rows[idx].comp = autoComp;
        const cEl = document.querySelector(`[data-row="${idx}"][data-field="comp"]`);
        if (cEl) cEl.value = autoComp;
      }
      if (field === "pfoLot") updateAutoFileName();
      saveFormState();
    });
    el.addEventListener("blur", () => {
      const idx = parseInt(el.dataset.row, 10), field = el.dataset.field;
      if (field === "time" && el.value.trim()) {
        const c = normalizeTime24To12(el.value);
        if (c !== el.value) { el.value = c; formState.rows[idx].time = c; saveFormState(); }
      }
      if (PFO_NUM_FIELDS.has(field) && el.value.trim()) {
        const p = PdfEngine.pad2Num(el.value);
        if (p !== el.value) { el.value = p; formState.rows[idx][field] = p; saveFormState(); }
      }
    });
    el.addEventListener("keydown", (e) => {
      const idx = parseInt(el.dataset.row, 10), field = el.dataset.field;
      if (handlePfoSmartArrows(e, idx, field, el)) return;
      if (field === "time" && /^[ap]$/i.test(e.key) && /\d/.test(el.value)) {
        e.preventDefault();
        const f = applyAmPmToTime(el.value, e.key.toLowerCase() === "a" ? "am" : "pm");
        el.value = f; formState.rows[idx].time = f; saveFormState(); renderCurrentFormBody();
        requestAnimationFrame(() => pfoFocus(idx, "line"));
        return;
      }
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        if (field === "time" && el.value.trim()) { const c = normalizeTime24To12(el.value); el.value = c; formState.rows[idx].time = c; }
        if (PFO_NUM_FIELDS.has(field) && el.value.trim()) { const p = PdfEngine.pad2Num(el.value); el.value = p; formState.rows[idx][field] = p; }
        if (!el.value.trim()) {
          if (field === "date") { el.value = getTodayStr(getFormDateFormatHint(currentFormKey)); formState.rows[idx].date = el.value; }
          if (field === "unitWt1") { el.value = PdfEngine.pad2Num(fs.unitWt.toUpperCase()); formState.rows[idx].unitWt1 = el.value; }
          if (field === "unitWt2") { el.value = PdfEngine.pad2Num(fs.unitWt.toUpperCase()); formState.rows[idx].unitWt2 = el.value; }
          if (field === "powderName") { el.value = fs.powderName.toUpperCase(); formState.rows[idx].powderName = el.value; }
          if (field === "lotNo") { el.value = fs.lotNo.toUpperCase(); formState.rows[idx].lotNo = el.value; }
        }
        saveFormState();
        const pos = PFO_FIELD_ORDER.indexOf(field);
        if (pos >= 0 && pos < PFO_FIELD_ORDER.length - 1) pfoFocus(idx, PFO_FIELD_ORDER[pos + 1]);
        else if (idx < 4) {
          if (!formState.rows[idx + 1].active) { formState.rows[idx + 1] = createPfoPcoRow(true, currentFormKey); saveFormState(); renderCurrentFormBody(); }
          requestAnimationFrame(() => pfoFocus(idx + 1, "date"));
        }
      }
    });
  });
}

// Helper: Signature status badge + quick-select staff field widget
function getSigStatusBadgeHtml(currentVal, hasFallbackOpt = false, useNameFallback = false) {
  const sigOn = isSigEnabled(currentFormKey);
  if (!sigOn) return "";
  const trimmed = String(currentVal || "").trim();
  if (trimmed && hasSavedSig(trimmed)) return `<span class="sig-badge-ok">✓ E-Sign Ready</span>`;
  if (trimmed && hasFallbackOpt && useNameFallback) return `<span class="sig-badge-text">✎ Name Text</span>`;
  if (trimmed && hasFallbackOpt) return `<span class="sig-badge-warn">No saved sig</span>`;
  return "";
}

function staffFieldHtml(metaKey, label, list, currentVal, opts = {}) {
  const sigOn = isSigEnabled(currentFormKey);
  const pills = (list || []).map(name => {
    const icon = (sigOn && hasSavedSig(name)) ? ' ✍️' : '';
    return `<button type="button" class="bubble-pill ${currentVal === name ? 'active' : ''}" data-meta-pick="${metaKey}" data-val="${esc(name)}">${esc(name)}${icon}</button>`;
  }).join("");
  const hasFallbackOpt = Boolean(opts.checkboxId);
  const badge = getSigStatusBadgeHtml(currentVal, hasFallbackOpt, Boolean(opts.checkboxChecked));
  const checkboxHtml = hasFallbackOpt ? `
      <label class="check-toggle sig-fallback-toggle">
        <input type="checkbox" id="${esc(opts.checkboxId)}" ${opts.checkboxChecked ? "checked" : ""} />
        <span>${esc(opts.checkboxLabel || "Write name if signature not saved")}</span>
      </label>` : "";
  return `
    <div class="meta-field">
      <label>${esc(label)}<span data-sig-badge="${esc(metaKey)}">${badge}</span></label>
      <input type="text" data-meta="${metaKey}" value="${esc(currentVal)}" placeholder="Type or select below…" />
      <div class="bubble-row">${pills}</div>
      ${checkboxHtml}
    </div>
  `;
}

const META_UPPER_KEYS = new Set(["workOrder", "product", "regNo", "poNo", "prodCode"]);

function bindMetaInputs(onMetaChange) {
  const topInputs = Array.from(document.querySelectorAll(".meta-card [data-meta]"));
  const allMetaInputs = Array.from(document.querySelectorAll("[data-meta]"));

  allMetaInputs.forEach(inp => {
    inp.addEventListener("input", () => {
      const key = inp.dataset.meta;
      let val = inp.value;
      if (META_UPPER_KEYS.has(key)) {
        const upVal = val.toUpperCase();
        if (upVal !== val) {
          const s0 = inp.selectionStart, s1 = inp.selectionEnd;
          inp.value = upVal;
          inp.setSelectionRange(s0, s1);
          val = upVal;
        }
      }
      formState.meta[key] = val;
      saveFormState();
      updateAutoFileName();
      if (onMetaChange) onMetaChange(key, val);
    });

    inp.addEventListener("keydown", (e) => {
      const idx = topInputs.indexOf(inp);
      if (idx < 0) return;
      const val = inp.value || "", s0 = inp.selectionStart, s1 = inp.selectionEnd;

      const focusMeta = (targetIdx, mode = "end") => {
        const el = topInputs[targetIdx];
        if (!el) return;
        el.focus();
        if (mode === "start") el.setSelectionRange(0, 0);
        else el.setSelectionRange(el.value.length, el.value.length);
      };

      if (e.key === "ArrowLeft" && s0 === 0 && s1 === 0 && idx > 0) {
        e.preventDefault(); focusMeta(idx - 1, "end"); return;
      }
      if (e.key === "ArrowRight" && s0 === val.length && s1 === val.length && idx < topInputs.length - 1) {
        e.preventDefault(); focusMeta(idx + 1, "start"); return;
      }
      if (e.key === "ArrowUp" && idx > 0) {
        e.preventDefault(); focusMeta(idx - 1, "end"); return;
      }
      if (e.key === "ArrowDown" || (e.key === "Enter" && !e.shiftKey)) {
        e.preventDefault();
        if (idx < topInputs.length - 1) {
          focusMeta(idx + 1, "end");
        } else {
          // Jump straight into first input of the table!
          const firstCell = document.querySelector(".record-table tbody .cell-input, .record-table tbody .cell-textarea");
          if (firstCell) firstCell.focus();
        }
      }
    });
  });

  document.querySelectorAll("[data-meta-pick]").forEach(btn => {
    btn.onclick = () => {
      const key = btn.dataset.metaPick;
      const val = btn.dataset.val;
      formState.meta[key] = (formState.meta[key] === val) ? "" : val;
      saveFormState();
      renderCurrentFormBody();
    };
  });
}

function bindGenericTableGrid(tbodyId, fieldOrder, maxRows, typeKey, numFieldsSet, onCellChange) {
  const tbody = document.getElementById(tbodyId);
  if (!tbody) return;

  const focusCell = (rIdx, fName, mode = "end") => {
    const el = tbody.querySelector(`[data-row="${rIdx}"][data-field="${fName}"]`);
    if (!el) return;
    el.focus();
    if (el.tagName === "INPUT" && el.type === "text") {
      if (mode === "start") el.setSelectionRange(0, 0);
      else el.setSelectionRange(el.value.length, el.value.length);
    }
  };

  tbody.querySelectorAll(".cell-input, .cell-textarea").forEach(el => {
    el.addEventListener("input", () => {
      const rIdx = parseInt(el.dataset.row, 10), fName = el.dataset.field;
      formState.rows[rIdx][fName] = el.value;
      if (onCellChange) onCellChange(rIdx, fName, el.value, el);
      saveFormState();
      updateAutoFileName();
    });

    el.addEventListener("blur", () => {
      const rIdx = parseInt(el.dataset.row, 10), fName = el.dataset.field;
      if (numFieldsSet && numFieldsSet.has(fName) && el.value.trim()) {
        const p = PdfEngine.pad2Num(el.value);
        if (p !== el.value) { el.value = p; formState.rows[rIdx][fName] = p; saveFormState(); }
      }
    });

    el.addEventListener("keydown", (e) => {
      const rIdx = parseInt(el.dataset.row, 10), fName = el.dataset.field;
      const fPos = fieldOrder.indexOf(fName);
      const val = el.value || "", s0 = el.selectionStart, s1 = el.selectionEnd;

      if (e.key === "ArrowLeft" && s0 === 0 && s1 === 0 && fPos > 0) { e.preventDefault(); focusCell(rIdx, fieldOrder[fPos - 1], "end"); return; }
      if (e.key === "ArrowRight" && s0 === val.length && s1 === val.length && fPos < fieldOrder.length - 1) { e.preventDefault(); focusCell(rIdx, fieldOrder[fPos + 1], "start"); return; }
      if (e.key === "ArrowUp" && !(el.tagName === "TEXTAREA" && val.slice(0, s0).includes("\n")) && rIdx > 0) { e.preventDefault(); focusCell(rIdx - 1, fName, "end"); return; }
      if (e.key === "ArrowDown" && !(el.tagName === "TEXTAREA" && val.slice(s1).includes("\n"))) {
        e.preventDefault();
        if (rIdx < formState.rows.length - 1) focusCell(rIdx + 1, fName, "end");
        else if (formState.rows.length < maxRows) {
          formState.rows.push(createBlankRowForType(typeKey));
          saveFormState(); renderCurrentFormBody();
          requestAnimationFrame(() => focusCell(rIdx + 1, fName, "end"));
        }
        return;
      }
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        if (numFieldsSet && numFieldsSet.has(fName) && el.value.trim()) {
          const p = PdfEngine.pad2Num(el.value);
          if (p !== el.value) { el.value = p; formState.rows[rIdx][fName] = p; saveFormState(); }
        }
        if (fPos < fieldOrder.length - 1) focusCell(rIdx, fieldOrder[fPos + 1], "end");
        else if (rIdx < formState.rows.length - 1) focusCell(rIdx + 1, fieldOrder[0], "end");
        else if (formState.rows.length < maxRows) {
          formState.rows.push(createBlankRowForType(typeKey));
          saveFormState(); renderCurrentFormBody();
          requestAnimationFrame(() => focusCell(rIdx + 1, fieldOrder[0], "end"));
        }
      }
    });
  });

  const addBtn = document.getElementById("btnAddRow");
  if (addBtn) {
    addBtn.onclick = () => {
      if (formState.rows.length >= maxRows) return showToast(`Maximum ${maxRows} entries reached for this form.`, "error");
      formState.rows.push(createBlankRowForType(typeKey));
      saveFormState(); renderCurrentFormBody();
    };
  }

  tbody.querySelectorAll("[data-del-row]").forEach(b => {
    b.onclick = () => {
      const idx = parseInt(b.dataset.delRow, 10);
      if (formState.rows.length > 1) formState.rows.splice(idx, 1);
      else formState.rows[0] = createBlankRowForType(typeKey);
      saveFormState(); renderCurrentFormBody(); updateAutoFileName();
    };
  });
}

function bindRowChips() {
  document.querySelectorAll("[data-row-chip]").forEach(btn => {
    btn.onclick = () => {
      const rIdx = parseInt(btn.dataset.rowChip, 10);
      const f = btn.dataset.field, v = btn.dataset.val;
      formState.rows[rIdx][f] = (formState.rows[rIdx][f] === v) ? "" : v;
      saveFormState(); renderCurrentFormBody();
    };
  });
}

// ---------- 3. RAW MATERIAL BALANCE RECORD (ANBP/PROD/F015) ----------
function renderRmBalanceEditor(host, cfg) {
  const m = formState.meta;
  const locs = settings.chips.locations || ["5P", "5PW"];
  const remBubbles = settings.chips.rmBalanceRemarks || ["BBAG-25Kgs", "BBAG", "25Kgs"];

  host.innerHTML = `
    <section class="meta-card">
      <div class="meta-field"><label>Record Date</label>${dateInputHtml('data-meta="recordDate"', m.recordDate, ph("rmBal_date"), getFormDateFormatHint("rm_balance"))}</div>
      <div class="meta-field"><label>Work Order No.</label><input type="text" data-meta="workOrder" value="${esc(m.workOrder)}" placeholder="${ph('rmBal_wo')}" /></div>
      <div class="meta-field"><label>Finished Product Name</label><input type="text" data-meta="product" value="${esc(m.product)}" placeholder="${ph('rmBal_product')}" /></div>
    </section>

    <section class="sheet-card">
      <div class="sheet-header">
        <div class="meta"><strong>Multi-Row Overflow:</strong> Long Raw Material or multiple Lot Nos spill automatically to next row (no shrinking) &bull; All numbers 2-digit padded</div>
        <div class="hint-bar"><span><kbd>Shift+Enter</kbd> Add 2nd lot line</span></div>
      </div>
      <div class="table-scroll">
        <table class="record-table" style="min-width:1050px;">
          <colgroup>
            <col style="width:46px;"><col style="width:210px;"><col style="width:140px;"><col style="width:105px;">
            <col style="width:82px;"><col style="width:82px;"><col style="width:92px;"><col style="width:96px;"><col style="width:155px;"><col style="width:44px;">
          </colgroup>
          <thead>
            <tr>
              <th rowspan="2">${th('rm_balance','sn')}</th><th rowspan="2">${th('rm_balance','material')}</th><th rowspan="2">${th('rm_balance','lotNo')}<br><small>(Multi-line ok)</small></th>
              <th colspan="2">${th('rm_balance','qtyGroup')}</th><th rowspan="2">${th('rm_balance','unitWt')}</th>
              <th rowspan="2">${th('rm_balance','totalWt')}</th><th rowspan="2">${th('rm_balance','location')}</th><th rowspan="2">${th('rm_balance','remarks')}</th><th rowspan="2"></th>
            </tr>
            <tr><th>${th('rm_balance','good')}</th><th>${th('rm_balance','damage')}</th></tr>
          </thead>
          <tbody id="rmBalTbody"></tbody>
        </table>
      </div>
      <div class="table-footer-bar">
        <span style="font-size:12px;color:var(--muted);">Entries: ${formState.rows.length} / ${cfg.maxRows}</span>
        <button type="button" class="btn btn-sm" id="btnAddRow">➕ Add Row</button>
      </div>
    </section>

    <section class="signoff-card">
      ${staffFieldHtml("leader", "Recorded by Batching Leader", settings.staff.batchingLeaders, m.leader)}
      ${staffFieldHtml("supervisor", "Checked by Supervisor", settings.staff.supervisors, m.supervisor)}
      ${staffFieldHtml("qc", "Verified by QC", settings.staff.qc, m.qc)}
    </section>
  `;

  const tbody = document.getElementById("rmBalTbody");
  formState.rows.forEach((r, idx) => {
    const tr = document.createElement("tr");
    const locChips = locs.map(l => `<button type="button" class="quick-chip ${r.location === l ? 'active' : ''}" data-row-chip="${idx}" data-field="location" data-val="${esc(l)}">${esc(l)}</button>`).join("");
    const remChips = remBubbles.map(b => `<button type="button" class="quick-chip ${r.remarks === b ? 'active' : ''}" data-row-chip="${idx}" data-field="remarks" data-val="${esc(b)}">${esc(b)}</button>`).join("");
    tr.innerHTML = `
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="sn" value="${esc(r.sn)}" placeholder="${String(idx+1).padStart(2,'0')}" /></td>
      <td><textarea class="cell-textarea align-left" rows="2" data-row="${idx}" data-field="material" placeholder="${ph('rmBal_material')}">${esc(r.material)}</textarea></td>
      <td><textarea class="cell-textarea" rows="2" data-row="${idx}" data-field="lotNo" placeholder="${ph('rmBal_lot')}">${esc(r.lotNo)}</textarea></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="good" value="${esc(r.good)}" placeholder="${ph('rmBal_good')}" /></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="damage" value="${esc(r.damage)}" /></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="unitWt" value="${esc(r.unitWt)}" placeholder="${ph('rmBal_unitWt')}" /></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="totalWt" value="${esc(r.totalWt)}" placeholder="Auto" /></td>
      <td>
        <input type="text" class="cell-input" data-row="${idx}" data-field="location" value="${esc(r.location)}" placeholder="${ph('rmBal_location')}" />
        <div class="chip-bar">${locChips}</div>
      </td>
      <td>
        <input type="text" class="cell-input align-left" data-row="${idx}" data-field="remarks" value="${esc(r.remarks)}" placeholder="${ph('rmBal_remarks')}" />
        <div class="chip-bar left">${remChips}</div>
      </td>
      <td><button type="button" class="mini-btn clr" data-del-row="${idx}">✕</button></td>
    `;
    tbody.appendChild(tr);
  });

  bindMetaInputs();
  const numSet = new Set(["sn", "damage", "unitWt", "totalWt"]);
  bindGenericTableGrid("rmBalTbody", ["sn","material","lotNo","good","damage","unitWt","totalWt","location","remarks"], cfg.maxRows, "rm_balance", numSet, (rIdx, fName) => {
    if (fName === "good" || fName === "unitWt") {
      const gNum = parseFloat(formState.rows[rIdx].good);
      const uNum = parseFloat(formState.rows[rIdx].unitWt);
      if (!isNaN(gNum) && !isNaN(uNum)) {
        const rawTot = Number.isInteger(gNum * uNum) ? String(gNum * uNum) : String(Number((gNum * uNum).toFixed(2)));
        const tot = PdfEngine.pad2Num(rawTot);
        formState.rows[rIdx].totalWt = tot;
        const tEl = document.querySelector(`#rmBalTbody [data-row="${rIdx}"][data-field="totalWt"]`);
        if (tEl) tEl.value = tot;
      }
    }
  });

  document.querySelectorAll(`#rmBalTbody [data-field="good"]`).forEach(inp => {
    inp.addEventListener("blur", () => {
      const rIdx = parseInt(inp.dataset.row, 10), raw = inp.value.trim();
      if (/^\d+$/.test(raw)) {
        const n = parseInt(raw, 10);
        const formatted = `${String(n).padStart(2, "0")} ${n === 1 ? "Bag" : "Bags"}`;
        inp.value = formatted; formState.rows[rIdx].good = formatted; saveFormState();
      } else if (raw) {
        const p = PdfEngine.pad2Num(raw);
        if (p !== raw) { inp.value = p; formState.rows[rIdx].good = p; saveFormState(); }
      }
    });
  });

  bindRowChips();
}

// ---------- 4. REJECTED RAW MATERIAL RECORD (ANBP/PROD/F018) ----------
function renderRmRejectEditor(host, cfg) {
  const m = formState.meta;
  const locs = settings.chips.locations || ["5P", "5PW"];
  const actions = settings.chips.rmRejectActions || [];
  const handedList = [...(settings.staff.batchingLeaders || []), ...(settings.staff.supervisors || [])];

  host.innerHTML = `
    <section class="meta-card">
      <div class="meta-field"><label>Date</label>${dateInputHtml('data-meta="date"', m.date, ph("rmRej_date"), getFormDateFormatHint("rm_reject"))}</div>
      <div class="meta-field"><label>Work Order No.</label><input type="text" data-meta="workOrder" value="${esc(m.workOrder)}" placeholder="${ph('rmRej_wo')}" /></div>
      <div class="meta-field"><label>PO No. (Paper Bag Only)</label><input type="text" data-meta="poNo" value="${esc(m.poNo)}" placeholder="${ph('rmRej_po')}" /></div>
      <div class="meta-field"><label>Finished Product Name</label><input type="text" data-meta="product" value="${esc(m.product)}" placeholder="${ph('rmRej_product')}" /></div>
      <div class="meta-field"><label>REG No.</label><input type="text" data-meta="regNo" value="${esc(m.regNo)}" placeholder="${ph('rmRej_reg')}" /></div>
    </section>

    <section class="sheet-card">
      <div class="sheet-header">
        <div class="meta"><strong>Multi-Row Overflow:</strong> Long Defect or Recommended Action flows into next rows at full readable size &bull; 2-digit numbers</div>
        <div class="hint-bar"><span><kbd>Enter</kbd> / <kbd>↑↓←→</kbd> Navigate</span></div>
      </div>
      <div class="table-scroll">
        <table class="record-table" style="min-width:1180px;">
          <colgroup>
            <col style="width:44px;"><col style="width:170px;"><col style="width:62px;"><col style="width:115px;">
            <col style="width:76px;"><col style="width:76px;"><col style="width:88px;"><col style="width:200px;"><col style="width:240px;"><col style="width:42px;">
          </colgroup>
          <thead>
            <tr>
              <th>${th('rm_reject','sn')}</th><th>${th('rm_reject','desc')}</th><th>${th('rm_reject','groupNo')}</th>
              <th>${th('rm_reject','lotNo')}</th><th>${th('rm_reject','qty')}</th><th>${th('rm_reject','unitWt')}</th>
              <th>${th('rm_reject','location')}</th><th>${th('rm_reject','defect')}</th><th>${th('rm_reject','action')}</th><th></th>
            </tr>
          </thead>
          <tbody id="rmRejTbody"></tbody>
        </table>
      </div>
      <div class="table-footer-bar">
        <span style="font-size:12px;color:var(--muted);">Entries: ${formState.rows.length} / ${cfg.maxRows}</span>
        <button type="button" class="btn btn-sm" id="btnAddRow">➕ Add Row</button>
      </div>
    </section>

    <section class="signoff-card">
      ${staffFieldHtml("handedBy", "Handed by (Name)", handedList, m.handedBy)}
      ${staffFieldHtml("checkedQc", "Checked by QC (Name)", settings.staff.qc, m.checkedQc)}
    </section>
  `;

  const tbody = document.getElementById("rmRejTbody");
  formState.rows.forEach((r, idx) => {
    const tr = document.createElement("tr");
    const locChips = locs.map(l => `<button type="button" class="quick-chip" data-row-chip="${idx}" data-field="location" data-val="${esc(l)}">${esc(l)}</button>`).join("");
    const actChips = actions.map(a => `<button type="button" class="quick-chip" data-row-chip="${idx}" data-field="action" data-val="${esc(a)}" title="${esc(a)}">${esc(a.length > 22 ? a.slice(0,21)+"…" : a)}</button>`).join("");
    tr.innerHTML = `
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="sn" value="${esc(r.sn)}" placeholder="${String(idx+1).padStart(2,'0')}" /></td>
      <td><textarea class="cell-textarea align-left" rows="2" data-row="${idx}" data-field="desc" placeholder="${ph('rmRej_desc')}">${esc(r.desc)}</textarea></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="groupNo" value="${esc(r.groupNo)}" /></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="lotNo" value="${esc(r.lotNo)}" placeholder="${ph('rmRej_lot')}" /></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="qty" value="${esc(r.qty)}" /></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="unitWt" value="${esc(r.unitWt)}" placeholder="${ph('rmRej_unitWt')}" /></td>
      <td>
        <input type="text" class="cell-input" data-row="${idx}" data-field="location" value="${esc(r.location)}" placeholder="${ph('rmRej_location')}" />
        <div class="chip-bar">${locChips}</div>
      </td>
      <td><textarea class="cell-textarea align-left" rows="2" data-row="${idx}" data-field="defect" placeholder="${ph('rmRej_defect')}">${esc(r.defect)}</textarea></td>
      <td>
        <textarea class="cell-textarea align-left" rows="2" data-row="${idx}" data-field="action" placeholder="${ph('rmRej_action')}">${esc(r.action)}</textarea>
        <div class="chip-bar left">${actChips}</div>
      </td>
      <td><button type="button" class="mini-btn clr" data-del-row="${idx}">✕</button></td>
    `;
    tbody.appendChild(tr);
  });

  bindMetaInputs();
  bindGenericTableGrid("rmRejTbody", ["sn","desc","groupNo","lotNo","qty","unitWt","location","defect","action"], cfg.maxRows, "rm_reject", new Set(["sn","groupNo","qty","unitWt"]));
  bindRowChips();
}

// ---------- 5. PRODUCTION BATCH RECORD — LINE 1 (ANBP/PROD/F027) ----------
function computeBatchTotals() {
  let bags = 0, kg = 0;
  formState.rows.forEach(r => {
    const q = parseFloat(r.qtyBag);
    if (!isNaN(q) && !r.preWeigh && !r.dosing) bags += q;
    const t = parseFloat(r.totalAmt);
    if (!isNaN(t)) kg += t;
  });
  const fmt = (n) => {
    if (!n) return "00";
    const s = Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
    return PdfEngine.pad2Num(s);
  };
  return { bags: fmt(bags), kg: fmt(kg) };
}

function renderBatchL1Editor(host, cfg) {
  const m = formState.meta;
  const minDig = settings.shared?.batchMinDigits || 2;
  const useRange = Boolean(m.useBatchRange);
  const pageCount = useRange ? PdfEngine.buildBatchNumbers(m.batchFrom, m.batchTo, minDig).length : 1;
  const totals = computeBatchTotals();
  const verifiers = [...(settings.staff.supervisors || []), ...(settings.staff.qc || [])];

  host.innerHTML = `
    <section class="meta-card">
      <div class="meta-field">
        <label class="check-toggle">
          <input type="checkbox" id="chkUseBatchRange" ${useRange ? "checked" : ""} />
          <span>Include Batch Record No.</span>
        </label>
        <div class="range-row ${useRange ? "" : "disabled"}" id="batchRangeRow">
          <input type="text" data-meta="batchFrom" value="${esc(m.batchFrom)}" placeholder="${ph('batch_from')}" ${useRange ? "" : "disabled"} />
          <span>to</span>
          <input type="text" data-meta="batchTo" value="${esc(m.batchTo)}" placeholder="${ph('batch_to')}" ${useRange ? "" : "disabled"} />
          <span id="batchPageCount" style="color:var(--accent);font-weight:800;">(${useRange ? `${pageCount} pg${pageCount > 1 ? 's' : ''}` : 'Blank • 1 pg'})</span>
        </div>
      </div>
      <div class="meta-field">
        <label>Shift No. (Default: 1st Shift)</label>
        <div class="bubble-row" style="margin-top:3px;">
          <button type="button" class="bubble-pill ${m.shiftNo === '1st Shift' ? 'active' : ''}" data-meta-pick="shiftNo" data-val="1st Shift">1st Shift</button>
          <button type="button" class="bubble-pill ${m.shiftNo === '2nd Shift' ? 'active' : ''}" data-meta-pick="shiftNo" data-val="2nd Shift">2nd Shift</button>
        </div>
      </div>
      <div class="meta-field"><label>Batching Date (Space left for manual day)</label>${dateInputHtml('data-meta="batchDate"', m.batchDate, ph("batch_date"), getFormDateFormatHint("batch_l1"))}</div>
      <div class="meta-field"><label>Work Order No.</label><input type="text" data-meta="workOrder" value="${esc(m.workOrder)}" placeholder="${ph('batch_wo')}" /></div>
      <div class="meta-field"><label>Finished Product Name</label><input type="text" data-meta="product" value="${esc(m.product)}" placeholder="${ph('batch_product')}" /></div>
      <div class="meta-field"><label>Finished Product Code</label><input type="text" data-meta="prodCode" value="${esc(m.prodCode)}" placeholder="${ph('batch_code')}" /></div>
    </section>

    <section class="sheet-card">
      <div class="sheet-header">
        <div class="meta"><strong>1 Entry = 1 Full Dark Box</strong> (16 boxes/page) &bull; All numbers 2-digit padded &bull; Click <strong>✓</strong> or <strong>DOSING</strong> (excluded from total bags)</div>
        <div class="hint-bar"><span><kbd>Shift+Enter</kbd> New line inside Lot No.</span></div>
      </div>
      <div class="table-scroll">
        <table class="record-table" style="min-width:1010px;">
          <colgroup>
            <col style="width:68px;"><col style="width:170px;"><col style="width:270px;"><col style="width:116px;">
            <col style="width:92px;"><col style="width:86px;"><col style="width:105px;"><col style="width:44px;">
          </colgroup>
          <thead>
            <tr>
              <th>${th('batch_l1','groupNo')}</th><th>${th('batch_l1','lotNo')}<br><small>(Multi-line ok)</small></th><th>${th('batch_l1','desc')}</th>
              <th>${th('batch_l1','preWeigh')}</th><th>${th('batch_l1','unitWt')}</th><th>${th('batch_l1','qtyBag')}</th><th>${th('batch_l1','totalAmt')}</th><th></th>
            </tr>
          </thead>
          <tbody id="batchTbody"></tbody>
          <tfoot>
            <tr>
              <td colspan="5" style="text-align:right;padding-right:16px;">TOTAL</td>
              <td id="batchTotalBags" style="color:var(--fill-color);">${totals.bags}</td>
              <td id="batchTotalKg" style="color:var(--fill-color);">${totals.kg}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div class="table-footer-bar">
        <span style="font-size:12px;color:var(--muted);">Dark Boxes Used: ${formState.rows.length} / ${cfg.maxRows}</span>
        <button type="button" class="btn btn-sm" id="btnAddRow">➕ Add Box</button>
      </div>
    </section>
    ${isSigEnabled("batch_l1") ? `
    <section class="signoff-card">
      ${staffFieldHtml("sigLeader", "Checked by (Batching Leader) — E-Signature", settings.staff.batchingLeaders, m.sigLeader || "", {
        checkboxId: "chkSigLeaderUseName",
        checkboxChecked: Boolean(m.sigLeaderUseName),
        checkboxLabel: "Write name in signature place if signature not saved"
      })}
      ${staffFieldHtml("sigVerifier", "Verified by (Supervisor / QC) — E-Signature", verifiers, m.sigVerifier || "", {
        checkboxId: "chkSigVerifierUseName",
        checkboxChecked: Boolean(m.sigVerifierUseName),
        checkboxLabel: "Write name in signature place if signature not saved"
      })}
    </section>` : ""}
  `;

  const tbody = document.getElementById("batchTbody");
  formState.rows.forEach((r, idx) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="groupNo" value="${esc(r.groupNo)}" placeholder="${String(idx+1).padStart(2,'0')}" /></td>
      <td><textarea class="cell-textarea" rows="2" data-row="${idx}" data-field="lotNo" placeholder="${ph('batch_lot')}">${esc(r.lotNo)}</textarea></td>
      <td><textarea class="cell-textarea align-left" rows="2" data-row="${idx}" data-field="desc" placeholder="${ph('batch_desc')}">${esc(r.desc)}</textarea></td>
      <td>
        <div class="preweigh-cell">
          <button type="button" class="tick-btn ${r.preWeigh ? 'checked' : ''}" data-tick-row="${idx}" title="Tick ✓ for Pre-weighing (excluded from total bags)">${r.preWeigh ? '✓' : ''}</button>
          <button type="button" class="dosing-btn ${r.dosing ? 'checked' : ''}" data-dosing-row="${idx}" title="Select DOSING (excluded from total bags)">DOSING</button>
        </div>
      </td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="unitWt" value="${esc(r.unitWt)}" placeholder="${ph('batch_unitWt')}" /></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="qtyBag" value="${esc(r.qtyBag)}" placeholder="${ph('batch_qty')}" /></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="totalAmt" value="${esc(r.totalAmt)}" placeholder="Auto" /></td>
      <td><button type="button" class="mini-btn clr" data-del-row="${idx}">✕</button></td>
    `;
    tbody.appendChild(tr);
  });

  const refreshBatchTotalsUI = () => {
    const tot = computeBatchTotals();
    const bEl = document.getElementById("batchTotalBags"), kEl = document.getElementById("batchTotalKg");
    if (bEl) bEl.textContent = tot.bags;
    if (kEl) kEl.textContent = tot.kg;
  };

  const chkRange = document.getElementById("chkUseBatchRange");
  if (chkRange) {
    chkRange.onchange = () => {
      formState.meta.useBatchRange = chkRange.checked;
      saveFormState();
      renderCurrentFormBody();
    };
  }
  const updateBatchSigBadge = (metaKey, flagKey) => {
    const el = document.querySelector(`[data-sig-badge="${metaKey}"]`);
    if (el) el.innerHTML = getSigStatusBadgeHtml(formState.meta[metaKey] || "", true, Boolean(formState.meta[flagKey]));
  };
  const chkSigLeader = document.getElementById("chkSigLeaderUseName");
  if (chkSigLeader) {
    chkSigLeader.onchange = () => {
      formState.meta.sigLeaderUseName = chkSigLeader.checked;
      saveFormState();
      updateBatchSigBadge("sigLeader", "sigLeaderUseName");
    };
  }
  const chkSigVerifier = document.getElementById("chkSigVerifierUseName");
  if (chkSigVerifier) {
    chkSigVerifier.onchange = () => {
      formState.meta.sigVerifierUseName = chkSigVerifier.checked;
      saveFormState();
      updateBatchSigBadge("sigVerifier", "sigVerifierUseName");
    };
  }
  bindMetaInputs((k) => {
    if (k === "batchFrom" || k === "batchTo") {
      const cnt = formState.meta.useBatchRange ? PdfEngine.buildBatchNumbers(formState.meta.batchFrom, formState.meta.batchTo, minDig).length : 1;
      const lbl = document.getElementById("batchPageCount");
      if (lbl) lbl.textContent = formState.meta.useBatchRange ? `(${cnt} pg${cnt > 1 ? 's' : ''})` : "(Blank • 1 pg)";
    } else if (k === "sigLeader") {
      updateBatchSigBadge("sigLeader", "sigLeaderUseName");
    } else if (k === "sigVerifier") {
      updateBatchSigBadge("sigVerifier", "sigVerifierUseName");
    }
  });

  document.querySelectorAll("[data-tick-row]").forEach(btn => {
    btn.onclick = () => {
      const idx = parseInt(btn.dataset.tickRow, 10);
      const next = !formState.rows[idx].preWeigh;
      formState.rows[idx].preWeigh = next;
      if (next) formState.rows[idx].dosing = false;
      saveFormState();
      btn.classList.toggle("checked", next);
      btn.textContent = next ? "✓" : "";
      const dBtn = document.querySelector(`[data-dosing-row="${idx}"]`);
      if (dBtn) dBtn.classList.toggle("checked", Boolean(formState.rows[idx].dosing));
      refreshBatchTotalsUI();
    };
  });

  document.querySelectorAll("[data-dosing-row]").forEach(btn => {
    btn.onclick = () => {
      const idx = parseInt(btn.dataset.dosingRow, 10);
      const next = !formState.rows[idx].dosing;
      formState.rows[idx].dosing = next;
      if (next) formState.rows[idx].preWeigh = false;
      saveFormState();
      btn.classList.toggle("checked", next);
      const tBtn = document.querySelector(`[data-tick-row="${idx}"]`);
      if (tBtn) {
        tBtn.classList.toggle("checked", Boolean(formState.rows[idx].preWeigh));
        tBtn.textContent = formState.rows[idx].preWeigh ? "✓" : "";
      }
      refreshBatchTotalsUI();
    };
  });

  bindGenericTableGrid("batchTbody", ["groupNo","lotNo","desc","unitWt","qtyBag","totalAmt"], cfg.maxRows, "batch_l1", new Set(["groupNo","unitWt","qtyBag","totalAmt"]), (rIdx, fName) => {
    if (fName === "unitWt" || fName === "qtyBag") {
      const u = parseFloat(formState.rows[rIdx].unitWt);
      const q = parseFloat(formState.rows[rIdx].qtyBag);
      if (!isNaN(u) && !isNaN(q)) {
        const rawAmt = Number.isInteger(u * q) ? String(u * q) : String(Number((u * q).toFixed(2)));
        const amt = PdfEngine.pad2Num(rawAmt);
        formState.rows[rIdx].totalAmt = amt;
        const tEl = document.querySelector(`#batchTbody [data-row="${rIdx}"][data-field="totalAmt"]`);
        if (tEl) tEl.value = amt;
      }
    }
    refreshBatchTotalsUI();
  });
}

// ---------- 6. REJECTED FINISHED PRODUCT RECORD (ANBP/PROD/F016) ----------
function renderFgRejectEditor(host, cfg) {
  const m = formState.meta;
  const handedList = [...(settings.staff.qc || []), ...(settings.staff.supervisors || [])];

  host.innerHTML = `
    <section class="meta-card">
      <div class="meta-field"><label>Date</label>${dateInputHtml('data-meta="date"', m.date, ph("fgRej_date"), getFormDateFormatHint("fg_reject"))}</div>
      <div class="meta-field"><label>Work Order No.</label><input type="text" data-meta="workOrder" value="${esc(m.workOrder)}" placeholder="${ph('fgRej_wo')}" /></div>
      <div class="meta-field"><label>Finished Product Name</label><input type="text" data-meta="product" value="${esc(m.product)}" placeholder="${ph('fgRej_product')}" /></div>
    </section>

    <section class="sheet-card">
      <div class="sheet-header">
        <div class="meta"><strong>Multi-Row Overflow:</strong> Long Defect or Recommended Action flows into next rows at full readable size &bull; 2-digit numbers</div>
        <div class="hint-bar"><span><kbd>Enter</kbd> / <kbd>↑↓←→</kbd> Navigate</span></div>
      </div>
      <div class="table-scroll">
        <table class="record-table" style="min-width:960px;">
          <colgroup>
            <col style="width:48px;"><col style="width:200px;"><col style="width:92px;"><col style="width:92px;">
            <col style="width:270px;"><col style="width:220px;"><col style="width:44px;">
          </colgroup>
          <thead>
            <tr>
              <th>${th('fg_reject','sn')}</th><th>${th('fg_reject','lotNo')}</th><th>${th('fg_reject','qty')}</th><th>${th('fg_reject','unitWt')}</th>
              <th>${th('fg_reject','defect')}</th><th>${th('fg_reject','action')}</th><th></th>
            </tr>
          </thead>
          <tbody id="fgRejTbody"></tbody>
        </table>
      </div>
      <div class="table-footer-bar">
        <span style="font-size:12px;color:var(--muted);">Entries: ${formState.rows.length} / ${cfg.maxRows}</span>
        <button type="button" class="btn btn-sm" id="btnAddRow">➕ Add Row</button>
      </div>
    </section>

    <section class="signoff-card">
      ${staffFieldHtml("handedBy", "Handed by (Name)", handedList, m.handedBy)}
      ${staffFieldHtml("verifiedQc", "Verified by QA/QC (Name)", settings.staff.qc, m.verifiedQc)}
    </section>
  `;

  const tbody = document.getElementById("fgRejTbody");
  formState.rows.forEach((r, idx) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="sn" value="${esc(r.sn)}" placeholder="${String(idx+1).padStart(2,'0')}" /></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="lotNo" value="${esc(r.lotNo)}" placeholder="${ph('fgRej_lot')}" /></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="qty" value="${esc(r.qty)}" placeholder="${ph('fgRej_qty')}" /></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="unitWt" value="${esc(r.unitWt)}" placeholder="${ph('fgRej_unitWt')}" /></td>
      <td><textarea class="cell-textarea align-left" rows="2" data-row="${idx}" data-field="defect" placeholder="${ph('fgRej_defect')}">${esc(r.defect)}</textarea></td>
      <td><textarea class="cell-textarea align-left" rows="2" data-row="${idx}" data-field="action" placeholder="${ph('fgRej_action')}">${esc(r.action)}</textarea></td>
      <td><button type="button" class="mini-btn clr" data-del-row="${idx}">✕</button></td>
    `;
    tbody.appendChild(tr);
  });

  bindMetaInputs();
  bindGenericTableGrid("fgRejTbody", ["sn","lotNo","qty","unitWt","defect","action"], cfg.maxRows, "fg_reject", new Set(["sn","qty","unitWt"]));
}

// ---------- 7. OVERTAILS RECORD (ANBP/PROD/F019) ----------
function renderOvertailsEditor(host, cfg) {
  const m = formState.meta;
  const sups = settings.staff.supervisors || [];
  const overDateFmt = getFormDateFormatHint("overtails");

  host.innerHTML = `
    <section class="meta-card">
      <div class="meta-field"><label>W/O No.</label><input type="text" data-meta="workOrder" value="${esc(m.workOrder)}" placeholder="${ph('over_wo')}" /></div>
      <div class="meta-field"><label>Product Name</label><input type="text" data-meta="product" value="${esc(m.product)}" placeholder="${ph('over_product')}" /></div>
    </section>

    <section class="sheet-card">
      <div class="sheet-header">
        <div class="meta"><strong>Overtails (PSO):</strong> No forced pre-fills &bull; All numbers 2-digit padded &bull; Downloadable anytime</div>
        <div class="hint-bar"><span><kbd>Enter</kbd> / <kbd>↑↓←→</kbd> Navigate</span></div>
      </div>
      <div class="table-scroll">
        <table class="record-table" style="min-width:1200px;">
          <colgroup>
            <col style="width:44px;"><col style="width:118px;"><col style="width:82px;"><col style="width:76px;">
            <col style="width:84px;"><col style="width:210px;"><col style="width:130px;"><col style="width:130px;"><col style="width:140px;"><col style="width:42px;">
          </colgroup>
          <thead>
            <tr>
              <th>${th('overtails','sn')}</th><th>${th('overtails','date')}</th><th>${th('overtails','shift')}</th><th>${th('overtails','unitWt')}</th><th>${th('overtails','noBag')}</th>
              <th>${th('overtails','action')}</th><th>${th('overtails','checkedSup')}</th>
              <th>${th('overtails','psoLot')}</th><th>${th('overtails','remarks')}</th><th></th>
            </tr>
          </thead>
          <tbody id="overTbody"></tbody>
        </table>
      </div>
      <div class="table-footer-bar">
        <span style="font-size:12px;color:var(--muted);">Entries: ${formState.rows.length} / ${cfg.maxRows}</span>
        <button type="button" class="btn btn-sm" id="btnAddRow">➕ Add Row</button>
      </div>
    </section>

    <section class="signoff-card">
      ${staffFieldHtml("verifiedQc", "Verified By QC (Name & Date)", settings.staff.qc, m.verifiedQc)}
      <div class="meta-field">
        <label>Approved by Management (Optional Note)</label>
        <input type="text" data-meta="approvedMgt" value="${esc(m.approvedMgt)}" placeholder="${ph('over_approvedMgt')}" />
      </div>
    </section>
  `;

  const tbody = document.getElementById("overTbody");
  formState.rows.forEach((r, idx) => {
    const tr = document.createElement("tr");
    const supChips = sups.map(s => `<button type="button" class="quick-chip" data-row-chip="${idx}" data-field="checkedSup" data-val="${esc(s)}">${esc(s)}</button>`).join("");
    tr.innerHTML = `
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="sn" value="${esc(r.sn)}" placeholder="${String(idx+1).padStart(2,'0')}" /></td>
      <td>${dateInputHtml(`class="cell-input" data-row="${idx}" data-field="date"`, r.date, ph("over_date"), overDateFmt, "compact")}</td>
      <td>
        <input type="text" class="cell-input" data-row="${idx}" data-field="shift" value="${esc(r.shift)}" placeholder="${ph('over_shift')}" />
        <div class="chip-bar">
          <button type="button" class="quick-chip" data-row-chip="${idx}" data-field="shift" data-val="1st">1st</button>
          <button type="button" class="quick-chip" data-row-chip="${idx}" data-field="shift" data-val="2nd">2nd</button>
        </div>
      </td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="unitWt" value="${esc(r.unitWt)}" placeholder="${ph('over_unitWt')}" /></td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="noBag" value="${esc(r.noBag)}" placeholder="${ph('over_noBag')}" /></td>
      <td><textarea class="cell-textarea align-left" rows="2" data-row="${idx}" data-field="action" placeholder="${ph('over_action')}">${esc(r.action)}</textarea></td>
      <td>
        <input type="text" class="cell-input" data-row="${idx}" data-field="checkedSup" value="${esc(r.checkedSup)}" placeholder="Supervisor" />
        <div class="chip-bar">${supChips}</div>
      </td>
      <td><input type="text" class="cell-input" data-row="${idx}" data-field="psoLot" value="${esc(r.psoLot)}" placeholder="${ph('over_lot')}" /></td>
      <td><textarea class="cell-textarea align-left" rows="2" data-row="${idx}" data-field="remarks" placeholder="${ph('over_remarks')}">${esc(r.remarks)}</textarea></td>
      <td><button type="button" class="mini-btn clr" data-del-row="${idx}">✕</button></td>
    `;
    tbody.appendChild(tr);
  });

  bindMetaInputs();
  bindGenericTableGrid("overTbody", ["sn","date","shift","unitWt","noBag","action","checkedSup","psoLot","remarks"], cfg.maxRows, "overtails", new Set(["sn","unitWt","noBag"]));
  bindRowChips();
}

// ============================================================
// TEMPLATE LOADING, PREVIEW PDF, DOWNLOAD PDF & IMPORT PDF
// ============================================================
async function autoLoadTemplate(formKey, forceFresh = false) {
  const pill = document.getElementById("tplStatus");
  const cfg = FORM_DEFS[formKey];
  if (forceFresh) delete templateCache[formKey];
  if (templateCache[formKey]) { pill.textContent = "✅ Template Ready"; pill.className = "status-pill"; return; }
  pill.textContent = "⏳ Loading template…"; pill.className = "status-pill warn";
  try {
    const isOnline = typeof navigator === "undefined" || navigator.onLine !== false;
    let res;
    if (forceFresh && isOnline) {
      try {
        res = await fetch(`${cfg.templatePath}?t=${Date.now()}`, { cache: "no-store" });
      } catch {
        res = await fetch(cfg.templatePath);
      }
    } else if (isOnline) {
      res = await fetch(cfg.templatePath, { cache: "no-cache" });
    } else {
      res = await fetch(cfg.templatePath);
    }
    if (!res.ok) throw new Error("HTTP " + res.status);
    templateCache[formKey] = new Uint8Array(await res.arrayBuffer());
    pill.textContent = "✅ Template Ready"; pill.className = "status-pill";
  } catch {
    pill.textContent = `⚠️ Select ${cfg.shortCode} PDF`; pill.className = "status-pill warn";
  }
}

document.getElementById("tplStatus").onclick = () => document.getElementById("tplFileInput").click();
document.getElementById("tplFileInput").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file || !currentFormKey) return;
  templateCache[currentFormKey] = new Uint8Array(await file.arrayBuffer());
  document.getElementById("tplStatus").textContent = "✅ " + file.name;
  document.getElementById("tplStatus").className = "status-pill";
  showToast("Template PDF loaded!", "success");
  e.target.value = "";
};

function setProgressUI(open, pct = 0, title = "Generating PDF…", text = "Please wait…", counterLabel = "") {
  const ov = document.getElementById("progressOverlay");
  const btnPrev = document.getElementById("btnPreview");
  const btnDown = document.getElementById("btnDownload");
  const btnPrevDown = document.getElementById("btnPreviewDownload");
  if (open) {
    ov.classList.add("open");
    document.getElementById("progressTitle").textContent = title;
    document.getElementById("progressText").textContent = text;
    document.getElementById("progressFill").style.width = `${Math.min(100, Math.max(0, pct))}%`;
    document.getElementById("progressPct").textContent = counterLabel || `${Math.round(pct)}%`;
  } else {
    ov.classList.remove("open");
  }
  if (btnPrev) btnPrev.disabled = open;
  if (btnDown) btnDown.disabled = open;
  if (btnPrevDown) btnPrevDown.disabled = open;
}

async function buildCurrentPdf(forPreview = false) {
  if (!currentFormKey || isGeneratingPdf) return null;
  const cfg = FORM_DEFS[currentFormKey];
  if (!forPreview && cfg.type === "pfo_pco" && extractPfoPcoLots(formState.rows, currentFormKey).length === 0) {
    showToast(`Cannot download: Please enter at least one ${cfg.lotCode} number first.`, "error");
    return null;
  }
  const tplBytes = templateCache[currentFormKey];
  if (!tplBytes) {
    showToast(`Template PDF not loaded. Click '${document.getElementById("tplStatus").textContent}' to pick ${cfg.templateName}.`, "error");
    document.getElementById("tplFileInput").click();
    return null;
  }

  isGeneratingPdf = true;
  const actionTitle = forPreview ? "Building PDF Preview…" : "Generating PDF File…";
  const isBatch = cfg.type === "batch_l1";
  setProgressUI(true, 4, actionTitle, "Starting…", isBatch ? "Starting…" : "0%");

  try {
    return await PdfEngine.buildPdfBytes(
      currentFormKey, formState, tplBytes, settings,
      { normalizeTime24To12, computeComposition },
      (cur, tot, msg) => {
        const pct = tot > 0 ? Math.max(5, (cur / tot) * 96) : 50;
        const lbl = isBatch ? `Page ${cur} of ${tot}` : `${Math.round(pct)}%`;
        setProgressUI(true, pct, actionTitle, msg, lbl);
      }
    );
  } catch (err) {
    console.error(err);
    showToast("PDF generation failed: " + err.message, "error");
    return null;
  } finally {
    isGeneratingPdf = false;
    setProgressUI(false);
  }
}

async function handlePreviewPdf() {
  const bytes = await buildCurrentPdf(true);
  if (!bytes) return;
  if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
  previewBlobUrl = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  document.getElementById("previewFrame").src = previewBlobUrl;
  document.getElementById("previewTitle").textContent = `👁️ PDF Preview — ${fl(currentFormKey).title}`;
  document.getElementById("previewModal").classList.add("open");
}

async function handleDownloadPdf() {
  if (!currentFormKey || isGeneratingPdf) return;
  const cfg = FORM_DEFS[currentFormKey];
  if (cfg.type === "pfo_pco" && extractPfoPcoLots(formState.rows, currentFormKey).length === 0) {
    showToast(`Cannot download: Please enter at least one ${cfg.lotCode} number first.`, "error");
    return;
  }
  const tplBytes = templateCache[currentFormKey];
  if (!tplBytes) {
    showToast(`Template PDF not loaded. Click '${document.getElementById("tplStatus").textContent}' to pick ${cfg.templateName}.`, "error");
    document.getElementById("tplFileInput").click();
    return;
  }

  let name = (document.getElementById("fileNameInput").value || "").trim() || generateAutoFileName() || dn(currentFormKey);
  name = name.replace(/[\\/:*?"<>|]/g, "-").replace(/\.pdf$/i, "") + ".pdf";

  // Open native "Save As" dialog FIRST while user gesture is active (works even for 300-page Batch Records!)
  let fileHandle = null;
  if (typeof window.showSaveFilePicker === "function") {
    try {
      fileHandle = await window.showSaveFilePicker({
        suggestedName: name,
        types: [{
          description: "PDF Document",
          accept: { "application/pdf": [".pdf"] }
        }]
      });
    } catch (err) {
      if (err && err.name === "AbortError") {
        showToast("Save cancelled.", "");
        return;
      }
      console.warn("Save As picker unavailable, falling back to direct download:", err);
      fileHandle = null;
    }
  }

  const bytes = await buildCurrentPdf(false);
  if (!bytes) return;
  const blob = new Blob([bytes], { type: "application/pdf" });

  if (fileHandle) {
    try {
      const writable = await fileHandle.createWritable();
      await writable.write(blob);
      await writable.close();
      showToast(`Saved ${fileHandle.name || name}`, "success");
      return;
    } catch (err) {
      console.warn("Writing via File System Access failed, falling back to direct download:", err);
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  showToast(`Downloaded ${name}`, "success");
}

function extractPageAnnotations(page, pageH) {
  const { PDFName, PDFArray, PDFDict } = PDFLib;
  const annots = page.node.lookup(PDFName.of("Annots"));
  const items = [];
  if (!annots || !(annots instanceof PDFArray)) return items;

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
    const x1 = Math.min(rx1, rx2);
    const x2 = Math.max(rx1, rx2);
    const top = pageH - Math.max(ry1, ry2);
    const bottom = pageH - Math.min(ry1, ry2);
    const cx = (x1 + x2) / 2;
    const cyTop = (top + bottom) / 2;
    const text = (typeof contentsObj.decodeText === "function"
      ? contentsObj.decodeText()
      : contentsObj.toString().replace(/^\(|\)$/g, "")).trim();
    if (!text) continue;
    items.push({ x1, x2, top, bottom, cx, cyTop, text });
  }
  return items;
}

function matchMetaBox(item, metaBoxes) {
  if (!metaBoxes) return null;
  let bestKey = null;
  let bestScore = Infinity;
  for (const [key, box] of Object.entries(metaBoxes)) {
    const [mx0, mTop, mx1, mBot] = box;
    const xMatch = (item.x1 >= mx0 - 14 && item.x1 <= mx1 + 10) || (item.cx >= mx0 - 10 && item.cx <= mx1 + 10);
    const yMatch = item.cyTop >= mTop - 5 && item.cyTop <= mBot + 5;
    if (xMatch && yMatch) {
      const midY = (mTop + mBot) / 2;
      const score = Math.abs(item.cyTop - midY) * 4 + Math.abs(item.x1 - mx0) * 0.1;
      if (score < bestScore) { bestScore = score; bestKey = key; }
    }
  }
  return bestKey;
}

function matchColKey(cx, colX) {
  if (!colX) return null;
  for (const [key, range] of Object.entries(colX)) {
    if (cx >= range[0] - 2.5 && cx <= range[1] + 2.5) return key;
  }
  return null;
}

function matchRowIndex(item, rowYs) {
  if (!rowYs || !rowYs.length) return -1;
  // Use top edge + small offset so multi-row spillover boxes always map to their starting row!
  const probeY = item.top + Math.min(4, Math.max(0.5, (item.bottom - item.top) / 2));
  let bestIdx = -1;
  let bestDist = Infinity;
  for (let i = 0; i < rowYs.length; i++) {
    const [y0, y1] = rowYs[i];
    if (probeY >= y0 - 2.5 && probeY <= y1 + 2.5) {
      const dist = Math.abs(probeY - (y0 + y1) / 2);
      if (dist < bestDist) { bestDist = dist; bestIdx = i; }
    }
  }
  return bestIdx;
}

function appendImportedField(obj, key, text, preserveNewlines = false) {
  const clean = preserveNewlines
    ? text.replace(/\r\n/g, "\n").trim()
    : text.replace(/\r?\n/g, " ").replace(/\s{2,}/g, " ").trim();
  if (!clean) return;
  if (obj[key]) obj[key] = obj[key] + (preserveNewlines ? "\n" : " ") + clean;
  else obj[key] = clean;
}

function detectFormKeyFromPdf(pdfDoc, filename = "") {
  const page0 = pdfDoc.getPages()[0];
  const pageH = page0.getHeight();
  const fname = String(filename || "").toUpperCase();

  let bestKey = null;
  let bestScore = -1;

  for (const key of Object.keys(FORM_DEFS)) {
    const cfg = FORM_DEFS[key];
    // Filter by page height (within 15pt tolerance)
    if (Math.abs(pageH - cfg.pageHeight) > 15) continue;

    let score = 0;
    const items = extractPageAnnotations(page0, cfg.pageHeight);
    const allText = items.map(it => it.text.toUpperCase()).join(" ");

    // 1. Filename & docName signals
    const docUpper = (dn(key) || "").toUpperCase();
    if (docUpper && fname.includes(docUpper)) score += 25;
    if (key === "pfo" && (/\bPFO\b|FLUSH\s*OUT/i.test(fname) || /\bPFO-/i.test(allText))) score += 30;
    if (key === "pco" && (/\bPCO\b|CHANGE\s*OVER/i.test(fname) || /\bPCO-/i.test(allText))) score += 30;
    if (key === "overtails" && (/OVERTAILS|\bPSO\b/i.test(fname) || /\bPSO-/i.test(allText))) score += 30;
    if (key === "rm_balance" && (/BALANCE/i.test(fname))) score += 25;
    if (key === "rm_reject" && (/REJECTED\s*RAW|RM\s*REJECT/i.test(fname))) score += 25;
    if (key === "fg_reject" && (/FINISHED\s*PRODUCT|FG\s*REJECT|ON\s*HOLD/i.test(fname))) score += 25;
    if (key === "batch_l1" && (/BATCH|^\d{4}\.PDF$/i.test(fname) || /\b(1ST|2ND)\s*SHIFT\b/i.test(allText))) score += 25;
    if (key === "batch_l1" && pdfDoc.getPageCount() > 1) score += 20;

    // 2. Annotation coordinate match score
    if (cfg.type === "pfo_pco") {
      for (const it of items) {
        const rIdx = cfg.rowBounds.findIndex(rb => it.cyTop >= rb.top - 2 && it.cyTop <= rb.bottom + 2);
        if (rIdx >= 0 && matchColKey(it.cx, cfg.colX)) score += 2;
      }
    } else {
      const rowBands = cfg.type === "batch_l1" ? cfg.boxYs : cfg.rowYs;
      for (const it of items) {
        if (matchMetaBox(it, cfg.metaBoxes)) score += 4;
        else if (matchRowIndex(it, rowBands) >= 0 && matchColKey(it.cx, cfg.colX)) score += 2;
      }
    }

    if (score > bestScore) { bestScore = score; bestKey = key; }
  }
  return bestScore > 0 ? bestKey : null;
}

let importAutoDetectMode = false;
document.getElementById("btnHomeImportPdf").onclick = () => {
  importAutoDetectMode = true;
  document.getElementById("importPdfInput").click();
};
document.getElementById("btnImportPdf").onclick = () => {
  importAutoDetectMode = false;
  document.getElementById("importPdfInput").click();
};
document.getElementById("importPdfInput").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const autoDetect = importAutoDetectMode || !currentFormKey;
  importAutoDetectMode = false;
  try {
    const { PDFDocument } = PDFLib;
    const pdfDoc = await PDFDocument.load(await file.arrayBuffer());

    let targetKey = currentFormKey;
    if (autoDetect) {
      targetKey = detectFormKeyFromPdf(pdfDoc, file.name);
      if (!targetKey) {
        showToast("Could not auto-detect which form this PDF belongs to. Please open the form first and import.", "error");
        e.target.value = "";
        return;
      }
      openEditor(targetKey, false);
    }

    const cfg = FORM_DEFS[targetKey];
    const pages = pdfDoc.getPages();
    const page0 = pages[0];
    const items = extractPageAnnotations(page0, cfg.pageHeight);

    if (items.length === 0) {
      showToast("No editable annotations found in this PDF.", "error");
      e.target.value = "";
      return;
    }

    if (cfg.type === "pfo_pco") {
      const col = cfg.colX;
      const imported = Array.from({ length: 5 }, () => createPfoPcoRow(false, currentFormKey));
      for (const it of items) {
        const rIdx = cfg.rowBounds.findIndex(rb => it.cyTop >= rb.top - 2 && it.cyTop <= rb.bottom + 2);
        if (rIdx < 0) continue;
        const row = imported[rIdx], rb = cfg.rowBounds[rIdx];
        row.active = true;
        const inCol = (c) => it.cx >= c[0] - 2 && it.cx <= c[1] + 2;

        if (inCol(col.dtl)) {
          if (it.cyTop < rb.timeTop - 4) row.date = it.text;
          else if (it.cyTop < rb.lineTop - 4) row.time = normalizeTime24To12(it.text);
          else row.line = /2/.test(it.text) ? "Line 2" : /1/.test(it.text) ? "Line 1" : it.text;
        } else if (inCol(col.prevWo)) { const l = it.text.split(/\r?\n/).map(s => s.trim().toUpperCase()).filter(Boolean); row.prevWoNo = l[0] || ""; row.prevProd = l.slice(1).join(" "); }
        else if (inCol(col.nextWo)) { const l = it.text.split(/\r?\n/).map(s => s.trim().toUpperCase()).filter(Boolean); row.nextWoNo = l[0] || ""; row.nextProd = l.slice(1).join(" "); }
        else if (inCol(col.powder)) row.powderName = it.text.replace(/\s*\n\s*/g, " ").replace(/\s*\+\s*/g, "+").trim().toUpperCase();
        else if (inCol(col.lotNo)) row.lotNo = it.text.toUpperCase();
        else if (inCol(col.unitWt1)) row.unitWt1 = PdfEngine.pad2Num(it.text.toUpperCase());
        else if (inCol(col.qty25kg)) row.qty25kg = PdfEngine.pad2Num(it.text.toUpperCase());
        else if (inCol(col.qtyBag)) row.qtyBag = PdfEngine.pad2Num(it.text.toUpperCase());
        else if (inCol(col.qtyBin)) row.qtyBin = PdfEngine.pad2Num(it.text.toUpperCase());
        else if (inCol(col.comp)) { row.comp = it.text.replace(/\s*\n\s*/g, " ").replace(/\s*\+\s*/g, " + ").trim().toUpperCase(); row.compManual = true; }
        else if (inCol(col.unitWt2)) row.unitWt2 = PdfEngine.pad2Num(it.text.toUpperCase());
        else if (inCol(col.qtyAfter)) row.qtyAfter = PdfEngine.pad2Num(it.text.toUpperCase());
        else if (inCol(col.pfoLot)) row.pfoLot = it.text.toUpperCase();
        else if (inCol(col.remarks)) row.remarks = it.text.replace(/\r?\n/g, " ");
      }
      if (!imported.some(r => r.active)) {
        showToast("No matching PFO/PCO fields found in this PDF.", "error");
        e.target.value = "";
        return;
      }
      formState.rows = imported;
      formState.filename = file.name.replace(/\.pdf$/i, "");
      formState.manualFilename = false;
      document.getElementById("fileNameInput").value = formState.filename;
      saveFormState(); renderCurrentFormBody();
      showToast(`Imported ${imported.filter(r => r.active).length} row(s) from ${fl(currentFormKey).shortCode} PDF!`, "success");
    } else {
      // Generic coordinate-based import for rm_balance, rm_reject, batch_l1, fg_reject, overtails
      const rowBands = cfg.type === "batch_l1" ? cfg.boxYs : cfg.rowYs;
      const newMeta = {};
      Object.keys(createFreshState(currentFormKey).meta).forEach(k => {
        newMeta[k] = typeof createFreshState(currentFormKey).meta[k] === "boolean" ? false : "";
      });

      const emptyRowTemplate = () => {
        const blank = createBlankRowForType(cfg.type);
        Object.keys(blank).forEach(k => { blank[k] = typeof blank[k] === "boolean" ? false : ""; });
        return blank;
      };
      const rowSlots = Array.from({ length: rowBands.length }, emptyRowTemplate);
      const rowTouched = new Array(rowBands.length).fill(false);
      let metaHits = 0;
      let firstBatchNo = "";

      const multilineCols = new Set(["lotNo"]);

      for (const it of items) {
        // Skip Batch L1 total row (auto-calculated from rows)
        if (cfg.type === "batch_l1" && cfg.totalRowY &&
            it.cyTop >= cfg.totalRowY[0] - 2 && it.cyTop <= cfg.totalRowY[1] + 2) {
          continue;
        }

        const metaKey = matchMetaBox(it, cfg.metaBoxes);
        if (metaKey) {
          if (cfg.type === "batch_l1" && metaKey === "batchNo") {
            firstBatchNo = it.text;
          } else {
            appendImportedField(newMeta, metaKey, it.text, false);
          }
          metaHits++;
          continue;
        }

        if (cfg.type === "batch_l1" && cfg.sigBoxes) {
          const sigKey = matchMetaBox(it, cfg.sigBoxes);
          if (sigKey === "leader") {
            appendImportedField(newMeta, "sigLeader", it.text, false);
            newMeta.sigLeaderUseName = true;
            metaHits++;
            continue;
          } else if (sigKey === "verifier") {
            appendImportedField(newMeta, "sigVerifier", it.text, false);
            newMeta.sigVerifierUseName = true;
            metaHits++;
            continue;
          }
        }

        const rIdx = matchRowIndex(it, rowBands);
        const colKey = matchColKey(it.cx, cfg.colX);
        if (rIdx >= 0 && colKey) {
          rowTouched[rIdx] = true;
          if (cfg.type === "batch_l1" && colKey === "preWeigh") {
            if (/dosing/i.test(it.text)) {
              rowSlots[rIdx].dosing = true;
              rowSlots[rIdx].preWeigh = false;
            } else {
              rowSlots[rIdx].preWeigh = true;
              rowSlots[rIdx].dosing = false;
            }
          } else {
            appendImportedField(rowSlots[rIdx], colKey, it.text, multilineCols.has(colKey));
          }
        }
      }

      // Batch L1: detect multi-page batch number range from first and last page
      if (cfg.type === "batch_l1") {
        if (pages.length > 1) {
          const lastItems = extractPageAnnotations(pages[pages.length - 1], cfg.pageHeight);
          let lastBatchNo = "";
          for (const it of lastItems) {
            if (matchMetaBox(it, cfg.metaBoxes) === "batchNo") { lastBatchNo = it.text; break; }
          }
          newMeta.useBatchRange = true;
          newMeta.batchFrom = firstBatchNo || "01";
          newMeta.batchTo = lastBatchNo || String(pages.length).padStart(2, "0");
        } else if (firstBatchNo) {
          newMeta.useBatchRange = true;
          newMeta.batchFrom = firstBatchNo;
          newMeta.batchTo = "";
        }
        if (!newMeta.shiftNo) newMeta.shiftNo = "1st Shift";
      }

      const compactRows = rowSlots.filter((_, i) => rowTouched[i]);
      if (metaHits === 0 && compactRows.length === 0) {
        showToast(`No matching ${fl(currentFormKey).shortCode} fields found in this PDF. Make sure you opened the matching form first.`, "error");
        e.target.value = "";
        return;
      }

      // Pad to at least 1 row if only header fields were present
      formState.meta = newMeta;
      formState.rows = compactRows.length > 0 ? compactRows : [createBlankRowForType(cfg.type)];
      formState.filename = file.name.replace(/\.pdf$/i, "");
      formState.manualFilename = false;
      document.getElementById("fileNameInput").value = formState.filename;
      saveFormState(); renderCurrentFormBody();
      showToast(`Imported ${compactRows.length} row(s) & ${metaHits} header field(s) from PDF!`, "success");
    }
  } catch (err) {
    console.error(err);
    showToast("Import failed: " + err.message, "error");
  }
  e.target.value = "";
};

// ============================================================
// GENERAL SETTINGS MODAL (Open to everyone, Local Only)
// ============================================================
function openGeneralSettings() {
  document.getElementById("genThemeSelect").value = localStorage.getItem(STORAGE_THEME_KEY) || "light";
  document.getElementById("genTextWeight").value = settings.shared.textWeight || "medium";
  setGenModalColor(settings.shared.textColor || "#0077D4");

  const host = document.getElementById("genFontGrid");
  host.innerHTML = "";
  settings.formOrder.forEach(key => {
    const cfg = FORM_DEFS[key];
    const val = settings.fontSizes?.[key] ?? 14;
    const div = document.createElement("div");
    div.className = "field-grp";
    div.innerHTML = `
      <label>${esc(fl(key).shortCode)} Font Size (pt)</label>
      <input type="number" min="6.5" max="24" step="0.5" data-gen-fs="${key}" value="${val}" />
    `;
    host.appendChild(div);
  });
  document.getElementById("generalSettingsModal").classList.add("open");
}

function setGenModalColor(hex) {
  document.getElementById("genTextColor").value = hex;
  document.getElementById("genColorHex").textContent = hex.toUpperCase();
  document.querySelectorAll("#generalSettingsModal .swatch-btn").forEach(b => {
    b.classList.toggle("selected", b.dataset.color.toUpperCase() === hex.toUpperCase());
  });
}

// ============================================================
// ADMIN MODAL (Password: "Mohan", All Customizations + GitHub Push)
// ============================================================
function loadGhCreds() { try { return JSON.parse(localStorage.getItem(STORAGE_GH_KEY) || "{}"); } catch { return {}; } }
function saveGhCreds(obj) { localStorage.setItem(STORAGE_GH_KEY, JSON.stringify(obj)); }

function openAdminTrigger() {
  if (!adminUnlocked) {
    document.getElementById("adminPassInput").value = "";
    document.getElementById("adminPassModal").classList.add("open");
    setTimeout(() => document.getElementById("adminPassInput").focus(), 60);
    return;
  }
  openAdminPanel();
}


// ==================== ADMIN: EDITABLE HEADERS (Form Titles + Table Columns) ====================
function initAdminHeadersTab() {
  adminDraftFormLabels = deepClone(settings.formLabels);
  adminDraftTableHeaders = deepClone(settings.tableHeaders);
  const sel = document.getElementById("admHeaderFormSelect");
  sel.innerHTML = settings.formOrder.map(k => `<option value="${k}">${esc(adminDraftFormLabels[k]?.shortCode || FORM_DEFS[k].shortCode)} — ${esc(adminDraftFormLabels[k]?.title || FORM_DEFS[k].title)}</option>`).join("");
  sel.onchange = () => renderAdminHeaderFields(sel.value);
  renderAdminHeaderFields(sel.value || "pfo");
}

function renderAdminHeaderFields(formKey) {
  const host = document.getElementById("admHeaderFieldsGrid");
  host.innerHTML = "";
  const lbl = adminDraftFormLabels[formKey] || { shortCode: FORM_DEFS[formKey].shortCode, title: FORM_DEFS[formKey].title };
  const tbl = adminDraftTableHeaders[formKey] || {};

  const addInp = (labelText, val, onChange, full = false) => {
    const d = document.createElement("div");
    d.className = "field-grp" + (full ? " full" : "");
    d.innerHTML = `<label>${esc(labelText)}</label><input type="text" value="${esc(val)}" />`;
    d.querySelector("input").addEventListener("input", (e) => onChange(e.target.value));
    host.appendChild(d);
  };

  addInp("Form Short Name (Tile & Sidebar)", lbl.shortCode, (v) => { adminDraftFormLabels[formKey].shortCode = v; });
  addInp("Form Full Title (Top Bar & Preview)", lbl.title, (v) => { adminDraftFormLabels[formKey].title = v; });

  const sep = document.createElement("div");
  sep.className = "field-grp full";
  sep.innerHTML = `<label style="margin-top:6px;color:var(--accent);">Table Column Headers</label>`;
  host.appendChild(sep);

  Object.entries(tbl).forEach(([colKey, colVal]) => {
    addInp(`Column: ${colKey}`, colVal, (v) => { adminDraftTableHeaders[formKey][colKey] = v; });
  });
}

// ==================== ADMIN: E-SIGNATURES PAD & PER-FORM CHECKBOXES ====================
let sigPadInited = false;
let sigHasStroke = false;

function initSigPadCanvas() {
  if (sigPadInited) return;
  sigPadInited = true;
  const canvas = document.getElementById("sigPadCanvas");
  const ctx = canvas.getContext("2d");
  let drawing = false;

  const getPos = (e) => {
    const r = canvas.getBoundingClientRect();
    const cx = e.touches ? e.touches[0].clientX : e.clientX;
    const cy = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: (cx - r.left) * (canvas.width / r.width), y: (cy - r.top) * (canvas.height / r.height) };
  };

  const start = (e) => {
    e.preventDefault();
    drawing = true;
    sigHasStroke = true;
    const p = getPos(e);
    ctx.strokeStyle = document.getElementById("admSigPenColor").value || "#0077D4";
    ctx.lineWidth = 2.8;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };
  const move = (e) => {
    if (!drawing) return;
    e.preventDefault();
    const p = getPos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };
  const stop = () => { drawing = false; };

  canvas.addEventListener("mousedown", start);
  canvas.addEventListener("mousemove", move);
  window.addEventListener("mouseup", stop);
  canvas.addEventListener("touchstart", start, { passive: false });
  canvas.addEventListener("touchmove", move, { passive: false });
  canvas.addEventListener("touchend", stop);

  document.getElementById("btnSigClear").onclick = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    sigHasStroke = false;
  };
  document.getElementById("btnSigUpload").onclick = () => document.getElementById("sigUploadInput").click();
  document.getElementById("sigUploadInput").onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const name = getSelectedSigStaffName();
    if (!name) { showToast("Select or enter a staff name first.", "error"); e.target.value = ""; return; }
    const reader = new FileReader();
    reader.onload = () => {
      adminDraftSigs[name] = reader.result;
      renderAdminSigGallery();
      showToast(`Uploaded signature for ${name}! Click Save or Push to GitHub.`, "success");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };
  document.getElementById("btnSigSave").onclick = () => {
    const name = getSelectedSigStaffName();
    if (!name) return showToast("Select or enter a staff name first.", "error");
    if (!sigHasStroke) return showToast("Draw a signature on the pad first (or use Upload PNG).", "error");
    // Crop tightly around drawn pixels for crisp stamping
    const cropped = cropCanvasDataUrl(canvas);
    adminDraftSigs[name] = cropped;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    sigHasStroke = false;
    renderAdminSigGallery();
    showToast(`Saved signature for ${name}! Click Save or Push to GitHub.`, "success");
  };
}

function getSelectedSigStaffName() {
  const custom = (document.getElementById("admSigCustomName").value || "").trim();
  if (custom) return custom;
  return (document.getElementById("admSigStaffSelect").value || "").trim();
}

function cropCanvasDataUrl(srcCanvas) {
  const ctx = srcCanvas.getContext("2d");
  const w = srcCanvas.width, h = srcCanvas.height;
  const img = ctx.getImageData(0, 0, w, h).data;
  let minX = w, minY = h, maxX = 0, maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (img[(y * w + x) * 4 + 3] > 10) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX <= minX || maxY <= minY) return srcCanvas.toDataURL("image/png");
  const pad = 8;
  const sx = Math.max(0, minX - pad), sy = Math.max(0, minY - pad);
  const sw = Math.min(w - sx, (maxX - minX) + pad * 2), sh = Math.min(h - sy, (maxY - minY) + pad * 2);
  const out = document.createElement("canvas");
  out.width = sw; out.height = sh;
  out.getContext("2d").drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return out.toDataURL("image/png");
}

function initAdminSignaturesTab() {
  initSigPadCanvas();
  adminDraftSigs = deepClone(settings.signatures?.images || {});

  // Form enable checkboxes
  const formsHost = document.getElementById("admSigFormsGrid");
  formsHost.innerHTML = "";
  settings.formOrder.forEach(key => {
    const checked = Boolean(settings.signatures?.enabledForms?.[key]);
    const lbl = document.createElement("label");
    lbl.className = "check-card";
    lbl.innerHTML = `<input type="checkbox" data-adm-sig-form="${key}" ${checked ? "checked" : ""} /><span>${esc(fl(key).shortCode)}</span>`;
    formsHost.appendChild(lbl);
  });

  // Staff dropdown (all Supervisors + QC + Batching Leaders)
  const allStaff = Array.from(new Set([
    ...(settings.staff.batchingLeaders || []),
    ...(settings.staff.supervisors || []),
    ...(settings.staff.qc || [])
  ]));
  const sel = document.getElementById("admSigStaffSelect");
  sel.innerHTML = `<option value="">-- Select Staff --</option>` + allStaff.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join("");
  document.getElementById("admSigCustomName").value = "";
  renderAdminSigGallery();
}

function renderAdminSigGallery() {
  const host = document.getElementById("admSigGallery");
  host.innerHTML = "";
  const entries = Object.entries(adminDraftSigs);
  if (entries.length === 0) {
    host.innerHTML = `<small style="color:var(--muted);">No staff signatures saved yet. Select a staff member above and draw or upload a PNG.</small>`;
    return;
  }
  entries.forEach(([name, dataUrl]) => {
    const card = document.createElement("div");
    card.className = "sig-card";
    card.innerHTML = `
      <strong>${esc(name)}</strong>
      <img src="${dataUrl}" alt="${esc(name)}" />
      <button type="button" class="mini-btn clr" data-del-sig="${esc(name)}">Delete</button>
    `;
    host.appendChild(card);
  });
  host.querySelectorAll("[data-del-sig]").forEach(b => {
    b.onclick = () => {
      delete adminDraftSigs[b.dataset.delSig];
      renderAdminSigGallery();
    };
  });
}

function openAdminPanel() {
  const gh = loadGhCreds();
  document.getElementById("ghRepo").value = gh.repo || "";
  document.getElementById("ghBranch").value = gh.branch || "main";
  document.getElementById("ghToken").value = gh.token || "";

  document.getElementById("admSup").value = (settings.staff.supervisors || []).join(", ");
  document.getElementById("admQc").value = (settings.staff.qc || []).join(", ");
  document.getElementById("admLeaders").value = (settings.staff.batchingLeaders || []).join(", ");
  document.getElementById("admRmActions").value = (settings.chips.rmRejectActions || []).join("\n");
  document.getElementById("admLocations").value = (settings.chips.locations || []).join(", ");
  document.getElementById("admRmBalRemarks").value = (settings.chips.rmBalanceRemarks || ["BBAG-25Kgs", "BBAG", "25Kgs"]).join(", ");

  document.getElementById("pfoWoPrefix").value = settings.pfo.woPrefix;
  document.getElementById("pfoLotPrefix").value = settings.pfo.lotPrefix;
  document.getElementById("pfoPowderName").value = settings.pfo.powderName;
  document.getElementById("pfoLotNo").value = settings.pfo.lotNo;
  document.getElementById("pfoUnitWt").value = settings.pfo.unitWt;
  document.getElementById("pfoRemarks").value = settings.pfo.remarks;

  document.getElementById("pcoWoPrefix").value = settings.pco.woPrefix;
  document.getElementById("pcoLotPrefix").value = settings.pco.lotPrefix;
  document.getElementById("pcoPowderName").value = settings.pco.powderName;
  document.getElementById("pcoLotNo").value = settings.pco.lotNo;
  document.getElementById("pcoUnitWt").value = settings.pco.unitWt;
  document.getElementById("pcoRemarks").value = settings.pco.remarks;

  document.getElementById("setSharedWo").value = settings.shared.woPrefix || "PRD26-0";
  document.getElementById("setIgnorePrefixes").value = settings.shared.ignorePrefixes || "GL";
  document.getElementById("setBatchMinDigits").value = settings.shared.batchMinDigits || 2;
  document.getElementById("admTextWeight").value = settings.shared.textWeight || "medium";
  setAdmModalColor(settings.shared.textColor || "#0077D4");

  // Populate per-form font sizes in Admin
  const fsHost = document.getElementById("admFontGrid");
  fsHost.innerHTML = "";
  Object.keys(FORM_DEFS).forEach(key => {
    const cfg = FORM_DEFS[key];
    const val = settings.fontSizes?.[key] ?? 14;
    const div = document.createElement("div");
    div.className = "field-grp";
    div.innerHTML = `<label>${esc(fl(key).shortCode)} Font (pt)</label><input type="number" min="6.5" max="24" step="0.5" data-adm-fs="${key}" value="${val}" />`;
    fsHost.appendChild(div);
  });

  // Populate editable Document Names in Admin
  const dnHost = document.getElementById("admDocNameGrid");
  dnHost.innerHTML = "";
  DOC_NAME_LABELS.forEach(([k, lbl]) => {
    const val = settings.docNames?.[k] ?? FALLBACK_SETTINGS.docNames[k] ?? "";
    const div = document.createElement("div");
    div.className = "field-grp full";
    div.innerHTML = `<label>${esc(lbl)}</label><input type="text" data-adm-dn="${k}" value="${esc(val)}" />`;
    dnHost.appendChild(div);
  });

  // Populate all editable field prefixes in Admin
  const pfHost = document.getElementById("admPrefixGrid");
  pfHost.innerHTML = "";
  PREFIX_LABELS.forEach(([k, lbl]) => {
    const val = settings.prefixes?.[k] ?? FALLBACK_SETTINGS.prefixes[k] ?? "";
    const div = document.createElement("div");
    div.className = "field-grp";
    div.innerHTML = `<label>${esc(lbl)}</label><input type="text" data-adm-pf="${k}" value="${esc(val)}" placeholder="Leave blank for none" />`;
    pfHost.appendChild(div);
  });

  // Populate all editable field placeholder guides in Admin
  const phHost = document.getElementById("admPlaceholderGrid");
  phHost.innerHTML = "";
  PLACEHOLDER_LABELS.forEach(([k, lbl]) => {
    const val = settings.placeholders?.[k] ?? FALLBACK_SETTINGS.placeholders[k] ?? "";
    const div = document.createElement("div");
    div.className = "field-grp";
    div.innerHTML = `<label>${esc(lbl)}</label><input type="text" data-adm-ph="${k}" value="${esc(val)}" />`;
    phHost.appendChild(div);
  });

  initAdminHeadersTab();
  initAdminSignaturesTab();
  adminDraftOrder = [...settings.formOrder];
  renderAdminOrderList();
  switchAdminTab("order");
  document.getElementById("adminModal").classList.add("open");
}

function renderAdminOrderList() {
  const host = document.getElementById("adminOrderList");
  host.innerHTML = "";
  adminDraftOrder.forEach((key, idx) => {
    const cfg = FORM_DEFS[key];
    const row = document.createElement("div");
    row.className = "order-row";
    row.innerHTML = `
      <span><span class="nav-dot" style="display:inline-block;background:${cfg.dotColor};margin-right:8px;"></span>${idx + 1}. ${esc(fl(key).shortCode)} — ${esc(fl(key).title)}</span>
      <div class="order-btns">
        <button type="button" class="btn btn-sm" data-move-up="${idx}" ${idx === 0 ? "disabled" : ""}>▲</button>
        <button type="button" class="btn btn-sm" data-move-dn="${idx}" ${idx === adminDraftOrder.length - 1 ? "disabled" : ""}>▼</button>
      </div>
    `;
    host.appendChild(row);
  });
  host.querySelectorAll("[data-move-up]").forEach(b => {
    b.onclick = () => { const i = parseInt(b.dataset.moveUp, 10); if (i > 0) { [adminDraftOrder[i-1], adminDraftOrder[i]] = [adminDraftOrder[i], adminDraftOrder[i-1]]; renderAdminOrderList(); } };
  });
  host.querySelectorAll("[data-move-dn]").forEach(b => {
    b.onclick = () => { const i = parseInt(b.dataset.moveDn, 10); if (i < adminDraftOrder.length - 1) { [adminDraftOrder[i+1], adminDraftOrder[i]] = [adminDraftOrder[i], adminDraftOrder[i+1]]; renderAdminOrderList(); } };
  });
}

function collectAdminSettingsFromModal() {
  const splitComma = (s) => s.split(",").map(x => x.trim()).filter(Boolean);
  const splitLines = (s) => s.split(/\r?\n/).map(x => x.trim()).filter(Boolean);

  const fontSizes = { ...settings.fontSizes };
  document.querySelectorAll("[data-adm-fs]").forEach(inp => {
    fontSizes[inp.dataset.admFs] = parseFloat(inp.value) || 14;
  });

  const docNames = { ...settings.docNames };
  document.querySelectorAll("[data-adm-dn]").forEach(inp => { docNames[inp.dataset.admDn] = inp.value.trim(); });

  const prefixes = { ...settings.prefixes };
  document.querySelectorAll("[data-adm-pf]").forEach(inp => {
    prefixes[inp.dataset.admPf] = inp.value;
  });

  const placeholders = { ...settings.placeholders };
  document.querySelectorAll("[data-adm-ph]").forEach(inp => {
    placeholders[inp.dataset.admPh] = inp.value;
  });

  const enabledForms = {};
  document.querySelectorAll("[data-adm-sig-form]").forEach(cb => { enabledForms[cb.dataset.admSigForm] = cb.checked; });

  return {
    configVersion: (Number(settings.configVersion) || 6) + 1,
    formOrder: [...adminDraftOrder],
    docNames,
    formLabels: deepClone(adminDraftFormLabels),
    tableHeaders: deepClone(adminDraftTableHeaders),
    signatures: { enabledForms, images: deepClone(adminDraftSigs) },
    staff: {
      supervisors: splitComma(document.getElementById("admSup").value),
      qc: splitComma(document.getElementById("admQc").value),
      batchingLeaders: splitComma(document.getElementById("admLeaders").value)
    },
    chips: {
      rmRejectActions: splitLines(document.getElementById("admRmActions").value),
      rmBalanceRemarks: splitComma(document.getElementById("admRmBalRemarks").value),
      locations: splitComma(document.getElementById("admLocations").value)
    },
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
    fontSizes,
    prefixes,
    placeholders,
    shared: {
      woPrefix: document.getElementById("setSharedWo").value.trim(),
      ignorePrefixes: document.getElementById("setIgnorePrefixes").value.trim().toUpperCase(),
      batchMinDigits: Math.max(2, parseInt(document.getElementById("setBatchMinDigits").value, 10) || 2),
      textColor: document.getElementById("admTextColor").value,
      textWeight: document.getElementById("admTextWeight").value
    }
  };
}

async function pushSettingsToGitHub() {
  const repo = document.getElementById("ghRepo").value.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\/$/, "");
  const branch = document.getElementById("ghBranch").value.trim() || "main";
  const token = document.getElementById("ghToken").value.trim();

  if (!repo || !repo.includes("/")) return showToast("Enter GitHub Owner/Repo (e.g. mrmac07/Production-records) in the GitHub Sync tab.", "error");
  if (!token) return showToast("Enter your GitHub Personal Access Token in the GitHub Sync tab.", "error");

  saveGhCreds({ repo, branch, token });
  settings = collectAdminSettingsFromModal();
  saveLocalSettings();

  const btn = document.getElementById("btnPushGitHub");
  btn.disabled = true; btn.textContent = "⏳ Pushing to GitHub…";

  try {
    const apiUrl = `https://api.github.com/repos/${repo}/contents/config/settings.json`;
    const headers = { "Authorization": `Bearer ${token}`, "Accept": "application/vnd.github+json", "Content-Type": "application/json" };

    let sha = undefined;
    const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers });
    if (getRes.ok) { const info = await getRes.json(); sha = info.sha; }

    const jsonText = JSON.stringify(settings, null, 2) + "\n";
    const bytes = new TextEncoder().encode(jsonText);
    let bin = ""; bytes.forEach(b => bin += String.fromCharCode(b));
    const putBody = { message: `Admin settings update (v${settings.configVersion})`, content: btoa(bin), branch };
    if (sha) putBody.sha = sha;

    const putRes = await fetch(apiUrl, { method: "PUT", headers, body: JSON.stringify(putBody) });
    if (!putRes.ok) { const errData = await putRes.json().catch(() => ({})); throw new Error(errData.message || `GitHub HTTP ${putRes.status}`); }

    document.getElementById("adminModal").classList.remove("open");
    if (!currentFormKey) renderHomepage(); else { renderSidebar(); renderCurrentFormBody(); }
    showToast(`Pushed v${settings.configVersion} to GitHub! All users will sync automatically.`, "success");
  } catch (err) {
    console.error(err);
    showToast("GitHub Push failed: " + err.message, "error");
  } finally {
    btn.disabled = false; btn.textContent = "🚀 Save & Push to GitHub";
  }
}

function switchAdminTab(tab) {
  document.querySelectorAll("#adminModal .tab-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  ["order", "staff", "pfo", "pco", "headers", "signatures", "docnames", "prefixes", "shared", "guides", "github"].forEach(t => {
    document.getElementById("admTab_" + t).classList.toggle("hidden", t !== tab);
  });
}

function setAdmModalColor(hex) {
  document.getElementById("admTextColor").value = hex;
  document.getElementById("admColorHex").textContent = hex.toUpperCase();
  document.querySelectorAll("#adminModal .swatch-btn").forEach(b => {
    b.classList.toggle("selected", b.dataset.color.toUpperCase() === hex.toUpperCase());
  });
}

// ============================================================
// EVENT WIRING & BOOT
// ============================================================
document.getElementById("btnToggleSidebar").onclick = () => document.getElementById("sidebar").classList.toggle("collapsed");
document.getElementById("navHome").onclick = () => renderHomepage(false);
document.getElementById("btnHome").onclick = () => renderHomepage(false);

// Separate Settings (open to everyone) vs Admin (password protected)
document.getElementById("navSettings").onclick = openGeneralSettings;
document.getElementById("btnHomeSettings").onclick = openGeneralSettings;
document.getElementById("btnSettings").onclick = openGeneralSettings;

document.getElementById("navAdmin").onclick = openAdminTrigger;
document.getElementById("btnHomeAdmin").onclick = openAdminTrigger;
document.getElementById("btnEditorAdmin").onclick = openAdminTrigger;

// General Settings modal controls
document.querySelectorAll("#generalSettingsModal .swatch-btn").forEach(b => b.onclick = () => setGenModalColor(b.dataset.color));
document.getElementById("genTextColor").oninput = (e) => setGenModalColor(e.target.value);
document.getElementById("btnCloseGenSettings").onclick = () => document.getElementById("generalSettingsModal").classList.remove("open");
document.getElementById("btnSaveGenSettings").onclick = () => {
  applyTheme(document.getElementById("genThemeSelect").value);
  settings.shared.textColor = document.getElementById("genTextColor").value;
  settings.shared.textWeight = document.getElementById("genTextWeight").value;
  document.querySelectorAll("[data-gen-fs]").forEach(inp => {
    settings.fontSizes[inp.dataset.genFs] = parseFloat(inp.value) || 14;
  });
  saveLocalSettings();
  document.getElementById("generalSettingsModal").classList.remove("open");
  showToast("General settings saved locally!", "success");
};

// Admin password modal
document.getElementById("btnVerifyPass").onclick = () => {
  if (document.getElementById("adminPassInput").value === ADMIN_PASSWORD) {
    adminUnlocked = true;
    document.getElementById("adminPassModal").classList.remove("open");
    openAdminPanel();
  } else showToast("Incorrect password.", "error");
};
document.getElementById("adminPassInput").addEventListener("keydown", (e) => { if (e.key === "Enter") document.getElementById("btnVerifyPass").click(); });
document.getElementById("btnClosePass").onclick = () => document.getElementById("adminPassModal").classList.remove("open");

// Admin modal controls
document.querySelectorAll("#adminModal .tab-btn").forEach(b => b.onclick = () => switchAdminTab(b.dataset.tab));
document.querySelectorAll("#adminModal .swatch-btn").forEach(b => b.onclick = () => setAdmModalColor(b.dataset.color));
document.getElementById("admTextColor").oninput = (e) => setAdmModalColor(e.target.value);
document.getElementById("btnCloseAdmin").onclick = () => document.getElementById("adminModal").classList.remove("open");
document.getElementById("btnSaveLocal").onclick = () => {
  settings = collectAdminSettingsFromModal();
  saveLocalSettings();
  document.getElementById("adminModal").classList.remove("open");
  if (!currentFormKey) renderHomepage(); else { renderSidebar(); renderCurrentFormBody(); }
  showToast("Admin settings saved locally!", "success");
};
document.getElementById("btnPushGitHub").onclick = pushSettingsToGitHub;
document.getElementById("btnCopySettingsJson").onclick = async () => {
  try { await navigator.clipboard.writeText(JSON.stringify(collectAdminSettingsFromModal(), null, 2)); showToast("Copied settings.json to clipboard!", "success"); }
  catch { showToast("Copy failed.", "error"); }
};

// Online-aware form reset: reloads latest settings, template PDF, and checks for app updates when internet is available
async function checkForServiceWorkerUpdate() {
  if (!("serviceWorker" in navigator) || navigator.onLine === false) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) await reg.update();
  } catch {}
}

async function resetFormToFresh(formKey) {
  if (!formKey || !FORM_DEFS[formKey]) return;
  const isOnline = typeof navigator === "undefined" || navigator.onLine !== false;
  if (isOnline) {
    await syncGlobalSettings(true);
    checkForServiceWorkerUpdate();
  }
  openEditor(formKey, true, false, isOnline);
  showToast(
    isOnline ? "Form reset with latest updates & today's date!" : "Form reset to today's date (offline mode).",
    "success"
  );
}

// Resume / New modal
document.getElementById("btnResumeContinue").onclick = () => { document.getElementById("resumeModal").classList.remove("open"); if (pendingFormKey) openEditor(pendingFormKey, false); };
document.getElementById("btnResumeNew").onclick = () => { document.getElementById("resumeModal").classList.remove("open"); if (pendingFormKey) resetFormToFresh(pendingFormKey); };
document.getElementById("btnCloseResume").onclick = () => document.getElementById("resumeModal").classList.remove("open");

// Preview & Download
document.getElementById("btnPreview").onclick = handlePreviewPdf;
document.getElementById("btnDownload").onclick = handleDownloadPdf;
document.getElementById("btnPreviewDownload").onclick = handleDownloadPdf;
document.getElementById("btnClosePreview").onclick = () => { document.getElementById("previewModal").classList.remove("open"); document.getElementById("previewFrame").src = "about:blank"; };
document.getElementById("btnPreviewNewTab").onclick = () => { if (previewBlobUrl) window.open(previewBlobUrl, "_blank"); else showToast("No preview ready.", "error"); };

// Filename & Reset
document.getElementById("btnAutoName").onclick = () => { if (!formState) return; formState.manualFilename = false; updateAutoFileName(true); showToast("Filename updated!", "success"); };
document.getElementById("fileNameInput").addEventListener("input", (e) => { if (!formState) return; formState.filename = e.target.value; formState.manualFilename = true; saveFormState(); });
document.getElementById("btnReset").onclick = () => {
  if (!currentFormKey) return;
  if (!confirm(`Reset ${fl(currentFormKey).title} to a fresh blank form?`)) return;
  resetFormToFresh(currentFormKey);
};

// Theme Sync (only real theme pickers, NOT other styled selects!)
function applyTheme(t) {
  document.documentElement.setAttribute("data-theme", t);
  localStorage.setItem(STORAGE_THEME_KEY, t);
  document.querySelectorAll("[data-theme-picker]").forEach(s => { s.value = t; });
}
document.querySelectorAll("[data-theme-picker]").forEach(s => s.onchange = (e) => applyTheme(e.target.value));

const MODAL_IDS = ["resumeModal", "previewModal", "generalSettingsModal", "adminPassModal", "adminModal"];
function closeAllModals() {
  closeDateWheelPopover();
  MODAL_IDS.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.remove("open");
  });
  const pfFrame = document.getElementById("previewFrame");
  if (pfFrame && pfFrame.src !== "about:blank") pfFrame.src = "about:blank";
}

MODAL_IDS.forEach(id => {
  document.getElementById(id).onclick = (e) => { if (e.target.id === id) e.target.classList.remove("open"); };
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { closeAllModals(); return; }
  if ((e.ctrlKey || e.metaKey) && currentFormKey) {
    const k = e.key.toLowerCase();
    if (k === "s") {
      e.preventDefault();
      handleDownloadPdf();
    } else if (k === "p") {
      e.preventDefault();
      handlePreviewPdf();
    }
  }
});

// Browser Back / Forward navigation (prevents Back button from closing the app!)
window.addEventListener("popstate", (e) => {
  closeAllModals();
  const stateKey = e.state && e.state.view === "editor" ? e.state.formKey : null;
  const hashKey = (window.location.hash || "").replace("#", "").toLowerCase();
  const targetKey = stateKey || (FORM_DEFS[hashKey] ? hashKey : null);
  if (targetKey && FORM_DEFS[targetKey]) {
    openEditor(targetKey, false, true);
  } else {
    renderHomepage(true);
  }
});

(function init() {
  applyTheme(localStorage.getItem(STORAGE_THEME_KEY) || "light");
  applyFillColor();
  if (window.innerWidth <= 820) document.getElementById("sidebar").classList.add("collapsed");

  const hash = (window.location.hash || "").replace("#", "").toLowerCase();
  if (FORM_DEFS[hash]) {
    // Seed Home in history before the direct-linked form so Back goes to Home instead of exiting!
    history.replaceState({ view: "home" }, "", window.location.pathname + window.location.search);
    history.pushState({ view: "editor", formKey: hash }, "", `#${hash}`);
    openEditor(hash, false, true);
  } else {
    history.replaceState({ view: "home" }, "", window.location.pathname + window.location.search);
    renderHomepage(true);
  }

  syncGlobalSettings();

  // Register Offline PWA Service Worker with automatic update & reload when online
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let swReloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (hadController && !swReloading) {
        swReloading = true;
        window.location.reload();
      }
    });
    navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" })
      .then((reg) => {
        if (navigator.onLine !== false) reg.update().catch(() => {});
      })
      .catch(() => {});
  }
})();
