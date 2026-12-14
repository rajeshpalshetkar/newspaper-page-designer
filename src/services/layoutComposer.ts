import type {
  NewsCategory,
  NewsDraft,
  NewspaperElement,
  NewspaperPage,
  NewspaperProject,
  UnusedRegionMm,
} from '../types/newspaper';
import { createId, getPageDimensionsMm, roundMm } from '../utils/dimensions';
import {
  computeAspectRatioLabel,
  createEditorialPlaceholderLabel,
  isPlaceholderImageSrc,
} from '../utils/samplePhotos';
import {
  computeArticleTextFlow,
  resolveProjectArticleFlows,
  type ArticleFlowResult,
} from '../utils/textFlow';
import {
  areTextsDuplicate,
  findUnusedRegions,
  normalizeEditorialText,
  toMarathiDigits,
} from './layoutValidator';
import { trimToCompleteMarathiSentence } from '../data/templates';

export interface DuplicateMatch {
  pageNumber: number;
  matchedHeadline: string;
  matchType: 'headline' | 'body';
}

export function findDuplicateMatchInProject(
  candidateHeadline: string,
  candidateBody: string,
  pages: NewspaperPage[]
): DuplicateMatch | null {
  for (const pg of pages) {
    for (const el of pg.elements) {
      if (el.type === 'article' && el.article) {
        if (candidateHeadline.trim() && areTextsDuplicate(candidateHeadline, el.article.headline)) {
          return {
            pageNumber: pg.pageNumber,
            matchedHeadline: el.article.headline,
            matchType: 'headline',
          };
        }
        if (
          candidateBody.trim().length >= 80 &&
          el.article.body.trim().length >= 80 &&
          areTextsDuplicate(candidateBody.slice(0, 320), el.article.body.slice(0, 320))
        ) {
          return {
            pageNumber: pg.pageNumber,
            matchedHeadline: el.article.headline || el.label,
            matchType: 'body',
          };
        }
      } else if (el.type === 'headline' && el.headline) {
        if (candidateHeadline.trim() && areTextsDuplicate(candidateHeadline, el.headline.text)) {
          return {
            pageNumber: pg.pageNumber,
            matchedHeadline: el.headline.text,
            matchType: 'headline',
          };
        }
      }
    }
  }
  return null;
}

function chooseColumnsForWidth(widthMm: number): 1 | 2 | 3 | 4 | 5 {
  if (widthMm >= 215) return 5;
  if (widthMm >= 165) return 4;
  if (widthMm >= 115) return 3;
  if (widthMm >= 68) return 2;
  return 1;
}

