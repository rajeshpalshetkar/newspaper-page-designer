# Newspaper Page Designer

A browser-based newspaper page layout editor MVP for Marathi, Hindi and English editorial workflows.

## Current MVP
- A4/A3 canvas presets
- Editable masthead, edition line and lead headline
- Add news blocks, wide blocks, photo blocks and advertisement blocks
- Editable text directly on the page
- Select a block, change its width or delete it
- Save/load project JSON
- Print dialog export (choose **Save as PDF**)

## Run locally
Open `index.html` in a modern browser. For best Devanagari typography, use an internet connection so Google Fonts can load.

## GitHub Pages
The site is deployed using **GitHub Actions**. In repository Settings → Pages, set Source to **GitHub Actions**. A push to the `main` branch triggers a fresh deployment.

## Roadmap
1. Multi-page issue manager and page thumbnails
2. True drag-and-drop positioning and resize handles
3. Rich text controls, columns and typography panel
4. Image crop/position and reusable ad library
5. Print-ready PDF pipeline with bleed, margins, embedded fonts and CMYK workflow
6. User accounts, cloud projects and subscription backend

## Important
This is an early MVP, not yet a press-certified prepress tool. Browser print-to-PDF does not guarantee 300 DPI, CMYK, bleed or font embedding.
