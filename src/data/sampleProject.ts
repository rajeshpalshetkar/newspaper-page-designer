import type { NewspaperProject } from '../types/newspaper';
import { NEWSPAPER_TEMPLATES } from './templates';

export function createSampleFourPageProject(): NewspaperProject {
  const now = new Date().toISOString();
  const meta = {
    newspaperTitle: 'महाराष्ट्र गुन्हे समाचार',
    tagline: 'खऱ्या माहितीचा शोध घेणारे मराठी साप्ताहिक',
    email: 'maharashtragunhesamachar@gmail.com',
    editorName: 'तुकाराम नि. देवकते',
    rniNumber: 'RNI MAHMAR/2012/57757',
    editionInfo: 'सोमवार : ३० नोव्हेंबर ते ६ डिसेंबर २०२६',
    pageSize: 'a3' as const,
    orientation: 'portrait' as const,
  };

  const front = NEWSPAPER_TEMPLATES.find((t) => t.id === 'front-page')!;
  const editorial = NEWSPAPER_TEMPLATES.find((t) => t.id === 'editorial-page')!;
  const standard = NEWSPAPER_TEMPLATES.find((t) => t.id === 'standard-news')!;
  const back = NEWSPAPER_TEMPLATES.find((t) => t.id === 'back-page')!;

  const page1 = front.buildPage(1, meta);
  const page2 = editorial.buildPage(2, meta);
  const page3 = standard.buildPage(3, meta);
  const page4 = back.buildPage(4, meta);

  // Link Page 1 right-top story overflow to Page 2 continuation frame as a live demo of linked text flow
  const p1RightStory = page1.elements.find((e) => e.label === 'उजवी मुख्य बातमी (३ स्तंभ)');
  const p2Continuation = page2.elements.find((e) => e.label === 'पुढील बातमी १ (पान १ वरून)');
  if (p1RightStory?.article && p2Continuation?.article) {
    p1RightStory.article.linkedToId = p2Continuation.id;
    p1RightStory.article.continuationOutLabel = 'पान २ वर';
    p2Continuation.article.continuedFromId = p1RightStory.id;
    p2Continuation.article.continuationInLabel = 'पान १ वरून';
  }

  return {
    id: 'sample-maharashtra-weekly-v1',
    name: 'महाराष्ट्र गुन्हे समाचार · नमुना अंक (४ पाने)',
    newspaperTitle: meta.newspaperTitle,
    tagline: meta.tagline,
    email: meta.email,
    editorName: meta.editorName,
    rniNumber: meta.rniNumber,
    editionInfo: meta.editionInfo,
    pageSize: 'a3',
    orientation: 'portrait',
    pages: [page1, page2, page3, page4],
    createdAt: now,
    updatedAt: now,
    schemaVersion: 1,
  };
}