function buildArticleElementForRegion(
  draft: NewsDraft,
  region: UnusedRegionMm,
  zIndex: number,
  includeInsetPhoto: boolean
): NewspaperElement {
  const insetPad = 2;
  const x = roundMm(region.x + insetPad / 2);
  const y = roundMm(region.y + insetPad / 2);
  const width = roundMm(Math.max(36, region.width - insetPad));
  const height = roundMm(Math.max(28, region.height - insetPad));
  const columns = chooseColumnsForWidth(width);
  const colGapMm = 4;
  const innerW = Math.max(24, width - 4.4);

  const isLeadSize = width >= 150 && height >= 95;
  const isCompact = width < 75 || height < 60;

  const boxFormat = draft.boxFormat || 'standard';
  const boxStyle =
    boxFormat === 'fact-box'
      ? { backgroundColor: '#fffbeb', borderColor: '#b45309', headlineColor: '#92400e', borderWidth: 1 }
      : boxFormat === 'public-info'
        ? { backgroundColor: '#eff6ff', borderColor: '#1d4ed8', headlineColor: '#1e3a8a', borderWidth: 1 }
        : boxFormat === 'district-brief'
          ? { backgroundColor: '#f8fafc', borderColor: '#64748b', headlineColor: '#0f172a', borderWidth: 0.8 }
          : {
              backgroundColor: '#ffffff',
              borderColor: '#cbd5e1',
              headlineColor: isLeadSize ? '#b91c1c' : '#111827',
              borderWidth: 0.8,
            };

  const headlinePt = isLeadSize ? 18 : isCompact ? 12 : 14.5;
  const subheadlinePt = isLeadSize ? 11 : isCompact ? 8.8 : 9.8;
  const bodyPt = isCompact ? 8.4 : 8.8;

  const attachPhoto =
    includeInsetPhoto && boxFormat === 'standard' && width >= 92 && height >= 68;
  const hasRealPhoto = Boolean(draft.imageSrc?.trim()) && !isPlaceholderImageSrc(draft.imageSrc);
  const sideInset = width >= 145;
  const imgWidthPct = sideInset ? 42 : 100;
  const imgHeightMm = Math.min(44, Math.max(24, Math.round(height * 0.34)));
  const imgWidthMm = sideInset ? (innerW * imgWidthPct) / 100 : innerW;

  const kickerPrefix =
    boxFormat === 'fact-box'
      ? 'माहिती चौकट · '
      : boxFormat === 'public-info'
        ? 'जनहित माहिती · '
        : boxFormat === 'district-brief'
          ? 'जिल्हा संक्षिप्त · '
          : '';

  const compactBody = draft.body
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');

  const draftEl: NewspaperElement = {
    id: createId('art'),
    type: 'article',
    label: draft.headline.slice(0, 42) || 'बातमी',
    x,
    y,
    width,
    height,
    zIndex,
    locked: false,
    paddingMm: 2.2,
    backgroundColor: boxStyle.backgroundColor,
    borderWidth: boxStyle.borderWidth,
    borderColor: boxStyle.borderColor,
    borderStyle: 'solid',
    borderRadiusMm: 0.5,
    article: {
      category: draft.category,
      headline: draft.headline.trim(),
      subheadline: draft.subheadline?.trim() || undefined,
      byline: `${kickerPrefix}${draft.byline?.trim() || draft.category}`.trim(),
      body: compactBody,
      paragraphSpacingBeforePt: 0,
      paragraphSpacingAfterPt: 2.2,
      columns,
      columnGapMm: colGapMm,
      columnRule: columns >= 2 && boxFormat === 'standard',
      columnRuleColor: '#cbd5e1',
      headlineStyle: {
        fontFamily: 'Noto Serif Devanagari',
        fontSizePt: headlinePt,
        fontWeight: 800,
        lineHeight: 1.24,
        align: 'left',
        color: boxStyle.headlineColor,
      },
      subheadlineStyle: {
        fontFamily: 'Noto Sans Devanagari',
        fontSizePt: subheadlinePt,
        fontWeight: 600,
        lineHeight: 1.32,
        align: 'left',
        color: '#334155',
      },
      bylineStyle: {
        fontFamily: 'Noto Sans Devanagari',
        fontSizePt: 8.2,
        fontWeight: 700,
        lineHeight: 1.3,
        align: 'left',
        color: boxFormat === 'public-info' ? '#1d4ed8' : '#b91c1c',
      },
      bodyStyle: {
        fontFamily: 'Noto Serif Devanagari',
        fontSizePt: bodyPt,
        fontWeight: 400,
        lineHeight: 1.44,
        align: 'justify',
        color: '#1e293b',
      },
      ...(attachPhoto
        ? {
            insetImage: {
              src: hasRealPhoto ? draft.imageSrc!.trim() : '',
              isPlaceholder: !hasRealPhoto,
              placeholderLabel: createEditorialPlaceholderLabel(
                `${draft.category || ''} ${draft.headline.slice(0, 26)}`
              ),
              aspectRatioLabel: computeAspectRatioLabel(imgWidthMm, imgHeightMm),
              caption: draft.category
                ? `${draft.category} · संबंधित छायाचित्र`
                : 'संबंधित छायाचित्र',
              showCaption: true,
              position: sideInset ? ('top-right' as const) : ('top-full' as const),
              widthPct: imgWidthPct,
              heightMm: imgHeightMm,
              fit: 'cover' as const,
            },
          }
        : {}),
    },
  };

  // Trim cleanly at Marathi sentence boundary if draft is slightly too long for box
  const flow = computeArticleTextFlow(draftEl);
  if (flow.hasOverflow && flow.visibleText.trim().length > 45) {
    draftEl.article!.body = trimToCompleteMarathiSentence(flow.visibleText);
  }

  return draftEl;
}

export interface InsertNewsResult {
  ok: boolean;
  page?: NewspaperPage;
  insertedElementId?: string;
  duplicateMatch?: DuplicateMatch;
  message: string;
}

/**
 * Inserts a single news item into the best available non-overlapping space on the target page.
 * Rejects duplicates by default to enforce cross-page editorial integrity.
 */
