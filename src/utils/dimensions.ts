import type { Orientation, PageMarginsMm, PageSizeId } from '../types/newspaper';

// CSS logical pixels per millimeter at 96 DPI
export const MM_TO_PX = 96 / 25.4; // ~3.779527559
export const MM_TO_PT = 72 / 25.4; // ~2.834645669
export const PT_TO_PX = 96 / 72; // ~1.333333333

export const PAPER_SIZES_MM: Record<PageSizeId, { width: number; height: number; label: string }> = {
  a3: { width: 297, height: 420, label: 'A3 (297 × 420 mm)' },
  a4: { width: 210, height: 297, label: 'A4 (210 × 297 mm)' },
};

export function getPageDimensionsMm(
  size: PageSizeId,
  orientation: Orientation
): { widthMm: number; heightMm: number } {
  const base = PAPER_SIZES_MM[size];
  if (orientation === 'landscape') {
    return { widthMm: base.height, heightMm: base.width };
  }
  return { widthMm: base.width, heightMm: base.height };
}

export function mmToPx(mm: number): number {
  return mm * MM_TO_PX;
}

export function pxToMm(px: number): number {
  return px / MM_TO_PX;
}

export function roundMm(mm: number): number {
  return Math.round(mm * 10) / 10;
}

export interface ColumnRectMm {
  index: number;
  x: number;
  width: number;
}

export function computePageColumns(
  pageWidthMm: number,
  margins: PageMarginsMm,
  columnCount: number,
  columnGapMm: number,
  weights?: number[]
): ColumnRectMm[] {
  const usableWidth = Math.max(20, pageWidthMm - margins.left - margins.right);
  const totalGaps = Math.max(0, columnCount - 1) * columnGapMm;
  const contentWidth = Math.max(10, usableWidth - totalGaps);

  const normalizedWeights =
    weights && weights.length === columnCount
      ? weights.map((w) => (w > 0 ? w : 1))
      : Array.from({ length: columnCount }, () => 1);
  const weightSum = normalizedWeights.reduce((acc, w) => acc + w, 0) || columnCount;

  const rects: ColumnRectMm[] = [];
  let cursorX = margins.left;
  for (let i = 0; i < columnCount; i++) {
    const colW = (contentWidth * normalizedWeights[i]) / weightSum;
    rects.push({ index: i, x: cursorX, width: colW });
    cursorX += colW + columnGapMm;
  }
  return rects;
}

export function calculateEffectiveDpi(
  naturalWidth: number | undefined,
  naturalHeight: number | undefined,
  frameWidthMm: number,
  frameHeightMm: number
): number | null {
  if (!naturalWidth || !naturalHeight || frameWidthMm <= 0 || frameHeightMm <= 0) {
    return null;
  }
  const widthInches = frameWidthMm / 25.4;
  const heightInches = frameHeightMm / 25.4;
  const dpiX = naturalWidth / widthInches;
  const dpiY = naturalHeight / heightInches;
  return Math.round(Math.min(dpiX, dpiY));
}

export function createId(prefix = 'el'): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`;
}
