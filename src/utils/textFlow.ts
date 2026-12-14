import type { NewspaperElement, NewspaperPage } from '../types/newspaper';
import { MM_TO_PX, PT_TO_PX } from './dimensions';

export interface ArticleFlowResult {
  visibleText: string;
  overflowText: string;
  hasOverflow: boolean;
  /** Non-overlapping intro text rendered beside a top-left/top-right inset image */
  upperText: string;
  /** Remaining visible text rendered in multi-column flow below the inset image */
  lowerText: string;
  /** Detects trailing 1-word orphan/widow stubs or risky splits */
  hasWidowOrphanRisk?: boolean;
  widowOrphanDetail?: string;
}

/**
 * Estimates visual horizontal advance of Devanagari / Latin text in units of base glyphs.
 * Combining matras, halant (virama), anusvara, and nukta add negligible horizontal advance
 * compared to full consonants/vowels.
 */
export function measureVisualUnits(text: string): number {
  let units = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    // Devanagari combining marks: 0900-0902, 093A-093C, 093E-094F (except spacing AA/I/O/AU ~0.35), 0951-0957, 0962-0963, ZWJ/ZWNJ
    if (
      (code >= 0x0900 && code <= 0x0902) ||
      (code >= 0x093a && code <= 0x093c) ||
      (code >= 0x0941 && code <= 0x0948) ||
      code === 0x094d ||
      (code >= 0x0951 && code <= 0x0957) ||
      (code >= 0x0962 && code <= 0x0963) ||
      code === 0x200c ||
      code === 0x200d
    ) {
      units += 0.08;
    } else if (
      code === 0x093e ||
      code === 0x093f ||
      code === 0x0940 ||
      code === 0x0949 ||
      code === 0x094b ||
      code === 0x094c
    ) {
      units += 0.36;
    } else if (code === 0x0020) {
      units += 0.34;
    } else {
      units += 1.0;
    }
  }
  return units;
}

interface LineWrapSlice {
  fittedText: string;
  remainingText: string;
  hasRemaining: boolean;
}

/**
 * Consumes up to `targetLines` wrapped lines from `text` at `unitsPerLine` width
 * cleanly on word/paragraph boundaries without duplicating characters or leaving single-line orphans.
 */
function consumeLines(
  text: string,
  targetLines: number,
  unitsPerLine: number,
  paraGapLines = 0.25
): LineWrapSlice {
  const cleanText = text || '';
  if (!cleanText.trim() || targetLines <= 0) {
    return { fittedText: '', remainingText: cleanText, hasRemaining: Boolean(cleanText.trim()) };
  }

  // Filter out empty blank lines to guarantee clean paragraph blocks without blank gaps
  const paragraphs = cleanText
    .split('\n')
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  let usedLines = 0;
  const visibleParts: string[] = [];
  const overflowParts: string[] = [];
  let overflowing = false;

  for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
    const para = paragraphs[pIdx];
    if (overflowing) {
      overflowParts.push(para);
      continue;
    }

    const words = para.split(/\s+/);
    let currentLineUnits = 0;
    let paraLinesUsed = 1;
    const paraVisibleWords: string[] = [];
    let splitWordIdx = -1;

    for (let wIdx = 0; wIdx < words.length; wIdx++) {
      const word = words[wIdx];
      const wordUnits = measureVisualUnits(word);
      const nextUnits = currentLineUnits === 0 ? wordUnits : currentLineUnits + 0.36 + wordUnits;

      if (nextUnits > unitsPerLine) {
        usedLines += 1;
        paraLinesUsed += 1;
        currentLineUnits = wordUnits;
      } else {
        currentLineUnits = nextUnits;
      }

      if (usedLines >= targetLines) {
        splitWordIdx = wIdx;
        break;
      }
      paraVisibleWords.push(word);
    }

    if (splitWordIdx !== -1) {
      // Orphan guard: if only 1 line of this paragraph fit before splitting, push whole paragraph to next frame/overflow when possible
      if (paraLinesUsed <= 2 && visibleParts.length > 0 && splitWordIdx < Math.min(words.length, 6)) {
        overflowParts.push(para);
      } else {
        if (paraVisibleWords.length > 0) {
          visibleParts.push(paraVisibleWords.join(' '));
        }
        overflowParts.push(words.slice(splitWordIdx).join(' '));
      }
      overflowing = true;
    } else {
      visibleParts.push(paraVisibleWords.join(' '));
      usedLines += 1 + (pIdx < paragraphs.length - 1 ? paraGapLines : 0);
      if (usedLines >= targetLines && pIdx < paragraphs.length - 1) {
        overflowing = true;
      }
    }
  }

  const fittedText = visibleParts.join('\n').trimEnd();
  const remainingText = overflowParts.join('\n').trimStart();
  return {
    fittedText,
    remainingText,
    hasRemaining: remainingText.length > 0,
  };
}

