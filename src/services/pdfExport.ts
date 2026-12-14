import { toCanvas } from 'html-to-image';
import {
  PDFDocument,
  clip,
  endPath,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
} from 'pdf-lib';
import type {
  ImageCrop,
  NewspaperElement,
  NewspaperPage,
  NewspaperProject,
  PrepressExportOptions,
} from '../types/newspaper';
import { MM_TO_PT, computePageColumns, getPageDimensionsMm } from '../utils/dimensions';
import { isPlaceholderImageSrc } from '../utils/samplePhotos';

export interface PrepressServerStatus {
  available: boolean;
  version: string | null;
  capabilities: string[];
}

export async function checkPrepressServerStatus(): Promise<PrepressServerStatus> {
  try {
    const res = await fetch('/api/prepress/status', { method: 'GET' });
    if (!res.ok) {
      return { available: false, version: null, capabilities: [] };
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { available: false, version: null, capabilities: [] };
    }
    const data = await res.json();
    return {
      available: Boolean(data.ghostscriptAvailable),
      version: data.ghostscriptVersion ?? null,
      capabilities: Array.isArray(data.capabilities) ? data.capabilities : [],
    };
  } catch {
    return { available: false, version: null, capabilities: [] };
  }
}

export interface PdfExportProgress {
  stage: 'rendering' | 'assembling' | 'prepress' | 'done';
  currentPage: number;
  totalPages: number;
  message: string;
}

function parseHexToRgb01(hex?: string): { r: number; g: number; b: number } {
  const clean = (hex || '#ffffff').trim();
  const shortMatch = /^#?([0-9a-f]{3})$/i.exec(clean);
  if (shortMatch) {
    const [r, g, b] = shortMatch[1].split('').map((c) => parseInt(c + c, 16) / 255);
    return { r, g, b };
  }
  const match = /^#?([0-9a-f]{6})$/i.exec(clean);
  if (!match) return { r: 0.98, g: 0.98, b: 0.98 };
  const intVal = parseInt(match[1], 16);
  return {
    r: ((intVal >> 16) & 255) / 255,
    g: ((intVal >> 8) & 255) / 255,
    b: (intVal & 255) / 255,
  };
}

async function waitForStageImages(container: HTMLElement): Promise<void> {
  const imgs = Array.from(container.querySelectorAll('img'));
  await Promise.all(
    imgs.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            if (typeof img.decode === 'function') {
              img.decode().then(() => resolve()).catch(() => resolve());
            } else {
              resolve();
            }
            return;
          }
          const done = () => resolve();
          const timer = window.setTimeout(done, 2500);
          img.addEventListener(
            'load',
            () => {
              window.clearTimeout(timer);
              resolve();
            },
            { once: true }
          );
          img.addEventListener(
            'error',
            () => {
              window.clearTimeout(timer);
              resolve();
            },
            { once: true }
          );
        })
    )
  );
}

let cachedFontEmbedCss: string | null = null;
const fontDataUrlCache = new Map<string, string>();

async function fetchAsDataUrl(url: string): Promise<string | null> {
  const cached = fontDataUrlCache.get(url);
  if (cached) return cached;
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    if (dataUrl) {
      fontDataUrlCache.set(url, dataUrl);
    }
    return dataUrl;
  } catch {
    return null;
  }
}

async function inlineCssFontUrls(cssText: string, baseUrl: string): Promise<string> {
  const urlMatches = Array.from(cssText.matchAll(/url\(["']?([^"')]+)["']?\)/g));
  let updated = cssText;
  const uniqueUrls = Array.from(new Set(urlMatches.map((m) => m[1]))).filter(
    (u) => !u.startsWith('data:')
  );

  await Promise.all(
    uniqueUrls.map(async (rawUrl) => {
      let resolvedUrl = rawUrl;
      try {
        resolvedUrl = new URL(rawUrl, baseUrl).href;
      } catch {
        // Keep rawUrl if relative resolution fails
      }
      const dataUrl = await fetchAsDataUrl(resolvedUrl);
      if (dataUrl) {
        updated = updated.split(rawUrl).join(dataUrl);
      }
    })
  );

  return updated;
}

