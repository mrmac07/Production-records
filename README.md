# ANBROS Production Records Suite (v2)

Web app for filling, previewing, and downloading 7 editable **ANBROS INDUSTRIES(S) PTE LTD** production & QC PDF forms with native Microsoft Edge click-to-edit text annotations, separate **Settings** vs **Admin**, and global GitHub Sync.

## Key Features
- **7 Forms:** PFO, PCO, Raw Material Balance, Rejected Raw Material, Production Batch Record (Line 1), Rejected Finished Product, Overtails.
- **2-Digit Minimum Numbers:** All numeric values (Unit Weight, Qty of Bags, Group No., S/N, Batch Record No.) automatically pad single digits to 2 digits (`01`, `05`, `08 Bags`, etc.).
- **Multi-Row Spillover (No Shrinking):** Long Raw Material descriptions, Defects, and Recommended Actions spill cleanly into subsequent PDF rows at readable font size while keeping the entry's other fields in its first row.
- **Batch Record Line 1 (Up to 300 Pages):** Maps 1 entry per full dark-bordered box (16 boxes/page), defaults to `1st Shift`, reserves handwriting space before Batching Date, supports Pre-weighing tick marks (`✓`), and generates numbered multi-page PDFs (`01` to `250+`).
- **Separate Settings vs. Admin:**
  - **⚙️ Settings (everyone):** Theme, PDF Ink Color, and per-form Font Sizes (saved locally).
  - **🔐 Admin (Password: `Mohan`):** Form Order, Staff Lists, Quick Chips, PFO/PCO Defaults, Per-Form Font Sizes, Editable Input Placeholders/Guides, and Direct GitHub Sync (`config/settings.json`).