export function detectWidowOrphanStub(text: string, unitsPerLine: number): string | null {
  const paragraphs = (text || '')
    .split('\n')
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length < 7) continue;
    let lineUnits = 0;
    let lineCount = 1;
    let lastLineWords = 0;
    for (const w of words) {
      const wu = measureVisualUnits(w);
      if (lineUnits > 0 && lineUnits + 0.36 + wu > unitsPerLine) {
        lineCount += 1;
        lineUnits = wu;
        lastLineWords = 1;
      } else {
        lineUnits = lineUnits === 0 ? wu : lineUnits + 0.36 + wu;
        lastLineWords += 1;
      }
    }
    if (lineCount >= 3 && lastLineWords === 1 && measureVisualUnits(words[words.length - 1]) < 4.5) {
      return `परिच्छेदाची शेवटची ओळ एका लहान शब्दावर ("${words[words.length - 1]}") संपत आहे.`;
    }
  }
  return null;
}

/**
 * Computes exact non-overlapping text split for an article frame:
 * - Splits into `upperText` (beside inset photo) + `lowerText` (multi-column below)
 * - Splits overflowing prose cleanly into `overflowText` for linked continuation frames.
 */
export function computeArticleTextFlow(
  el: NewspaperElement,
  incomingText?: string
): ArticleFlowResult {
  const article = el.article;
  if (!article) {
    return {
      visibleText: '',
      overflowText: '',
      hasOverflow: false,
      upperText: '',
      lowerText: '',
    };
  }

  const fullText = incomingText !== undefined ? incomingText : article.body;
  if (!fullText || !fullText.trim()) {
    return {
      visibleText: '',
      overflowText: '',
      hasOverflow: false,
      upperText: '',
      lowerText: '',
    };
  }

  const frameWidthPx = Math.max(40, (el.width - el.paddingMm * 2) * MM_TO_PX);
  const frameHeightPx = Math.max(30, (el.height - el.paddingMm * 2) * MM_TO_PX);

  let headerUsedPx = 0;
  if (article.continuationInLabel) {
    headerUsedPx += 16;
  }
  if (article.category && article.showCategory !== false) {
    headerUsedPx += 15;
  }
  if (article.headline) {
    const hlSizePx = article.headlineStyle.fontSizePt * PT_TO_PX;
    const hlLinePx = hlSizePx * article.headlineStyle.lineHeight;
    const unitsPerLine = Math.max(8, Math.floor(frameWidthPx / (hlSizePx * 0.62)));
    const lines = Math.max(1, Math.ceil(measureVisualUnits(article.headline) / unitsPerLine));
    headerUsedPx += lines * hlLinePx + 5;
  }
  if (article.subheadline && article.showSubheadline !== false) {
    const shSizePx = article.subheadlineStyle.fontSizePt * PT_TO_PX;
    const shLinePx = shSizePx * article.subheadlineStyle.lineHeight;
    const unitsPerLine = Math.max(10, Math.floor(frameWidthPx / (shSizePx * 0.6)));
    const lines = Math.max(1, Math.ceil(measureVisualUnits(article.subheadline) / unitsPerLine));
    headerUsedPx += lines * shLinePx + 5;
  }
  if (article.insetImage && article.insetImage.position === 'top-full') {
    const showInsetCap = article.insetImage.showCaption !== false && Boolean(article.insetImage.caption || article.insetImage.credit);
    headerUsedPx += article.insetImage.heightMm * MM_TO_PX + (showInsetCap ? 18 : 6);
  }

  const continuationFooterPx = article.linkedToId && article.continuationOutLabel ? 18 : 0;
  const sourceFooterPx = article.source && article.showSource !== false ? 15 : 0;
  const availableBodyPx = Math.max(24, frameHeightPx - headerUsedPx - continuationFooterPx - sourceFooterPx);

  const fontSizePx = article.bodyStyle.fontSizePt * PT_TO_PX;
  const lineHeightPx = Math.max(10, fontSizePx * article.bodyStyle.lineHeight);
  const paraBeforePx = (article.paragraphSpacingBeforePt ?? 0) * PT_TO_PX;
  const paraAfterPx = (article.paragraphSpacingAfterPt ?? 2.2) * PT_TO_PX;
  const paraGapLines = Math.max(0.05, (paraBeforePx + paraAfterPx) / lineHeightPx);
  const hasByline = Boolean(article.byline && article.showByline !== false);
  const hasDateline = Boolean(article.dateline && article.showDateline !== false);
  const bylineOverheadLines = hasByline ? 1.0 : hasDateline ? 0.4 : 0;

  // Side-by-side non-overlapping flexbox region when insetImage is left/right/center
  const inset = article.insetImage;
  if (inset && inset.position !== 'top-full') {
    const clampedPct = Math.min(50, Math.max(32, inset.widthPct));
    const sideGapPx = 8;
    const textColWidthPx = Math.max(54, frameWidthPx * ((100 - clampedPct) / 100) - sideGapPx);
    const showInsetCap = inset.showCaption !== false && Boolean(inset.caption || inset.credit);
    const insetCaptionPx = showInsetCap ? 16 : 2;
    const insetBlockHeightPx = Math.min(
      availableBodyPx - 16,
      inset.heightMm * MM_TO_PX + insetCaptionPx
    );

    const upperLines = Math.max(
      2,
      Math.floor((insetBlockHeightPx - 2) / lineHeightPx - bylineOverheadLines)
    );
    const upperUnitsPerLine = Math.max(9, textColWidthPx / (fontSizePx * 0.62));
    const upperSlice = consumeLines(fullText, upperLines, upperUnitsPerLine, paraGapLines);

    const remainingHeightPx = Math.max(0, availableBodyPx - insetBlockHeightPx - 6);
    if (remainingHeightPx < lineHeightPx * 1.4 || !upperSlice.hasRemaining) {
      const visibleText = upperSlice.fittedText;
      const stub = detectWidowOrphanStub(visibleText, upperUnitsPerLine);
      return {
        visibleText,
        overflowText: upperSlice.remainingText,
        hasOverflow: upperSlice.hasRemaining,
        upperText: visibleText,
        lowerText: '',
        hasWidowOrphanRisk: Boolean(stub),
        widowOrphanDetail: stub || undefined,
      };
    }

    const cols = Math.max(1, article.columns);
    const gapPx = article.columnGapMm * MM_TO_PX;
    const colWidthPx = Math.max(36, (frameWidthPx - gapPx * (cols - 1)) / cols);
    const lowerLinesPerCol = Math.max(1, Math.floor((remainingHeightPx - 2) / lineHeightPx));
    const lowerTotalLines = lowerLinesPerCol * cols;
    const lowerUnitsPerLine = Math.max(9, colWidthPx / (fontSizePx * 0.62));

    const lowerSlice = consumeLines(upperSlice.remainingText, lowerTotalLines, lowerUnitsPerLine, paraGapLines);
    const visibleText = [upperSlice.fittedText, lowerSlice.fittedText]
      .filter(Boolean)
      .join('\n')
      .trim();
    const stub = detectWidowOrphanStub(lowerSlice.fittedText || visibleText, lowerUnitsPerLine);

    return {
      visibleText,
      overflowText: lowerSlice.remainingText,
      hasOverflow: lowerSlice.hasRemaining,
      upperText: upperSlice.fittedText,
      lowerText: lowerSlice.fittedText,
      hasWidowOrphanRisk: Boolean(stub),
      widowOrphanDetail: stub || undefined,
    };
  }

  // Standard full-height multi-column flow (including when top-full inset image is above)
  const cols = Math.max(1, article.columns);
  const gapPx = article.columnGapMm * MM_TO_PX;
  const colWidthPx = Math.max(36, (frameWidthPx - gapPx * (cols - 1)) / cols);
  const linesPerCol = Math.max(1, Math.floor((availableBodyPx - 2) / lineHeightPx));
  const totalLines = Math.max(2, Math.floor(linesPerCol * cols - bylineOverheadLines));
  const unitsPerLine = Math.max(9, colWidthPx / (fontSizePx * 0.62));

  const slice = consumeLines(fullText, totalLines, unitsPerLine, paraGapLines);
  const stub = detectWidowOrphanStub(slice.fittedText, unitsPerLine);
  return {
    visibleText: slice.fittedText,
    overflowText: slice.remainingText,
    hasOverflow: slice.hasRemaining,
    upperText: '',
    lowerText: slice.fittedText,
    hasWidowOrphanRisk: Boolean(stub),
    widowOrphanDetail: stub || undefined,
  };
}

