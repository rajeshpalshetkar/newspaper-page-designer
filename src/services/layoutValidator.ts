import type {
  LayoutIssueKind,
  NewspaperElement,
  NewspaperPage,
  NewspaperProject,
  Orientation,
  PageLayoutIssue,
  PageLayoutReport,
  PageSizeId,
  ProjectLayoutReport,
  UnusedRegionMm,
} from '../types/newspaper';
import { calculateEffectiveDpi, getPageDimensionsMm } from '../utils/dimensions';
import { isPlaceholderImageSrc } from '../utils/samplePhotos';
import { measureVisualUnits, type ArticleFlowResult } from '../utils/textFlow';

const PT_TO_MM = 0.352778;

export function normalizeEditorialText(input: string): string {
  return (input || '')
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeWords(normalized: string): Set<string> {
  return new Set(normalized.split(' ').filter((w) => w.length >= 2));
}

export function areTextsDuplicate(aRaw: string, bRaw: string): boolean {
  const a = normalizeEditorialText(aRaw);
  const b = normalizeEditorialText(bRaw);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 18 && b.length >= 18 && (a.includes(b) || b.includes(a))) {
    return true;
  }

  const setA = tokenizeWords(a);
  const setB = tokenizeWords(b);
  if (setA.size < 3 || setB.size < 3) return false;

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  const jaccard = union > 0 ? intersection / union : 0;
  return jaccard >= 0.72;
}

export function collectProjectHeadlines(pages: NewspaperPage[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const pg of pages) {
    for (const el of pg.elements) {
      const hl =
        el.type === 'article'
          ? el.article?.headline
          : el.type === 'headline'
            ? el.headline?.text
            : undefined;
      if (hl && hl.trim()) {
        const clean = hl.trim();
        if (!seen.has(clean)) {
          seen.add(clean);
          out.push(clean);
        }
      }
    }
  }
  return out;
}

export function parseDevanagariOrAsciiDigits(raw: string): number | null {
  if (!raw) return null;
  const map: Record<string, string> = {
    '०': '0',
    '१': '1',
    '२': '2',
    '३': '3',
    '४': '4',
    '५': '5',
    '६': '6',
    '७': '7',
    '८': '8',
    '९': '9',
  };
  const ascii = raw.replace(/[०-९]/g, (ch) => map[ch] ?? ch).replace(/[^\d]/g, '');
  if (!ascii) return null;
  const n = Number(ascii);
  return Number.isFinite(n) ? n : null;
}

export function toMarathiDigits(num: number): string {
  const digits = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
  return String(Math.max(0, Math.round(num)))
    .split('')
    .map((d) => digits[Number(d)] ?? d)
    .join('');
}

export function formatIssueKindLabel(kind: LayoutIssueKind): string {
  switch (kind) {
    case 'unused-space':
      return 'रिकामी जागा';
    case 'overflow':
      return 'मजकूर Overflow';
    case 'overlap':
      return 'चौकट Overlap';
    case 'z-index-conflict':
      return 'Z-Index आच्छादन';
    case 'outside-margins':
      return 'सीमा / मार्जिनबाहेर';
    case 'clipped-headline':
      return 'मथळा कट होत आहे';
    case 'page-numbering':
      return 'पान क्रमांक चूक';
    case 'non-justified-body':
      return 'अ-जस्टिफाय मजकूर';
    case 'headline-alignment-inconsistent':
      return 'मथळा संरेखन विसंगती';
    case 'unequal-columns':
      return 'असमान स्तंभ रुंदी';
    case 'inconsistent-gutter':
      return 'स्तंभ अंतर विसंगती';
    case 'inconsistent-margins':
      return 'पान मार्जिन विसंगती';
    case 'missing-caption':
      return 'फोटो कॅप्शन अपूर्ण';
    case 'missing-byline':
      return 'लेखक / बातमीदार माहिती';
    case 'low-image-resolution':
      return 'कमी फोटो रिझोल्यूशन';
    case 'excessive-paragraph-spacing':
      return 'जादा परिच्छेद अंतर';
    case 'widow-orphan':
      return 'Widow / Orphan धोका';
    case 'duplicate-headline':
      return 'मथळा पुनरावृत्ती';
    case 'duplicate-article':
      return 'बातमी पुनरावृत्ती';
    case 'missing-image':
      return 'फोटो जागा रिक्त';
    case 'repeated-image':
      return 'प्रतिमा पुनरावृत्ती';
    case 'small-text':
      return 'लहान फॉन्ट';
    default:
      return kind;
  }
}

interface BoxRect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function toBox(el: NewspaperElement): BoxRect {
  return {
    x1: el.x,
    y1: el.y,
    x2: el.x + Math.max(0, el.width),
    y2: el.y + Math.max(0, el.height),
  };
}

