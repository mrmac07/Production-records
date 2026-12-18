// ============================================================
// ANBROS Native Edge FreeText PDF Engine (v2)
// - Per-form font sizes
// - 2-digit minimum number formatting across all forms
// - Multi-row spillover (no shrinking) for RM Balance, Rejected RM, Rejected FG
// - Batch Record L1: 16 full dark boxes/page, up to 300 pages, 2-digit batch nos
// ============================================================
const PdfEngine = (() => {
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
    const safe = String(str).replace(/[^\x20-\x7E]/g, " ");
    return safe.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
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

  // Enforce at least 2 digits on numeric fields (e.g. "5" -> "05", "1 Bag" -> "01 Bag", "4kg" -> "04kg")
  function pad2Num(val) {
    const s = String(val || "").trim();
    if (!s) return "";
    if (/^\d$/.test(s)) return "0" + s;
    const m = s.match(/^(\d)(\s*[A-Za-z].*)$/);
    if (m) return "0" + m[1] + m[2];
    return s;
  }

  function wrapTextToLines(text, font, fontSize, maxWidth) {
    const rawLines = String(text || "").split(/\r?\n/);
    const out = [];
    rawLines.forEach(raw => {
      const trimmed = raw.trim();
      if (!trimmed) return;
      const words = trimmed.split(/\s+/);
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

  // Split wrapped lines into row chunks (e.g., 1 line per narrow row or 2 lines per taller row)
  function chunkLines(lines, linesPerRow) {
    if (!lines || lines.length === 0) return [];
    const chunks = [];
    for (let i = 0; i < lines.length; i += linesPerRow) {
      chunks.push(lines.slice(i, i + linesPerRow).join("\n"));
    }
    return chunks;
  }

  function createPageWriter(pdfDoc, page, font, cfg, sharedSettings, formFontSize) {
    const { PDFName, PDFString, PDFNumber, PDFArray } = PDFLib;
    const { r, g, b } = hexToRgb01(sharedSettings.textColor);
    const rStr = r.toFixed(6);
    const gStr = g.toFixed(6);
    const bStr = b.toFixed(6);
    const baseFontSize = Number(formFontSize) || 9.5;
    const nowPdfDate = formatPdfDateNow();
    const pageH = cfg.pageHeight;

    let annots = page.node.lookup(PDFName.of("Annots"));
    if (!annots || !(annots instanceof PDFArray)) {
      annots = pdfDoc.context.obj([]);
      page.node.set(PDFName.of("Annots"), annots);
    }

    function addText(x0, top, x1, bottom, rawText, opts = {}) {
      const textStr = String(rawText || "").trim();
      if (!textStr) return;

      const align = opts.align || "center";
      const cellW = x1 - x0;
      const cellH = bottom - top;
      const padX = opts.padX !== undefined ? opts.padX : (align === "left" ? 3.0 : 1.8);
      const maxTextW = Math.max(8, cellW - padX * 2);

      let fontSize = opts.fontSize || baseFontSize;
      const minFont = opts.noShrink ? fontSize : (opts.minFontSize || 6.2);

      let lines = opts.wrap
        ? wrapTextToLines(textStr, font, fontSize, maxTextW)
        : textStr.split(/\r?\n/).map(s => s.trim()).filter(Boolean);

      if (lines.length === 0) return;

      let maxLineW = Math.max(...lines.map(l => font.widthOfTextAtSize(l, fontSize)));
      while (maxLineW > maxTextW && fontSize > minFont) {
        fontSize -= 0.4;
        if (opts.wrap) lines = wrapTextToLines(textStr, font, fontSize, maxTextW);
        maxLineW = Math.max(...lines.map(l => font.widthOfTextAtSize(l, fontSize)));
      }

      let leading = fontSize * 1.15;
      while (lines.length * leading > cellH - 1.5 && fontSize > minFont) {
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

      const apStream = pdfDoc.context.flateStream(streamLines.join("\n") + "\n", {
        Type: PDFName.of("XObject"),
        Subtype: PDFName.of("Form"),
        FormType: PDFNumber.of(1),
        BBox: pdfDoc.context.obj([0, 0, Number(actualBoxW.toFixed(3)), Number(boxH.toFixed(3))]),
        Matrix: pdfDoc.context.obj([1, 0, 0, 1, 0, 0]),
        Resources: pdfDoc.context.obj({ Font: { Helv: font.ref } })
      });

      const daStr = `${leading.toFixed(6)} TL /Helv ${fontSize.toFixed(6)} Tf ${rStr} ${gStr} ${bStr} rg ${rStr} ${gStr} ${bStr} RG `;

      const annotDict = pdfDoc.context.obj({
        Type: PDFName.of("Annot"),
        Subtype: PDFName.of("FreeText"),
        IT: PDFName.of("FreeTextTypewriter"),
        Rect: [Number(rx1.toFixed(3)), Number(ry1.toFixed(3)), Number(rx2.toFixed(3)), Number(ry2.toFixed(3))],
        Contents: PDFString.of(lines.join("\n")),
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
        AP: { N: pdfDoc.context.register(apStream) }
      });

      annots.push(pdfDoc.context.register(annotDict));
    }

    function addCheckmark(x0, top, x1, bottom) {
      const boxW = 14, boxH = 14;
      const cx = (x0 + x1) / 2;
      const cyPdf = pageH - (top + bottom) / 2;
      const rx1 = cx - boxW / 2, rx2 = cx + boxW / 2;
      const ry1 = cyPdf - boxH / 2, ry2 = cyPdf + boxH / 2;

      const apContent = [
        "q", `${rStr} ${gStr} ${bStr} RG`, "1.8 w", "1 J", "1 j",
        "2.0 7.2 m", "5.6 3.2 l", "12.0 11.2 l", "S", "Q"
      ].join("\n") + "\n";

      const apStream = pdfDoc.context.flateStream(apContent, {
        Type: PDFName.of("XObject"), Subtype: PDFName.of("Form"), FormType: PDFNumber.of(1),
        BBox: pdfDoc.context.obj([0, 0, boxW, boxH]), Matrix: pdfDoc.context.obj([1, 0, 0, 1, 0, 0]),
        Resources: pdfDoc.context.obj({ Font: { Helv: font.ref } })
      });

      const daStr = `10.0 TL /Helv 9.0 Tf ${rStr} ${gStr} ${bStr} rg ${rStr} ${gStr} ${bStr} RG `;
      const annotDict = pdfDoc.context.obj({
        Type: PDFName.of("Annot"), Subtype: PDFName.of("FreeText"), IT: PDFName.of("FreeTextTypewriter"),
        Rect: [Number(rx1.toFixed(3)), Number(ry1.toFixed(3)), Number(rx2.toFixed(3)), Number(ry2.toFixed(3))],
        Contents: PDFString.of("/"), DA: PDFString.of(daStr), Q: PDFNumber.of(1),
        C: [Number(rStr), Number(gStr), Number(bStr)], CA: PDFNumber.of(1), F: PDFNumber.of(4),
        BS: { Type: PDFName.of("Border"), S: PDFName.of("S"), W: PDFNumber.of(0) },
        NM: PDFString.of(makeUuid()), CreationDate: PDFString.of(nowPdfDate), M: PDFString.of(nowPdfDate),
        Rotate: PDFNumber.of(0), P: page.ref, AP: { N: pdfDoc.context.register(apStream) }
      });

      annots.push(pdfDoc.context.register(annotDict));
    }

    return { addText, addCheckmark, font, baseFontSize };
  }

  function stackPlusVertically(str) {
    const clean = (str || "").trim();
    if (!clean) return "";
    if (!clean.includes("+")) return clean;
    return clean.split("+").map(s => s.trim()).filter(Boolean).join("\n+\n");
  }

  // Up to 300 pages, always padded to at least minDigits (default 2: 01, 05, 10, 100, 250)
  function buildBatchNumbers(fromStr, toStr, minDigits = 2) {
    const f = String(fromStr || "").trim();
    const t = String(toStr || "").trim();
    const padMin = Math.max(2, Number(minDigits) || 2);

    const fmtSingle = (s) => {
      if (/^\d+$/.test(s)) {
        const len = Math.max(padMin, s.length);
        return s.padStart(len, "0");
      }
      return s;
    };

    if (!f && !t) return [""];
    if (f && !t) return [fmtSingle(f)];
    if (!f && t) return [fmtSingle(t)];

    const fNum = parseInt(f, 10);
    const tNum = parseInt(t, 10);
    if (isNaN(fNum) || isNaN(tNum) || tNum < fNum) return [fmtSingle(f)];

    const padLen = Math.max(padMin, (f.startsWith("0") ? f.length : 0));
    const count = Math.min(300, tNum - fNum + 1);
    const list = [];
    for (let i = 0; i < count; i++) {
      list.push(String(fNum + i).padStart(padLen, "0"));
    }
    return list;
  }

  async function buildPdfBytes(formKey, state, templateBytes, settings, helpers) {
    const cfg = FORM_DEFS[formKey];
    const { PDFDocument, StandardFonts } = PDFLib;
    const formFontSize = Number(settings.fontSizes?.[formKey]) || 9.5;

    if (cfg.type === "batch_l1") {
      const minDig = settings.shared?.batchMinDigits || 2;
      const batchNums = buildBatchNumbers(state.meta.batchFrom, state.meta.batchTo, minDig);
      const outDoc = await PDFDocument.create();
      const tplDoc = await PDFDocument.load(templateBytes);
      const font = await outDoc.embedFont(StandardFonts.Helvetica);

      for (const bNum of batchNums) {
        const [copiedPage] = await outDoc.copyPages(tplDoc, [0]);
        outDoc.addPage(copiedPage);
        const w = createPageWriter(outDoc, copiedPage, font, cfg, settings.shared, formFontSize);
        renderBatchL1Page(w, cfg, state, bNum, formFontSize);
      }
      return await outDoc.save();
    }

    const pdfDoc = await PDFDocument.load(templateBytes);
    const page = pdfDoc.getPages()[0];
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const w = createPageWriter(pdfDoc, page, font, cfg, settings.shared, formFontSize);

    if (cfg.type === "pfo_pco") renderPfoPcoPage(w, cfg, state, formFontSize, helpers);
    else if (cfg.type === "rm_balance") renderRmBalancePage(w, cfg, state, formFontSize);
    else if (cfg.type === "rm_reject") renderRmRejectPage(w, cfg, state, formFontSize);
    else if (cfg.type === "fg_reject") renderFgRejectPage(w, cfg, state, formFontSize);
    else if (cfg.type === "overtails") renderOvertailsPage(w, cfg, state, formFontSize);

    return await pdfDoc.save();
  }

  function renderPfoPcoPage(w, cfg, state, fs, helpers) {
    const col = cfg.colX;
    const up = (v) => String(v || "").trim().toUpperCase();

    state.rows.forEach((row, idx) => {
      if (!row.active || idx >= cfg.rowBounds.length) return;
      const rb = cfg.rowBounds[idx];

      w.addText(col.dtl[0], rb.dateTop, col.dtl[1], rb.dateBot, row.date, { fontSize: Math.min(fs, 9.5), align: "center" });
      w.addText(col.dtl[0], rb.timeTop, col.dtl[1], rb.timeBot, helpers.normalizeTime24To12(row.time), { fontSize: Math.min(fs, 9.5), align: "center" });
      w.addText(col.dtl[0], rb.lineTop, col.dtl[1], rb.lineBot, row.line, { fontSize: Math.min(fs, 9.5), align: "center" });

      const prevCombined = [up(row.prevWoNo), up(row.prevProd)].filter(Boolean).join("\n");
      w.addText(col.prevWo[0], rb.top, col.prevWo[1], rb.bottom, prevCombined, { fontSize: Math.min(fs, 8.8), align: "left", padX: 3.5 });

      const nextCombined = [up(row.nextWoNo), up(row.nextProd)].filter(Boolean).join("\n");
      w.addText(col.nextWo[0], rb.top, col.nextWo[1], rb.bottom, nextCombined, { fontSize: Math.min(fs, 8.8), align: "left", padX: 3.5 });

      w.addText(col.powder[0], rb.top, col.powder[1], rb.bottom, stackPlusVertically(up(row.powderName)), { fontSize: Math.min(fs, 9.5), align: "center" });
      w.addText(col.lotNo[0], rb.top, col.lotNo[1], rb.bottom, up(row.lotNo), { fontSize: Math.min(fs, 9.5), align: "center" });
      w.addText(col.unitWt1[0], rb.top, col.unitWt1[1], rb.bottom, pad2Num(up(row.unitWt1)), { fontSize: fs, align: "center" });

      w.addText(col.qty25kg[0], rb.top, col.qty25kg[1], rb.bottom, pad2Num(up(row.qty25kg)) || "NA", { fontSize: Math.min(fs, 9.5), align: "center" });
      w.addText(col.qtyBag[0], rb.top, col.qtyBag[1], rb.bottom, pad2Num(up(row.qtyBag)) || "NA", { fontSize: Math.min(fs, 9), align: "center" });
      w.addText(col.qtyBin[0], rb.top, col.qtyBin[1], rb.bottom, pad2Num(up(row.qtyBin)) || "NA", { fontSize: Math.min(fs, 9), align: "center" });

      const compRaw = up(row.comp) || helpers.computeComposition(row.powderName, row.prevProd);
      w.addText(col.comp[0], rb.top, col.comp[1], rb.bottom, stackPlusVertically(compRaw), { fontSize: Math.min(fs, 8.8), align: "center" });

      w.addText(col.unitWt2[0], rb.top, col.unitWt2[1], rb.bottom, pad2Num(up(row.unitWt2)), { fontSize: fs, align: "center" });
      w.addText(col.qtyAfter[0], rb.top, col.qtyAfter[1], rb.bottom, pad2Num(up(row.qtyAfter)), { fontSize: fs, align: "center" });
      w.addText(col.pfoLot[0], rb.top, col.pfoLot[1], rb.bottom, up(row.pfoLot), { fontSize: Math.min(fs, 9), align: "center" });
      w.addText(col.remarks[0], rb.top, col.remarks[1], rb.bottom, row.remarks, { fontSize: Math.min(fs, 8.5), align: "left", wrap: true, padX: 3.0 });
    });
  }

  // RM BALANCE: Multi-row spillover for long Raw Material, multi-lot Lot No, or Remarks (no shrinking!)
  function renderRmBalancePage(w, cfg, state, fs) {
    const m = state.meta, mb = cfg.metaBoxes;
    w.addText(...mb.recordDate, m.recordDate, { align: "left", fontSize: Math.min(fs + 0.5, 10.5) });
    w.addText(...mb.workOrder,  m.workOrder,  { align: "left", fontSize: Math.min(fs + 0.5, 10.5) });
    w.addText(...mb.product,    m.product,    { align: "left", fontSize: Math.min(fs + 0.5, 10.5) });
    w.addText(...mb.leader,     m.leader,     { align: "left", fontSize: Math.min(fs, 9), padX: 1 });
    w.addText(...mb.supervisor, m.supervisor, { align: "left", fontSize: Math.min(fs, 9), padX: 1 });
    w.addText(...mb.qc,         m.qc,         { align: "left", fontSize: Math.min(fs, 9), padX: 1 });

    const col = cfg.colX;
    const matW = (col.material[1] - col.material[0]) - 5;
    const lotW = (col.lotNo[1] - col.lotNo[0]) - 4;
    const remW = (col.remarks[1] - col.remarks[0]) - 5;
    // Each RM Balance PDF row is ~24.4pt tall -> fits 2 readable lines cleanly per row
    const linesPerRow = fs <= 9.5 ? 2 : 1;

    let pdfRow = 0;
    let snCount = 0;

    state.rows.forEach((r) => {
      if (pdfRow >= cfg.rowYs.length) return;
      const hasData = [r.material, r.lotNo, r.good, r.damage, r.unitWt, r.totalWt, r.location, r.remarks].some(v => String(v || "").trim());
      if (!hasData) return;
      snCount++;

      const matChunks = chunkLines(wrapTextToLines(r.material, w.font, fs, matW), linesPerRow);
      const lotChunks = chunkLines(wrapTextToLines(r.lotNo, w.font, fs, lotW), linesPerRow);
      const remChunks = chunkLines(wrapTextToLines(r.remarks, w.font, fs, remW), linesPerRow);
      const rowsNeeded = Math.max(1, matChunks.length, lotChunks.length, remChunks.length);

      // First row gets S/N, Good, Damage, Unit Wt, Total Wt, Location
      const [y0, y1] = cfg.rowYs[pdfRow];
      const snVal = pad2Num(r.sn) || String(snCount).padStart(2, "0");
      w.addText(col.sn[0], y0, col.sn[1], y1, snVal, { fontSize: fs });
      w.addText(col.good[0], y0, col.good[1], y1, pad2Num(r.good), { fontSize: fs });
      w.addText(col.damage[0], y0, col.damage[1], y1, pad2Num(r.damage), { fontSize: fs });
      w.addText(col.unitWt[0], y0, col.unitWt[1], y1, pad2Num(r.unitWt), { fontSize: fs });
      w.addText(col.totalWt[0], y0, col.totalWt[1], y1, pad2Num(r.totalWt), { fontSize: fs });
      w.addText(col.location[0], y0, col.location[1], y1, r.location, { fontSize: fs });

      // Spill Material, Lot No, Remarks across rowsNeeded without shrinking
      for (let k = 0; k < rowsNeeded && (pdfRow + k) < cfg.rowYs.length; k++) {
        const [ry0, ry1] = cfg.rowYs[pdfRow + k];
        if (matChunks[k]) w.addText(col.material[0], ry0, col.material[1], ry1, matChunks[k], { fontSize: fs, align: "left", noShrink: true });
        if (lotChunks[k]) w.addText(col.lotNo[0], ry0, col.lotNo[1], ry1, lotChunks[k], { fontSize: fs, align: "center", noShrink: true });
        if (remChunks[k]) w.addText(col.remarks[0], ry0, col.remarks[1], ry1, remChunks[k], { fontSize: fs, align: "left", noShrink: true });
      }

      pdfRow += rowsNeeded;
    });
  }

  // REJECTED RM: Multi-row spillover for long Desc, Defect, or Recommended Action (no shrinking!)
  function renderRmRejectPage(w, cfg, state, fs) {
    const m = state.meta, mb = cfg.metaBoxes;
    w.addText(...mb.date,      m.date,      { align: "left", fontSize: Math.min(fs + 0.5, 10) });
    w.addText(...mb.workOrder, m.workOrder, { align: "left", fontSize: Math.min(fs + 0.5, 10) });
    w.addText(...mb.poNo,      m.poNo,      { align: "left", fontSize: Math.min(fs + 0.5, 10) });
    w.addText(...mb.product,   m.product,   { align: "left", fontSize: Math.min(fs + 0.5, 10) });
    w.addText(...mb.regNo,     m.regNo,     { align: "left", fontSize: Math.min(fs + 0.5, 10) });
    w.addText(...mb.handedBy,  m.handedBy,  { align: "left", fontSize: Math.min(fs + 0.5, 10) });
    w.addText(...mb.checkedQc, m.checkedQc, { align: "left", fontSize: Math.min(fs + 0.5, 10) });

    const col = cfg.colX;
    const descW = (col.desc[1] - col.desc[0]) - 5;
    const defW  = (col.defect[1] - col.defect[0]) - 5;
    const actW  = (col.action[1] - col.action[0]) - 5;

    let pdfRow = 0;
    let snCount = 0;

    state.rows.forEach((r) => {
      if (pdfRow >= cfg.rowYs.length) return;
      const hasData = [r.desc, r.groupNo, r.lotNo, r.qty, r.unitWt, r.location, r.defect, r.action].some(v => String(v || "").trim());
      if (!hasData) return;
      snCount++;

      // Each Rejected RM row is 15pt tall -> 1 crisp readable line per PDF row
      const descLines = wrapTextToLines(r.desc, w.font, fs, descW);
      const defLines  = wrapTextToLines(r.defect, w.font, fs, defW);
      const actLines  = wrapTextToLines(r.action, w.font, fs, actW);
      const rowsNeeded = Math.max(1, descLines.length, defLines.length, actLines.length);

      const [y0, y1] = cfg.rowYs[pdfRow];
      const snVal = pad2Num(r.sn) || String(snCount).padStart(2, "0");
      w.addText(col.sn[0], y0, col.sn[1], y1, snVal, { fontSize: fs });
      w.addText(col.groupNo[0], y0, col.groupNo[1], y1, pad2Num(r.groupNo), { fontSize: fs });
      w.addText(col.lotNo[0], y0, col.lotNo[1], y1, r.lotNo, { fontSize: fs });
      w.addText(col.qty[0], y0, col.qty[1], y1, pad2Num(r.qty), { fontSize: fs });
      w.addText(col.unitWt[0], y0, col.unitWt[1], y1, pad2Num(r.unitWt), { fontSize: fs });
      w.addText(col.location[0], y0, col.location[1], y1, r.location, { fontSize: fs });

      for (let k = 0; k < rowsNeeded && (pdfRow + k) < cfg.rowYs.length; k++) {
        const [ry0, ry1] = cfg.rowYs[pdfRow + k];
        if (descLines[k]) w.addText(col.desc[0], ry0, col.desc[1], ry1, descLines[k], { fontSize: fs, align: "left", noShrink: true });
        if (defLines[k])  w.addText(col.defect[0], ry0, col.defect[1], ry1, defLines[k], { fontSize: fs, align: "left", noShrink: true });
        if (actLines[k])  w.addText(col.action[0], ry0, col.action[1], ry1, actLines[k], { fontSize: fs, align: "left", noShrink: true });
      }

      pdfRow += rowsNeeded;
    });
  }

  // BATCH RECORD LINE 1: 16 full dark boxes/page, everything fits inside dark box, 2-digit numbers
  function renderBatchL1Page(w, cfg, state, batchNumber, fs) {
    const m = state.meta, mb = cfg.metaBoxes;
    w.addText(...mb.batchNo,   batchNumber, { align: "left", fontSize: Math.min(fs + 0.5, 10.5) });
    w.addText(...mb.shiftNo,   m.shiftNo,   { align: "left", fontSize: Math.min(fs + 0.5, 10.5) });
    w.addText(...mb.batchDate, m.batchDate, { align: "left", fontSize: Math.min(fs + 0.5, 10.5) });
    w.addText(...mb.product,   m.product,   { align: "left", fontSize: Math.min(fs + 0.5, 10.5) });
    w.addText(...mb.workOrder, m.workOrder, { align: "left", fontSize: Math.min(fs + 0.5, 10.5) });
    w.addText(...mb.prodCode,  m.prodCode,  { align: "left", fontSize: Math.min(fs + 0.5, 10.5) });

    const col = cfg.colX;
    let totalBags = 0, totalKg = 0, anyTotals = false;

    state.rows.forEach((r, idx) => {
      if (idx >= cfg.boxYs.length) return;
      const hasData = [r.groupNo, r.lotNo, r.desc, r.unitWt, r.qtyBag, r.totalAmt].some(v => String(v || "").trim()) || r.preWeigh;
      if (!hasData) return;

      const [y0, y1] = cfg.boxYs[idx]; // Full dark box (~31pt tall)
      w.addText(col.groupNo[0], y0, col.groupNo[1], y1, pad2Num(r.groupNo), { fontSize: fs });
      w.addText(col.lotNo[0], y0, col.lotNo[1], y1, r.lotNo, { fontSize: fs, align: "center", wrap: true });
      w.addText(col.desc[0], y0, col.desc[1], y1, r.desc, { fontSize: fs, align: "left", wrap: true });
      if (r.preWeigh) w.addCheckmark(col.preWeigh[0], y0, col.preWeigh[1], y1);
      w.addText(col.unitWt[0], y0, col.unitWt[1], y1, pad2Num(r.unitWt), { fontSize: fs });
      w.addText(col.qtyBag[0], y0, col.qtyBag[1], y1, pad2Num(r.qtyBag), { fontSize: fs });
      w.addText(col.totalAmt[0], y0, col.totalAmt[1], y1, pad2Num(r.totalAmt), { fontSize: fs });

      const q = parseFloat(r.qtyBag);
      const t = parseFloat(r.totalAmt);
      if (!isNaN(q)) { totalBags += q; anyTotals = true; }
      if (!isNaN(t)) { totalKg += t; anyTotals = true; }
    });

    if (anyTotals) {
      const [ty0, ty1] = cfg.totalRowY;
      const fmtNum = (n) => {
        const s = Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
        return pad2Num(s);
      };
      if (totalBags > 0) w.addText(col.qtyBag[0], ty0, col.qtyBag[1], ty1, fmtNum(totalBags), { fontSize: Math.min(fs + 0.5, 10.5) });
      if (totalKg > 0) w.addText(col.totalAmt[0], ty0, col.totalAmt[1], ty1, fmtNum(totalKg), { fontSize: Math.min(fs + 0.5, 10.5) });
    }
  }

  // REJECTED FG: Multi-row spillover for long Defect or Recommended Action (no shrinking!)
  function renderFgRejectPage(w, cfg, state, fs) {
    const m = state.meta, mb = cfg.metaBoxes;
    w.addText(...mb.date,       m.date,       { align: "left", fontSize: Math.min(fs + 0.5, 10.5) });
    w.addText(...mb.workOrder,  m.workOrder,  { align: "left", fontSize: Math.min(fs + 0.5, 10.5) });
    w.addText(...mb.product,    m.product,    { align: "left", fontSize: Math.min(fs + 0.5, 10.5) });
    w.addText(...mb.handedBy,   m.handedBy,   { align: "left", fontSize: Math.min(fs, 10) });
    w.addText(...mb.verifiedQc, m.verifiedQc, { align: "left", fontSize: Math.min(fs, 10) });

    const col = cfg.colX;
    const defW = (col.defect[1] - col.defect[0]) - 5;
    const actW = (col.action[1] - col.action[0]) - 5;

    let pdfRow = 0;
    let snCount = 0;

    state.rows.forEach((r) => {
      if (pdfRow >= cfg.rowYs.length) return;
      const hasData = [r.lotNo, r.qty, r.unitWt, r.defect, r.action].some(v => String(v || "").trim());
      if (!hasData) return;
      snCount++;

      // Each Rejected FG row is ~16.9pt tall -> 1 crisp readable line per PDF row
      const defLines = wrapTextToLines(r.defect, w.font, fs, defW);
      const actLines = wrapTextToLines(r.action, w.font, fs, actW);
      const rowsNeeded = Math.max(1, defLines.length, actLines.length);

      const [y0, y1] = cfg.rowYs[pdfRow];
      const snVal = pad2Num(r.sn) || String(snCount).padStart(2, "0");
      w.addText(col.sn[0], y0, col.sn[1], y1, snVal, { fontSize: fs });
      w.addText(col.lotNo[0], y0, col.lotNo[1], y1, r.lotNo, { fontSize: fs });
      w.addText(col.qty[0], y0, col.qty[1], y1, pad2Num(r.qty), { fontSize: fs });
      w.addText(col.unitWt[0], y0, col.unitWt[1], y1, pad2Num(r.unitWt), { fontSize: fs });

      for (let k = 0; k < rowsNeeded && (pdfRow + k) < cfg.rowYs.length; k++) {
        const [ry0, ry1] = cfg.rowYs[pdfRow + k];
        if (defLines[k]) w.addText(col.defect[0], ry0, col.defect[1], ry1, defLines[k], { fontSize: fs, align: "left", noShrink: true });
        if (actLines[k]) w.addText(col.action[0], ry0, col.action[1], ry1, actLines[k], { fontSize: fs, align: "left", noShrink: true });
      }

      pdfRow += rowsNeeded;
    });
  }

  function renderOvertailsPage(w, cfg, state, fs) {
    const m = state.meta, mb = cfg.metaBoxes;
    w.addText(...mb.workOrder,   m.workOrder,   { align: "left", fontSize: Math.min(fs + 0.5, 10.5) });
    w.addText(...mb.product,     m.product,     { align: "left", fontSize: Math.min(fs + 0.5, 10.5) });
    w.addText(...mb.verifiedQc,  m.verifiedQc,  { align: "left", fontSize: Math.min(fs, 10) });
    w.addText(...mb.approvedMgt, m.approvedMgt, { align: "left", fontSize: Math.min(fs, 9.5), wrap: true });

    const col = cfg.colX;
    let snCount = 0;
    state.rows.forEach((r, idx) => {
      if (idx >= cfg.rowYs.length) return;
      const hasData = [r.date, r.shift, r.unitWt, r.noBag, r.action, r.checkedSup, r.psoLot, r.remarks].some(v => String(v || "").trim());
      if (!hasData) return;
      snCount++;
      const [y0, y1] = cfg.rowYs[idx];
      const snVal = pad2Num(r.sn) || String(snCount).padStart(2, "0");

      w.addText(col.sn[0], y0, col.sn[1], y1, snVal, { fontSize: fs });
      w.addText(col.date[0], y0, col.date[1], y1, r.date, { fontSize: fs });
      w.addText(col.shift[0], y0, col.shift[1], y1, r.shift, { fontSize: fs });
      w.addText(col.unitWt[0], y0, col.unitWt[1], y1, pad2Num(r.unitWt), { fontSize: fs });
      w.addText(col.noBag[0], y0, col.noBag[1], y1, pad2Num(r.noBag), { fontSize: fs });
      w.addText(col.action[0], y0, col.action[1], y1, r.action, { fontSize: fs, align: "left", wrap: true });
      w.addText(col.checkedSup[0], y0, col.checkedSup[1], y1, r.checkedSup, { fontSize: fs });
      w.addText(col.psoLot[0], y0, col.psoLot[1], y1, r.psoLot, { fontSize: fs });
      w.addText(col.remarks[0], y0, col.remarks[1], y1, r.remarks, { fontSize: fs, align: "left", wrap: true });
    });
  }

  return { buildPdfBytes, buildBatchNumbers, pad2Num };
})();
