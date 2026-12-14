import type {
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
import { getPageDimensionsMm } from '../utils/dimensions';
import type { ArticleFlowResult } from '../utils/textFlow';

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

  // Build occupancy grid (1 = occupied, 0 = empty)
  const grid: Uint8Array[] = Array.from({ length: rows }, () => new Uint8Array(cols));
  const contentEls = page.elements.filter(
    (el) => el.type !== 'divider' && el.type !== 'frame' && el.width >= 4 && el.height >= 4
  );

  for (const el of contentEls) {
    // Expand slightly by 1mm gutter tolerance so narrow spacing isn't treated as blank gap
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

  // Extract up to 6 largest non-overlapping empty rectangles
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
      // Largest rectangle in histogram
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

    // Only report genuinely meaningful blank regions (>= 42mm x 30mm and >= 1450 mm^2)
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

    // Mark extracted rectangle as visited so subsequent passes find other distinct gaps
    for (let r = bestRect.r1; r <= bestRect.r2; r++) {
      for (let c = bestRect.c1; c <= bestRect.c2; c++) {
        working[r][c] = 1;
      }
    }
  }

  return { coveragePct, blankPct, unusedRegions: regions };
}

export function validatePageLayout(
  page: NewspaperPage,
  allPages: NewspaperPage[],
  pageSize: PageSizeId,
  orientation: Orientation,
  flowMap?: Map<string, ArticleFlowResult>
): PageLayoutReport {
  const issues: PageLayoutIssue[] = [];
  const { coveragePct, blankPct, unusedRegions } = findUnusedRegions(page, pageSize, orientation);

  // 1. Blank space & unused regions
  if (unusedRegions.length > 0 || blankPct > 28) {
    const largest = unusedRegions[0];
    const isCritical = blankPct > 45 || (largest && largest.areaMm2 > 14000);
    issues.push({
      id: `blank-${page.id}`,
      pageId: page.id,
      pageNumber: page.pageNumber,
      kind: 'unused-space',
      severity: isCritical ? 'critical' : 'warning',
      message: largest
        ? `पानावर ${blankPct}% रिकामी जागा आहे (सर्वात मोठे रिकामे क्षेत्र: ${Math.round(largest.width)}×${Math.round(largest.height)} mm).`
        : `पानावरील मजकूर व्याप्ती ${coveragePct}% आहे — अधिक बातमी मजकूर जोडा.`,
    });
  }

  // 2. Text overflow
  if (flowMap) {
    for (const el of page.elements) {
      if (el.type === 'article' && el.article && !el.article.linkedToId) {
        const flow = flowMap.get(el.id);
        if (flow?.hasOverflow) {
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

  // 3. Overlapping elements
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
      // Allow headline banners intentionally layered cleanly over masthead/image edges? Only flag real collisions > 30mm2 and >= 10% of smaller box
      const areaA = a.width * a.height;
      const areaB = b.width * b.height;
      const minArea = Math.min(areaA, areaB);
      const overlap = computeIntersectionArea(toBox(a), toBox(b));
      if (overlap > 30 && overlap / Math.max(1, minArea) >= 0.08) {
        const pairKey = [a.id, b.id].sort().join(':');
        if (!reportedOverlaps.has(pairKey)) {
          reportedOverlaps.add(pairKey);
          issues.push({
            id: `overlap-${pairKey}`,
            pageId: page.id,
            pageNumber: page.pageNumber,
            kind: 'overlap',
            severity: 'critical',
            elementId: b.id,
            message: `"${a.label}" आणि "${b.label}" एकमेकांवर Overlap होत आहेत (${Math.round(overlap)} mm²).`,
          });
        }
      }
    }
  }

  // 4. Duplicate headlines & duplicate article bodies across all pages
  const otherArticles: Array<{
    pageNumber: number;
    id: string;
    headline: string;
    body: string;
  }> = [];
  for (const pg of allPages) {
    for (const el of pg.elements) {
      if (el.type === 'article' && el.article) {
        otherArticles.push({
          pageNumber: pg.pageNumber,
          id: el.id,
          headline: el.article.headline || '',
          body: el.article.body || '',
        });
      } else if (el.type === 'headline' && el.headline) {
        otherArticles.push({
          pageNumber: pg.pageNumber,
          id: el.id,
          headline: el.headline.text || '',
          body: '',
        });
      }
    }
  }

  for (const el of page.elements) {
    const hl =
      el.type === 'article'
        ? el.article?.headline || ''
        : el.type === 'headline'
          ? el.headline?.text || ''
          : '';
    const body = el.type === 'article' ? el.article?.body || '' : '';
    const isContinuation = Boolean(el.article?.continuedFromId);
    if (isContinuation) continue;

    if (hl.trim().length >= 8) {
      const dupHl = otherArticles.find(
        (other) => other.id !== el.id && areTextsDuplicate(hl, other.headline)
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

    if (body.trim().length >= 80) {
      const dupBody = otherArticles.find(
        (other) =>
          other.id !== el.id &&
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

    // 5. Missing images
    if (el.type === 'image' && (!el.image || !el.image.src?.trim())) {
      issues.push({
        id: `img-${el.id}`,
        pageId: page.id,
        pageNumber: page.pageNumber,
        kind: 'missing-image',
        severity: 'warning',
        elementId: el.id,
        message: `"${el.label}" चौकटीत मूळ छायाचित्र जोडलेले नाही (डिफॉल्ट नमुना प्रतिमा वापरली जाईल).`,
      });
    }
    if (el.type === 'article' && el.article?.insetImage && !el.article.insetImage.src?.trim()) {
      issues.push({
        id: `inset-${el.id}`,
        pageId: page.id,
        pageNumber: page.pageNumber,
        kind: 'missing-image',
        severity: 'warning',
        elementId: el.id,
        message: `"${el.label}" मधील इनसेट फोटो रिकामा आहे (डिफॉल्ट प्रतिमा वापरली जाईल).`,
      });
    }

    // 6. Small unreadable text (< 7pt)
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

  // Score calculation
  let score = 100;
  for (const issue of issues) {
    if (issue.kind === 'unused-space') {
      score -= issue.severity === 'critical' ? 25 : 12;
    } else if (issue.kind === 'overflow') {
      score -= 18;
    } else if (issue.kind === 'overlap') {
      score -= 18;
    } else if (issue.kind === 'duplicate-article') {
      score -= 16;
    } else if (issue.kind === 'duplicate-headline') {
      score -= 10;
    } else if (issue.kind === 'missing-image') {
      score -= 6;
    } else if (issue.kind === 'small-text') {
      score -= 8;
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
