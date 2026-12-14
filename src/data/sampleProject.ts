import type { NewspaperElement, NewspaperPage, NewspaperProject } from '../types/newspaper';
import {
  NEWSPAPER_TEMPLATES,
  buildMarathiPool,
  fillArticleElementToBox,
  getTemplateById,
} from './templates';
import { getDefaultImageForLabel } from '../utils/samplePhotos';
import { computeArticleTextFlow } from '../utils/textFlow';

export const SAMPLE_PROJECT_META = {
  newspaperTitle: 'महाराष्ट्र गुन्हे समाचार',
  tagline: 'खऱ्या माहितीचा शोध घेणारे मराठी साप्ताहिक',
  email: 'maharashtragunhesamachar@gmail.com',
  editorName: 'तुकाराम नि. देवकते',
  rniNumber: 'RNI MAHMAR/2012/57757',
  editionInfo: 'सोमवार : ३० नोव्हेंबर ते ६ डिसेंबर २०२६',
  pageSize: 'a3' as const,
  orientation: 'portrait' as const,
};

function renumberPage(page: NewspaperPage, pageNumber: number): NewspaperPage {
  return {
    ...page,
    pageNumber,
    name: page.name.match(/^पान \d+/)
      ? page.name.replace(/^पान \d+/, `पान ${pageNumber}`)
      : `पान ${pageNumber} · ${page.name}`,
    elements: page.elements.map((el) =>
      el.type === 'running-header' && el.runningHeader
        ? {
            ...el,
            runningHeader: {
              ...el.runningHeader,
              pageNumberText: String(pageNumber),
            },
          }
        : el
    ),
  };
}

function isStarterFillerText(text: string | undefined): boolean {
  const t = (text || '').trim();
  return (
    t.length === 0 ||
    t.startsWith('स्थानिक प्रशासनाने नागरिकांसाठी') ||
    t.startsWith('संबंधित विभागाने दिलेल्या माहितीनुसार')
  );
}

function fillLinkedStoryPair(
  sourceEl: NewspaperElement,
  targetEl: NewspaperElement,
  force = false
): void {
  if (!sourceEl.article || !targetEl.article) return;

  sourceEl.article.linkedToId = targetEl.id;
  sourceEl.article.continuationOutLabel = 'पान २ वर';
  targetEl.article.continuedFromId = sourceEl.id;
  targetEl.article.continuationInLabel = 'पान १ वरून';

  const sourceFlow = computeArticleTextFlow(sourceEl);
  if (!force && !isStarterFillerText(sourceEl.article.body) && sourceFlow.hasOverflow) {
    return;
  }

  const pool = buildMarathiPool(5, 28);
  const flow1 = computeArticleTextFlow(sourceEl, pool);
  const flow2 = computeArticleTextFlow(targetEl, flow1.overflowText);

  let secondSlice = flow2.visibleText.trim();
  if (flow2.hasOverflow && secondSlice.length > 60) {
    const lastDanda = secondSlice.lastIndexOf('।');
    if (lastDanda > secondSlice.length - 140 && lastDanda > 40) {
      secondSlice = secondSlice.slice(0, lastDanda + 1);
    }
  }

  sourceEl.article.body = [flow1.visibleText.trim(), secondSlice].filter(Boolean).join('\n');
}

function fillPageElementsContent(page: NewspaperPage): NewspaperPage {
  return {
    ...page,
    elements: page.elements.map((el, idx) => {
      if (el.type === 'article') {
        return fillArticleElementToBox(el, page.pageNumber * 3 + idx);
      }
      if (el.type === 'image' && el.image && !el.image.src) {
        return {
          ...el,
          image: {
            ...el.image,
            src: getDefaultImageForLabel(el.label || el.image.alt || el.image.caption),
          },
        };
      }
      return el;
    }),
  };
}