function isRelevantFontRule(cssRuleText: string): boolean {
  const lower = cssRuleText.toLowerCase();
  if (!lower.includes('unicode-range')) return true;
  return lower.includes('0900') || lower.includes('0000-00ff');
}

async function buildSafeFontEmbedCss(): Promise<string> {
  if (cachedFontEmbedCss !== null) {
    return cachedFontEmbedCss;
  }

  const fontCssChunks: string[] = [];
  const externalUrls = new Set<string>();

  const linkNodes = Array.from(
    document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href]')
  );
  for (const link of linkNodes) {
    if (link.href && link.href.includes('fonts.googleapis.com')) {
      externalUrls.add(link.href);
    }
  }

  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const rules = sheet.cssRules;
      if (!rules) continue;
      for (const rule of Array.from(rules)) {
        if (rule.type === CSSRule.FONT_FACE_RULE && isRelevantFontRule(rule.cssText)) {
          const baseHref = sheet.href || window.location.href;
          fontCssChunks.push(await inlineCssFontUrls(rule.cssText, baseHref));
        }
      }
    } catch {
      if (sheet.href) {
        externalUrls.add(sheet.href);
      }
    }
  }

  if (fontCssChunks.length === 0) {
    await Promise.all(
      Array.from(externalUrls).map(async (url) => {
        if (!url.includes('fonts.googleapis.com')) return;
        try {
          const res = await fetch(url, { mode: 'cors' });
          if (!res.ok) return;
          const rawCss = await res.text();
          const blocks = rawCss.match(/@font-face\s*\{[^}]*\}/g) || [];
          const filtered = blocks.filter(isRelevantFontRule).join('\n');
          if (filtered) {
            fontCssChunks.push(await inlineCssFontUrls(filtered, url));
          }
        } catch {
          // Offline or blocked font fetch gracefully falls back to local system Devanagari fonts
        }
      })
    );
  }

  const combined = fontCssChunks.join('\n');
  if (combined) {
    cachedFontEmbedCss = combined;
  }
  return combined;
}

