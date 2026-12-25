// ============================================================
// ANBROS Production Records Suite (v6) — All 7 Forms & Exact Coordinates
// ============================================================
const FALLBACK_SETTINGS = {
  "configVersion": 6,
  "formOrder": [
    "pfo",
    "pco",
    "rm_balance",
    "rm_reject",
    "batch_l1",
    "fg_reject",
    "overtails"
  ],
  "docNames": {
    "pfo": "FLUSH OUT RECORD",
    "pco": "CHANGE OVER RECORD",
    "rm_balance": "Production Raw Material Balance Record",
    "rm_reject": "Rejected Raw Material Record",
    "batch_l1": "Production Batch Record",
    "fg_reject": "Rejected Finished Product Record",
    "overtails": "ANBP_PROD_F019 Overtails Record"
  },
  "staff": {
    "supervisors": [
      "Anson",
      "Chi Hui",
      "Balaji"
    ],
    "qc": [
      "Mohanraj",
      "Kishore",
      "Hana"
    ],
    "batchingLeaders": [
      "Arjun",
      "Naveen"
    ]
  },
  "chips": {
    "rmRejectActions": [
      "Unfit, dispose immediately with management's approval",
      "Unfit, sell to third party.",
      "Torn, keep in 5PW"
    ],
    "rmBalanceRemarks": [
      "BBAG-25Kgs",
      "BBAG",
      "25Kgs"
    ],
    "locations": [
      "5P",
      "5PW"
    ]
  },
  "pfo": {
    "woPrefix": "PRD26-0",
    "lotPrefix": "PFO-",
    "powderName": "SWP",
    "lotNo": "A8453H",
    "unitWt": "25",
    "remarks": "Others, Keep in 5P. Reserved for micro test."
  },
  "pco": {
    "woPrefix": "PRD26-0",
    "lotPrefix": "PCO-",
    "powderName": "SWP",
    "lotNo": "A8453H",
    "unitWt": "25",
    "remarks": "Others, Keep in 5P. Reserved for next flush out."
  },
  "fontSizes": {
    "pfo": 14,
    "pco": 14,
    "rm_balance": 14,
    "rm_reject": 14,
    "batch_l1": 14,
    "fg_reject": 14,
    "overtails": 14
  },
  "prefixes": {
    "rmBal_wo": "PRD26-0",
    "rmBal_product": "",
    "rmBal_location": "5P",
    "rmBal_unitWt": "",
    "rmBal_remarks": "",
    "rmRej_wo": "",
    "rmRej_po": "",
    "rmRej_product": "",
    "rmRej_reg": "",
    "rmRej_location": "5P",
    "rmRej_unitWt": "",
    "batch_from": "",
    "batch_to": "",
    "batch_date": "",
    "batch_wo": "PRD26-0",
    "batch_product": "",
    "batch_code": "",
    "batch_unitWt": "",
    "fgRej_wo": "PRD26-0",
    "fgRej_product": "",
    "fgRej_lot": "",
    "fgRej_unitWt": "",
    "over_wo": "",
    "over_product": "",
    "over_lot": "",
    "over_unitWt": "",
    "over_noBag": "",
    "over_action": "",
    "over_remarks": "",
    "over_approvedMgt": ""
  },
  "placeholders": {
    "pfo_date": "DD/MM/YYYY",
    "pfo_time": "10:15 pm",
    "pfo_prevProd": "GL-WPC",
    "pfo_nextProd": "GL SMP",
    "rmBal_date": "DD-MM-YYYY",
    "rmBal_wo": "PRD26-0858",
    "rmBal_product": "e.g. GL-MPF",
    "rmBal_material": "Raw material name",
    "rmBal_lot": "Lot No(s)",
    "rmBal_good": "e.g. 08 -> 08 Bags",
    "rmBal_unitWt": "25",
    "rmBal_location": "5P",
    "rmBal_remarks": "Remarks or tap bubble",
    "rmRej_date": "DD.MM.YYYY",
    "rmRej_wo": "PRD26-0846",
    "rmRej_po": "e.g. 00527B1",
    "rmRej_product": "e.g. WHOLE MILK POWDER",
    "rmRej_reg": "Optional",
    "rmRej_desc": "Material description",
    "rmRej_lot": "Lot No",
    "rmRej_unitWt": "25",
    "rmRej_location": "5P",
    "rmRej_defect": "Defect description",
    "rmRej_action": "Recommended action",
    "batch_from": "01",
    "batch_to": "250",
    "batch_date": "e.g. /12/2026 or blank",
    "batch_wo": "PRD26-0858",
    "batch_product": "e.g. Plain Bag GL MPF",
    "batch_code": "e.g. REG12108B",
    "batch_lot": "Lot No(s)",
    "batch_desc": "Raw material description",
    "batch_unitWt": "25",
    "batch_qty": "04",
    "fgRej_date": "DD.MM.YYYY",
    "fgRej_wo": "PRD26-0359",
    "fgRej_product": "e.g. AMPEC STOCKFOOD",
    "fgRej_lot": "e.g. REG11621B019",
    "fgRej_qty": "48",
    "fgRej_unitWt": "25",
    "fgRej_defect": "Description of defect",
    "fgRej_action": "Recommended action",
    "over_wo": "PRD26-0475",
    "over_product": "e.g. GoldLeaf SMP",
    "over_date": "DD/MM/YYYY",
    "over_shift": "1st / 2nd",
    "over_unitWt": "300",
    "over_noBag": "01 BBAG",
    "over_action": "Recommended action",
    "over_lot": "PSO-1179",
    "over_remarks": "Remarks",
    "over_approvedMgt": "Leave blank or enter note"
  },
  "shared": {
    "woPrefix": "PRD26-0",
    "ignorePrefixes": "GL",
    "textColor": "#0077D4",
    "textWeight": "medium",
    "batchMinDigits": 2
  },
  "signatures": {
    "enabledForms": {
      "pfo": false,
      "pco": false,
      "rm_balance": false,
      "rm_reject": false,
      "batch_l1": true,
      "fg_reject": false,
      "overtails": false
    },
    "images": {}
  },
  "formLabels": {
    "pfo": {
      "shortCode": "PFO",
      "title": "Flush Out Record"
    },
    "pco": {
      "shortCode": "PCO",
      "title": "Change Over Record"
    },
    "rm_balance": {
      "shortCode": "Production Balance",
      "title": "Production Raw Material Balance Record"
    },
    "rm_reject": {
      "shortCode": "RM Reject",
      "title": "Rejected Raw Material Record"
    },
    "batch_l1": {
      "shortCode": "Batch L1",
      "title": "Production Batch Record (Line 1)"
    },
    "fg_reject": {
      "shortCode": "FG Reject",
      "title": "Rejected Finished Product Record"
    },
    "overtails": {
      "shortCode": "Overtails",
      "title": "Overtails Record (PSO)"
    }
  },
  "tableHeaders": {
    "pfo": {
      "col1": "Flush Out Date, Time, Line no.",
      "group1": "To Flush Out",
      "group2": "Powder Used For Flush Out",
      "group3": "After Flush Out",
      "prevWo": "Previous W/O",
      "nextWo": "Next W/O",
      "powderName": "Powder Name",
      "lotNo": "Lot No.",
      "unitWt": "Unit Wt (kg)",
      "comp": "Powder Composition",
      "qtyAfter": "Qty (bag)",
      "sig": "Signature",
      "lotCol": "Lot No. (PFO-xxxx)",
      "remarks": "Remarks"
    },
    "pco": {
      "col1": "Change Over Date, Time, Line no.",
      "group1": "To Change Over",
      "group2": "Powder Used For Change Over",
      "group3": "After Change Over",
      "prevWo": "Previous W/O",
      "nextWo": "Next W/O",
      "powderName": "Powder Name",
      "lotNo": "Lot No.",
      "unitWt": "Unit Wt (kg)",
      "comp": "Powder Composition",
      "qtyAfter": "Qty (bag)",
      "sig": "Signature & Date",
      "lotCol": "Lot No. (PCO-xxxx)",
      "remarks": "Remarks"
    },
    "rm_balance": {
      "sn": "S/N",
      "material": "Raw Material",
      "lotNo": "Lot No",
      "qtyGroup": "Quantity (Bag/Bin)",
      "good": "Good",
      "damage": "Damage",
      "unitWt": "Unit Weight (kg)",
      "totalWt": "Total Weight (kg)",
      "location": "Location",
      "remarks": "Remarks"
    },
    "rm_reject": {
      "sn": "S/N",
      "desc": "Raw Material / Packaging Material Description",
      "groupNo": "Group No.",
      "lotNo": "Lot No.",
      "qty": "Qty (Bin/Bag/Pcs)",
      "unitWt": "Unit wt (Kg)/Pcs",
      "location": "Location",
      "defect": "Description of Defect",
      "action": "QA/QC Recommended Action"
    },
    "batch_l1": {
      "groupNo": "Group No.",
      "lotNo": "Lot No.",
      "desc": "Description of raw material",
      "preWeigh": "Pre-weighing (\u2713 if yes)",
      "unitWt": "Unit weight (kg)",
      "qtyBag": "Qty of bag",
      "totalAmt": "Total amount (kg)"
    },
    "fg_reject": {
      "sn": "S/N",
      "lotNo": "Lot No",
      "qty": "Qty (Bin/Bag)",
      "unitWt": "Unit Wt (Kg)",
      "defect": "Description of Defect",
      "action": "QA/QC Recommended Action"
    },
    "overtails": {
      "sn": "S/N",
      "date": "Date",
      "shift": "Shift No.",
      "unitWt": "Unit Wt (kg)",
      "noBag": "No. of Bag",
      "action": "Recommended Action by Supervisor",
      "checkedSup": "Checked by Supervisor",
      "psoLot": "Lot No. (PSO-xxxx)",
      "remarks": "Remarks"
    }
  }
};

