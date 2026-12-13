# Marathi Newspaper DTP Studio (Newspaper Page Designer)

A professional browser-based Marathi Newspaper Desktop Publishing (DTP) Studio built with React, TypeScript, Vite, Tailwind CSS, IndexedDB, and `pdf-lib`.

## Features
- **A3 & A4 Print Dimensions**: Defaults to A3 Portrait (`297 × 420 mm`), with A4 (`210 × 297 mm`), Landscape/Portrait orientation, and adjustable page margins, columns (2–6), independent column width ratios, and gutters.
- **10 Newspaper Page Templates**: Front Page, Editorial Page, Standard News, Photo News, Breaking News, Political News, Special Feature, Advertisement, District News, and Back Page — plus an editable 4-page starter newspaper project.
- **Visual Page Editor**: Drag-and-drop frames, 8-point corner/edge resizing, millimeter rulers, margin/column guides, alignment snap guides, lock/unlock, layer ordering, copy/paste/duplicate, Undo/Redo, zoom, and inline Marathi editing.
- **Devanagari Typography & Linked Flow**: `Noto Serif Devanagari`, `Noto Sans Devanagari`, `Hind`, and `Mukta` with per-role typography controls and multi-frame article overflow linking across pages.
- **Image Upload & Crop**: Device photo upload, interactive crop/pan/zoom modal, fit/fill modes, captions, effective print DPI readout, and IndexedDB asset persistence.
- **IndexedDB AutoSave & JSON Backup**: Automatic local project persistence, multi-project management (create, open, rename, duplicate, delete), and full JSON backup export/restore.
- **Multi-Page PDF & Prepress Export**: Client-side 150/300 DPI PDF export with Bleed (`0/3/5 mm`), vector Crop Marks, and Registration Marks, plus optional server-side Ghostscript CMYK/PDF-X conversion (`server.ts`).

## Run Locally
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

## Build & GitHub Pages Deployment
```bash
npm run build
```
The production static bundle is built to `dist/` with relative paths (`base: './'`) and automatically deployed via `.github/workflows/pages.yml` on push to `main`.