function computeIntersectionArea(a: BoxRect, b: BoxRect): number {
  const ox = Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1));
  const oy = Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
  return ox * oy;
}

function isTextBearingElement(el: NewspaperElement): boolean {
  return (
    el.type === 'article' ||
    el.type === 'headline' ||
    el.type === 'ad' ||
    el.type === 'imprint' ||
    el.type === 'masthead' ||
    el.type === 'running-header'
  );
}

/**
 * Finds contiguous empty rectangular regions inside the printable margin box
 * using a 3mm grid and maximal-rectangle extraction.
 */
export function findUnusedRegions(
  page: NewspaperPage,
  pageSize: PageSizeId,
  orientation: Orientation
): { coveragePct: number; blankPct: number; unusedRegions: UnusedRegionMm[] } {
  const { widthMm, heightMm } = getPageDimensionsMm(pageSize, orientation);
  const left = Math.max(4, page.marginsMm.left);
  const top = Math.max(4, page.marginsMm.top);
  const right = Math.min(widthMm - 4, widthMm - page.marginsMm.right);
  const bottom = Math.min(heightMm - 4, heightMm - page.marginsMm.bottom);

  const printableW = Math.max(20, right - left);
  const printableH = Math.max(20, bottom - top);

  const stepMm = 3;
  const cols = Math.max(1, Math.floor(printableW / stepMm));
  const rows = Math.max(1, Math.floor(printableH / stepMm));

  const grid: Uint8Array[] = Array.from({ length: rows }, () => new Uint8Array(cols));
  const contentEls = page.elements.filter(
    (el) => el.type !== 'divider' && el.type !== 'frame' && el.width >= 4 && el.height >= 4
  );

  for (const el of contentEls) {
    const cStart = Math.max(0, Math.floor((el.x - 1 - left) / stepMm));
    const cEnd = Math.min(cols - 1, Math.floor((el.x + el.width + 1 - left) / stepMm));
    const rStart = Math.max(0, Math.floor((el.y - 1 - top) / stepMm));
    const rEnd = Math.min(rows - 1, Math.floor((el.y + el.height + 1 - top) / stepMm));
    for (let r = rStart; r <= rEnd; r++) {
      for (let c = cStart; c <= cEnd; c++) {
        grid[r][c] = 1;
      }
    }
  }

  let occupiedCells = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === 1) occupiedCells++;
    }
  }

  const totalCells = rows * cols;
  const coveragePct = Math.round((occupiedCells / Math.max(1, totalCells)) * 100);
  const blankPct = Math.max(0, 100 - coveragePct);

  const working = grid.map((row) => Uint8Array.from(row));
  const regions: UnusedRegionMm[] = [];

  for (let pass = 0; pass < 6; pass++) {
    const heights = new Int32Array(cols);
    let bestArea = 0;
    let bestRect = { r1: 0, c1: 0, r2: -1, c2: -1 };

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        heights[c] = working[r][c] === 0 ? heights[c] + 1 : 0;
      }
      const stack: number[] = [];
      for (let c = 0; c <= cols; c++) {
        const h = c === cols ? 0 : heights[c];
        while (stack.length > 0 && heights[stack[stack.length - 1]] > h) {
          const topIdx = stack.pop()!;
          const rectH = heights[topIdx];
          const c1 = stack.length === 0 ? 0 : stack[stack.length - 1] + 1;
          const c2 = c - 1;
          const rectW = c2 - c1 + 1;
          const area = rectH * rectW;
          if (area > bestArea) {
            bestArea = area;
            bestRect = { r1: r - rectH + 1, c1, r2: r, c2 };
          }
        }
        stack.push(c);
      }
    }

    if (bestArea === 0 || bestRect.r2 < bestRect.r1) break;

    const wMm = (bestRect.c2 - bestRect.c1 + 1) * stepMm;
    const hMm = (bestRect.r2 - bestRect.r1 + 1) * stepMm;
    const areaMm2 = wMm * hMm;

    if (wMm >= 42 && hMm >= 30 && areaMm2 >= 1450) {
      regions.push({
        x: Math.round((left + bestRect.c1 * stepMm) * 10) / 10,
        y: Math.round((top + bestRect.r1 * stepMm) * 10) / 10,
        width: Math.round(wMm * 10) / 10,
        height: Math.round(hMm * 10) / 10,
        areaMm2: Math.round(areaMm2),
      });
    } else {
      break;
    }

    for (let r = bestRect.r1; r <= bestRect.r2; r++) {
      for (let c = bestRect.c1; c <= bestRect.c2; c++) {
        working[r][c] = 1;
      }
    }
  }

  return { coveragePct, blankPct, unusedRegions: regions };
}