const DOC_NAME_LABELS = [
  ["pfo", "PFO — Flush Out Record Filename Prefix"],
  ["pco", "PCO — Change Over Record Filename Prefix"],
  ["rm_balance", "Production Balance — Filename Prefix"],
  ["rm_reject", "Rejected Raw Material — Filename Prefix"],
  ["batch_l1", "Batch Record (Line 1) — Fallback Filename"],
  ["fg_reject", "Rejected Finished Product — Filename Prefix"],
  ["overtails", "Overtails (PSO) — Filename Prefix"]
];

const PREFIX_LABELS = [
  ["rmBal_wo", "Production Balance — Work Order Prefix"],
  ["rmBal_product", "Production Balance — Finished Product Prefix"],
  ["rmBal_location", "Production Balance — Default Location"],
  ["rmBal_unitWt", "Production Balance — Default Unit Wt"],
  ["rmBal_remarks", "Production Balance — Default Remarks"],
  ["rmRej_wo", "RM Reject — Work Order Prefix"],
  ["rmRej_po", "RM Reject — PO No. Prefix"],
  ["rmRej_product", "RM Reject — Finished Product Prefix"],
  ["rmRej_reg", "RM Reject — REG No. Prefix"],
  ["rmRej_location", "RM Reject — Default Location"],
  ["rmRej_unitWt", "RM Reject — Default Unit Wt"],
  ["batch_from", "Batch L1 — Default From Batch No."],
  ["batch_to", "Batch L1 — Default To Batch No."],
  ["batch_date", "Batch L1 — Batching Date Prefix (e.g. /12/2026)"],
  ["batch_wo", "Batch L1 — Work Order Prefix"],
  ["batch_product", "Batch L1 — Finished Product Name Prefix"],
  ["batch_code", "Batch L1 — Finished Product Code Prefix"],
  ["batch_unitWt", "Batch L1 — Default Row Unit Wt"],
  ["fgRej_wo", "FG Reject — Work Order Prefix"],
  ["fgRej_product", "FG Reject — Finished Product Prefix"],
  ["fgRej_lot", "FG Reject — Lot No. Prefix"],
  ["fgRej_unitWt", "FG Reject — Default Unit Wt"],
  ["over_wo", "Overtails — Work Order Prefix"],
  ["over_product", "Overtails — Product Name Prefix"],
  ["over_lot", "Overtails — PSO Lot No. Prefix"],
  ["over_unitWt", "Overtails — Default Unit Wt"],
  ["over_noBag", "Overtails — Default No. of Bag"],
  ["over_action", "Overtails — Default Action"],
  ["over_remarks", "Overtails — Default Remarks"],
  ["over_approvedMgt", "Overtails — Default Management Note"]
];

