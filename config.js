// ============================================================
// EDITABLE GITHUB DEFAULTS — Edit directly or paste from Settings!
// ============================================================
const DEFAULT_SETTINGS = {
  pfo: {
    woPrefix: "PRD26-0",
    lotPrefix: "PFO-",
    powderName: "SWP",
    lotNo: "A8453H",
    unitWt: "25",
    remarks: "Others, Keep in 5P. Reserved for micro test."
  },
  pco: {
    woPrefix: "PRD26-0",
    lotPrefix: "PCO-",
    powderName: "SWP",
    lotNo: "A8453H",
    unitWt: "25",
    remarks: "Others, Keep in 5P. Reserved for next flush out."
  },
  shared: {
    ignorePrefixes: "GL",
    textColor: "#0077D4",
    fontSize: 10
  }
};

// ============================================================
// FORM DEFINITIONS & EXACT PDF CELL COORDINATES (A4 Landscape)
// Update these if either PDF template layout changes in the future.
// ============================================================
const FORM_CONFIGS = {
  pfo: {
    key: "pfo",
    shortCode: "PFO",
    title: "Flush Out Record",
    docNo: "ANBP/PROD/F008 (Issue 04)",
    filePrefix: "FLUSH OUT RECORD",
    lotCode: "PFO",
    templatePath: "./templates/FLUSH OUT RECORD.pdf",
    templateName: "FLUSH OUT RECORD.pdf",
    pageHeight: 595.32,
    headers: {
      col1: "Flush Out Date,<br>Time,<br>Line no.",
      group1: "To Flush Out",
      group2: "Powder Used For Flush Out",
      group3: "After Flush Out",
      lotCol: "Lot No.<br>(PFO-xxxx)",
      sigCol: "Signature<br><small>(Manual)</small>"
    },
    rowBounds: [
      { top: 166.4, bottom: 247.6, dateTop: 175.8, dateBot: 192.6, timeTop: 203.0, timeBot: 219.8, lineTop: 230.2, lineBot: 247.0 },
      { top: 247.6, bottom: 329.4, dateTop: 257.4, dateBot: 274.3, timeTop: 284.6, timeBot: 301.6, lineTop: 311.9, lineBot: 328.8 },
      { top: 329.4, bottom: 411.1, dateTop: 339.1, dateBot: 356.1, timeTop: 366.4, timeBot: 383.3, lineTop: 393.6, lineBot: 410.5 },
      { top: 411.1, bottom: 492.8, dateTop: 420.8, dateBot: 437.8, timeTop: 448.1, timeBot: 465.0, lineTop: 475.4, lineBot: 492.2 },
      { top: 492.8, bottom: 575.0, dateTop: 502.6, dateBot: 519.5, timeTop: 529.8, timeBot: 546.8, lineTop: 557.1, lineBot: 574.2 }
    ],
    colX: {
      dtl:      [45.6, 120.2],
      prevWo:   [121.6, 182.9],
      nextWo:   [184.3, 245.4],
      powder:   [246.8, 290.4],
      lotNo:    [291.8, 355.0],
      unitWt1:  [356.4, 380.7],
      qty25kg:  [382.1, 415.0],
      qtyBag:   [416.4, 439.1],
      qtyBin:   [440.5, 463.4],
      comp:     [464.8, 509.8],
      unitWt2:  [511.2, 535.5],
      qtyAfter: [536.9, 561.2],
      pfoLot:   [697.2, 744.3],
      remarks:  [745.7, 796.6]
    }
  },
  pco: {
    key: "pco",
    shortCode: "PCO",
    title: "Change Over Record",
    docNo: "ANBP/PROD/F025 (Issue 04)",
    filePrefix: "CHANGE OVER RECORD",
    lotCode: "PCO",
    templatePath: "./templates/CHANGE OVER RECORD.pdf",
    templateName: "CHANGE OVER RECORD.pdf",
    pageHeight: 595.32,
    headers: {
      col1: "Change Over Date,<br>Time,<br>Line no.",
      group1: "To Change Over",
      group2: "Powder Used For Change Over",
      group3: "After Change Over",
      lotCol: "Lot No.<br>(PCO-xxxx)",
      sigCol: "Signature & Date<br><small>(Manual)</small>"
    },
    rowBounds: [
      { top: 162.9, bottom: 243.1, dateTop: 172.2, dateBot: 189.0, timeTop: 199.1, timeBot: 215.8, lineTop: 226.0, lineBot: 242.7 },
      { top: 243.1, bottom: 323.7, dateTop: 252.9, dateBot: 269.6, timeTop: 279.8, timeBot: 296.5, lineTop: 306.6, lineBot: 323.3 },
      { top: 323.7, bottom: 404.4, dateTop: 333.5, dateBot: 350.3, timeTop: 360.4, timeBot: 377.1, lineTop: 387.3, lineBot: 404.0 },
      { top: 404.4, bottom: 485.0, dateTop: 414.2, dateBot: 430.9, timeTop: 441.1, timeBot: 457.8, lineTop: 468.0, lineBot: 484.6 },
      { top: 485.0, bottom: 566.1, dateTop: 494.9, dateBot: 511.6, timeTop: 521.7, timeBot: 538.5, lineTop: 548.6, lineBot: 565.6 }
    ],
    colX: {
      dtl:      [51.6, 125.4],
      prevWo:   [126.8, 186.9],
      nextWo:   [188.3, 248.5],
      powder:   [249.9, 292.8],
      lotNo:    [294.2, 356.4],
      unitWt1:  [357.8, 382.4],
      qty25kg:  [383.8, 416.2],
      qtyBag:   [417.6, 439.6],
      qtyBin:   [441.0, 463.1],
      comp:     [464.5, 509.2],
      unitWt2:  [510.6, 535.1],
      qtyAfter: [536.5, 561.0],
      pfoLot:   [694.7, 740.3],
      remarks:  [741.7, 791.2]
    }
  }
};