export function insertNewsIntoPage(
  page: NewspaperPage,
  draft: NewsDraft,
  project: NewspaperProject,
  options?: { allowDuplicate?: boolean; includePhoto?: boolean }
): InsertNewsResult {
  if (!options?.allowDuplicate) {
    const dup = findDuplicateMatchInProject(draft.headline, draft.body, project.pages);
    if (dup) {
      return {
        ok: false,
        duplicateMatch: dup,
        message: `ही बातमी/मथळा आधीच पान ${dup.pageNumber} वर "${dup.matchedHeadline.slice(0, 35)}…" म्हणून वापरलेला आहे.`,
      };
    }
  }

  const { widthMm, heightMm } = getPageDimensionsMm(project.pageSize, project.orientation);
  const { unusedRegions } = findUnusedRegions(page, project.pageSize, project.orientation);

  const usableW = Math.max(60, widthMm - page.marginsMm.left - page.marginsMm.right);
  const targetRegion: UnusedRegionMm =
    unusedRegions.find((r) => r.width >= 55 && r.height >= 42) ||
    unusedRegions[0] || {
      x: roundMm(page.marginsMm.left + 4),
      y: roundMm(Math.min(heightMm - page.marginsMm.bottom - 72, page.marginsMm.top + 48)),
      width: roundMm(Math.min(usableW - 8, 128)),
      height: 68,
      areaMm2: 128 * 68,
    };

  const maxZ = Math.max(1, ...page.elements.map((e) => e.zIndex));
  const newEl = buildArticleElementForRegion(
    draft,
    targetRegion,
    maxZ + 1,
    options?.includePhoto !== false
  );

  return {
    ok: true,
    page: {
      ...page,
      elements: [...page.elements, newEl],
    },
    insertedElementId: newEl.id,
    message:
      unusedRegions.length > 0
        ? `पानावरील रिकाम्या जागेत (${Math.round(targetRegion.width)}×${Math.round(targetRegion.height)}mm) बातमी सुव्यवस्थित बसवली.`
        : 'पानावर नवीन बातमी चौकट जोडली. आवश्यकता असल्यास जागा समायोजित करा.',
  };
}

function categoryPriorityForPage(page: NewspaperPage, category: NewsCategory): number {
  const tpl = page.templateId.toLowerCase();
  if (tpl.includes('front') || tpl.includes('breaking')) {
    if (category === 'Maharashtra' || category === 'Politics' || category === 'National') return 10;
    if (category === 'District' || category === 'Public Interest') return 7;
  }
  if (tpl.includes('district') || tpl.includes('civic')) {
    if (category === 'District' || category === 'Local' || category === 'Public Interest') return 10;
  }
  if (tpl.includes('business')) {
    if (category === 'Business' || category === 'Agriculture' || category === 'Technology') return 10;
  }
  if (tpl.includes('sports')) {
    if (category === 'Sports' || category === 'Education') return 10;
  }
  if (tpl.includes('crime')) {
    if (category === 'Crime' || category === 'Local') return 10;
  }
  if (tpl.includes('editorial') || tpl.includes('feature')) {
    if (category === 'Public Interest' || category === 'Education' || category === 'Health') return 9;
  }
  return 5;
}

export interface AutoFixResult {
  project: NewspaperProject;
  fixesApplied: number;
  summaryMessage: string;
}

/**
 * Automatically repairs mechanical layout defects across all pages without inventing news:
 * - Replaces legacy cartoon/sample SVG placeholders with clean editorial placeholder slots
 * - Synchronizes page numbering (running headers & page 1 masthead page count)
 * - Unifies margins, gutters, and equal column weights across pages
 * - Sets article body alignment to professional newspaper Justify, compacts blank lines, and clamps excessive spacing
 * - Clamps side-inset photos (34..46%) and keeps content boxes within page bounds
 */