const PLACEHOLDER_LABELS = [
  ["pfo_date", "PFO / PCO — Date Guide"],
  ["pfo_time", "PFO / PCO — Time Guide"],
  ["pfo_prevProd", "PFO / PCO — Prev W/O Product Guide"],
  ["pfo_nextProd", "PFO / PCO — Next W/O Product Guide"],
  ["rmBal_date", "Production Balance — Record Date Guide"],
  ["rmBal_wo", "Production Balance — Work Order Guide"],
  ["rmBal_product", "Production Balance — Finished Product Guide"],
  ["rmBal_material", "Production Balance — Raw Material Guide"],
  ["rmBal_lot", "Production Balance — Lot No. Guide"],
  ["rmBal_good", "Production Balance — Good Qty Guide"],
  ["rmBal_unitWt", "Production Balance — Unit Wt Guide"],
  ["rmBal_location", "Production Balance — Location Guide"],
  ["rmBal_remarks", "Production Balance — Remarks Guide"],
  ["rmRej_date", "RM Reject — Date Guide"],
  ["rmRej_wo", "RM Reject — Work Order Guide"],
  ["rmRej_po", "RM Reject — PO No. Guide"],
  ["rmRej_product", "RM Reject — Finished Product Guide"],
  ["rmRej_reg", "RM Reject — REG No. Guide"],
  ["rmRej_desc", "RM Reject — Material Description Guide"],
  ["rmRej_lot", "RM Reject — Lot No. Guide"],
  ["rmRej_unitWt", "RM Reject — Unit Wt Guide"],
  ["rmRej_location", "RM Reject — Location Guide"],
  ["rmRej_defect", "RM Reject — Defect Description Guide"],
  ["rmRej_action", "RM Reject — Recommended Action Guide"],
  ["batch_from", "Batch L1 — From Batch No. Guide"],
  ["batch_to", "Batch L1 — To Batch No. Guide"],
  ["batch_date", "Batch L1 — Batching Date Guide"],
  ["batch_wo", "Batch L1 — Work Order Guide"],
  ["batch_product", "Batch L1 — Finished Product Name Guide"],
  ["batch_code", "Batch L1 — Finished Product Code Guide"],
  ["batch_lot", "Batch L1 — Lot No. Guide"],
  ["batch_desc", "Batch L1 — Raw Material Desc Guide"],
  ["batch_unitWt", "Batch L1 — Unit Weight Guide"],
  ["batch_qty", "Batch L1 — Qty of Bag Guide"],
  ["fgRej_date", "FG Reject — Date Guide"],
  ["fgRej_wo", "FG Reject — Work Order Guide"],
  ["fgRej_product", "FG Reject — Finished Product Guide"],
  ["fgRej_lot", "FG Reject — Lot No. Guide"],
  ["fgRej_qty", "FG Reject — Qty Guide"],
  ["fgRej_unitWt", "FG Reject — Unit Wt Guide"],
  ["fgRej_defect", "FG Reject — Defect Description Guide"],
  ["fgRej_action", "FG Reject — Recommended Action Guide"],
  ["over_wo", "Overtails — Work Order Guide"],
  ["over_product", "Overtails — Product Name Guide"],
  ["over_date", "Overtails — Date Guide"],
  ["over_shift", "Overtails — Shift Guide"],
  ["over_unitWt", "Overtails — Unit Wt Guide"],
  ["over_noBag", "Overtails — No. of Bag Guide"],
  ["over_action", "Overtails — Recommended Action Guide"],
  ["over_lot", "Overtails — PSO Lot No. Guide"],
  ["over_remarks", "Overtails — Remarks Guide"],
  ["over_approvedMgt", "Overtails — Management Note Guide"]
];