async function renderTextStampPng(
  text: string,
  fontSizePt: number,
  colorHex: string,
  dpi: number
): Promise<{ bytes: Uint8Array; widthPt: number; heightPt: number } | null> {
  const clean = text.trim();
  if (!clean) return null;

  const pxPerPt = Math.max(2, dpi / 72);
  const fontSizePx = fontSizePt * pxPerPt;
  const fontSpec = `600 ${fontSizePx.toFixed(1)}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) return null;
  mCtx.font = fontSpec;
  const textWidthPx = Math.ceil(mCtx.measureText(clean).width);
  const padX = Math.ceil(4 * pxPerPt);
  const padY = Math.ceil(2.5 * pxPerPt);
  const canvasW = Math.max(8, textWidthPx + padX * 2);
  const canvasH = Math.max(8, Math.ceil(fontSizePx * 1.35) + padY * 2);

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvasW, canvasH);
  ctx.font = fontSpec;
  ctx.fillStyle = colorHex;
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, padX, canvasH / 2);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) return null;

  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    widthPt: canvasW / pxPerPt,
    heightPt: canvasH / pxPerPt,
  };
}

async function loadBitmapForPdf(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    const timer = window.setTimeout(() => resolve(null), 3500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img.naturalWidth > 0 && img.naturalHeight > 0 ? img : null);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

async function cropAndEncodePhotoForPdf(
  src: string,
  frameWmm: number,
  frameHmm: number,
  dpi: number,
  fit: 'cover' | 'contain',
  crop?: ImageCrop
): Promise<Uint8Array | null> {
  const img = await loadBitmapForPdf(src);
  if (!img) return null;

  const targetW = Math.max(24, Math.min(3200, Math.round((frameWmm / 25.4) * dpi)));
  const targetH = Math.max(24, Math.min(3200, Math.round((frameHmm / 25.4) * dpi)));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, targetW, targetH);

  const box = crop?.cropBox;
  const sx = box ? box.x * img.naturalWidth : 0;
  const sy = box ? box.y * img.naturalHeight : 0;
  const sw = box ? Math.max(1, box.width * img.naturalWidth) : img.naturalWidth;
  const sh = box ? Math.max(1, box.height * img.naturalHeight) : img.naturalHeight;

  const zoom = Math.max(1, crop?.zoom ?? 1);
  const xPct = (crop?.xPct ?? 50) / 100;
  const yPct = (crop?.yPct ?? 50) / 100;

  const baseScale =
    fit === 'contain' ? Math.min(targetW / sw, targetH / sh) : Math.max(targetW / sw, targetH / sh);
  const scale = baseScale * zoom;
  const dw = sw * scale;
  const dh = sh * scale;
  const dx = (targetW - dw) * xPct;
  const dy = (targetH - dh) * yPct;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.94)
  );
  if (!blob) return null;
  return new Uint8Array(await blob.arrayBuffer());
}

interface PdfRectMetrics {
  pdfX: number;
  pdfY: number;
  pdfW: number;
  pdfH: number;
  mmW: number;
  mmH: number;
}

function domRectToPdfMetrics(
  domRect: DOMRect,
  stageRect: DOMRect,
  trimX: number,
  trimY: number,
  trimW: number,
  trimH: number,
  trimWMm: number,
  trimHMm: number
): PdfRectMetrics {
  const sx = trimW / Math.max(1, stageRect.width);
  const sy = trimH / Math.max(1, stageRect.height);
  const mmPerPxX = trimWMm / Math.max(1, stageRect.width);
  const mmPerPxY = trimHMm / Math.max(1, stageRect.height);
  return {
    pdfX: trimX + (domRect.left - stageRect.left) * sx,
    pdfY: trimY + trimH - (domRect.bottom - stageRect.top) * sy,
    pdfW: domRect.width * sx,
    pdfH: domRect.height * sy,
    mmW: domRect.width * mmPerPxX,
    mmH: domRect.height * mmPerPxY,
  };
}

function drawElementContainerVectors(
  pdfPage: ReturnType<PDFDocument['addPage']>,
  el: NewspaperElement,
  trimX: number,
  trimY: number,
  trimH: number
) {
  const pdfX = trimX + el.x * MM_TO_PT;
  const pdfW = el.width * MM_TO_PT;
  const pdfH = el.height * MM_TO_PT;
  const pdfY = trimY + trimH - (el.y + el.height) * MM_TO_PT;

  if (el.type === 'divider' && el.divider) {
    const d = el.divider;
    const c = parseHexToRgb01(d.color || '#111111');
    const color = rgb(c.r, c.g, c.b);
    const dashArray = d.lineStyle === 'dashed' ? [4, 3] : undefined;
    const thickness = Math.max(0.4, d.thicknessPt);

    if (d.orientation === 'horizontal') {
      const midY = pdfY + pdfH / 2;
      if (d.lineStyle === 'double') {
        pdfPage.drawLine({
          start: { x: pdfX, y: midY + thickness * 0.8 },
          end: { x: pdfX + pdfW, y: midY + thickness * 0.8 },
          thickness: Math.max(0.4, thickness * 0.55),
          color,
        });
        pdfPage.drawLine({
          start: { x: pdfX, y: midY - thickness * 0.8 },
          end: { x: pdfX + pdfW, y: midY - thickness * 0.8 },
          thickness: Math.max(0.4, thickness * 0.55),
          color,
        });
      } else {
        pdfPage.drawLine({
          start: { x: pdfX, y: midY },
          end: { x: pdfX + pdfW, y: midY },
          thickness,
          color,
          dashArray,
        });
      }
    } else {
      const midX = pdfX + pdfW / 2;
      if (d.lineStyle === 'double') {
        pdfPage.drawLine({
          start: { x: midX - thickness * 0.8, y: pdfY },
          end: { x: midX - thickness * 0.8, y: pdfY + pdfH },
          thickness: Math.max(0.4, thickness * 0.55),
          color,
        });
        pdfPage.drawLine({
          start: { x: midX + thickness * 0.8, y: pdfY },
          end: { x: midX + thickness * 0.8, y: pdfY + pdfH },
          thickness: Math.max(0.4, thickness * 0.55),
          color,
        });
      } else {
        pdfPage.drawLine({
          start: { x: midX, y: pdfY },
          end: { x: midX, y: pdfY + pdfH },
          thickness,
          color,
          dashArray,
        });
      }
    }
    return;
  }

  if (el.backgroundColor && el.backgroundColor !== 'transparent') {
    const bg = parseHexToRgb01(el.backgroundColor);
    pdfPage.drawRectangle({
      x: pdfX,
      y: pdfY,
      width: pdfW,
      height: pdfH,
      color: rgb(bg.r, bg.g, bg.b),
    });
  }

  if (el.type === 'running-header' && el.runningHeader?.showBottomRule) {
    pdfPage.drawLine({
      start: { x: pdfX, y: pdfY },
      end: { x: pdfX + pdfW, y: pdfY },
      thickness: 1.1,
      color: rgb(0.07, 0.07, 0.07),
    });
  }

  if (el.borderStyle !== 'none' && el.borderWidth > 0) {
    const bc = parseHexToRgb01(el.borderColor || '#cbd5e1');
    const borderW = Math.max(0.4, el.borderWidth * 0.75);
    const dashArray = el.borderStyle === 'dashed' ? [4, 3] : undefined;
    pdfPage.drawRectangle({
      x: pdfX,
      y: pdfY,
      width: pdfW,
      height: pdfH,
      borderColor: rgb(bc.r, bc.g, bc.b),
      borderWidth: borderW,
      borderDashArray: dashArray,
    });
    if (el.borderStyle === 'double') {
      const inset = borderW + 1.8;
      if (pdfW > inset * 2 && pdfH > inset * 2) {
        pdfPage.drawRectangle({
          x: pdfX + inset,
          y: pdfY + inset,
          width: pdfW - inset * 2,
          height: pdfH - inset * 2,
          borderColor: rgb(bc.r, bc.g, bc.b),
          borderWidth: Math.max(0.4, borderW * 0.7),
        });
      }
    }
  }
}

export async function exportNewspaperToPdf(
  project: NewspaperProject,
  pagesToExport: NewspaperPage[],
  renderPageElement: (
    page: NewspaperPage,
    layerMode?: 'all' | 'text-only'
  ) => Promise<HTMLElement>,
  options: PrepressExportOptions,
  onProgress?: (progress: PdfExportProgress) => void
): Promise<{
  blob: Blob;
  filename: string;
  usedServerPrepress: boolean;
  fileSizeBytes: number;
}> {
  await document.fonts.ready;
  const fontEmbedCSS = await buildSafeFontEmbedCss();

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(project.newspaperTitle || project.name);
  pdfDoc.setSubject(
    options.exportMode === 'digital'
      ? 'Digital Newspaper Edition'
      : 'Newspaper DTP Print-Ready Layout'
  );
  pdfDoc.setCreator('Newspaper Page Designer Studio');
  pdfDoc.setProducer('Newspaper Page Designer Hybrid Vector + Text PDF Engine');

  const { widthMm: trimWMm, heightMm: trimHMm } = getPageDimensionsMm(
    options.pageSize,
    options.orientation
  );
  const bleedMm = options.exportMode === 'digital' ? 0 : options.bleedMm;
  const hasMarks =
    options.exportMode !== 'digital' &&
    (options.cropMarks || options.registrationMarks || options.printSlug);
  const slugExtraMm = hasMarks ? 10 : 0;

  const totalWMm = trimWMm + bleedMm * 2 + slugExtraMm * 2;
  const totalHMm = trimHMm + bleedMm * 2 + slugExtraMm * 2;

  const trimW = trimWMm * MM_TO_PT;
  const trimH = trimHMm * MM_TO_PT;
  const bleedPt = bleedMm * MM_TO_PT;
  const slugPt = slugExtraMm * MM_TO_PT;

  const pixelRatio = options.dpi / 96;

  for (let i = 0; i < pagesToExport.length; i++) {
    const pageData = pagesToExport[i];
    onProgress?.({
      stage: 'rendering',
      currentPage: i + 1,
      totalPages: pagesToExport.length,
      message: `पान ${pageData.pageNumber} (${options.dpi} DPI Vector + Text) तयार होत आहे…`,
    });

    // Pass 1: Render full stage briefly to measure exact DOM layout rectangles & image frames
    const measureStage = await renderPageElement(pageData, 'all');
    await waitForStageImages(measureStage);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    const stageRect = measureStage.getBoundingClientRect();

    const mediaW = totalWMm * MM_TO_PT;
    const mediaH = totalHMm * MM_TO_PT;
    const pdfPage = pdfDoc.addPage([mediaW, mediaH]);

    const trimX = slugPt + bleedPt;
    const trimY = slugPt + bleedPt;

    pdfPage.setMediaBox(0, 0, mediaW, mediaH);
    pdfPage.setBleedBox(slugPt, slugPt, trimW + bleedPt * 2, trimH + bleedPt * 2);
    pdfPage.setTrimBox(trimX, trimY, trimW, trimH);

    // Layer 1: Crisp Vector Page Base covering entire BleedBox
    const pageBgHex = pageData.backgroundColor || '#ffffff';
    const bgColor = parseHexToRgb01(pageBgHex);
    pdfPage.drawRectangle({
      x: slugPt,
      y: slugPt,
      width: trimW + bleedPt * 2,
      height: trimH + bleedPt * 2,
      color: rgb(bgColor.r, bgColor.g, bgColor.b),
    });

    // Layer 2: Vector Page Column Rules (if enabled)
    if (pageData.showColumnRules) {
      const cols = computePageColumns(
        trimWMm,
        pageData.marginsMm,
        pageData.columnCount,
        pageData.columnGapMm,
        pageData.columnWeights
      );
      const rc = parseHexToRgb01(pageData.columnRuleColor || '#cbd5e1');
      const ruleTopMm = pageData.marginsMm.top + 16;
      const ruleBottomMm = trimHMm - pageData.marginsMm.bottom - 2;
      for (const col of cols.slice(0, -1)) {
        const ruleX = trimX + (col.x + col.width + pageData.columnGapMm / 2) * MM_TO_PT;
        pdfPage.drawLine({
          start: { x: ruleX, y: trimY + trimH - ruleTopMm * MM_TO_PT },
          end: { x: ruleX, y: trimY + trimH - ruleBottomMm * MM_TO_PT },
          thickness: 0.55,
          color: rgb(rc.r, rc.g, rc.b),
          opacity: 0.65,
        });
      }
    }

    // Collect measured sub-rects from live stage
    const subRects = Array.from(measureStage.querySelectorAll<HTMLElement>('[data-pdf-rect]'));
    const imageFrameByElementId = new Map<string, PdfRectMetrics>();
    const insetFrameByElementId = new Map<string, PdfRectMetrics>();
    const vectorSubNodes: Array<{
      kind: string;
      metrics: PdfRectMetrics;
      bgHex?: string;
      colorHex?: string;
    }> = [];

    for (const node of subRects) {
      const kind = node.dataset.pdfRect || '';
      const metrics = domRectToPdfMetrics(
        node.getBoundingClientRect(),
        stageRect,
        trimX,
        trimY,
        trimW,
        trimH,
        trimWMm,
        trimHMm
      );
      if (metrics.pdfW <= 0.5 || metrics.pdfH <= 0.5) continue;

      if (kind === 'image-frame' && node.dataset.pdfElementId) {
        imageFrameByElementId.set(node.dataset.pdfElementId, metrics);
      } else if (kind === 'inset-frame' && node.dataset.pdfElementId) {
        insetFrameByElementId.set(node.dataset.pdfElementId, metrics);
      } else {
        vectorSubNodes.push({
          kind,
          metrics,
          bgHex: node.dataset.pdfBg,
          colorHex: node.dataset.pdfColor,
        });
      }
    }

    // Layer 3: Elements in zIndex order — Vector backgrounds, borders, dividers & Clipped High-Res Photos
    const sortedElements = [...pageData.elements].sort((a, b) => a.zIndex - b.zIndex);
    for (const el of sortedElements) {
      drawElementContainerVectors(pdfPage, el, trimX, trimY, trimH);

      // Direct Photo Embedding for standalone Image Frames
      if (
        el.type === 'image' &&
        el.image &&
        !el.image.isPlaceholder &&
        !isPlaceholderImageSrc(el.image.src)
      ) {
        const m = imageFrameByElementId.get(el.id);
        if (m) {
          try {
            const jpgBytes = await cropAndEncodePhotoForPdf(
              el.image.src,
              m.mmW,
              m.mmH,
              options.dpi,
              el.image.fit,
              el.image.crop
            );
            if (jpgBytes) {
              const embedded = await pdfDoc.embedJpg(jpgBytes);
              pdfPage.pushOperators(
                pushGraphicsState(),
                rectangle(m.pdfX, m.pdfY, m.pdfW, m.pdfH),
                clip(),
                endPath()
              );
              pdfPage.drawImage(embedded, {
                x: m.pdfX,
                y: m.pdfY,
                width: m.pdfW,
                height: m.pdfH,
              });
              pdfPage.pushOperators(popGraphicsState());
            }
          } catch {
            // Skip unreadable image gracefully without aborting page export
          }
        }
      }

      // Direct Photo Embedding for Article Inset Photos
      if (
        el.type === 'article' &&
        el.article?.insetImage &&
        !el.article.insetImage.isPlaceholder &&
        !isPlaceholderImageSrc(el.article.insetImage.src)
      ) {
        const inset = el.article.insetImage;
        const m = insetFrameByElementId.get(el.id);
        if (m) {
          try {
            const jpgBytes = await cropAndEncodePhotoForPdf(
              inset.src,
              m.mmW,
              m.mmH,
              options.dpi,
              inset.fit
            );
            if (jpgBytes) {
              const embedded = await pdfDoc.embedJpg(jpgBytes);
              pdfPage.pushOperators(
                pushGraphicsState(),
                rectangle(m.pdfX, m.pdfY, m.pdfW, m.pdfH),
                clip(),
                endPath()
              );
              pdfPage.drawImage(embedded, {
                x: m.pdfX,
                y: m.pdfY,
                width: m.pdfW,
                height: m.pdfH,
              });
              pdfPage.pushOperators(popGraphicsState());
            }
          } catch {
            // Skip unreadable inset photo gracefully
          }
        }
      }
    }

    // Draw vector sub-shapes (masthead black strip, running-header circle/pill, placeholder frames, ad dividers)
    for (const sub of vectorSubNodes) {
      const { kind, metrics: m, bgHex, colorHex } = sub;
      if (kind === 'masthead-bar' || kind === 'rh-title') {
        const c = parseHexToRgb01(bgHex || '#111111');
        pdfPage.drawRectangle({
          x: m.pdfX,
          y: m.pdfY,
          width: m.pdfW,
          height: m.pdfH,
          color: rgb(c.r, c.g, c.b),
        });
      } else if (kind === 'rh-circle') {
        const c = parseHexToRgb01(bgHex || '#171717');
        const radius = Math.min(m.pdfW, m.pdfH) / 2;
        pdfPage.drawCircle({
          x: m.pdfX + m.pdfW / 2,
          y: m.pdfY + m.pdfH / 2,
          size: radius,
          color: rgb(c.r, c.g, c.b),
        });
      } else if (kind === 'placeholder-box') {
        pdfPage.drawRectangle({
          x: m.pdfX,
          y: m.pdfY,
          width: m.pdfW,
          height: m.pdfH,
          color: rgb(0.973, 0.98, 0.988),
          borderColor: rgb(0.58, 0.639, 0.722),
          borderWidth: 0.75,
          borderDashArray: [4, 3],
        });
      } else if (kind === 'ad-divider') {
        const c = parseHexToRgb01(colorHex || '#b45309');
        pdfPage.drawLine({
          start: { x: m.pdfX, y: m.pdfY + m.pdfH },
          end: { x: m.pdfX + m.pdfW, y: m.pdfY + m.pdfH },
          thickness: 0.75,
          color: rgb(c.r, c.g, c.b),
        });
      }
    }

    // Layer 4: Lossless Transparent PNG Devanagari Typography Overlay (1:1 Chromium/HarfBuzz shaping)
    const textStage = await renderPageElement(pageData, 'text-only');
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    const textCanvas = await toCanvas(textStage, {
      pixelRatio,
      cacheBust: false,
      skipFonts: true,
      fontEmbedCSS,
    });

    const pngDataUrl = textCanvas.toDataURL('image/png');
    const pngBytes = await fetch(pngDataUrl).then((r) => r.arrayBuffer());
    const embeddedTextPng = await pdfDoc.embedPng(pngBytes);

    pdfPage.drawImage(embeddedTextPng, {
      x: trimX,
      y: trimY,
      width: trimW,
      height: trimH,
    });

    // Subtle trim hairline in Digital Proof mode
    if (options.exportMode === 'digital') {
      pdfPage.drawRectangle({
        x: trimX,
        y: trimY,
        width: trimW,
        height: trimH,
        borderColor: rgb(0.88, 0.9, 0.93),
        borderWidth: 0.35,
      });
    }

    // Optional clean footer page indicator (embedded lossless PNG strip — no unembedded fonts)
    if (options.includeHeaderFooterNumbers) {
      const footerStamp = await renderTextStampPng(
        `Page ${pageData.pageNumber} / ${pagesToExport.length}`,
        7.5,
        '#475569',
        options.dpi
      );
      if (footerStamp) {
        const footerImg = await pdfDoc.embedPng(footerStamp.bytes);
        pdfPage.drawImage(footerImg, {
          x: trimX + trimW - footerStamp.widthPt - 6,
          y: trimY + 4,
          width: footerStamp.widthPt,
          height: footerStamp.heightPt,
        });
      }
    }

    // Vector Crop Marks outside TrimBox
    if (options.cropMarks && options.exportMode !== 'digital') {
      const markLen = 6 * MM_TO_PT;
      const offset = Math.max(2 * MM_TO_PT, bleedPt + 1.5);
      const stroke = rgb(0, 0, 0);
      const t = 0.45;

      pdfPage.drawLine({
        start: { x: trimX - offset - markLen, y: trimY },
        end: { x: trimX - offset, y: trimY },
        thickness: t,
        color: stroke,
      });
      pdfPage.drawLine({
        start: { x: trimX, y: trimY - offset - markLen },
        end: { x: trimX, y: trimY - offset },
        thickness: t,
        color: stroke,
      });
      pdfPage.drawLine({
        start: { x: trimX + trimW + offset, y: trimY },
        end: { x: trimX + trimW + offset + markLen, y: trimY },
        thickness: t,
        color: stroke,
      });
      pdfPage.drawLine({
        start: { x: trimX + trimW, y: trimY - offset - markLen },
        end: { x: trimX + trimW, y: trimY - offset },
        thickness: t,
        color: stroke,
      });
      pdfPage.drawLine({
        start: { x: trimX - offset - markLen, y: trimY + trimH },
        end: { x: trimX - offset, y: trimY + trimH },
        thickness: t,
        color: stroke,
      });
      pdfPage.drawLine({
        start: { x: trimX, y: trimY + trimH + offset },
        end: { x: trimX, y: trimY + trimH + offset + markLen },
        thickness: t,
        color: stroke,
      });
      pdfPage.drawLine({
        start: { x: trimX + trimW + offset, y: trimY + trimH },
        end: { x: trimX + trimW + offset + markLen, y: trimY + trimH },
        thickness: t,
        color: stroke,
      });
      pdfPage.drawLine({
        start: { x: trimX + trimW, y: trimY + trimH + offset },
        end: { x: trimX + trimW, y: trimY + trimH + offset + markLen },
        thickness: t,
        color: stroke,
      });
    }

    // Vector Registration Marks
    if (options.registrationMarks && options.exportMode !== 'digital') {
      const r = 2.2 * MM_TO_PT;
      const cross = 3.6 * MM_TO_PT;
      const positions = [
        { cx: trimX + trimW / 2, cy: slugPt / 2 },
        { cx: trimX + trimW / 2, cy: mediaH - slugPt / 2 },
        { cx: slugPt / 2, cy: trimY + trimH / 2 },
        { cx: mediaW - slugPt / 2, cy: trimY + trimH / 2 },
      ];
      for (const pos of positions) {
        pdfPage.drawCircle({
          x: pos.cx,
          y: pos.cy,
          size: r,
          borderColor: rgb(0, 0, 0),
          borderWidth: 0.45,
        });
        pdfPage.drawLine({
          start: { x: pos.cx - cross, y: pos.cy },
          end: { x: pos.cx + cross, y: pos.cy },
          thickness: 0.4,
          color: rgb(0, 0, 0),
        });
        pdfPage.drawLine({
          start: { x: pos.cx, y: pos.cy - cross },
          end: { x: pos.cx, y: pos.cy + cross },
          thickness: 0.4,
          color: rgb(0, 0, 0),
        });
      }
    }

    // Print Slug outside TrimBox (embedded lossless PNG strip — crisp & Ghostscript-safe)
    if (options.printSlug && slugExtraMm > 0) {
      const slugInfo = `${options.pageSize.toUpperCase()} ${options.orientation.toUpperCase()} (${trimWMm}x${trimHMm}mm) | Bleed: ${bleedMm}mm | ${options.dpi} DPI | Page ${pageData.pageNumber}/${pagesToExport.length}`;
      const slugStamp = await renderTextStampPng(slugInfo, 6.8, '#334155', options.dpi);
      if (slugStamp) {
        const slugImg = await pdfDoc.embedPng(slugStamp.bytes);
        pdfPage.drawImage(slugImg, {
          x: trimX,
          y: 2.6 * MM_TO_PT,
          width: slugStamp.widthPt,
          height: slugStamp.heightPt,
        });
      }
    }
  }

  onProgress?.({
    stage: 'assembling',
    currentPage: pagesToExport.length,
    totalPages: pagesToExport.length,
    message: 'PDF दस्तऐवज तयार होत आहे…',
  });

  const pdfBytes = await pdfDoc.save();
  const baseBlob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const safeName =
    (project.newspaperTitle || project.name || 'newspaper')
      .replace(/[^\p{L}\p{N}_-]+/gu, '-')
      .replace(/^-+|-+$/g, '') || 'newspaper-issue';

  if (options.colorMode === 'cmyk-server') {
    onProgress?.({
      stage: 'prepress',
      currentPage: pagesToExport.length,
      totalPages: pagesToExport.length,
      message: 'सर्व्हर Ghostscript CMYK Prepress रूपांतरण सुरू आहे…',
    });

    const formData = new FormData();
    formData.append('pdf', baseBlob, `${safeName}.pdf`);
    formData.append('colorMode', 'cmyk');
    formData.append('pdfx', options.pdfxMode ? 'true' : 'false');

    const res = await fetch('/api/prepress/convert', {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || 'Server CMYK prepress conversion failed.');
    }
    const cmykBlob = await res.blob();
    onProgress?.({
      stage: 'done',
      currentPage: pagesToExport.length,
      totalPages: pagesToExport.length,
      message: 'CMYK Prepress PDF तयार झाले!',
    });
    return {
      blob: cmykBlob,
      filename: `${safeName}-${options.pageSize}-${options.orientation}-CMYK-${options.dpi}dpi.pdf`,
      usedServerPrepress: true,
      fileSizeBytes: cmykBlob.size,
    };
  }

  onProgress?.({
    stage: 'done',
    currentPage: pagesToExport.length,
    totalPages: pagesToExport.length,
    message: 'PDF तयार झाले!',
  });

  const modeTag = options.exportMode === 'digital' ? 'digital' : 'print';
  return {
    blob: baseBlob,
    filename: `${safeName}-${options.pageSize}-${options.orientation}-${modeTag}-${options.dpi}dpi.pdf`,
    usedServerPrepress: false,
    fileSizeBytes: baseBlob.size,
  };
}