export function autoFixProjectLayout(project: NewspaperProject): AutoFixResult {
  const { widthMm, heightMm } = getPageDimensionsMm(project.pageSize, project.orientation);
  let fixesApplied = 0;

  const refMargins = project.pages[0]?.marginsMm ?? { top: 10, right: 11, bottom: 10, left: 11 };
  const refGutter = project.pages[0]?.columnGapMm ?? 4;

  const fixedPages = project.pages.map((page, idx) => {
    const pageNumber = idx + 1;
    let nextPage = page;

    // 0a. Harmonize margins & gutter across pages
    if (
      Math.abs(page.marginsMm.top - refMargins.top) > 0.4 ||
      Math.abs(page.marginsMm.bottom - refMargins.bottom) > 0.4 ||
      Math.abs(page.marginsMm.left - refMargins.left) > 0.4 ||
      Math.abs(page.marginsMm.right - refMargins.right) > 0.4
    ) {
      nextPage = { ...nextPage, marginsMm: { ...refMargins } };
      fixesApplied++;
    }
    if (Math.abs(page.columnGapMm - refGutter) > 0.4) {
      nextPage = { ...nextPage, columnGapMm: refGutter };
      fixesApplied++;
    }
    const weights = page.columnWeights ?? [];
    const hasUnequalWeights =
      weights.length !== page.columnCount ||
      Math.max(...weights) - Math.min(...weights) > 0.05;
    if (hasUnequalWeights) {
      nextPage = {
        ...nextPage,
        columnWeights: Array.from({ length: Math.max(1, page.columnCount) }, () => 1),
      };
      fixesApplied++;
    }

    const fixedEls = nextPage.elements.map((el) => {
      let next = el;

      // 1. Page bounds safety
      const clampedW = Math.min(el.width, widthMm);
      const clampedH = Math.min(el.height, heightMm);
      const clampedX = roundMm(Math.max(0, Math.min(el.x, widthMm - clampedW)));
      const clampedY = roundMm(Math.max(0, Math.min(el.y, heightMm - clampedH)));
      if (
        Math.abs(clampedX - el.x) > 0.2 ||
        Math.abs(clampedY - el.y) > 0.2 ||
        Math.abs(clampedW - el.width) > 0.2 ||
        Math.abs(clampedH - el.height) > 0.2
      ) {
        next = { ...next, x: clampedX, y: clampedY, width: roundMm(clampedW), height: roundMm(clampedH) };
        fixesApplied++;
      }

      // 2. Running header page numbering
      if (next.type === 'running-header' && next.runningHeader) {
        if (next.runningHeader.pageNumberText.trim() !== String(pageNumber)) {
          next = {
            ...next,
            runningHeader: {
              ...next.runningHeader,
              pageNumberText: String(pageNumber),
            },
          };
          fixesApplied++;
        }
      }

      // 3. Page 1 masthead page count sync
      if (pageNumber === 1 && next.type === 'masthead' && next.masthead) {
        const expectedLabel = `पृष्ठ - ${toMarathiDigits(project.pages.length)}`;
        const hasMismatch = next.masthead.metaItems.some(
          (item) => item.includes('पृष्ठ') && item !== expectedLabel
        );
        if (hasMismatch) {
          next = {
            ...next,
            masthead: {
              ...next.masthead,
              metaItems: next.masthead.metaItems.map((item) =>
                item.includes('पृष्ठ') ? expectedLabel : item
              ),
            },
          };
          fixesApplied++;
        }
      }

      // 4. Clean editorial placeholder normalization on standalone images
      if (next.type === 'image' && next.image) {
        const isPh = next.image.isPlaceholder || isPlaceholderImageSrc(next.image.src);
        if (isPh && (next.image.src || !next.image.isPlaceholder || !next.image.placeholderLabel)) {
          next = {
            ...next,
            image: {
              ...next.image,
              src: '',
              isPlaceholder: true,
              placeholderLabel:
                next.image.placeholderLabel ||
                createEditorialPlaceholderLabel(next.image.caption || next.label || next.image.alt),
              aspectRatioLabel:
                next.image.aspectRatioLabel || computeAspectRatioLabel(next.width, next.height),
            },
          };
          fixesApplied++;
        }
      }

      // 5. Article fixes: enforce justified body alignment, compact blank lines, clamp spacing, inset width
      if (next.type === 'article' && next.article) {
        const innerW = Math.max(20, next.width - next.paddingMm * 2);
        let articleUpdated = next.article;
        let changed = false;

        if (articleUpdated.bodyStyle.align !== 'justify') {
          articleUpdated = {
            ...articleUpdated,
            bodyStyle: { ...articleUpdated.bodyStyle, align: 'justify' },
          };
          changed = true;
        }

        if (/\n\s*\n/.test(articleUpdated.body)) {
          articleUpdated = {
            ...articleUpdated,
            body: articleUpdated.body
              .split('\n')
              .map((line) => line.trim())
              .filter(Boolean)
              .join('\n'),
          };
          changed = true;
        }

        if ((articleUpdated.paragraphSpacingBeforePt ?? 0) > 6) {
          articleUpdated = { ...articleUpdated, paragraphSpacingBeforePt: 0 };
          changed = true;
        }
        if ((articleUpdated.paragraphSpacingAfterPt ?? 2.2) > 7) {
          articleUpdated = { ...articleUpdated, paragraphSpacingAfterPt: 2.2 };
          changed = true;
        }

        if (articleUpdated.insetImage) {
          const inset = articleUpdated.insetImage;
          const isPh = inset.isPlaceholder || isPlaceholderImageSrc(inset.src);
          const clampedPct =
            inset.position === 'top-full' ? 100 : Math.min(46, Math.max(34, inset.widthPct));
          if (
            (isPh && (inset.src || !inset.isPlaceholder || !inset.placeholderLabel)) ||
            clampedPct !== inset.widthPct
          ) {
            const imgW = inset.position === 'top-full' ? innerW : (innerW * clampedPct) / 100;
            articleUpdated = {
              ...articleUpdated,
              insetImage: {
                ...inset,
                src: isPh ? '' : inset.src,
                isPlaceholder: isPh,
                placeholderLabel:
                  inset.placeholderLabel ||
                  createEditorialPlaceholderLabel(inset.caption || next.label || articleUpdated.headline),
                aspectRatioLabel:
                  inset.aspectRatioLabel || computeAspectRatioLabel(imgW, inset.heightMm),
                widthPct: clampedPct,
              },
            };
            changed = true;
          }
        }

        if (changed) {
          next = { ...next, article: articleUpdated };
          fixesApplied++;
        }
      }

      return next;
    });

    return {
      ...nextPage,
      pageNumber,
      elements: fixedEls,
    };
  });

  const fixedProject: NewspaperProject = {
    ...project,
    pages: fixedPages,
    updatedAt: new Date().toISOString(),
  };

  return {
    project: fixedProject,
    fixesApplied,
    summaryMessage:
      fixesApplied > 0
        ? `${fixesApplied} तांत्रिक मांडणी दुरुस्त्या (Justify संरेखन, पान क्रमांक, मार्जिन, गटर व परिच्छेद अंतर) लागू केल्या.`
        : 'कोणत्याही स्वयंचलित दुरुस्तीची आवश्यकता आढळली नाही.',
  };
}

