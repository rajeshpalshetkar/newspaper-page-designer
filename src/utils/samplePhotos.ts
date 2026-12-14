// Clean, non-invented Editorial Image Placeholder helpers.
// Replaces repetitive cartoon illustrations of real people or incidents with
// crisp editorial photo slot placeholders (showing slot label, aspect ratio,
// caption, and upload prompt) until an editor uploads a verified photograph.

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

function makeCleanEditorialSlotSvg(slotTag: string, title: string, accent = '#334155'): string {
  return svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420" data-editorial-placeholder="true">
      <rect width="640" height="420" fill="#f8fafc"/>
      <rect x="10" y="10" width="620" height="400" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="10 6"/>
      <path d="M24 24 L56 24 M24 24 L24 56" stroke="${accent}" stroke-width="3" fill="none"/>
      <path d="M616 24 L584 24 M616 24 L616 56" stroke="${accent}" stroke-width="3" fill="none"/>
      <path d="M24 396 L56 396 M24 396 L24 364" stroke="${accent}" stroke-width="3" fill="none"/>
      <path d="M616 396 L584 396 M616 396 L616 364" stroke="${accent}" stroke-width="3" fill="none"/>
      <rect x="248" y="128" width="144" height="96" rx="10" fill="#ffffff" stroke="#94a3b8" stroke-width="2"/>
      <circle cx="320" cy="176" r="24" fill="none" stroke="${accent}" stroke-width="3"/>
      <circle cx="320" cy="176" r="9" fill="${accent}"/>
      <rect x="292" y="118" width="56" height="14" rx="4" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.5"/>
      <text x="320" y="264" text-anchor="middle" fill="#1e293b" font-family="sans-serif" font-size="20" font-weight="700">${title}</text>
      <text x="320" y="294" text-anchor="middle" fill="#64748b" font-family="sans-serif" font-size="14" font-weight="600">${slotTag} · मूळ छायाचित्र अपलोड करा (Upload Photo)</text>
    </svg>
  `);
}

export const SAMPLE_PHOTOS = {
  inspectionWarehouse: makeCleanEditorialSlotSvg('SLOT-A1', 'स्थळ पाहणी / प्रकल्प छायाचित्र', '#1e3a8a'),
  civicMeeting: makeCleanEditorialSlotSvg('SLOT-B1', 'अधिकृत बैठक / परिषद छायाचित्र', '#1e293b'),
  streetSite1: makeCleanEditorialSlotSvg('SLOT-S1', 'परिसर पाहणी छायाचित्र १', '#0f766e'),
  streetSite2: makeCleanEditorialSlotSvg('SLOT-S2', 'परिसर पाहणी छायाचित्र २', '#1d4ed8'),
  streetSite3: makeCleanEditorialSlotSvg('SLOT-S3', 'परिसर पाहणी छायाचित्र ३', '#7c2d12'),
  streetSite4: makeCleanEditorialSlotSvg('SLOT-S4', 'परिसर पाहणी छायाचित्र ४', '#4c1d95'),
  portraitLeader: makeCleanEditorialSlotSvg('SLOT-P1', 'व्यक्तिचित्र / निवड छायाचित्र', '#334155'),
  reviewMeetingLarge: makeCleanEditorialSlotSvg('SLOT-M1', 'विकास प्रकल्प आढावा छायाचित्र', '#0f172a'),
  coastalAction: makeCleanEditorialSlotSvg('SLOT-C1', 'मैदानी उपक्रम / पर्यावरण छायाचित्र', '#0369a1'),
  policeAction: makeCleanEditorialSlotSvg('SLOT-L1', 'प्रशासकीय व सुरक्षा मोहीम छायाचित्र', '#991b1b'),
};

export const DEFAULT_NEWSPAPER_IMAGE = '';

export function isPlaceholderImageSrc(src?: string): boolean {
  const s = (src || '').trim();
  if (!s) return true;
  if (s.startsWith('data:image/svg+xml')) {
    const decoded = (() => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    })();
    if (
      decoded.includes('data-editorial-placeholder="true"') ||
      decoded.includes('नमुना') ||
      decoded.includes('परिसर पाहणी')
    ) {
      return true;
    }
  }
  return false;
}

export function computeAspectRatioLabel(widthMm: number, heightMm: number): string {
  if (widthMm <= 0 || heightMm <= 0) return '4:3';
  const ratio = widthMm / heightMm;
  if (ratio >= 2.1) return '21:9';
  if (ratio >= 1.65) return '16:9';
  if (ratio >= 1.4) return '3:2';
  if (ratio >= 1.18) return '4:3';
  if (ratio >= 0.88) return '1:1';
  if (ratio >= 0.68) return '3:4';
  return '2:3';
}

export function createEditorialPlaceholderLabel(hint = ''): string {
  const clean = hint
    .replace(/नमुना\s*छायाचित्र/g, '')
    .replace(/छायाचित्र/g, '')
    .trim();
  if (clean) return `${clean} — छायाचित्र जागा`;
  return 'संपादकीय छायाचित्र जागा';
}

export function getDefaultImageForLabel(hint = ''): string {
  const text = hint.toLowerCase();
  if (
    text.includes('पोलीस') ||
    text.includes('तपास') ||
    text.includes('कारवाई') ||
    text.includes('ब्रेकिंग') ||
    text.includes('crime')
  ) {
    return SAMPLE_PHOTOS.policeAction;
  }
  if (
    text.includes('खाडी') ||
    text.includes('गस्त') ||
    text.includes('पर्यावरण') ||
    text.includes('coastal')
  ) {
    return SAMPLE_PHOTOS.coastalAction;
  }
  if (
    text.includes('व्यक्ति') ||
    text.includes('प्रवक्ते') ||
    text.includes('निवड') ||
    text.includes('leader')
  ) {
    return SAMPLE_PHOTOS.portraitLeader;
  }
  if (
    text.includes('परिसर') ||
    text.includes('प्रभाग') ||
    text.includes('पाहणी') ||
    text.includes('जागा')
  ) {
    return SAMPLE_PHOTOS.streetSite1;
  }
  if (
    text.includes('बाजार') ||
    text.includes('गोदाम') ||
    text.includes('कृषी') ||
    text.includes('व्यापार')
  ) {
    return SAMPLE_PHOTOS.inspectionWarehouse;
  }
  if (text.includes('क्रीडा') || text.includes('आढावा') || text.includes('प्रकल्प')) {
    return SAMPLE_PHOTOS.reviewMeetingLarge;
  }
  return SAMPLE_PHOTOS.civicMeeting;
}