/**
 * Resolves linked-frame text chains across all pages in a project so every
 * continuation frame receives its exact overflow slice from its upstream frame.
 */
export function resolveProjectArticleFlows(pages: NewspaperPage[]): Map<string, ArticleFlowResult> {
  const elementMap = new Map<string, NewspaperElement>();
  for (const page of pages) {
    for (const el of page.elements) {
      if (el.type === 'article') {
        elementMap.set(el.id, el);
      }
    }
  }

  const results = new Map<string, ArticleFlowResult>();
  const visited = new Set<string>();

  for (const el of elementMap.values()) {
    const hasParent = el.article?.continuedFromId && elementMap.has(el.article.continuedFromId);
    if (hasParent) continue;

    let current: NewspaperElement | undefined = el;
    let incoming: string | undefined = undefined;

    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      const flow = computeArticleTextFlow(current, incoming);
      results.set(current.id, flow);

      const nextId = current.article?.linkedToId;
      if (nextId && elementMap.has(nextId)) {
        incoming = flow.overflowText;
        current = elementMap.get(nextId);
      } else {
        current = undefined;
      }
    }
  }

  for (const el of elementMap.values()) {
    if (!results.has(el.id)) {
      results.set(el.id, computeArticleTextFlow(el));
    }
  }

  return results;
}
