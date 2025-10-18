# MRO Shift Log — PWA Edition

Adds:
- **PWA “Install App”** button (works over HTTPS/localhost; registers a service worker & manifest).
- **Color-coded severity badges** (None, Low, Medium, High, Critical).
- **ATA Chapter & Job Card #** fields (stored, filtered, exported).
- **One‑click “Shift Summary PDF”**: generates a printable summary of the currently filtered rows; use your browser’s “Save as PDF”.

## Run
1) Serve the folder locally (PWA requires a server):
   - Python: `python -m http.server 8000` then open http://localhost:8000
   - VS Code Live Server / any static host (HTTPS recommended).
2) Click **Install App** (button appears when eligible).
3) Add/edit entries; use filters; export/import JSON or CSV.
4) Use **Shift Summary PDF** to print or Save as PDF.

## Customize
- Add more fields: extend the form in `index.html`, mirror fields in `getFormEntry()`, table headers, and `toCSV()` in `app.js`.
- Severity colors: tweak `.badge-*` classes in `styles.css`.
