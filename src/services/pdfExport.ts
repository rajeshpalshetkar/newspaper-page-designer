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

export async function exportNewspaperToPdf(
  project: NewspaperProject,
  pagesToExport: NewspaperPage[],
  renderPageElement: (page: NewspaperPage) => Promise<HTMLElement>,
  options: PrepressExportOptions,
  onProgress?: (progress: PdfExportProgress) => void
): Promise<{ blob: Blob; filename: string; usedServerPrepress: boolean }> {
  await document.fonts.ready;

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(project.newspaperTitle || project.name);
  pdfDoc.setSubject('Newspaper DTP Print Layout');
  pdfDoc.setCreator('Newspaper Page Designer Studio');
  pdfDoc.setProducer('Newspaper Page Designer PDF Engine');

  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const { widthMm: trimWMm, heightMm: trimHMm } = getPageDimensionsMm(
    options.pageSize,
    options.orientation
  );
  const bleedMm = options.bleedMm;
  const slugExtraMm = options.cropMarks || options.registrationMarks || options.printSlug ? 10 : 0;

  const totalWMm = trimWMm + bleedMm * 2 + slugExtraMm * 2;
  const totalHMm = trimHMm + bleedMm * 2 + slugExtraMm * 2;

  const trimW = trimWMm * MM_TO_PT;
  const trimH = trimHMm * MM_TO_PT;
  const bleedPt = bleedMm * MM_TO_PT;
  const slugPt = slugExtraMm * MM_TO_PT;

  // Compute safe pixelRatio so A3/A4 yields true 150 or 300 DPI without exceeding browser limits
  const pixelRatio = options.dpi / 96;

  for (let i = 0; i < pagesToExport.length; i++) {
    const pageData = pagesToExport[i];
    onProgress?.({
      stage: 'rendering',
      currentPage: i + 1,
      totalPages: pagesToExport.length,
      message: `पान ${pageData.pageNumber} (${options.dpi} DPI) रेंडर होत आहे…`,
    });

    const stageNode = await renderPageElement(pageData);
    // Allow layout & images inside offscreen node to settle
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    const canvas = await toCanvas(stageNode, {
      pixelRatio,
      backgroundColor: pageData.backgroundColor || '#ffffff',
      cacheBust: false,
      skipFonts: false,
    });

    const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.96);
    const jpegBytes = await fetch(jpegDataUrl).then((r) => r.arrayBuffer());
    const embeddedImage = await pdfDoc.embedJpg(jpegBytes);

    const pdfPage = pdfDoc.addPage([totalWMm * MM_TO_PT, totalHMm * MM_TO_PT]);

    const trimX = slugPt + bleedPt;
    const trimY = slugPt + bleedPt;

    // Set PDF TrimBox and BleedBox accurately in points
    pdfPage.setBleedBox(slugPt, slugPt, trimW + bleedPt * 2, trimH + bleedPt * 2);
    pdfPage.setTrimBox(trimX, trimY, trimW, trimH);

    // Draw the newspaper artwork spanning the trim + bleed area
    pdfPage.drawImage(embeddedImage, {
      x: slugPt,
      y: slugPt,
      width: trimW + bleedPt * 2,
      height: trimH + bleedPt * 2,
    });

    // Optional clean footer page indicator if enabled and not already visible
    if (options.includeHeaderFooterNumbers) {
      const footerText = `${project.newspaperTitle} · पान ${pageData.pageNumber} / ${pagesToExport.length}`;
      pdfPage.drawText(`Page ${pageData.pageNumber} of ${pagesToExport.length}`, {
        x: trimX + trimW - 72,
        y: trimY + 8,
        size: 7,
        font: helvetica,
        color: rgb(0.35, 0.35, 0.35),
      });
      void footerText;
    }

    // Draw vector Crop Marks outside TrimBox
    if (options.cropMarks) {
      const markLen = 6 * MM_TO_PT;
      const offset = Math.max(2 * MM_TO_PT, bleedPt + 1.5);
      const stroke = rgb(0, 0, 0);
      const t = 0.45;

      // Bottom-left
      pdfPage.drawLine({ start: { x: trimX - offset - markLen, y: trimY }, end: { x: trimX - offset, y: trimY }, thickness: t, color: stroke });
      pdfPage.drawLine({ start: { x: trimX, y: trimY - offset - markLen }, end: { x: trimX, y: trimY - offset }, thickness: t, color: stroke });
      // Bottom-right
      pdfPage.drawLine({ start: { x: trimX + trimW + offset, y: trimY }, end: { x: trimX + trimW + offset + markLen, y: trimY }, thickness: t, color: stroke });
      pdfPage.drawLine({ start: { x: trimX + trimW, y: trimY - offset - markLen }, end: { x: trimX + trimW, y: trimY - offset }, thickness: t, color: stroke });
      // Top-left
      pdfPage.drawLine({ start: { x: trimX - offset - markLen, y: trimY + trimH }, end: { x: trimX - offset, y: trimY + trimH }, thickness: t, color: stroke });
      pdfPage.drawLine({ start: { x: trimX, y: trimY + trimH + offset }, end: { x: trimX, y: trimY + trimH + offset + markLen }, thickness: t, color: stroke });
      // Top-right
      pdfPage.drawLine({ start: { x: trimX + trimW + offset, y: trimY + trimH }, end: { x: trimX + trimW + offset + markLen, y: trimY + trimH }, thickness: t, color: stroke });
      pdfPage.drawLine({ start: { x: trimX + trimW, y: trimY + trimH + offset }, end: { x: trimX + trimW, y: trimY + trimH + offset + markLen }, thickness: t, color: stroke });
    }

    // Draw vector Registration Marks
    if (options.registrationMarks) {
      const r = 2.2 * MM_TO_PT;
      const cross = 3.6 * MM_TO_PT;
      const positions = [
        { cx: trimX + trimW / 2, cy: slugPt / 2 },
        { cx: trimX + trimW / 2, cy: totalHMm * MM_TO_PT - slugPt / 2 },
        { cx: slugPt / 2, cy: trimY + trimH / 2 },
        { cx: totalWMm * MM_TO_PT - slugPt / 2, cy: trimY + trimH / 2 },
      ];
      for (const pos of positions) {
        pdfPage.drawCircle({ x: pos.cx, y: pos.cy, size: r, borderColor: rgb(0, 0, 0), borderWidth: 0.45 });
        pdfPage.drawLine({ start: { x: pos.cx - cross, y: pos.cy }, end: { x: pos.cx + cross, y: pos.cy }, thickness: 0.4, color: rgb(0, 0, 0) });
        pdfPage.drawLine({ start: { x: pos.cx, y: pos.cy - cross }, end: { x: pos.cx, y: pos.cy + cross }, thickness: 0.4, color: rgb(0, 0, 0) });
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
  const safeName = (project.newspaperTitle || project.name || 'newspaper')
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
      filename: `${safeName}-${options.pageSize}-CMYK-${options.dpi}dpi.pdf`,
      usedServerPrepress: true,
    };
  }

  onProgress?.({
    stage: 'done',
    currentPage: pagesToExport.length,
    totalPages: pagesToExport.length,
    message: 'PDF तयार झाले!',
  });

  return {
    blob: baseBlob,
    filename: `${safeName}-${options.pageSize}-${options.dpi}dpi.pdf`,
    usedServerPrepress: false,
  };
}