const FORM_DEFS = {
  pfo: {
    key: "pfo",
    type: "pfo_pco",
    shortCode: "PFO",
    title: "Flush Out Record",
    docNo: "ANBP/PROD/F008 (Issue 04)",
    filePrefix: "FLUSH OUT RECORD",
    lotCode: "PFO",
    templatePath: "./templates/FLUSH OUT RECORD.pdf",
    templateName: "FLUSH OUT RECORD.pdf",
    tileTheme: "theme-blue",
    dotColor: "#0d6efd",
    icon: "💧",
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
      dtl: [45.6, 120.2], prevWo: [121.6, 182.9], nextWo: [184.3, 245.4],
      powder: [246.8, 290.4], lotNo: [291.8, 355.0], unitWt1: [356.4, 380.7],
      qty25kg: [382.1, 415.0], qtyBag: [416.4, 439.1], qtyBin: [440.5, 463.4],
      comp: [464.8, 509.8], unitWt2: [511.2, 535.5], qtyAfter: [536.9, 561.2],
      pfoLot: [697.2, 744.3], remarks: [745.7, 796.6]
    },
    sigColX: { sup: [562.8, 607.8], qc: [609.6, 648.8] }
  },

  pco: {
    key: "pco",
    type: "pfo_pco",
    shortCode: "PCO",
    title: "Change Over Record",
    docNo: "ANBP/PROD/F025 (Issue 04)",
    filePrefix: "CHANGE OVER RECORD",
    lotCode: "PCO",
    templatePath: "./templates/CHANGE OVER RECORD.pdf",
    templateName: "CHANGE OVER RECORD.pdf",
    tileTheme: "theme-teal",
    dotColor: "#00b4d8",
    icon: "🔄",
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
      dtl: [51.6, 125.4], prevWo: [126.8, 186.9], nextWo: [188.3, 248.5],
      powder: [249.9, 292.8], lotNo: [294.2, 356.4], unitWt1: [357.8, 382.4],
      qty25kg: [383.8, 416.2], qtyBag: [417.6, 439.6], qtyBin: [441.0, 463.1],
      comp: [464.5, 509.2], unitWt2: [510.6, 535.1], qtyAfter: [536.5, 561.0],
      pfoLot: [694.7, 740.3], remarks: [741.7, 791.2]
    },
    sigColX: { sup: [562.5, 607.0], qc: [608.6, 647.0] }
  },

  rm_balance: {
    key: "rm_balance",
    type: "rm_balance",
    shortCode: "Production Balance",
    title: "Production Raw Material Balance Record",
    docNo: "ANBP/PROD/F015 (Issue 03)",
    filePrefix: "Production Raw Material Balance Record",
    templatePath: "./templates/Production Raw Material Balance Record.pdf",
    templateName: "Production Raw Material Balance Record.pdf",
    tileTheme: "theme-green",
    dotColor: "#198754",
    icon: "⚖️",
    pageHeight: 841.92,
    maxRows: 20,
    rowYs: [
      [220.5,244.9],[244.9,269.5],[269.5,293.9],[293.9,318.4],[318.4,342.9],
      [342.9,367.4],[367.4,391.9],[391.9,416.3],[416.3,440.8],[440.8,465.3],
      [465.3,489.8],[489.8,514.3],[514.3,538.8],[538.8,563.2],[563.2,587.7],
      [587.7,612.2],[612.2,636.7],[636.7,661.2],[661.2,685.7],[685.7,710.9]
    ],
    colX: {
      sn: [19.5, 42.0], material: [43.5, 122.2], lotNo: [124.0, 250.5],
      good: [252.0, 299.2], damage: [300.8, 348.0], unitWt: [349.5, 408.2],
      totalWt: [409.6, 468.2], location: [469.8, 521.6], remarks: [523.2, 575.4]
    },
    // Exact underline starts: Record Date (123.0), Work Order No (408.8), Finished Product Name (129.0)
    metaBoxes: {
      recordDate: [125.0, 148.0, 298.0, 161.5],
      workOrder:  [411.0, 148.0, 574.0, 161.5],
      product:    [130.0, 169.0, 572.0, 182.2],
      leader:     [159.0, 718.0, 189.0, 733.0],
      supervisor: [300.0, 718.5, 348.0, 733.5],
      qc:         [424.0, 718.5, 468.0, 733.5]
    },
    sigBoxes: { leader: [70.0, 735.0, 185.0, 757.0], supervisor: [241.0, 735.0, 345.0, 757.0], qc: [400.0, 735.0, 466.0, 757.0] }
  },

  rm_reject: {
    key: "rm_reject",
    type: "rm_reject",
    shortCode: "RM Reject",
    title: "Rejected Raw Material Record",
    docNo: "ANBP/PROD/F018 (Issue 08)",
    filePrefix: "Rejected Raw Material Record",
    templatePath: "./templates/Rejected Raw Material Record.pdf",
    templateName: "Rejected Raw Material Record.pdf",
    tileTheme: "theme-red",
    dotColor: "#dc3545",
    icon: "🚫",
    pageHeight: 612.0,
    maxRows: 18,
    rowYs: [
      [190.8,205.8],[205.8,220.8],[220.8,235.8],[235.8,250.8],[250.8,265.8],[265.8,280.8],
      [280.8,295.8],[295.8,310.8],[310.8,325.8],[325.8,340.8],[340.8,355.8],[355.8,370.8],
      [370.8,385.8],[385.8,400.8],[400.8,415.8],[415.8,430.8],[430.8,445.8],[445.8,461.5]
    ],
    colX: {
      sn: [69.4, 88.8], desc: [90.4, 188.8], groupNo: [190.4, 219.8],
      lotNo: [221.4, 296.2], qty: [297.8, 352.4], unitWt: [354.0, 395.3],
      location: [396.9, 455.0], defect: [456.8, 593.2], action: [595.1, 722.2]
    },
    // Exact underline starts: Work Order (353.2), PO No (353.2), Finished Product (594.1), REG No (594.1)
    metaBoxes: {
      date:      [96.0,  121.0, 189.0, 134.0],
      workOrder: [355.0, 121.0, 455.0, 134.0],
      poNo:      [355.0, 133.5, 455.0, 146.5],
      product:   [596.0, 121.0, 722.0, 134.0],
      regNo:     [596.0, 133.5, 722.0, 146.5],
      handedBy:  [100.0, 484.5, 218.0, 499.0],
      checkedQc: [252.0, 484.5, 393.0, 499.0]
    },
    sigBoxes: { handedBy: [122.0, 462.0, 218.0, 484.0], checkedQc: [295.0, 462.0, 394.0, 484.0] }
  },

  batch_l1: {
    key: "batch_l1",
    type: "batch_l1",
    shortCode: "Batch L1",
    title: "Production Batch Record (Line 1)",
    docNo: "ANBP/PROD/F027 (Issue 03)",
    filePrefix: "Batch Record",
    templatePath: "./templates/ANBP_PROD_F027 Production Batch Record (Line 1) (Rev 03).pdf",
    templateName: "ANBP_PROD_F027 Production Batch Record (Line 1) (Rev 03).pdf",
    tileTheme: "theme-amber",
    dotColor: "#f59e0b",
    icon: "📋",
    pageHeight: 841.92,
    maxRows: 16,
    // 16 full dark-bordered boxes (each spans 2 dashed sub-rows!)
    boxYs: [
      [188.1, 219.0], [219.0, 250.0], [250.0, 281.0], [281.0, 311.9],
      [311.9, 342.9], [342.9, 373.8], [373.8, 404.8], [404.8, 435.8],
      [435.8, 466.8], [466.8, 497.7], [497.7, 528.7], [528.7, 559.6],
      [559.6, 590.6], [590.6, 621.6], [621.6, 652.5], [652.5, 684.1]
    ],
    totalRowY: [684.1, 710.8],
    colX: {
      groupNo: [31.6, 78.1], lotNo: [79.8, 191.4], desc: [193.3, 346.0],
      preWeigh: [347.8, 408.2], unitWt: [409.9, 464.5], qtyBag: [466.1, 504.7], totalAmt: [506.3, 565.2]
    },
    // Batching Date shifted right to x0=138.0 to ALWAYS leave blank handwriting space after "Batching Date:"
    metaBoxes: {
      batchNo:   [145.0, 98.5, 304.0, 113.5],
      shiftNo:   [357.0, 98.0, 562.0, 113.0],
      batchDate: [125.0, 115.5, 304.0, 130.5],
      product:   [428.0, 115.0, 563.0, 130.0],
      workOrder: [115.0, 132.5, 304.0, 147.5],
      prodCode:  [426.0, 132.0, 563.0, 147.0]
    },
    sigBoxes: { leader: [83.0, 728.0, 194.0, 756.0], verifier: [83.0, 777.0, 194.0, 805.0] },
    sigTextBoxes: { leader: [83.0, 731.8, 194.0, 746.8], verifier: [83.0, 781.2, 194.0, 796.2] }
  },

  fg_reject: {
    key: "fg_reject",
    type: "fg_reject",
    shortCode: "FG Reject",
    title: "Rejected Finished Product Record",
    docNo: "ANBP/PROD/F016 (Issue 04)",
    filePrefix: "Rejected Finished Product Record",
    templatePath: "./templates/On Hold Rejected Finished Product Record template.pdf",
    templateName: "On Hold Rejected Finished Product Record template.pdf",
    tileTheme: "theme-purple",
    dotColor: "#7c3aed",
    icon: "📦",
    pageHeight: 612.0,
    maxRows: 20,
    rowYs: [
      [148.5,165.4],[165.4,182.4],[182.4,199.3],[199.3,216.2],[216.2,233.2],[233.2,250.1],[250.1,267.0],[267.0,283.9],[283.9,300.8],[300.8,317.8],
      [317.8,334.7],[334.7,351.6],[351.6,368.5],[368.5,385.5],[385.5,402.4],[402.4,419.3],[419.3,436.2],[436.2,453.2],[453.2,470.1],[470.1,487.6]
    ],
    colX: {
      sn: [37.4, 59.5], lotNo: [61.0, 277.6], qty: [279.4, 338.5],
      unitWt: [340.1, 394.5], defect: [396.3, 589.2], action: [591.1, 752.8]
    },
    metaBoxes: {
      date:       [67.0, 101.0, 196.0, 115.0],
      workOrder:  [284.0, 101.0, 495.0, 115.0],
      product:    [618.0, 101.0, 751.0, 115.0],
      handedBy:   [72.0, 514.5, 197.0, 530.5],
      verifiedQc: [235.0, 514.5, 393.0, 530.5]
    },
    sigBoxes: { handedBy: [96.0, 489.0, 197.0, 514.0], verifiedQc: [300.0, 489.0, 393.0, 514.0] }
  },

  overtails: {
    key: "overtails",
    type: "overtails",
    shortCode: "Overtails",
    title: "Overtails Record (PSO)",
    docNo: "ANBP/PROD/F019 (Issue 04)",
    filePrefix: "ANBP_PROD_F019 Overtails Record",
    lotCode: "PSO",
    templatePath: "./templates/ANBP_PROD_F019 Overtails Record (Rev 04).pdf",
    templateName: "ANBP_PROD_F019 Overtails Record (Rev 04).pdf",
    tileTheme: "theme-slate",
    dotColor: "#4b5563",
    icon: "🌾",
    pageHeight: 595.32,
    maxRows: 21,
    rowYs: [
      [136.3,154.5],[154.5,172.8],[172.8,191.0],[191.0,209.3],[209.3,227.5],[227.5,245.8],[245.8,264.0],
      [264.0,282.2],[282.2,300.5],[300.5,318.7],[318.7,337.0],[337.0,355.2],[355.2,373.5],[373.5,391.7],
      [391.7,409.9],[409.9,428.2],[428.2,446.4],[446.4,464.7],[464.7,482.9],[482.9,501.2],[501.2,520.0]
    ],
    colX: {
      sn: [38.3, 53.3], date: [54.4, 105.6], shift: [106.8, 143.5],
      unitWt: [144.8, 201.0], noBag: [202.5, 247.4], action: [249.0, 413.8],
      checkedSup: [415.4, 523.0], psoLot: [606.8, 687.4], remarks: [689.0, 752.8]
    },
    metaBoxes: {
      workOrder:   [83.0, 89.5, 322.0, 105.5],
      product:     [396.0, 90.5, 750.0, 106.5],
      verifiedQc:  [99.0, 532.0, 322.0, 545.5],
      approvedMgt: [439.0, 520.5, 750.0, 534.5]
    },
    sigBoxes: { verifiedQc: [106.0, 520.5, 220.0, 534.5] }
  }
};
