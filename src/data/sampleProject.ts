import type { NewspaperPage, NewspaperProject } from '../types/newspaper';
import { NEWSPAPER_TEMPLATES, getTemplateById } from './templates';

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

  // Link Page 1 right-top story overflow to Page 2 continuation frame as a live demo of linked text flow
  const p1RightStory = pages[0].elements.find((e) => e.label === 'उजवी मुख्य बातमी (३ स्तंभ)');
  const p2Continuation = pages[1].elements.find((e) => e.label === 'पुढील बातमी १ (पान १ वरून)');
  if (p1RightStory?.article && p2Continuation?.article) {
    p1RightStory.article.linkedToId = p2Continuation.id;
    p1RightStory.article.continuationOutLabel = 'पान २ वर';
    p2Continuation.article.continuedFromId = p1RightStory.id;
    p2Continuation.article.continuationInLabel = 'पान १ वरून';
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
    schemaVersion: 2,
  };
}

export function createSampleFourPageProject(): NewspaperProject {
  return createSampleEightPageProject();
}

export function upgradeSampleProjectToEightPages(
  project: NewspaperProject
): { upgraded: NewspaperProject; didUpgrade: boolean } {
  if (
    project.id !== 'sample-maharashtra-weekly-v1' ||
    project.schemaVersion >= 2 ||
    project.pages.length !== 4
  ) {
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

  const page1 = {
    ...project.pages[0],
    elements: project.pages[0].elements.map((el) =>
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

  const movedBackPage = renumberPage(project.pages[3], 8);

  const upgraded: NewspaperProject = {
    ...project,
    name:
      project.name === 'महाराष्ट्र गुन्हे समाचार · नमुना अंक (४ पाने)'
        ? 'महाराष्ट्र गुन्हे समाचार · संपूर्ण अंक (८ पाने)'
        : project.name,
    pages: [page1, project.pages[1], project.pages[2], ...addedInnerPages, movedBackPage],
    updatedAt: new Date().toISOString(),
    schemaVersion: 2,
  };

  return { upgraded, didUpgrade: true };
}