export function createSampleEightPageProject(): NewspaperProject {
  const now = new Date().toISOString();
  const meta = SAMPLE_PROJECT_META;

  const pageOrderTemplateIds = [
    'front-page',
    'editorial-page',
    'standard-news',
    'civic-inspection',
    'political-news',
    'crime-investigation',
    'district-news',
    'back-page',
  ];

  const pages = pageOrderTemplateIds.map((tplId, idx) => {
    const tpl = NEWSPAPER_TEMPLATES.find((t) => t.id === tplId) ?? getTemplateById(tplId);
    return tpl.buildPage(idx + 1, meta);
  });

  // Ensure Page 1 masthead reflects 8 pages
  pages[0] = {
    ...pages[0],
    elements: pages[0].elements.map((el) =>
      el.type === 'masthead' && el.masthead
        ? {
            ...el,
            masthead: {
              ...el.masthead,
              metaItems: el.masthead.metaItems.map((item) =>
                item.startsWith('पृष्ठ') ? 'पृष्ठ - ८' : item
              ),
            },
          }
        : el
    ),
  };

  // Link Page 1 right-top story overflow to Page 2 continuation frame and size body to fill both boxes
  const p1RightStory = pages[0].elements.find((e) => e.label === 'उजवी मुख्य बातमी (३ स्तंभ)');
  const p2Continuation = pages[1].elements.find((e) => e.label === 'पुढील बातमी १ (पान १ वरून)');
  if (p1RightStory && p2Continuation) {
    fillLinkedStoryPair(p1RightStory, p2Continuation, true);
  }

  return {
    id: 'sample-maharashtra-weekly-v1',
    name: 'महाराष्ट्र गुन्हे समाचार · संपूर्ण अंक (८ पाने)',
    newspaperTitle: meta.newspaperTitle,
    tagline: meta.tagline,
    email: meta.email,
    editorName: meta.editorName,
    rniNumber: meta.rniNumber,
    editionInfo: meta.editionInfo,
    pageSize: 'a3',
    orientation: 'portrait',
    pages,
    createdAt: now,
    updatedAt: now,
    schemaVersion: 3,
  };
}

export function createSampleFourPageProject(): NewspaperProject {
  return createSampleEightPageProject();
}

export function upgradeSampleProjectToEightPages(
  project: NewspaperProject
): { upgraded: NewspaperProject; didUpgrade: boolean } {
  if (project.id !== 'sample-maharashtra-weekly-v1' || project.schemaVersion >= 3) {
    return { upgraded: project, didUpgrade: false };
  }

  const meta = {
    newspaperTitle: project.newspaperTitle || SAMPLE_PROJECT_META.newspaperTitle,
    tagline: project.tagline || SAMPLE_PROJECT_META.tagline,
    email: project.email || SAMPLE_PROJECT_META.email,
    editorName: project.editorName || SAMPLE_PROJECT_META.editorName,
    rniNumber: project.rniNumber || SAMPLE_PROJECT_META.rniNumber,
    editionInfo: project.editionInfo || SAMPLE_PROJECT_META.editionInfo,
    pageSize: project.pageSize,
    orientation: project.orientation,
  };

  let pages = project.pages;

  if (pages.length === 4) {
    const page1 = {
      ...pages[0],
      elements: pages[0].elements.map((el) =>
        el.type === 'masthead' && el.masthead
          ? {
              ...el,
              masthead: {
                ...el.masthead,
                metaItems: el.masthead.metaItems.map((item) =>
                  item === 'पृष्ठ - ४' ? 'पृष्ठ - ८' : item
                ),
              },
            }
          : el
      ),
    };

    const innerTemplates = [
      'civic-inspection',
      'political-news',
      'crime-investigation',
      'district-news',
    ];

    const addedInnerPages = innerTemplates.map((tplId, offset) =>
      getTemplateById(tplId).buildPage(4 + offset, meta)
    );

    const movedBackPage = renumberPage(pages[3], 8);
    pages = [page1, pages[1], pages[2], ...addedInnerPages, movedBackPage];
  }

  // Upgrade short starter filler text across all pages to fill frames completely without wiping custom user edits
  pages = pages.map((pg) => fillPageElementsContent(pg));

  // Ensure Page 1 -> Page 2 linked story fills both frames cleanly
  if (pages.length >= 2) {
    const p1Right = pages[0].elements.find((e) => e.label === 'उजवी मुख्य बातमी (३ स्तंभ)');
    const p2Cont = pages[1].elements.find((e) => e.label === 'पुढील बातमी १ (पान १ वरून)');
    if (p1Right && p2Cont) {
      fillLinkedStoryPair(p1Right, p2Cont);
    }
  }

  const upgraded: NewspaperProject = {
    ...project,
    name:
      project.name === 'महाराष्ट्र गुन्हे समाचार · नमुना अंक (४ पाने)'
        ? 'महाराष्ट्र गुन्हे समाचार · संपूर्ण अंक (८ पाने)'
        : project.name,
    pages,
    updatedAt: new Date().toISOString(),
    schemaVersion: 3,
  };

  return { upgraded, didUpgrade: true };
}
