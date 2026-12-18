# ANBROS Production Records Suite

Web app for filling, previewing, and downloading 7 editable **ANBROS INDUSTRIES(S) PTE LTD** production & QC PDF forms with native Microsoft Edge click-to-edit text annotations and global Admin GitHub Sync.

## Included Forms (Default Order)
1. **PFO** — Flush Out Record (`ANBP/PROD/F008`)
2. **PCO** — Change Over Record (`ANBP/PROD/F025`)
3. **Raw Material Balance** — Production Raw Material Balance Record (`ANBP/PROD/F015`)
4. **Rejected Raw Material** — On Hold / Rejected Raw Material / Packaging Material Record (`ANBP/PROD/F018`)
5. **Batch Record (Line 1)** — Production Batch Record Line 1 (`ANBP/PROD/F027`) — includes multi-page Batch Record Number range (e.g., 1 to 20) & Pre-weighing tick mark
6. **Rejected Finished Product** — On Hold / Rejected Finished Product Record (`ANBP/PROD/F016`)
7. **Overtails** — Overtails Record (`ANBP/PROD/F019`)

## Folder Structure
```
├── index.html
├── manifest.json
├── assets/icon.svg
├── config/settings.json      # Global settings (auto-updated by Admin GitHub Push)
├── css/styles.css
├── js/
│   ├── forms-config.js       # Exact PDF coordinates & form metadata
│   ├── pdf-engine.js         # Native Edge PDF generator, Preview & Import
│   └── app.js                # Dashboard, Editor, Admin Panel & Local Persistence
└── templates/                # All 7 original PDF templates
```

## How to Host on GitHub Pages
1. Extract this ZIP completely first.
2. Open your GitHub repository → **Add file → Upload files** → drag & drop all files and folders (`index.html`, `manifest.json`, `assets/`, `config/`, `css/`, `js/`, `templates/`) together so subfolder structure is preserved.
3. Enable **Settings → Pages → Deploy from branch (`main` / root)**.

## How to Use Admin Global Sync (Option A)
1. Click the **Admin** button on the Homepage and enter password: `Mohan`.
2. Enter your GitHub **Owner/Repo** (e.g., `happievip/anbros-records`), **Branch** (`main`), and a **Fine-Grained Personal Access Token** (with `Contents: Read and write` permission on this repo). Your token stays only in your own browser.
3. Edit prefixes, staff lists, quick chips, or form order, then click **🚀 Save & Push to GitHub**.
4. GitHub Pages updates `config/settings.json`, and every user automatically receives the new defaults on their next open or refresh.
