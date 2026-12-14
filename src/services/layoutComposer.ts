import type {
  NewsCategory,
  NewsDraft,
  NewspaperElement,
  NewspaperPage,
  NewspaperProject,
  UnusedRegionMm,
} from '../types/newspaper';
import { createId, getPageDimensionsMm, roundMm } from '../utils/dimensions';
import { getDefaultImageForLabel } from '../utils/samplePhotos';
import { resolveProjectArticleFlows, type ArticleFlowResult } from '../utils/textFlow';
import {
  areTextsDuplicate,
  findUnusedRegions,
  normalizeEditorialText,
} from './layoutValidator';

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

  const isLeadSize = width >= 150 && height >= 95;
  const isCompact = width < 75 || height < 60;

  const headlinePt = isLeadSize ? 19 : isCompact ? 12.5 : 15;
  const subheadlinePt = isLeadSize ? 11.5 : isCompact ? 9 : 10;
  const bodyPt = isCompact ? 8.8 : 9.4;

  const attachPhoto = includeInsetPhoto && width >= 92 && height >= 68;
  const photoSrc = attachPhoto
    ? draft.imageSrc?.trim() || getDefaultImageForLabel(`${draft.category} ${draft.headline}`)
    : undefined;

  return {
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
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderStyle: 'solid',
    borderRadiusMm: 0.6,
    article: {
      headline: draft.headline.trim(),
      subheadline: draft.subheadline?.trim() || undefined,
      byline: draft.byline?.trim() || undefined,
      body: draft.body.trim(),
      columns,
      columnGapMm: 3.5,
      columnRule: columns >= 2,
      columnRuleColor: '#cbd5e1',
      headlineStyle: {
        fontFamily: 'Noto Serif Devanagari',
        fontSizePt: headlinePt,
        fontWeight: 800,
        lineHeight: 1.24,
        align: 'left',
        color: isLeadSize ? '#b91c1c' : '#111827',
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
        fontSizePt: 8.4,
        fontWeight: 700,
        lineHeight: 1.3,
        align: 'left',
        color: '#b91c1c',
      },
      bodyStyle: {
        fontFamily: 'Noto Serif Devanagari',
        fontSizePt: bodyPt,
        fontWeight: 400,
        lineHeight: 1.44,
        align: 'justify',
        color: '#1e293b',
      },
      ...(attachPhoto && photoSrc
        ? {
            insetImage: {
              src: photoSrc,
              caption: draft.category ? `${draft.category} · प्रातिनिधिक छायाचित्र` : 'प्रातिनिधिक छायाचित्र',
              position: width >= 145 ? 'top-right' : 'top-full',
              widthPct: width >= 145 ? 42 : 100,
              heightMm: Math.min(42, Math.max(24, Math.round(height * 0.34))),
              fit: 'cover' as const,
            },
          }
        : {}),
    },
  };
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
 * - Attaches default editorial imagery to any missing image slots
 * - Fills empty unused regions ONLY with editor-approved News Manager drafts
 * - Never duplicates headlines/articles across pages
 * - Never fabricates unapproved news if approved content runs out
 */
export function balanceAndFillProjectPages(
  project: NewspaperProject,
  allDrafts: NewsDraft[],
  _flowMap?: Map<string, ArticleFlowResult>
): SmartBalanceResult {
  const approvedPool = allDrafts.filter(
    (d) => d.approvalStatus === 'approved' && d.headline.trim() && d.body.trim()
  );

  // Track already used headlines and bodies across the whole project to prevent duplicates
  const usedNormalizedHeadlines = new Set<string>();
  const usedNormalizedBodies = new Set<string>();
  for (const pg of project.pages) {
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

  let fixedImagesCount = 0;
  let placedCount = 0;
  let remainingBlankRegions = 0;
  const consumedDraftIds = new Set<string>();

  const updatedPages: NewspaperPage[] = project.pages.map((page) => {
    // Step 1: Ensure every image element & insetImage has a valid source
    const normalizedEls = page.elements.map((el) => {
      if (el.type === 'image' && el.image && !el.image.src?.trim()) {
        fixedImagesCount++;
        return {
          ...el,
          image: {
            ...el.image,
            src: getDefaultImageForLabel(el.label || el.image.alt || el.image.caption),
          },
        };
      }
      if (el.type === 'article' && el.article?.insetImage && !el.article.insetImage.src?.trim()) {
        fixedImagesCount++;
        return {
          ...el,
          article: {
            ...el.article,
            insetImage: {
              ...el.article.insetImage,
              src: getDefaultImageForLabel(
                el.article.insetImage.caption || el.label || el.article.headline
              ),
            },
          },
        };
      }
      return el;
    });

    let workingPage: NewspaperPage = { ...page, elements: normalizedEls };

    // Step 2: Detect unused printable space
    const { unusedRegions } = findUnusedRegions(
      workingPage,
      project.pageSize,
      project.orientation
    );

    if (unusedRegions.length === 0) {
      return workingPage;
    }

    let maxZ = Math.max(1, ...workingPage.elements.map((e) => e.zIndex));

    for (const region of unusedRegions) {
      // Pick highest priority unused approved draft fitting the region
      const wantShort = region.areaMm2 < 6500;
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
          const scoreA =
            categoryPriorityForPage(workingPage, a.category) +
            (wantShort ? (a.lengthVariant === 'short' ? 4 : 0) : a.lengthVariant !== 'short' ? 3 : 0);
          const scoreB =
            categoryPriorityForPage(workingPage, b.category) +
            (wantShort ? (b.lengthVariant === 'short' ? 4 : 0) : b.lengthVariant !== 'short' ? 3 : 0);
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

  // Ensure linked flows stay healthy after update
  const updatedProject: NewspaperProject = {
    ...project,
    pages: updatedPages,
    updatedAt: new Date().toISOString(),
  };
  void resolveProjectArticleFlows(updatedProject.pages);

  const insufficientApprovedNews = remainingBlankRegions > 0;
  let summaryMessage = '';
  if (placedCount > 0 && !insufficientApprovedNews) {
    summaryMessage = `${placedCount} मंजूर बातम्या रिकाम्या जागेत अचूक बसवल्या${
      fixedImagesCount > 0 ? ` आणि ${fixedImagesCount} रिकाम्या प्रतिमा दुरुस्त केल्या` : ''
    }.`;
  } else if (placedCount > 0 && insufficientApprovedNews) {
    summaryMessage = `${placedCount} मंजूर बातम्या बसवल्या, परंतु अजून ${remainingBlankRegions} रिकामी क्षेत्रे भरण्यासाठी News Manager मध्ये अधिक बातम्या Approve करा.`;
  } else if (fixedImagesCount > 0 && remainingBlankRegions === 0) {
    summaryMessage = `${fixedImagesCount} रिकाम्या प्रतिमा दुरुस्त केल्या. सर्व पाने संतुलित आहेत.`;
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
