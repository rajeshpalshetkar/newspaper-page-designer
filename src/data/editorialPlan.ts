import type { EditorialPagePlan } from '../types/newspaper';

const PLAN_STORAGE_KEY = 'newspaper-editorial-plan-v1';

export const DEFAULT_EIGHT_PAGE_PLAN: EditorialPagePlan[] = [
  {
    pageNumber: 1,
    titleMr: 'पान १ · मुखपृष्ठ (Front Page)',
    templateId: 'front-page',
    categories: ['Maharashtra', 'National', 'Public Interest'],
    summaryMr: 'मुख्य महामथळा (Lead Story), २–३ दुय्यम बातम्या, प्रमुख छायाचित्रे व ठळक घडामोडी.',
    recommendedStories: 4,
    includeFactBox: true,
  },
  {
    pageNumber: 2,
    titleMr: 'पान २ · संपादकीय व प्रशासन',
    templateId: 'editorial-page',
    categories: ['Public Interest', 'Maharashtra', 'National'],
    summaryMr: 'संपादकीय स्तंभ, शासन व प्रशासनविषयक घडामोडी, पान १ वरील पुढील बातम्या.',
    recommendedStories: 5,
    includeFactBox: false,
  },
  {
    pageNumber: 3,
    titleMr: 'पान ३ · विकास, पायाभूत सुविधा व नागरी प्रश्न',
    templateId: 'standard-news',
    categories: ['Local', 'District', 'Public Interest'],
    summaryMr: 'शहरी व ग्रामीण पायाभूत प्रकल्प, पाणी-रस्ते विकास आणि विशेष पाहणी अहवाल.',
    recommendedStories: 5,
    includeFactBox: true,
  },
  {
    pageNumber: 4,
    titleMr: 'पान ४ · महाराष्ट्र राज्य व सार्वजनिक कामे',
    templateId: 'civic-inspection',
    categories: ['Maharashtra', 'Local', 'Public Interest'],
    summaryMr: 'राज्यस्तरीय निर्णय, महानगरपालिका व नगरपरिषद विकासकामे, ४-फोटो स्थळ पाहणी.',
    recommendedStories: 5,
    includeFactBox: false,
  },
  {
    pageNumber: 5,
    titleMr: 'पान ५ · राजकारण, जनसभा व धोरणे',
    templateId: 'political-news',
    categories: ['Politics', 'Maharashtra', 'National'],
    summaryMr: 'राजकीय घडामोडी, संघटनात्मक बैठका, धोरणात्मक चर्चा आणि विश्लेषण.',
    recommendedStories: 4,
    includeFactBox: true,
  },
  {
    pageNumber: 6,
    titleMr: 'पान ६ · गुन्हे, पोलीस व सार्वजनिक सुरक्षा',
    templateId: 'crime-investigation',
    categories: ['Crime', 'Local', 'Public Interest'],
    summaryMr: 'पोलीस कारवाई, तपास वृत्तांत, सायबर सुरक्षा व नागरिकांसाठी कायदेशीर सूचना.',
    recommendedStories: 5,
    includeFactBox: true,
  },
  {
    pageNumber: 7,
    titleMr: 'पान ७ · जिल्हा व स्थानिक (कृषी, शिक्षण, आरोग्य, रोजगार)',
    templateId: 'district-news',
    categories: ['District', 'Agriculture', 'Education', 'Health', 'Business'],
    summaryMr: 'तालुका घडामोडी, शेतकरी व बाजारपेठ, शैक्षणिक उपक्रम आणि आरोग्य शिबिरे.',
    recommendedStories: 6,
    includeFactBox: true,
  },
  {
    pageNumber: 8,
    titleMr: 'पान ८ · विशेष अहवाल, पर्यावरण, क्रीडा व मलपृष्ठ',
    templateId: 'back-page',
    categories: ['Public Interest', 'Sports', 'Technology', 'Local'],
    summaryMr: 'विशेष तपास अहवाल, पर्यावरण संरक्षण, स्थानिक उपक्रम व प्रकाशन तळटीप.',
    recommendedStories: 5,
    includeFactBox: false,
  },
];

export function readEditorialPlan(): EditorialPagePlan[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PLAN_STORAGE_KEY) || 'null');
    if (Array.isArray(raw) && raw.length >= 1) {
      return raw as EditorialPagePlan[];
    }
  } catch {
    // Fallback to default plan
  }
  return DEFAULT_EIGHT_PAGE_PLAN;
}

export function saveEditorialPlan(plan: EditorialPagePlan[]): void {
  localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(plan));
}
