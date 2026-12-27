// ============================================================
// ANBROS Native Edge FreeText PDF Engine (v5)
// - Single editable FreeText box per multi-line field (no split boxes!)
// - Top header UPPERCASE for WO, Product, REG, PO, Prod Code
// - Default Location "5P" if blank on active rows
// - Batch Record: If only "To" entered -> starts from 01; live progress callback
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

  function pad2Num(val) {
    const s = String(val || "").trim();
    if (!s) return "";
    if (/^\d$/.test(s)) return "0" + s;
    const m = s.match(/^(\d)(\s*[A-Za-z].*)$/);
    if (m) return "0" + m[1] + m[2];
    return s;
  }

  function up(val) {
    return String(val || "").trim().toUpperCase();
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

  function createPageWriter(pdfDoc, page, font, cfg, sharedSettings, formFontSize) {
    const { PDFName, PDFString, PDFNumber, PDFArray } = PDFLib;
    const { r, g, b } = hexToRgb01(sharedSettings.textColor);
    const rStr = r.toFixed(6);
    const gStr = g.toFixed(6);
    const bStr = b.toFixed(6);
    const baseFontSize = Number(formFontSize) || 14;
    const textWeight = sharedSettings.textWeight || "medium";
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
      const vAlign = opts.vAlign || "middle"; // "middle" | "top"
      const cellW = x1 - x0;
      const cellH = bottom - top;
      const padX = opts.padX !== undefined ? opts.padX : (align === "left" ? 3.0 : 1.8);
      const maxTextW = Math.max(8, cellW - padX * 2);

      let fontSize = opts.fontSize || baseFontSize;
      const minFont = opts.noShrink ? fontSize : (opts.minFontSize || 6.5);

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

      let leading = opts.exactLeading
        ? opts.exactLeading
        : (opts.leadingFactor ? fontSize * opts.leadingFactor : fontSize * 1.16);

      if (!opts.exactLeading) {
        while (lines.length * leading > cellH - 1.2 && fontSize > minFont) {
          fontSize -= 0.4;
          leading = opts.leadingFactor ? fontSize * opts.leadingFactor : fontSize * 1.16;
        }
      }

      maxLineW = Math.max(...lines.map(l => font.widthOfTextAtSize(l, fontSize)));
      const boxW = Math.min(cellW - (align === "left" ? padX : 0), maxLineW + 4.5);
      const ascent = fontSize * 0.72;
      const neededH = (lines.length - 1) * leading + fontSize + 3.0;
      const boxH = opts.exactLeading ? Math.min(cellH, Math.max(neededH, cellH - 1.0)) : Math.min(cellH, lines.length * leading + 2.5);

      let rx1, rx2, ry1, ry2;
      if (align === "left") {
        rx1 = x0 + padX;
        rx2 = Math.min(x1 - 1, rx1 + boxW);
      } else {
        const cx = (x0 + x1) / 2;
        rx1 = cx - boxW / 2;
        rx2 = cx + boxW / 2;
      }

      if (vAlign === "top") {
        const padTop = opts.padTop !== undefined ? opts.padTop : 2.0;
        ry2 = pageH - (top + padTop);
        ry1 = Math.max(pageH - bottom + 0.5, ry2 - boxH);
      } else {
        const cyPdf = pageH - (top + bottom) / 2;
        ry1 = cyPdf - boxH / 2;
        ry2 = cyPdf + boxH / 2;
      }

      const actualBoxW = Math.max(4, rx2 - rx1);
      const actualBoxH = Math.max(4, ry2 - ry1);

      const streamLines = [
        "q",
        `${rStr} ${gStr} ${bStr} rg`,
        `${rStr} ${gStr} ${bStr} RG`
      ];

      if (textWeight === "medium") {
        streamLines.push("0.45 w", "1 j", "1 J");
      }

      streamLines.push("BT", `/Helv ${fontSize.toFixed(4)} Tf`);
      if (textWeight === "medium") {
        streamLines.push("2 Tr");
      }

      const totalBlockH = (lines.length - 1) * leading + ascent;
      let firstBaselineY;
      if (vAlign === "top") {
        const firstOffset = opts.firstLineOffset !== undefined ? opts.firstLineOffset : (ascent + 1.0);
        firstBaselineY = actualBoxH - firstOffset;
      } else {
        firstBaselineY = (actualBoxH + totalBlockH) / 2 - ascent;
      }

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
        BBox: pdfDoc.context.obj([0, 0, Number(actualBoxW.toFixed(3)), Number(actualBoxH.toFixed(3))]),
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
      const boxW = 13, boxH = 13;
      const cx = (x0 + x1) / 2;
      const cyPdf = pageH - (top + bottom) / 2;
      const rx1 = cx - boxW / 2, rx2 = cx + boxW / 2;
      const ry1 = cyPdf - boxH / 2, ry2 = cyPdf + boxH / 2;

      const apContent = [
        "q", `${rStr} ${gStr} ${bStr} RG`, "1.8 w", "1 J", "1 j",
        "1.8 6.8 m", "5.2 2.8 l", "11.2 10.4 l", "S", "Q"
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

  // If only "To" is entered -> start from 01 to To. If neither entered -> [""] (blank).
  function buildBatchNumbers(fromStr, toStr, minDigits = 2) {
    const f = String(fromStr || "").trim();
    const t = String(toStr || "").trim();
    const padMin = Math.max(2, Number(minDigits) || 2);

    const fmtSingle = (s) => /^\d+$/.test(s) ? s.padStart(Math.max(padMin, s.length), "0") : s;
    if (!f && !t) return [""];
    if (f && !t) return [fmtSingle(f)];

    const fNum = f ? parseInt(f, 10) : 1;
    const tNum = parseInt(t, 10);
    if (isNaN(fNum) || isNaN(tNum) || tNum < fNum) return [fmtSingle(f || t)];

    const padLen = Math.max(padMin, (f && f.startsWith("0") ? f.length : 0));
    const count = Math.min(300, tNum - fNum + 1);
    const list = [];
    for (let i = 0; i < count; i++) list.push(String(fNum + i).padStart(padLen, "0"));
    return list;
  }


  function dataUrlToBytes(dataUrl) {
    const parts = String(dataUrl || "").split(",");
    if (parts.length < 2) return null;
    const bin = atob(parts[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return { bytes: arr, isJpg: /image\/jpe?g/i.test(parts[0]) };
  }

  async function buildSigCache(pdfDoc, settings) {
    const cache = {};
    const imgs = settings.signatures?.images || {};
    for (const [name, dataUrl] of Object.entries(imgs)) {
      if (!dataUrl) continue;
      try {
        const dec = dataUrlToBytes(dataUrl);
        if (!dec) continue;
        cache[name.trim().toLowerCase()] = dec.isJpg
          ? await pdfDoc.embedJpg(dec.bytes)
          : await pdfDoc.embedPng(dec.bytes);
      } catch (e) {
        console.warn("Could not embed signature for", name, e);
      }
    }
    return cache;
  }

  function stampSignature(page, pageH, sigCache, staffName, box) {
    if (!staffName || !box) return false;
    const img = sigCache[String(staffName).trim().toLowerCase()];
    if (!img) return false;
    const [x0, top, x1, bottom] = box;
    const maxW = Math.max(8, (x1 - x0) - 4);
    const maxH = Math.max(8, (bottom - top) - 3);
    const ratio = Math.min(maxW / img.width, maxH / img.height);
    const drawW = img.width * ratio;
    const drawH = img.height * ratio;
    const drawX = x0 + (x1 - x0 - drawW) / 2;
    const drawY = (pageH - bottom) + (bottom - top - drawH) / 2;
    page.drawImage(img, { x: drawX, y: drawY, width: drawW, height: drawH });
    return true;
  }

  const yieldUi = () => new Promise(r => setTimeout(r, 0));

  async function buildPdfBytes(formKey, state, templateBytes, settings, helpers, onProgress) {
    const cfg = FORM_DEFS[formKey];
    const { PDFDocument, StandardFonts } = PDFLib;
    const formFontSize = Number(settings.fontSizes?.[formKey]) || 14;
    const useBoldFont = (settings.shared?.textWeight === "bold");
    const stdFont = useBoldFont ? StandardFonts.HelveticaBold : StandardFonts.Helvetica;
    const sigEnabled = Boolean(settings.signatures?.enabledForms?.[formKey]);

    if (cfg.type === "batch_l1") {
      const minDig = settings.shared?.batchMinDigits || 2;
      const batchNums = state.meta.useBatchRange
        ? buildBatchNumbers(state.meta.batchFrom, state.meta.batchTo, minDig)
        : [""];
      const total = batchNums.length;
      if (onProgress) onProgress(0, total, `Preparing ${total} page${total > 1 ? "s" : ""}…`);
      await yieldUi();

      const outDoc = await PDFDocument.create();
      const tplDoc = await PDFDocument.load(templateBytes);
      const font = await outDoc.embedFont(stdFont);
      const sigCache = sigEnabled ? await buildSigCache(outDoc, settings) : {};

      for (let i = 0; i < total; i++) {
        const [copiedPage] = await outDoc.copyPages(tplDoc, [0]);
        outDoc.addPage(copiedPage);
        const w = createPageWriter(outDoc, copiedPage, font, cfg, settings.shared, formFontSize);
        renderBatchL1Page(w, cfg, state, batchNums[i], formFontSize, settings);

        if (sigEnabled && cfg.sigBoxes) {
          const leaderName = String(state.meta.sigLeader || "").trim();
          const leaderStamped = stampSignature(copiedPage, cfg.pageHeight, sigCache, leaderName, cfg.sigBoxes.leader);
          if (!leaderStamped && state.meta.sigLeaderUseName && leaderName) {
            const box = cfg.sigTextBoxes?.leader || cfg.sigBoxes.leader;
            w.addText(...box, leaderName, { align: "left", fontSize: Math.min(formFontSize, 11) });
          }

          const verifierName = String(state.meta.sigVerifier || "").trim();
          const verifierStamped = stampSignature(copiedPage, cfg.pageHeight, sigCache, verifierName, cfg.sigBoxes.verifier);
          if (!verifierStamped && state.meta.sigVerifierUseName && verifierName) {
            const box = cfg.sigTextBoxes?.verifier || cfg.sigBoxes.verifier;
            w.addText(...box, verifierName, { align: "left", fontSize: Math.min(formFontSize, 11) });
          }
        }

        if (onProgress && (i % 4 === 0 || i === total - 1)) {
          onProgress(i + 1, total, `Generating page ${i + 1} of ${total}…`);
          await yieldUi();
        }
      }
      if (onProgress) onProgress(total, total, "Finalizing PDF file…");
      await yieldUi();
      return await outDoc.save();
    }

    if (onProgress) onProgress(0, 1, "Generating PDF…");
    await yieldUi();

    const pdfDoc = await PDFDocument.load(templateBytes);
    const page = pdfDoc.getPages()[0];
    const font = await pdfDoc.embedFont(stdFont);
    const sigCache = sigEnabled ? await buildSigCache(pdfDoc, settings) : {};
    const w = createPageWriter(pdfDoc, page, font, cfg, settings.shared, formFontSize);

    if (cfg.type === "pfo_pco") {
      renderPfoPcoPage(w, cfg, state, formFontSize, helpers);
      if (sigEnabled && cfg.sigColX) {
        state.rows.forEach((row, idx) => {
          if (!row.active || idx >= cfg.rowBounds.length) return;
          const rb = cfg.rowBounds[idx];
          stampSignature(page, cfg.pageHeight, sigCache, row.sigSup, [cfg.sigColX.sup[0], rb.top + 8, cfg.sigColX.sup[1], rb.bottom - 8]);
          stampSignature(page, cfg.pageHeight, sigCache, row.sigQc,  [cfg.sigColX.qc[0],  rb.top + 8, cfg.sigColX.qc[1],  rb.bottom - 8]);
        });
      }
    } else if (cfg.type === "rm_balance") {
      renderRmBalancePage(w, cfg, state, formFontSize, settings);
      if (sigEnabled && cfg.sigBoxes) {
        stampSignature(page, cfg.pageHeight, sigCache, state.meta.leader, cfg.sigBoxes.leader);
        stampSignature(page, cfg.pageHeight, sigCache, state.meta.supervisor, cfg.sigBoxes.supervisor);
        stampSignature(page, cfg.pageHeight, sigCache, state.meta.qc, cfg.sigBoxes.qc);
      }
    } else if (cfg.type === "rm_reject") {
      renderRmRejectPage(w, cfg, state, formFontSize, settings);
      if (sigEnabled && cfg.sigBoxes) {
        stampSignature(page, cfg.pageHeight, sigCache, state.meta.handedBy, cfg.sigBoxes.handedBy);
        stampSignature(page, cfg.pageHeight, sigCache, state.meta.checkedQc, cfg.sigBoxes.checkedQc);
      }
    } else if (cfg.type === "fg_reject") {
      renderFgRejectPage(w, cfg, state, formFontSize, settings);
      if (sigEnabled && cfg.sigBoxes) {
        stampSignature(page, cfg.pageHeight, sigCache, state.meta.handedBy, cfg.sigBoxes.handedBy);
        stampSignature(page, cfg.pageHeight, sigCache, state.meta.verifiedQc, cfg.sigBoxes.verifiedQc);
      }
    } else if (cfg.type === "overtails") {
      renderOvertailsPage(w, cfg, state, formFontSize, settings);
      if (sigEnabled && cfg.sigBoxes) {
        stampSignature(page, cfg.pageHeight, sigCache, state.meta.verifiedQc, cfg.sigBoxes.verifiedQc);
      }
    }

    if (onProgress) onProgress(1, 1, "Finalizing PDF…");
    await yieldUi();
    return await pdfDoc.save();
  }

  function renderPfoPcoPage(w, cfg, state, fs, helpers) {
    const col = cfg.colX;
    state.rows.forEach((row, idx) => {
      if (!row.active || idx >= cfg.rowBounds.length) return;
      const rb = cfg.rowBounds[idx];

      w.addText(col.dtl[0], rb.dateTop, col.dtl[1], rb.dateBot, row.date, { fontSize: fs, align: "center" });
      w.addText(col.dtl[0], rb.timeTop, col.dtl[1], rb.timeBot, helpers.normalizeTime24To12(row.time), { fontSize: fs, align: "center" });
      w.addText(col.dtl[0], rb.lineTop, col.dtl[1], rb.lineBot, row.line, { fontSize: fs, align: "center" });

      const prevCombined = [up(row.prevWoNo), up(row.prevProd)].filter(Boolean).join("\n");
      w.addText(col.prevWo[0], rb.top, col.prevWo[1], rb.bottom, prevCombined, { fontSize: fs, align: "left", padX: 3.5 });

      const nextCombined = [up(row.nextWoNo), up(row.nextProd)].filter(Boolean).join("\n");
      w.addText(col.nextWo[0], rb.top, col.nextWo[1], rb.bottom, nextCombined, { fontSize: fs, align: "left", padX: 3.5 });

      w.addText(col.powder[0], rb.top, col.powder[1], rb.bottom, stackPlusVertically(up(row.powderName)), { fontSize: fs, align: "center" });
      w.addText(col.lotNo[0], rb.top, col.lotNo[1], rb.bottom, up(row.lotNo), { fontSize: fs, align: "center" });
      w.addText(col.unitWt1[0], rb.top, col.unitWt1[1], rb.bottom, pad2Num(up(row.unitWt1)), { fontSize: fs, align: "center" });

      w.addText(col.qty25kg[0], rb.top, col.qty25kg[1], rb.bottom, pad2Num(up(row.qty25kg)) || "NA", { fontSize: fs, align: "center" });
      w.addText(col.qtyBag[0], rb.top, col.qtyBag[1], rb.bottom, pad2Num(up(row.qtyBag)) || "NA", { fontSize: fs, align: "center" });
      w.addText(col.qtyBin[0], rb.top, col.qtyBin[1], rb.bottom, pad2Num(up(row.qtyBin)) || "NA", { fontSize: fs, align: "center" });

      const compRaw = up(row.comp) || helpers.computeComposition(row.powderName, row.prevProd);
      w.addText(col.comp[0], rb.top, col.comp[1], rb.bottom, stackPlusVertically(compRaw), { fontSize: fs, align: "center" });

      w.addText(col.unitWt2[0], rb.top, col.unitWt2[1], rb.bottom, pad2Num(up(row.unitWt2)), { fontSize: fs, align: "center" });
      w.addText(col.qtyAfter[0], rb.top, col.qtyAfter[1], rb.bottom, pad2Num(up(row.qtyAfter)), { fontSize: fs, align: "center" });
      w.addText(col.pfoLot[0], rb.top, col.pfoLot[1], rb.bottom, up(row.pfoLot), { fontSize: fs, align: "center" });
      w.addText(col.remarks[0], rb.top, col.remarks[1], rb.bottom, row.remarks, { fontSize: Math.min(fs, 10.5), align: "left", wrap: true, padX: 3.0 });
    });
  }

  function hasNonDefault(val, defVal) {
    const s = String(val || "").trim();
    if (!s) return false;
    return s !== String(defVal || "").trim();
  }

  // PRODUCTION BALANCE: SINGLE FreeText box per multi-line field spanning required rows!
  function renderRmBalancePage(w, cfg, state, fs, settings) {
    const m = state.meta, mb = cfg.metaBoxes;
    w.addText(...mb.recordDate, m.recordDate, { align: "left", fontSize: fs });
    w.addText(...mb.workOrder,  up(m.workOrder), { align: "left", fontSize: fs });
    w.addText(...mb.product,    up(m.product),   { align: "left", fontSize: fs });
    w.addText(...mb.leader,     m.leader,     { align: "left", fontSize: Math.min(fs, 9.5), padX: 1 });
    w.addText(...mb.supervisor, m.supervisor, { align: "left", fontSize: Math.min(fs, 9.5), padX: 1 });
    w.addText(...mb.qc,         m.qc,         { align: "left", fontSize: Math.min(fs, 9.5), padX: 1 });

    const col = cfg.colX;
    const matW = (col.material[1] - col.material[0]) - 5;
    const lotW = (col.lotNo[1] - col.lotNo[0]) - 4;
    const remW = (col.remarks[1] - col.remarks[0]) - 5;
    const rowFs = Math.min(fs, 11.5);
    const linesPerRow = rowFs <= 9.5 ? 2 : 1;
    const defaultLoc = (settings.prefixes?.rmBal_location || "5P").trim() || "5P";
    const defUnitWt = settings.prefixes?.rmBal_unitWt || "";
    const defRemarks = settings.prefixes?.rmBal_remarks || "";

    let pdfRow = 0, snCount = 0;
    state.rows.forEach((r) => {
      if (pdfRow >= cfg.rowYs.length) return;
      const hasData = [r.material, r.lotNo, r.good, r.damage, r.totalWt].some(v => String(v || "").trim())
        || hasNonDefault(r.unitWt, defUnitWt)
        || hasNonDefault(r.remarks, defRemarks);
      if (!hasData) return;
      snCount++;

      const matLines = wrapTextToLines(r.material, w.font, rowFs, matW);
      const lotLines = wrapTextToLines(r.lotNo, w.font, rowFs, lotW);
      const remLines = wrapTextToLines(r.remarks, w.font, rowFs, remW);

      const matRows = Math.max(1, Math.ceil(matLines.length / linesPerRow));
      const lotRows = Math.max(1, Math.ceil(lotLines.length / linesPerRow));
      const remRows = Math.max(1, Math.ceil(remLines.length / linesPerRow));
      const rowsNeeded = Math.max(1, matRows, lotRows, remRows);
      const endRow = Math.min(cfg.rowYs.length - 1, pdfRow + rowsNeeded - 1);

      const [y0, y1] = cfg.rowYs[pdfRow];
      const yEnd = cfg.rowYs[endRow][1];
      const singleRowH = y1 - y0; // ~24.4pt

      // First-row single fields
      w.addText(col.sn[0], y0, col.sn[1], y1, pad2Num(r.sn) || String(snCount).padStart(2, "0"), { fontSize: rowFs });
      w.addText(col.good[0], y0, col.good[1], y1, pad2Num(r.good), { fontSize: rowFs });
      w.addText(col.damage[0], y0, col.damage[1], y1, pad2Num(r.damage), { fontSize: rowFs });
      w.addText(col.unitWt[0], y0, col.unitWt[1], y1, pad2Num(r.unitWt), { fontSize: rowFs });
      w.addText(col.totalWt[0], y0, col.totalWt[1], y1, pad2Num(r.totalWt), { fontSize: rowFs });
      w.addText(col.location[0], y0, col.location[1], y1, (r.location || "").trim() || defaultLoc, { fontSize: rowFs });

      // Single text box for Material, Lot No, Remarks (no split boxes!)
      const exactLead = singleRowH / linesPerRow;
      const firstOff = linesPerRow === 1 ? (singleRowH / 2 + rowFs * 0.36) : (rowFs * 0.95);

      if (matLines.length === 1) {
        w.addText(col.material[0], y0, col.material[1], y1, matLines[0], { fontSize: rowFs, align: "left", noShrink: true });
      } else if (matLines.length > 1) {
        w.addText(col.material[0], y0, col.material[1], yEnd, matLines.join("\n"), { fontSize: rowFs, align: "left", vAlign: "top", padTop: 0.5, noShrink: true, exactLeading: exactLead, firstLineOffset: firstOff });
      }

      if (lotLines.length === 1) {
        w.addText(col.lotNo[0], y0, col.lotNo[1], y1, lotLines[0], { fontSize: rowFs, align: "center", noShrink: true });
      } else if (lotLines.length > 1) {
        w.addText(col.lotNo[0], y0, col.lotNo[1], yEnd, lotLines.join("\n"), { fontSize: rowFs, align: "center", vAlign: "top", padTop: 0.5, noShrink: true, exactLeading: exactLead, firstLineOffset: firstOff });
      }

      if (remLines.length === 1) {
        w.addText(col.remarks[0], y0, col.remarks[1], y1, remLines[0], { fontSize: rowFs, align: "left", noShrink: true });
      } else if (remLines.length > 1) {
        w.addText(col.remarks[0], y0, col.remarks[1], yEnd, remLines.join("\n"), { fontSize: rowFs, align: "left", vAlign: "top", padTop: 0.5, noShrink: true, exactLeading: exactLead, firstLineOffset: firstOff });
      }

      pdfRow += rowsNeeded;
    });
  }

  // REJECTED RM: SINGLE FreeText box per multi-line field spanning required rows!
  function renderRmRejectPage(w, cfg, state, fs, settings) {
    const m = state.meta, mb = cfg.metaBoxes;
    w.addText(...mb.date,      m.date,         { align: "left", fontSize: fs });
    w.addText(...mb.workOrder, up(m.workOrder),{ align: "left", fontSize: fs });
    w.addText(...mb.poNo,      up(m.poNo),     { align: "left", fontSize: fs });
    w.addText(...mb.product,   up(m.product),  { align: "left", fontSize: fs });
    w.addText(...mb.regNo,     up(m.regNo),    { align: "left", fontSize: fs });
    w.addText(...mb.handedBy,  m.handedBy,     { align: "left", fontSize: fs });
    w.addText(...mb.checkedQc, m.checkedQc,    { align: "left", fontSize: fs });

    const col = cfg.colX;
    const descW = (col.desc[1] - col.desc[0]) - 5;
    const defW  = (col.defect[1] - col.defect[0]) - 5;
    const actW  = (col.action[1] - col.action[0]) - 5;
    const rowFs = Math.min(fs, 10.5);
    const defaultLoc = (settings.prefixes?.rmRej_location || "5P").trim() || "5P";
    const defUnitWt = settings.prefixes?.rmRej_unitWt || "";

    let pdfRow = 0, snCount = 0;
    state.rows.forEach((r) => {
      if (pdfRow >= cfg.rowYs.length) return;
      const hasData = [r.desc, r.groupNo, r.lotNo, r.qty, r.defect, r.action].some(v => String(v || "").trim())
        || hasNonDefault(r.unitWt, defUnitWt);
      if (!hasData) return;
      snCount++;

      const descLines = wrapTextToLines(r.desc, w.font, rowFs, descW);
      const defLines  = wrapTextToLines(r.defect, w.font, rowFs, defW);
      const actLines  = wrapTextToLines(r.action, w.font, rowFs, actW);
      const rowsNeeded = Math.max(1, descLines.length, defLines.length, actLines.length);
      const endRow = Math.min(cfg.rowYs.length - 1, pdfRow + rowsNeeded - 1);

      const [y0, y1] = cfg.rowYs[pdfRow];
      const yEnd = cfg.rowYs[endRow][1];
      const singleRowH = y1 - y0; // 15pt
      const firstOff = singleRowH / 2 + rowFs * 0.34;

      w.addText(col.sn[0], y0, col.sn[1], y1, pad2Num(r.sn) || String(snCount).padStart(2, "0"), { fontSize: rowFs });
      w.addText(col.groupNo[0], y0, col.groupNo[1], y1, pad2Num(r.groupNo), { fontSize: rowFs });
      w.addText(col.lotNo[0], y0, col.lotNo[1], y1, r.lotNo, { fontSize: rowFs });
      w.addText(col.qty[0], y0, col.qty[1], y1, pad2Num(r.qty), { fontSize: rowFs });
      w.addText(col.unitWt[0], y0, col.unitWt[1], y1, pad2Num(r.unitWt), { fontSize: rowFs });
      w.addText(col.location[0], y0, col.location[1], y1, (r.location || "").trim() || defaultLoc, { fontSize: rowFs });

      if (descLines.length === 1) w.addText(col.desc[0], y0, col.desc[1], y1, descLines[0], { fontSize: rowFs, align: "left", noShrink: true });
      else if (descLines.length > 1) w.addText(col.desc[0], y0, col.desc[1], yEnd, descLines.join("\n"), { fontSize: rowFs, align: "left", vAlign: "top", padTop: 0.5, noShrink: true, exactLeading: singleRowH, firstLineOffset: firstOff });

      if (defLines.length === 1) w.addText(col.defect[0], y0, col.defect[1], y1, defLines[0], { fontSize: rowFs, align: "left", noShrink: true });
      else if (defLines.length > 1) w.addText(col.defect[0], y0, col.defect[1], yEnd, defLines.join("\n"), { fontSize: rowFs, align: "left", vAlign: "top", padTop: 0.5, noShrink: true, exactLeading: singleRowH, firstLineOffset: firstOff });

      if (actLines.length === 1) w.addText(col.action[0], y0, col.action[1], y1, actLines[0], { fontSize: rowFs, align: "left", noShrink: true });
      else if (actLines.length > 1) w.addText(col.action[0], y0, col.action[1], yEnd, actLines.join("\n"), { fontSize: rowFs, align: "left", vAlign: "top", padTop: 0.5, noShrink: true, exactLeading: singleRowH, firstLineOffset: firstOff });

      pdfRow += rowsNeeded;
    });
  }

  // BATCH RECORD LINE 1
  function renderBatchL1Page(w, cfg, state, batchNumber, fs, settings) {
    const m = state.meta, mb = cfg.metaBoxes;
    w.addText(...mb.batchNo,   batchNumber,    { align: "left", fontSize: fs });
    w.addText(...mb.shiftNo,   m.shiftNo,      { align: "left", fontSize: fs });
    w.addText(...mb.batchDate, m.batchDate,    { align: "left", fontSize: fs });
    w.addText(...mb.product,   up(m.product),  { align: "left", fontSize: fs });
    w.addText(...mb.workOrder, up(m.workOrder),{ align: "left", fontSize: fs });
    w.addText(...mb.prodCode,  up(m.prodCode), { align: "left", fontSize: fs });

    const col = cfg.colX;
    const lotW  = (col.lotNo[1] - col.lotNo[0]) - 6;
    const descW = (col.desc[1] - col.desc[0]) - 6;
    const rowFs = Math.min(fs, 11.0);
    const defUnitWt = settings?.prefixes?.batch_unitWt || "";

    let totalBags = 0, totalKg = 0, anyTotals = false;

    state.rows.forEach((r, idx) => {
      if (idx >= cfg.boxYs.length) return;
      const hasData = [r.groupNo, r.lotNo, r.desc, r.qtyBag, r.totalAmt].some(v => String(v || "").trim())
        || r.preWeigh
        || r.dosing
        || hasNonDefault(r.unitWt, defUnitWt);
      if (!hasData) return;

      const [y0, y1] = cfg.boxYs[idx];
      const yMid = (y0 + y1) / 2;

      w.addText(col.groupNo[0], y0, col.groupNo[1], yMid, pad2Num(r.groupNo), { fontSize: rowFs, align: "center" });
      if (r.dosing) w.addText(col.preWeigh[0], y0, col.preWeigh[1], yMid, "DOSING", { fontSize: Math.min(rowFs, 10.5), align: "center" });
      else if (r.preWeigh) w.addCheckmark(col.preWeigh[0], y0, col.preWeigh[1], yMid);
      w.addText(col.unitWt[0], y0, col.unitWt[1], yMid, pad2Num(r.unitWt), { fontSize: rowFs, align: "center" });
      w.addText(col.qtyBag[0], y0, col.qtyBag[1], yMid, pad2Num(r.qtyBag), { fontSize: rowFs, align: "center" });
      w.addText(col.totalAmt[0], y0, col.totalAmt[1], yMid, pad2Num(r.totalAmt), { fontSize: rowFs, align: "center" });

      const lotLines = wrapTextToLines(r.lotNo, w.font, rowFs, lotW);
      if (lotLines.length <= 1) w.addText(col.lotNo[0], y0, col.lotNo[1], yMid, r.lotNo, { fontSize: rowFs, align: "left", padX: 3.5 });
      else w.addText(col.lotNo[0], y0, col.lotNo[1], y1, r.lotNo, { fontSize: Math.min(rowFs, 10.5), align: "left", vAlign: "top", padX: 3.5, padTop: 2.2, wrap: true, leadingFactor: 1.32 });

      const descLines = wrapTextToLines(r.desc, w.font, rowFs, descW);
      if (descLines.length <= 1) w.addText(col.desc[0], y0, col.desc[1], yMid, r.desc, { fontSize: rowFs, align: "left", padX: 3.5 });
      else w.addText(col.desc[0], y0, col.desc[1], y1, r.desc, { fontSize: Math.min(rowFs, 10.5), align: "left", vAlign: "top", padX: 3.5, padTop: 2.2, wrap: true, leadingFactor: 1.32 });

      const q = parseFloat(r.qtyBag), t = parseFloat(r.totalAmt);
      if (!isNaN(q) && !r.preWeigh && !r.dosing) { totalBags += q; anyTotals = true; }
      if (!isNaN(t)) { totalKg += t; anyTotals = true; }
    });

    if (anyTotals) {
      const [ty0, ty1] = cfg.totalRowY;
      const fmtNum = (n) => pad2Num(Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2))));
      if (totalBags > 0) w.addText(col.qtyBag[0], ty0, col.qtyBag[1], ty1, fmtNum(totalBags), { fontSize: Math.min(fs, 12) });
      if (totalKg > 0) w.addText(col.totalAmt[0], ty0, col.totalAmt[1], ty1, fmtNum(totalKg), { fontSize: Math.min(fs, 12) });
    }
  }

  // REJECTED FG: SINGLE FreeText box per multi-line field spanning required rows!
  function renderFgRejectPage(w, cfg, state, fs, settings) {
    const m = state.meta, mb = cfg.metaBoxes;
    w.addText(...mb.date,       m.date,         { align: "left", fontSize: fs });
    w.addText(...mb.workOrder,  up(m.workOrder),{ align: "left", fontSize: fs });
    w.addText(...mb.product,    up(m.product),  { align: "left", fontSize: fs });
    w.addText(...mb.handedBy,   m.handedBy,     { align: "left", fontSize: Math.min(fs, 11) });
    w.addText(...mb.verifiedQc, m.verifiedQc,   { align: "left", fontSize: Math.min(fs, 11) });

    const col = cfg.colX;
    const defW = (col.defect[1] - col.defect[0]) - 5;
    const actW = (col.action[1] - col.action[0]) - 5;
    const rowFs = Math.min(fs, 11.0);
    const defLot = settings?.prefixes?.fgRej_lot || "";

    let pdfRow = 0, snCount = 0;
    state.rows.forEach((r) => {
      if (pdfRow >= cfg.rowYs.length) return;
      const hasData = [r.qty, r.defect, r.action].some(v => String(v || "").trim())
        || hasNonDefault(r.lotNo, defLot);
      if (!hasData) return;
      snCount++;

      const defLines = wrapTextToLines(r.defect, w.font, rowFs, defW);
      const actLines = wrapTextToLines(r.action, w.font, rowFs, actW);
      const rowsNeeded = Math.max(1, defLines.length, actLines.length);
      const endRow = Math.min(cfg.rowYs.length - 1, pdfRow + rowsNeeded - 1);

      const [y0, y1] = cfg.rowYs[pdfRow];
      const yEnd = cfg.rowYs[endRow][1];
      const singleRowH = y1 - y0; // ~16.9pt
      const firstOff = singleRowH / 2 + rowFs * 0.34;

      w.addText(col.sn[0], y0, col.sn[1], y1, pad2Num(r.sn) || String(snCount).padStart(2, "0"), { fontSize: rowFs });
      w.addText(col.lotNo[0], y0, col.lotNo[1], y1, r.lotNo, { fontSize: rowFs });
      w.addText(col.qty[0], y0, col.qty[1], y1, pad2Num(r.qty), { fontSize: rowFs });
      w.addText(col.unitWt[0], y0, col.unitWt[1], y1, pad2Num(r.unitWt), { fontSize: rowFs });

      if (defLines.length === 1) w.addText(col.defect[0], y0, col.defect[1], y1, defLines[0], { fontSize: rowFs, align: "left", noShrink: true });
      else if (defLines.length > 1) w.addText(col.defect[0], y0, col.defect[1], yEnd, defLines.join("\n"), { fontSize: rowFs, align: "left", vAlign: "top", padTop: 0.5, noShrink: true, exactLeading: singleRowH, firstLineOffset: firstOff });

      if (actLines.length === 1) w.addText(col.action[0], y0, col.action[1], y1, actLines[0], { fontSize: rowFs, align: "left", noShrink: true });
      else if (actLines.length > 1) w.addText(col.action[0], y0, col.action[1], yEnd, actLines.join("\n"), { fontSize: rowFs, align: "left", vAlign: "top", padTop: 0.5, noShrink: true, exactLeading: singleRowH, firstLineOffset: firstOff });

      pdfRow += rowsNeeded;
    });
  }

  // OVERTAILS: SINGLE FreeText box per multi-line Action or Remarks spanning required rows!
  function renderOvertailsPage(w, cfg, state, fs, settings) {
    const m = state.meta, mb = cfg.metaBoxes;
    w.addText(...mb.workOrder,   up(m.workOrder), { align: "left", fontSize: fs });
    w.addText(...mb.product,     up(m.product),   { align: "left", fontSize: fs });
    w.addText(...mb.verifiedQc,  m.verifiedQc,    { align: "left", fontSize: Math.min(fs, 11) });
    w.addText(...mb.approvedMgt, m.approvedMgt,   { align: "left", fontSize: Math.min(fs, 10), wrap: true });

    const col = cfg.colX;
    const actW = (col.action[1] - col.action[0]) - 5;
    const remW = (col.remarks[1] - col.remarks[0]) - 5;
    const rowFs = Math.min(fs, 11.0);
    const p = settings?.prefixes || {};

    let pdfRow = 0, snCount = 0;
    state.rows.forEach((r) => {
      if (pdfRow >= cfg.rowYs.length) return;
      const hasData = [r.date, r.shift, r.checkedSup].some(v => String(v || "").trim())
        || hasNonDefault(r.unitWt, p.over_unitWt)
        || hasNonDefault(r.noBag, p.over_noBag)
        || hasNonDefault(r.action, p.over_action)
        || hasNonDefault(r.psoLot, p.over_lot)
        || hasNonDefault(r.remarks, p.over_remarks);
      if (!hasData) return;
      snCount++;

      const actLines = wrapTextToLines(r.action, w.font, rowFs, actW);
      const remLines = wrapTextToLines(r.remarks, w.font, rowFs, remW);
      const rowsNeeded = Math.max(1, actLines.length, remLines.length);
      const endRow = Math.min(cfg.rowYs.length - 1, pdfRow + rowsNeeded - 1);

      const [y0, y1] = cfg.rowYs[pdfRow];
      const yEnd = cfg.rowYs[endRow][1];
      const singleRowH = y1 - y0; // ~18.2pt
      const firstOff = singleRowH / 2 + rowFs * 0.34;

      w.addText(col.sn[0], y0, col.sn[1], y1, pad2Num(r.sn) || String(snCount).padStart(2, "0"), { fontSize: rowFs });
      w.addText(col.date[0], y0, col.date[1], y1, r.date, { fontSize: rowFs });
      w.addText(col.shift[0], y0, col.shift[1], y1, r.shift, { fontSize: rowFs });
      w.addText(col.unitWt[0], y0, col.unitWt[1], y1, pad2Num(r.unitWt), { fontSize: rowFs });
      w.addText(col.noBag[0], y0, col.noBag[1], y1, pad2Num(r.noBag), { fontSize: rowFs });
      w.addText(col.checkedSup[0], y0, col.checkedSup[1], y1, r.checkedSup, { fontSize: rowFs });
      w.addText(col.psoLot[0], y0, col.psoLot[1], y1, r.psoLot, { fontSize: rowFs });

      if (actLines.length === 1) w.addText(col.action[0], y0, col.action[1], y1, actLines[0], { fontSize: rowFs, align: "left", noShrink: true });
      else if (actLines.length > 1) w.addText(col.action[0], y0, col.action[1], yEnd, actLines.join("\n"), { fontSize: rowFs, align: "left", vAlign: "top", padTop: 0.5, noShrink: true, exactLeading: singleRowH, firstLineOffset: firstOff });

      if (remLines.length === 1) w.addText(col.remarks[0], y0, col.remarks[1], y1, remLines[0], { fontSize: rowFs, align: "left", noShrink: true });
      else if (remLines.length > 1) w.addText(col.remarks[0], y0, col.remarks[1], yEnd, remLines.join("\n"), { fontSize: rowFs, align: "left", vAlign: "top", padTop: 0.5, noShrink: true, exactLeading: singleRowH, firstLineOffset: firstOff });

      pdfRow += rowsNeeded;
    });
  }

  return { buildPdfBytes, buildBatchNumbers, pad2Num };
})();