function estimateHeadlineRequiredMm(
  text: string,
  fontSizePt: number,
  lineHeight: number,
  availWidthMm: number
): number {
  const clean = text.trim();
  if (!clean) return 0;
  const avgGlyphMm = fontSizePt * PT_TO_MM * 0.56;
  const unitsPerLine = Math.max(8, availWidthMm / Math.max(1.4, avgGlyphMm));
  const totalUnits = measureVisualUnits(clean);
  const lines = Math.max(1, Math.ceil(totalUnits / unitsPerLine));
  return lines * fontSizePt * PT_TO_MM * Math.max(1.05, lineHeight);
}

export function validatePageLayout(
  page: NewspaperPage,
  allPages: NewspaperPage[],
  pageSize: PageSizeId,
  orientation: Orientation,
  flowMap?: Map<string, ArticleFlowResult>
): PageLayoutReport {
  const issues: PageLayoutIssue[] = [];
  const { widthMm, heightMm } = getPageDimensionsMm(pageSize, orientation);
  const { coveragePct, blankPct, unusedRegions } = findUnusedRegions(page, pageSize, orientation);

  // 1. Blank space & unused regions (target 85-95% printable area coverage)
  if (unusedRegions.length > 0 || coveragePct < 82) {
    const largest = unusedRegions[0];
    const isCritical = blankPct > 38 || (largest && largest.areaMm2 > 11000);
    issues.push({
      id: `blank-${page.id}`,
      pageId: page.id,
      pageNumber: page.pageNumber,
      kind: 'unused-space',
      severity: isCritical ? 'critical' : 'warning',
      message: largest
        ? `पानावरील वापरलेले क्षेत्र ${coveragePct}% आहे (${blankPct}% मोकळी जागा · सर्वात मोठे रिकामे क्षेत्र: ${Math.round(largest.width)}×${Math.round(largest.height)} mm).`
        : `पानावरील मजकूर व्याप्ती ${coveragePct}% आहे — संतुलित पानासाठी ८५–९५% लक्ष्य ठेवा.`,
    });
  }

  // 2. Text overflow
  if (flowMap) {
    for (const el of page.elements) {
      if (el.type === 'article' && el.article) {
        const flow = flowMap.get(el.id);
        if (!el.article.linkedToId && flow?.hasOverflow) {
          issues.push({
            id: `overflow-${el.id}`,
            pageId: page.id,
            pageNumber: page.pageNumber,
            kind: 'overflow',
            severity: 'critical',
            elementId: el.id,
            message: `"${el.article.headline || el.label}" चौकटीत मजकूर Overflow होत आहे (${flow.overflowText.length} अक्षरे शिल्लक).`,
          });
        }
      }
    }
  }

  // 3. Overlapping elements & Z-index conflicts
  const boxCandidates = page.elements.filter(
    (el) =>
      el.type !== 'divider' &&
      el.type !== 'frame' &&
      el.width > 5 &&
      el.height > 5
  );
  const reportedOverlaps = new Set<string>();
  for (let i = 0; i < boxCandidates.length; i++) {
    for (let j = i + 1; j < boxCandidates.length; j++) {
      const a = boxCandidates[i];
      const b = boxCandidates[j];
      const areaA = a.width * a.height;
      const areaB = b.width * b.height;
      const minArea = Math.min(areaA, areaB);
      const overlap = computeIntersectionArea(toBox(a), toBox(b));
      if (overlap > 12 && overlap / Math.max(1, minArea) >= 0.04) {
        const pairKey = [a.id, b.id].sort().join(':');
        if (!reportedOverlaps.has(pairKey)) {
          reportedOverlaps.add(pairKey);
          const involvesImage = a.type === 'image' || b.type === 'image';
          issues.push({
            id: `overlap-${pairKey}`,
            pageId: page.id,
            pageNumber: page.pageNumber,
            kind: 'overlap',
            severity: 'critical',
            elementId: b.id,
            message: involvesImage
              ? `छायाचित्र व मजकूर Overlap: "${a.label}" आणि "${b.label}" एकमेकांवर येत आहेत (${Math.round(overlap)} mm²).`
              : `"${a.label}" आणि "${b.label}" एकमेकांवर Overlap होत आहेत (${Math.round(overlap)} mm²).`,
          });

          // Check Z-index collision where a foreground image/opaque container hides lower-z text
          const topEl = a.zIndex >= b.zIndex ? a : b;
          const bottomEl = topEl === a ? b : a;
          const topIsOpaque =
            topEl.type === 'image' ||
            (topEl.backgroundColor && topEl.backgroundColor !== 'transparent');
          if (topIsOpaque && isTextBearingElement(bottomEl)) {
            issues.push({
              id: `z-${pairKey}`,
              pageId: page.id,
              pageNumber: page.pageNumber,
              kind: 'z-index-conflict',
              severity: 'critical',
              elementId: topEl.id,
              message: `Z-Index त्रुटी: "${topEl.label}" (z:${topEl.zIndex}) हे "${bottomEl.label}" (z:${bottomEl.zIndex}) मधील मजकूर झाकत आहे.`,
            });
          }
        }
      }
    }
  }

  // 4. Page numbering consistency
  if (page.pageNumber >= 2) {
    const rh = page.elements.find((el) => el.type === 'running-header' && el.runningHeader);
    if (!rh || !rh.runningHeader) {
      issues.push({
        id: `pageno-missing-${page.id}`,
        pageId: page.id,
        pageNumber: page.pageNumber,
        kind: 'page-numbering',
        severity: 'warning',
        message: `पान ${page.pageNumber} वर शीर्ष पान क्रमांक (Running Header) उपलब्ध नाही.`,
      });
    } else if (rh.runningHeader.pageNumberText.trim() !== String(page.pageNumber)) {
      issues.push({
        id: `pageno-mismatch-${page.id}`,
        pageId: page.id,
        pageNumber: page.pageNumber,
        kind: 'page-numbering',
        severity: 'critical',
        elementId: rh.id,
        message: `पान क्रमांक विसंगती: पान ${page.pageNumber} वर "${rh.runningHeader.pageNumberText}" असा क्रमांक दिसत आहे.`,
      });
    }
  } else {
    const mast = page.elements.find((el) => el.type === 'masthead' && el.masthead);
    const pageMetaItem = mast?.masthead?.metaItems.find((item) => item.includes('पृष्ठ'));
    if (mast && pageMetaItem) {
      const declared = parseDevanagariOrAsciiDigits(pageMetaItem);
      if (declared !== null && declared !== allPages.length) {
        issues.push({
          id: `pageno-masthead-${page.id}`,
          pageId: page.id,
          pageNumber: page.pageNumber,
          kind: 'page-numbering',
          severity: 'warning',
          elementId: mast.id,
          message: `मास्टहेडवर "${pageMetaItem}" आहे, परंतु अंकात एकूण ${allPages.length} पाने आहेत.`,
        });
      }
    }
  }

  // 5. Cross-page article / headline / image repetition tracking
  const otherArticles: Array<{
    pageNumber: number;
    id: string;
    headline: string;
    body: string;
    isContinuation: boolean;
  }> = [];
  const otherRealImages: Array<{
    pageNumber: number;
    elementId: string;
    src: string;
  }> = [];

  for (const pg of allPages) {
    for (const el of pg.elements) {
      if (el.type === 'article' && el.article) {
        otherArticles.push({
          pageNumber: pg.pageNumber,
          id: el.id,
          headline: el.article.headline || '',
          body: el.article.body || '',
          isContinuation: Boolean(el.article.continuedFromId),
        });
        if (
          el.article.insetImage &&
          !el.article.insetImage.isPlaceholder &&
          !el.article.insetImage.allowRepeat &&
          !isPlaceholderImageSrc(el.article.insetImage.src)
        ) {
          otherRealImages.push({
            pageNumber: pg.pageNumber,
            elementId: `${el.id}:inset`,
            src: el.article.insetImage.src.trim(),
          });
        }
      } else if (el.type === 'headline' && el.headline) {
        otherArticles.push({
          pageNumber: pg.pageNumber,
          id: el.id,
          headline: el.headline.text || '',
          body: '',
          isContinuation: false,
        });
      } else if (
        el.type === 'image' &&
        el.image &&
        !el.image.isPlaceholder &&
        !el.image.allowRepeat &&
        !isPlaceholderImageSrc(el.image.src)
      ) {
        otherRealImages.push({
          pageNumber: pg.pageNumber,
          elementId: el.id,
          src: el.image.src.trim(),
        });
      }
    }
  }

  // Per-element checks
  for (const el of page.elements) {
    // 5a. Out of bounds / outside margins
    if (el.x < -0.2 || el.y < -0.2 || el.x + el.width > widthMm + 0.3 || el.y + el.height > heightMm + 0.3) {
      issues.push({
        id: `bounds-${el.id}`,
        pageId: page.id,
        pageNumber: page.pageNumber,
        kind: 'outside-margins',
        severity: 'critical',
        elementId: el.id,
        message: `"${el.label}" पानाच्या प्रिंट सीमेबाहेर (${widthMm}×${heightMm}mm) जात आहे.`,
      });
    } else if (
      el.type !== 'divider' &&
      el.type !== 'frame' &&
      (el.x < page.marginsMm.left - 2.5 ||
        el.y < page.marginsMm.top - 2.5 ||
        el.x + el.width > widthMm - page.marginsMm.right + 2.5 ||
        el.y + el.height > heightMm - page.marginsMm.bottom + 2.5)
    ) {
      issues.push({
        id: `margins-${el.id}`,
        pageId: page.id,
        pageNumber: page.pageNumber,
        kind: 'outside-margins',
        severity: 'warning',
        elementId: el.id,
        message: `"${el.label}" पृष्ठ मार्जिनबाहेर जात आहे — कटिंग सुरक्षिततेसाठी मार्जिनमध्ये ठेवा.`,
      });
    }

    // 5b. Clipped headline check
    if (el.type === 'headline' && el.headline && el.headline.text.trim()) {
      const availW = Math.max(12, el.width - el.paddingMm * 2);
      const availH = Math.max(6, el.height - el.paddingMm * 2);
      const reqHeadlineH = estimateHeadlineRequiredMm(
        el.headline.text,
        el.headline.style.fontSizePt,
        el.headline.style.lineHeight,
        availW
      );
      const reqSubH = el.headline.subtext
        ? estimateHeadlineRequiredMm(
            el.headline.subtext,
            el.headline.subtextStyle?.fontSizePt ?? 10.5,
            el.headline.subtextStyle?.lineHeight ?? 1.25,
            availW
          ) + 1.5
        : 0;
      if (reqHeadlineH + reqSubH > availH + 3.5) {
        issues.push({
          id: `clip-hl-${el.id}`,
          pageId: page.id,
          pageNumber: page.pageNumber,
          kind: 'clipped-headline',
          severity: 'warning',
          elementId: el.id,
          message: `"${el.label}" मधील मथळा चौकटीच्या उंचीपेक्षा (${Math.round(el.height)}mm) मोठा होत आहे — कट होऊ शकतो.`,
        });
      }
    }

    // 5c. Duplicate headlines & bodies
    const hl =
      el.type === 'article'
        ? el.article?.headline || ''
        : el.type === 'headline'
          ? el.headline?.text || ''
          : '';
    const body = el.type === 'article' ? el.article?.body || '' : '';
    const isContinuation = Boolean(el.article?.continuedFromId);

    if (!isContinuation && hl.trim().length >= 8) {
      const dupHl = otherArticles.find(
        (other) =>
          other.id !== el.id &&
          !other.isContinuation &&
          other.id !== el.article?.linkedToId &&
          other.id !== el.article?.continuedFromId &&
          areTextsDuplicate(hl, other.headline)
      );
      if (dupHl) {
        issues.push({
          id: `dup-hl-${el.id}`,
          pageId: page.id,
          pageNumber: page.pageNumber,
          kind: 'duplicate-headline',
          severity: 'warning',
          elementId: el.id,
          message: `मथळा "${hl.slice(0, 38)}…" पान ${dupHl.pageNumber} वरील बातमीशी मिळताजुळता/पुनरावृत्त आहे.`,
        });
      }
    }

    if (!isContinuation && body.trim().length >= 80) {
      const dupBody = otherArticles.find(
        (other) =>
          other.id !== el.id &&
          !other.isContinuation &&
          other.id !== el.article?.linkedToId &&
          other.id !== el.article?.continuedFromId &&
          other.body.trim().length >= 80 &&
          areTextsDuplicate(body.slice(0, 320), other.body.slice(0, 320))
      );
      if (dupBody) {
        issues.push({
          id: `dup-body-${el.id}`,
          pageId: page.id,
          pageNumber: page.pageNumber,
          kind: 'duplicate-article',
          severity: 'critical',
          elementId: el.id,
          message: `"${hl.slice(0, 32) || el.label}" हा लेख पान ${dupBody.pageNumber} वर पुनरावृत्त झाला आहे.`,
        });
      }
    }

    // 5d. Missing/Placeholder images & Repeated real images
    if (el.type === 'image') {
      const isPh = !el.image || el.image.isPlaceholder || isPlaceholderImageSrc(el.image.src);
      if (isPh) {
        issues.push({
          id: `img-${el.id}`,
          pageId: page.id,
          pageNumber: page.pageNumber,
          kind: 'missing-image',
          severity: 'info',
          elementId: el.id,
          message: `"${el.label}" ही स्वच्छ संपादकीय फोटो जागा आहे (Upload Photo ने मूळ छायाचित्र जोडा).`,
        });
      } else if (el.image && !el.image.allowRepeat) {
        const dupImg = otherRealImages.find(
          (other) => other.elementId !== el.id && other.src === el.image!.src.trim()
        );
        if (dupImg) {
          issues.push({
            id: `rep-img-${el.id}`,
            pageId: page.id,
            pageNumber: page.pageNumber,
            kind: 'repeated-image',
            severity: 'warning',
            elementId: el.id,
            message: `"${el.label}" मधील छायाचित्र पान ${dupImg.pageNumber} वरही वापरले आहे (पुनरावृत्ती टाळा).`,
          });
        }
      }
    }

    if (el.type === 'article' && el.article?.insetImage) {
      const inset = el.article.insetImage;
      const isPh = inset.isPlaceholder || isPlaceholderImageSrc(inset.src);
      if (isPh) {
        issues.push({
          id: `inset-${el.id}`,
          pageId: page.id,
          pageNumber: page.pageNumber,
          kind: 'missing-image',
          severity: 'info',
          elementId: el.id,
          message: `"${el.label}" मधील इनसेट फोटो जागेवर अद्याप मूळ फोटो अपलोड केलेला नाही.`,
        });
      } else if (!inset.allowRepeat) {
        const dupImg = otherRealImages.find(
          (other) => other.elementId !== `${el.id}:inset` && other.src === inset.src.trim()
        );
        if (dupImg) {
          issues.push({
            id: `rep-inset-${el.id}`,
            pageId: page.id,
            pageNumber: page.pageNumber,
            kind: 'repeated-image',
            severity: 'warning',
            elementId: el.id,
            message: `"${el.label}" मधील इनसेट फोटो पान ${dupImg.pageNumber} वरही वापरलेला आहे.`,
          });
        }
      }
    }

    // 5e. DTP Typography, Alignment, Grid, Resolution, Paragraph & Widow/Orphan checks
    if (el.type === 'article' && el.article) {
      const a = el.article;
      if (a.body.trim().length > 0 && a.bodyStyle.align !== 'justify') {
        issues.push({
          id: `non-justify-${el.id}`,
          pageId: page.id,
          pageNumber: page.pageNumber,
          kind: 'non-justified-body',
          severity: 'warning',
          elementId: el.id,
          message: `"${el.label}" (${el.id}) मधील बातमी मजकूर Justified नाही (सध्या: ${a.bodyStyle.align}).`,
        });
      }

      if (a.columns >= 2 && Math.abs(a.columnGapMm - page.columnGapMm) > 1.5) {
        issues.push({
          id: `gutter-el-${el.id}`,
          pageId: page.id,
          pageNumber: page.pageNumber,
          kind: 'inconsistent-gutter',
          severity: 'warning',
          elementId: el.id,
          message: `"${el.label}" मधील स्तंभ अंतर (${a.columnGapMm}mm) पानाच्या मानक गटरपेक्षा (${page.columnGapMm}mm) वेगळे आहे.`,
        });
      }

      if (
        /\n\s*\n/.test(a.body) ||
        (a.paragraphSpacingAfterPt ?? 2.2) > 7 ||
        (a.paragraphSpacingBeforePt ?? 0) > 6
      ) {
        issues.push({
          id: `para-gap-${el.id}`,
          pageId: page.id,
          pageNumber: page.pageNumber,
          kind: 'excessive-paragraph-spacing',
          severity: 'warning',
          elementId: el.id,
          message: `"${el.label}" मध्ये अतिरिक्त रिक्त ओळी किंवा जादा परिच्छेद अंतर आढळले.`,
        });
      }

      if (
        a.headline.trim().length > 0 &&
        el.width >= 90 &&
        a.body.trim().length >= 250 &&
        !a.continuedFromId &&
        a.showByline !== false &&
        !a.byline?.trim() &&
        !a.dateline?.trim()
      ) {
        issues.push({
          id: `byline-${el.id}`,
          pageId: page.id,
          pageNumber: page.pageNumber,
          kind: 'missing-byline',
          severity: 'warning',
          elementId: el.id,
          message: `"${el.label}" या प्रमुख बातमीस Byline / स्थान (Dateline) जोडलेले नाही.`,
        });
      }

      if (a.insetImage) {
        const inset = a.insetImage;
        const isPh = inset.isPlaceholder || isPlaceholderImageSrc(inset.src);
        if (!isPh && (!inset.caption?.trim() || inset.showCaption === false)) {
          issues.push({
            id: `inset-cap-${el.id}`,
            pageId: page.id,
            pageNumber: page.pageNumber,
            kind: 'missing-caption',
            severity: 'warning',
            elementId: el.id,
            message: `"${el.label}" मधील इनसेट छायाचित्रास कॅप्शन उपलब्ध नाही.`,
          });
        }
        if (!isPh && inset.naturalWidth && inset.naturalHeight) {
          const innerW = Math.max(20, el.width - el.paddingMm * 2);
          const insetW = inset.position === 'top-full' ? innerW : (innerW * inset.widthPct) / 100;
          const dpi = calculateEffectiveDpi(
            inset.naturalWidth,
            inset.naturalHeight,
            insetW,
            inset.heightMm
          );
          if (dpi !== null && dpi < 220) {
            issues.push({
              id: `dpi-inset-${el.id}`,
              pageId: page.id,
              pageNumber: page.pageNumber,
              kind: 'low-image-resolution',
              severity: dpi < 150 ? 'critical' : 'warning',
              elementId: el.id,
              message: `"${el.label}" इनसेट फोटोचे प्रभावी रिझोल्यूशन कमी आहे (${dpi} DPI; प्रेससाठी ≥220 DPI योग्य).`,
            });
          }
        }
      }

      const flow = flowMap?.get(el.id);
      if (flow?.hasWidowOrphanRisk && flow.widowOrphanDetail) {
        issues.push({
          id: `widow-${el.id}`,
          pageId: page.id,
          pageNumber: page.pageNumber,
          kind: 'widow-orphan',
          severity: 'warning',
          elementId: el.id,
          message: `"${el.label}": ${flow.widowOrphanDetail}`,
        });
      }
    }

    if (el.type === 'image' && el.image) {
      const im = el.image;
      const isPh = im.isPlaceholder || isPlaceholderImageSrc(im.src);
      if (!isPh && (!im.caption?.trim() || !im.showCaption)) {
        issues.push({
          id: `img-cap-${el.id}`,
          pageId: page.id,
          pageNumber: page.pageNumber,
          kind: 'missing-caption',
          severity: 'warning',
          elementId: el.id,
          message: `"${el.label}" छायाचित्रास कॅप्शन दिलेले नाही किंवा कॅप्शन लपवले आहे.`,
        });
      }
      if (!isPh && im.naturalWidth && im.naturalHeight) {
        const dpi = calculateEffectiveDpi(im.naturalWidth, im.naturalHeight, el.width, el.height);
        if (dpi !== null && dpi < 220) {
          issues.push({
            id: `dpi-img-${el.id}`,
            pageId: page.id,
            pageNumber: page.pageNumber,
            kind: 'low-image-resolution',
            severity: dpi < 150 ? 'critical' : 'warning',
            elementId: el.id,
            message: `"${el.label}" छायाचित्राचे प्रभावी रिझोल्यूशन ${dpi} DPI आहे (छपाईसाठी किमान 150–300 DPI आवश्यक).`,
          });
        }
      }
    }

    // 5f. Small unreadable text (< 7pt)
    const fontChecks: Array<{ pt: number | undefined; label: string }> = [];
    if (el.type === 'article' && el.article) {
      fontChecks.push({ pt: el.article.bodyStyle.fontSizePt, label: 'मजकूर' });
      fontChecks.push({ pt: el.article.headlineStyle.fontSizePt, label: 'मथळा' });
    } else if (el.type === 'headline' && el.headline) {
      fontChecks.push({ pt: el.headline.style.fontSizePt, label: 'बॅनर मथळा' });
    } else if (el.type === 'ad' && el.ad) {
      fontChecks.push({ pt: el.ad.bodyStyle.fontSizePt, label: 'जाहिरात मजकूर' });
    }
    for (const fc of fontChecks) {
      if (typeof fc.pt === 'number' && fc.pt < 7) {
        issues.push({
          id: `small-font-${el.id}-${fc.label}`,
          pageId: page.id,
          pageNumber: page.pageNumber,
          kind: 'small-text',
          severity: 'warning',
          elementId: el.id,
          message: `"${el.label}" मधील ${fc.label} फॉन्ट खूप लहान आहे (${fc.pt}pt < 7pt).`,
        });
      }
    }
  }

  // 6. Page-level Grid, Margin, Gutter & Headline Alignment Consistency
  const refPage = allPages[0] ?? page;
  if (
    Math.abs(page.marginsMm.top - refPage.marginsMm.top) > 0.5 ||
    Math.abs(page.marginsMm.bottom - refPage.marginsMm.bottom) > 0.5 ||
    Math.abs(page.marginsMm.left - refPage.marginsMm.left) > 0.5 ||
    Math.abs(page.marginsMm.right - refPage.marginsMm.right) > 0.5
  ) {
    issues.push({
      id: `page-margins-${page.id}`,
      pageId: page.id,
      pageNumber: page.pageNumber,
      kind: 'inconsistent-margins',
      severity: 'warning',
      message: `पान ${page.pageNumber} चे मार्जिन (${page.marginsMm.left}/${page.marginsMm.top}/${page.marginsMm.right}/${page.marginsMm.bottom}mm) पान १ पेक्षा वेगळे आहे.`,
    });
  }

  if (Math.abs(page.columnGapMm - refPage.columnGapMm) > 0.6) {
    issues.push({
      id: `page-gutter-${page.id}`,
      pageId: page.id,
      pageNumber: page.pageNumber,
      kind: 'inconsistent-gutter',
      severity: 'warning',
      message: `पान ${page.pageNumber} चे स्तंभ अंतर (${page.columnGapMm}mm) अंकातील मानक गटरपेक्षा (${refPage.columnGapMm}mm) वेगळे आहे.`,
    });
  }

  const weights = page.columnWeights ?? [];
  if (
    weights.length === page.columnCount &&
    weights.length > 1 &&
    Math.max(...weights) - Math.min(...weights) > 0.05
  ) {
    issues.push({
      id: `unequal-cols-${page.id}`,
      pageId: page.id,
      pageNumber: page.pageNumber,
      kind: 'unequal-columns',
      severity: 'warning',
      message: `पान ${page.pageNumber} वरील स्तंभ रुंदी असमान आहे (${weights.join(':')}). समान वाचनासाठी सर्व स्तंभ समरुंद ठेवा.`,
    });
  }

  const printableW = Math.max(40, widthMm - page.marginsMm.left - page.marginsMm.right);
  const columnArticlesWithHeadlines = page.elements.filter(
    (el) =>
      el.type === 'article' &&
      el.article &&
      el.article.headline.trim().length > 0 &&
      el.width < printableW * 0.78
  );
  const hlAligns = new Set(
    columnArticlesWithHeadlines.map((el) => el.article!.headlineStyle.align)
  );
  if (hlAligns.size > 1) {
    issues.push({
      id: `hl-align-mix-${page.id}`,
      pageId: page.id,
      pageNumber: page.pageNumber,
      kind: 'headline-alignment-inconsistent',
      severity: 'warning',
      message: `पान ${page.pageNumber} वरील स्तंभ बातम्यांच्या मथळ्यांमध्ये मिश्र संरेखन (${Array.from(hlAligns).join(' / ')}) वापरले आहे.`,
    });
  }

  // Score calculation
  let score = 100;
  for (const issue of issues) {
    if (issue.kind === 'unused-space') {
      score -= issue.severity === 'critical' ? 25 : 10;
    } else if (issue.kind === 'overflow') {
      score -= 18;
    } else if (issue.kind === 'overlap' || issue.kind === 'z-index-conflict') {
      score -= 18;
    } else if (issue.kind === 'outside-margins') {
      score -= issue.severity === 'critical' ? 16 : 6;
    } else if (issue.kind === 'duplicate-article') {
      score -= 16;
    } else if (issue.kind === 'low-image-resolution') {
      score -= issue.severity === 'critical' ? 12 : 4;
    } else if (issue.kind === 'duplicate-headline' || issue.kind === 'repeated-image') {
      score -= 9;
    } else if (issue.kind === 'clipped-headline' || issue.kind === 'page-numbering') {
      score -= 8;
    } else if (issue.kind === 'non-justified-body') {
      score -= 5;
    } else if (
      issue.kind === 'headline-alignment-inconsistent' ||
      issue.kind === 'unequal-columns' ||
      issue.kind === 'inconsistent-gutter' ||
      issue.kind === 'inconsistent-margins' ||
      issue.kind === 'missing-caption' ||
      issue.kind === 'excessive-paragraph-spacing' ||
      issue.kind === 'widow-orphan' ||
      issue.kind === 'small-text'
    ) {
      score -= 3;
    } else if (issue.kind === 'missing-byline') {
      score -= 2;
    } else if (issue.kind === 'missing-image') {
      score -= 1; // Clean editorial placeholder is safe; soft info reminder only
    }
  }
  score = Math.max(0, Math.min(100, Math.round(score)));

  const hasCritical = issues.some((i) => i.severity === 'critical');
  const status: PageLayoutReport['status'] =
    hasCritical || score < 60 ? 'critical' : score < 85 ? 'needs-attention' : 'ready';

  return {
    pageId: page.id,
    pageNumber: page.pageNumber,
    pageName: page.name,
    score,
    coveragePct,
    blankPct,
    status,
    unusedRegions,
    issues,
  };
}

export function validateProjectLayout(
  project: NewspaperProject,
  flowMap?: Map<string, ArticleFlowResult>
): ProjectLayoutReport {
  const pageReports = project.pages.map((page) =>
    validatePageLayout(page, project.pages, project.pageSize, project.orientation, flowMap)
  );
  const totalPages = Math.max(1, pageReports.length);
  const overallScore = Math.round(
    pageReports.reduce((acc, p) => acc + p.score, 0) / totalPages
  );
  const averageCoveragePct = Math.round(
    pageReports.reduce((acc, p) => acc + p.coveragePct, 0) / totalPages
  );
  const readyPages = pageReports.filter((p) => p.status === 'ready').length;
  const totalCritical = pageReports.reduce(
    (acc, p) => acc + p.issues.filter((i) => i.severity === 'critical').length,
    0
  );
  const totalWarnings = pageReports.reduce(
    (acc, p) => acc + p.issues.filter((i) => i.severity === 'warning').length,
    0
  );

  return {
    overallScore,
    averageCoveragePct,
    readyPages,
    totalPages: pageReports.length,
    pages: pageReports,
    totalCritical,
    totalWarnings,
  };
}