export interface SmartBalanceResult {
  project: NewspaperProject;
  placedCount: number;
  fixedImagesCount: number;
  remainingBlankRegions: number;
  insufficientApprovedNews: boolean;
  summaryMessage: string;
}

/**
 * Balances pages across the project:
 * - Normalizes missing photo frames to clean labeled editorial placeholders
 * - Fills empty unused regions ONLY with editor-approved News Manager drafts
 * - Never duplicates headlines/articles across pages
 * - Never fabricates unapproved news if approved content runs out
 */
export function balanceAndFillProjectPages(
  project: NewspaperProject,
  allDrafts: NewsDraft[],
  _flowMap?: Map<string, ArticleFlowResult>
): SmartBalanceResult {
  const autoFixed = autoFixProjectLayout(project);
  const workingProject = autoFixed.project;

  const approvedPool = allDrafts.filter(
    (d) => d.approvalStatus === 'approved' && d.headline.trim() && d.body.trim()
  );

  const usedNormalizedHeadlines = new Set<string>();
  const usedNormalizedBodies = new Set<string>();
  for (const pg of workingProject.pages) {
    for (const el of pg.elements) {
      if (el.type === 'article' && el.article) {
        if (el.article.headline.trim()) {
          usedNormalizedHeadlines.add(normalizeEditorialText(el.article.headline));
        }
        if (el.article.body.trim()) {
          usedNormalizedBodies.add(normalizeEditorialText(el.article.body.slice(0, 260)));
        }
      } else if (el.type === 'headline' && el.headline?.text.trim()) {
        usedNormalizedHeadlines.add(normalizeEditorialText(el.headline.text));
      }
    }
  }

  let fixedImagesCount = autoFixed.fixesApplied;
  let placedCount = 0;
  let remainingBlankRegions = 0;
  const consumedDraftIds = new Set<string>();

  const updatedPages: NewspaperPage[] = workingProject.pages.map((page) => {
    let workingPage = page;
    const { unusedRegions } = findUnusedRegions(
      workingPage,
      workingProject.pageSize,
      workingProject.orientation
    );

    if (unusedRegions.length === 0) {
      return workingPage;
    }

    let maxZ = Math.max(1, ...workingPage.elements.map((e) => e.zIndex));

    for (const region of unusedRegions) {
      const wantShort = region.areaMm2 < 6500;
      const wantLong = region.areaMm2 >= 15000;
      const candidates = approvedPool
        .filter((d) => {
          if (consumedDraftIds.has(d.id)) return false;
          const normHl = normalizeEditorialText(d.headline);
          const normBody = normalizeEditorialText(d.body.slice(0, 260));
          for (const existingHl of usedNormalizedHeadlines) {
            if (areTextsDuplicate(normHl, existingHl)) return false;
          }
          if (normBody.length >= 40) {
            for (const existingBody of usedNormalizedBodies) {
              if (areTextsDuplicate(normBody, existingBody)) return false;
            }
          }
          return true;
        })
        .sort((a, b) => {
          const pageMatchA = a.targetPageNumber === workingPage.pageNumber ? 8 : 0;
          const pageMatchB = b.targetPageNumber === workingPage.pageNumber ? 8 : 0;
          const lenScoreA = wantShort
            ? a.lengthVariant === 'short'
              ? 4
              : 0
            : wantLong
              ? a.lengthVariant === 'long'
                ? 4
                : 1
              : a.lengthVariant === 'medium'
                ? 4
                : 2;
          const lenScoreB = wantShort
            ? b.lengthVariant === 'short'
              ? 4
              : 0
            : wantLong
              ? b.lengthVariant === 'long'
                ? 4
                : 1
              : b.lengthVariant === 'medium'
                ? 4
                : 2;
          const scoreA = pageMatchA + categoryPriorityForPage(workingPage, a.category) + lenScoreA;
          const scoreB = pageMatchB + categoryPriorityForPage(workingPage, b.category) + lenScoreB;
          return scoreB - scoreA;
        });

      const chosen = candidates[0];
      if (!chosen) {
        remainingBlankRegions++;
        continue;
      }

      consumedDraftIds.add(chosen.id);
      usedNormalizedHeadlines.add(normalizeEditorialText(chosen.headline));
      if (chosen.body.trim()) {
        usedNormalizedBodies.add(normalizeEditorialText(chosen.body.slice(0, 260)));
      }

      maxZ += 1;
      const articleEl = buildArticleElementForRegion(chosen, region, maxZ, true);
      workingPage = {
        ...workingPage,
        elements: [...workingPage.elements, articleEl],
      };
      placedCount++;
    }

    return workingPage;
  });

  const updatedProject: NewspaperProject = {
    ...workingProject,
    pages: updatedPages,
    updatedAt: new Date().toISOString(),
  };
  void resolveProjectArticleFlows(updatedProject.pages);

  const insufficientApprovedNews = remainingBlankRegions > 0;
  let summaryMessage = '';
  if (placedCount > 0 && !insufficientApprovedNews) {
    summaryMessage = `${placedCount} मंजूर बातम्या रिकाम्या जागेत अचूक बसवल्या${
      fixedImagesCount > 0 ? ` आणि ${fixedImagesCount} मांडणी दुरुस्त्या लागू केल्या` : ''
    }.`;
  } else if (placedCount > 0 && insufficientApprovedNews) {
    summaryMessage = `${placedCount} मंजूर बातम्या बसवल्या, परंतु अजून ${remainingBlankRegions} रिकामी क्षेत्रे भरण्यासाठी News Manager मध्ये अधिक बातम्या Approve करा.`;
  } else if (fixedImagesCount > 0 && remainingBlankRegions === 0) {
    summaryMessage = `${fixedImagesCount} मांडणी दुरुस्त्या पूर्ण केल्या. सर्व पाने संतुलित आहेत.`;
  } else if (insufficientApprovedNews) {
    summaryMessage = `पानांवर ${remainingBlankRegions} रिकाम्या जागा आढळल्या. स्वयंचलित भरण्यासाठी कृपया News Manager मध्ये बातम्या जोडून 'Approved' करा (संपादकीय मंजुरीशिवाय AI बातमी आपोआप छापली जात नाही).`;
  } else {
    summaryMessage = 'सर्व पाने आधीपासूनच संतुलित आणि परिपूर्ण आहेत.';
  }

  return {
    project: updatedProject,
    placedCount,
    fixedImagesCount,
    remainingBlankRegions,
    insufficientApprovedNews,
    summaryMessage,
  };
}
