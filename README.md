# ANBROS PFO & PCO Record Builder

Web app for filling **Flush Out Record (ANBP/PROD/F008)** and **Change Over Record (ANBP/PROD/F025)** PDFs with native Microsoft Edge click-to-edit text annotations.

## Folder Structure (Easy Future Updates)
```
├── index.html          # Main app page (Homepage + Editor + Modals)
├── manifest.json       # PWA install manifest
├── assets/
│   └── icon.svg        # App icon
├── css/
│   └── styles.css      # UI styles & 5 color themes
├── js/
│   ├── config.js       # Editable defaults & exact PDF cell coordinates
│   └── app.js          # App logic, PDF export & PDF re-import
└── templates/
    ├── FLUSH OUT RECORD.pdf
    └── CHANGE OVER RECORD.pdf
```

## Updating Templates or Defaults Later
1. **Updated PDF Form:** Replace `templates/FLUSH OUT RECORD.pdf` or `templates/CHANGE OVER RECORD.pdf` in GitHub. If row/column positions changed, adjust `ROW_BOUNDS` or `COL_X` in `js/config.js`.
2. **Updated Default Values:** Edit values inside **⚙️ Settings**, click **📋 Copy GitHub Config**, and paste it into `DEFAULT_SETTINGS` at the top of `js/config.js`.

## Hosting on GitHub Pages
1. Upload all files and folders to the root of your GitHub repository.
2. Go to **Settings → Pages → Deploy from branch (`main` / root)**.
