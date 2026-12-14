import { toCanvas } from 'html-to-image';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { NewspaperPage, NewspaperProject, PrepressExportOptions } from '../types/newspaper';
import { MM_TO_PT, getPageDimensionsMm } from '../utils/dimensions';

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
  const match = /^#?([0-9a-f]{6})$/i.exec(clean);
  if (!match) return { r: 1, g: 1, b: 1 };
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

export async function exportNewspaperToPdf(
  project: NewspaperProject,
  pagesToExport: NewspaperPage[],
  renderPageElement: (page: NewspaperPage) => Promise<HTMLElement>,
  options: PrepressExportOptions,
  onProgress?: (progress: PdfExportProgress) => void
): Promise<{
  blob: Blob;
  filename: string;
  usedServerPrepress: boolean;
  fileSizeBytes: number;
}> {
  await document.fonts.ready;

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(project.newspaperTitle || project.name);
  pdfDoc.setSubject(
    options.exportMode === 'digital'
      ? 'Digital Newspaper Edition'
      : 'Newspaper DTP Print-Ready Layout'
  );
  pdfDoc.setCreator('Newspaper Page Designer Studio');
  pdfDoc.setProducer('Newspaper Page Designer PDF Engine');

  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);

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
  const jpegQuality =
    options.jpegQuality ?? (options.exportMode === 'digital' ? 0.84 : 0.96);

  for (let i = 0; i < pagesToExport.length; i++) {
    const pageData = pagesToExport[i];
    onProgress?.({
      stage: 'rendering',
      currentPage: i + 1,
      totalPages: pagesToExport.length,
      message: `पान ${pageData.pageNumber} (${options.dpi} DPI) रेंडर होत आहे…`,
    });

    const stageNode = await renderPageElement(pageData);
    await waitForStageImages(stageNode);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    const pageBgHex = pageData.backgroundColor || '#ffffff';
    const canvas = await toCanvas(stageNode, {
      pixelRatio,
      backgroundColor: pageBgHex,
      cacheBust: false,
      skipFonts: false,
    });

    const jpegDataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
    const jpegBytes = await fetch(jpegDataUrl).then((r) => r.arrayBuffer());
    const embeddedImage = await pdfDoc.embedJpg(jpegBytes);

    const mediaW = totalWMm * MM_TO_PT;
    const mediaH = totalHMm * MM_TO_PT;
    const pdfPage = pdfDoc.addPage([mediaW, mediaH]);

    const trimX = slugPt + bleedPt;
    const trimY = slugPt + bleedPt;

    // Set MediaBox, BleedBox, and TrimBox in points without stretching artwork into bleed
    pdfPage.setMediaBox(0, 0, mediaW, mediaH);
    pdfPage.setBleedBox(slugPt, slugPt, trimW + bleedPt * 2, trimH + bleedPt * 2);
    pdfPage.setTrimBox(trimX, trimY, trimW, trimH);

    // Clean vector paper base covering the entire BleedBox so bleed margin stays undistorted
    const bgColor = parseHexToRgb01(pageBgHex);
    pdfPage.drawRectangle({
      x: slugPt,
      y: slugPt,
      width: trimW + bleedPt * 2,
      height: trimH + bleedPt * 2,
      color: rgb(bgColor.r, bgColor.g, bgColor.b),
    });

    // Draw the exact trim artwork cleanly at TrimBox coordinates (1:1 aspect ratio)
    pdfPage.drawImage(embeddedImage, {
      x: trimX,
      y: trimY,
      width: trimW,
      height: trimH,
    });

    // Subtle vector trim frame border when digital proof or clean edge requested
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

    // Optional clean footer page indicator
    if (options.includeHeaderFooterNumbers) {
      pdfPage.drawText(`Page ${pageData.pageNumber} / ${pagesToExport.length}`, {
        x: trimX + trimW - 64,
        y: trimY + 6,
        size: 7.5,
        font: helvetica,
        color: rgb(0.35, 0.35, 0.35),
      });
    }

    // Vector Crop Marks outside TrimBox
    if (options.cropMarks && options.exportMode !== 'digital') {
      const markLen = 6 * MM_TO_PT;
      const offset = Math.max(2 * MM_TO_PT, bleedPt + 1.5);
      const stroke = rgb(0, 0, 0);
      const t = 0.45;

      // Bottom-left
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
      // Bottom-right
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
      // Top-left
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
      // Top-right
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

    // Print Slug outside TrimBox
    if (options.printSlug && slugExtraMm > 0) {
      const slugInfo = `${options.pageSize.toUpperCase()} ${options.orientation.toUpperCase()} (${trimWMm}x${trimHMm}mm) | Bleed: ${bleedMm}mm | ${options.dpi} DPI | Page ${pageData.pageNumber}/${pagesToExport.length}`;
      pdfPage.drawText(slugInfo, {
        x: trimX,
        y: 3.5 * MM_TO_PT,
        size: 6.5,
        font: helvetica,
        color: rgb(0.2, 0.2, 0.2),
      });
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
