import type { NewspaperElement, NewspaperPage } from '../types/newspaper';
import { MM_TO_PX, PT_TO_PX } from './dimensions';

export interface ArticleFlowResult {
  visibleText: string;
  overflowText: string;
  hasOverflow: boolean;
}

/**
 * Computes exact text split for an article frame so overflowing Marathi prose
 * can continue seamlessly into a linked continuation frame (same page or another page)
 * without losing a single character.
 */
export function computeArticleTextFlow(
  el: NewspaperElement,
  incomingText?: string
): ArticleFlowResult {
  const article = el.article;
  if (!article) {
    return { visibleText: '', overflowText: '', hasOverflow: false };
  }

  const fullText = incomingText !== undefined ? incomingText : article.body;
  if (!fullText) {
    return { visibleText: '', overflowText: '', hasOverflow: false };
  }

  // Approximate available body box height in px
  const frameWidthPx = Math.max(40, (el.width - el.paddingMm * 2) * MM_TO_PX);
  const frameHeightPx = Math.max(30, (el.height - el.paddingMm * 2) * MM_TO_PX);

  let headerUsedPx = 0;
  if (article.continuationInLabel) {
    headerUsedPx += 18;
  }
  if (article.headline) {
    const hlSizePx = article.headlineStyle.fontSizePt * PT_TO_PX;
    const hlLinePx = hlSizePx * article.headlineStyle.lineHeight;
    const charsPerLine = Math.max(8, Math.floor(frameWidthPx / (hlSizePx * 0.5)));
    const lines = Math.max(1, Math.ceil(article.headline.length / charsPerLine));
    headerUsedPx += lines * hlLinePx + 6;
  }
  if (article.subheadline) {
    const shSizePx = article.subheadlineStyle.fontSizePt * PT_TO_PX;
    const shLinePx = shSizePx * article.subheadlineStyle.lineHeight;
    const charsPerLine = Math.max(10, Math.floor(frameWidthPx / (shSizePx * 0.5)));
    const lines = Math.max(1, Math.ceil(article.subheadline.length / charsPerLine));
    headerUsedPx += lines * shLinePx + 6;
  }
  if (article.byline) {
    headerUsedPx += article.bylineStyle.fontSizePt * PT_TO_PX * 1.4 + 4;
  }
  if (article.insetImage && article.insetImage.position === 'top-full') {
    headerUsedPx += article.insetImage.heightMm * MM_TO_PX + 8;
  }

  const continuationFooterPx = article.linkedToId && article.continuationOutLabel ? 18 : 0;
  const bodyHeightPx = Math.max(24, frameHeightPx - headerUsedPx - continuationFooterPx);

  const cols = Math.max(1, article.columns);
  const gapPx = article.columnGapMm * MM_TO_PX;
  const colWidthPx = Math.max(36, (frameWidthPx - gapPx * (cols - 1)) / cols);

  const fontSizePx = article.bodyStyle.fontSizePt * PT_TO_PX;
  const lineHeightPx = Math.max(10, fontSizePx * article.bodyStyle.lineHeight);
  const linesPerCol = Math.max(1, Math.floor(bodyHeightPx / lineHeightPx));
  const totalLines = linesPerCol * cols;

  // Measure average Devanagari UTF-16 code unit width (~0.46em accounting for matras/virama)
  const charsPerLine = Math.max(8, Math.floor(colWidthPx / (fontSizePx * 0.46)));

  // Subtract inset image space if top-left / top-right / center
  let insetLinesLost = 0;
  if (article.insetImage && article.insetImage.position !== 'top-full') {
    const imgW = (frameWidthPx * article.insetImage.widthPct) / 100;
    const imgH = article.insetImage.heightMm * MM_TO_PX + (article.insetImage.caption ? 16 : 4);
    const colsOccupied = Math.max(1, Math.min(cols, Math.round(imgW / colWidthPx)));
    const linesLostPerCol = Math.ceil(imgH / lineHeightPx);
    insetLinesLost = Math.min(totalLines - 2, colsOccupied * linesLostPerCol);
  }

  const effectiveTotalLines = Math.max(2, totalLines - Math.max(0, insetLinesLost));

  // Walk paragraphs & words to split cleanly at word boundaries
  const paragraphs = fullText.split('\n');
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

    if (!para.trim()) {
      usedLines += 0.6;
      if (usedLines >= effectiveTotalLines) {
        overflowing = true;
      } else {
        visibleParts.push('');
      }
      continue;
    }

    const words = para.split(/\s+/);
    let currentLineLen = 0;
    let paraVisibleWords: string[] = [];
    let splitWordIdx = -1;

    for (let wIdx = 0; wIdx < words.length; wIdx++) {
      const word = words[wIdx];
      const nextLen = currentLineLen === 0 ? word.length : currentLineLen + 1 + word.length;
      if (nextLen > charsPerLine) {
        usedLines += 1;
        currentLineLen = word.length;
      } else {
        currentLineLen = nextLen;
      }

      if (usedLines >= effectiveTotalLines) {
        splitWordIdx = wIdx;
        break;
      }
      paraVisibleWords.push(word);
    }

    if (splitWordIdx !== -1) {
      if (paraVisibleWords.length > 0) {
        visibleParts.push(paraVisibleWords.join(' '));
      }
      overflowParts.push(words.slice(splitWordIdx).join(' '));
      overflowing = true;
    } else {
      visibleParts.push(paraVisibleWords.join(' '));
      usedLines += 1; // End of paragraph newline
      if (usedLines >= effectiveTotalLines && pIdx < paragraphs.length - 1) {
        overflowing = true;
      }
    }
  }

  const visibleText = visibleParts.join('\n').trimEnd();
  const overflowText = overflowParts.join('\n').trimStart();

  return {
    visibleText,
    overflowText,
    hasOverflow: overflowText.length > 0,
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

  // Start chains from root articles (not continuedFromId, or whose source doesn't exist)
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

  // Fallback for any orphaned cycle
  for (const el of elementMap.values()) {
    if (!results.has(el.id)) {
      results.set(el.id, computeArticleTextFlow(el));
    }
  }

  return results;
}
