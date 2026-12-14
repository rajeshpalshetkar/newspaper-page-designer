// Clean inline SVG editorial photography placeholders rendered as data URLs
// Used in templates and the starter 4-page sample newspaper so there are zero
// broken external URLs, zero CORS issues during 300 DPI canvas capture, and
// realistic documentary newsprint visuals that users can replace with real photos.

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

export const SAMPLE_PHOTOS = {
  inspectionWarehouse: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480">
      <defs>
        <linearGradient id="sky1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#334155"/>
          <stop offset="100%" stop-color="#1e293b"/>
        </linearGradient>
      </defs>
      <rect width="640" height="480" fill="url(#sky1)"/>
      <rect x="0" y="340" width="640" height="140" fill="#475569"/>
      <rect x="60" y="90" width="520" height="250" fill="#64748b" stroke="#94a3b8" stroke-width="4"/>
      <rect x="95" y="130" width="130" height="180" fill="#cbd5e1" stroke="#334155" stroke-width="3"/>
      <rect x="245" y="150" width="150" height="160" fill="#e2e8f0" stroke="#334155" stroke-width="3"/>
      <rect x="415" y="120" width="130" height="190" fill="#94a3b8" stroke="#334155" stroke-width="3"/>
      <rect x="115" y="160" width="90" height="45" fill="#1d4ed8" opacity="0.8"/>
      <rect x="265" y="180" width="110" height="50" fill="#b91c1c" opacity="0.85"/>
      <circle cx="480" cy="240" r="36" fill="#0f172a" opacity="0.5"/>
      <path d="M40 340 L600 340" stroke="#e2e8f0" stroke-width="3"/>
      <rect x="24" y="428" width="592" height="32" rx="4" fill="#0f172a" opacity="0.72"/>
      <text x="40" y="449" fill="#f8fafc" font-family="sans-serif" font-size="16" font-weight="700">तपासणी मोहीम · नमुना वृत्तचित्र १</text>
    </svg>
  `),

  civicMeeting: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 480">
      <defs>
        <linearGradient id="wall" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#f8fafc"/>
          <stop offset="100%" stop-color="#cbd5e1"/>
        </linearGradient>
      </defs>
      <rect width="800" height="480" fill="url(#wall)"/>
      <rect x="60" y="40" width="680" height="180" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/>
      <rect x="120" y="70" width="160" height="110" fill="#1e3a8a" opacity="0.16" stroke="#1e3a8a" stroke-width="2"/>
      <rect x="520" y="70" width="160" height="110" fill="#991b1b" opacity="0.14" stroke="#991b1b" stroke-width="2"/>
      <path d="M90 360 L710 360 L760 460 L40 460 Z" fill="#78350f"/>
      <path d="M110 360 L690 360 L735 445 L65 445 Z" fill="#92400e"/>
      <circle cx="220" cy="270" r="34" fill="#334155"/>
      <path d="M170 360 C170 315 270 315 270 360 Z" fill="#475569"/>
      <circle cx="340" cy="255" r="38" fill="#1e293b"/>
      <path d="M285 360 C285 305 395 305 395 360 Z" fill="#f1f5f9" stroke="#334155" stroke-width="3"/>
      <circle cx="470" cy="260" r="36" fill="#334155"/>
      <path d="M415 360 C415 310 525 310 525 360 Z" fill="#1e3a8a"/>
      <circle cx="590" cy="272" r="33" fill="#475569"/>
      <path d="M540 360 C540 315 640 315 640 360 Z" fill="#334155"/>
      <rect x="24" y="422" width="752" height="36" rx="4" fill="#0f172a" opacity="0.72"/>
      <text x="42" y="446" fill="#f8fafc" font-family="sans-serif" font-size="16" font-weight="700">मंत्रालय बैठक · नमुना छायाचित्र</text>
    </svg>
  `),

  streetSite1: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
      <rect width="480" height="360" fill="#dbeafe"/>
      <rect x="0" y="240" width="480" height="120" fill="#64748b"/>
      <polygon points="40,160 260,110 440,150 440,250 40,250" fill="#94a3b8" stroke="#334155" stroke-width="3"/>
      <rect x="80" y="180" width="110" height="70" fill="#475569"/>
      <rect x="230" y="175" width="140" height="75" fill="#cbd5e1"/>
      <path d="M40 160 L260 110 L440 150" stroke="#b91c1c" stroke-width="5" fill="none"/>
      <text x="20" y="336" fill="#ffffff" font-family="sans-serif" font-size="15" font-weight="700">परिसर पाहणी · १</text>
    </svg>
  `),

  streetSite2: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
      <rect width="480" height="360" fill="#e2e8f0"/>
      <rect x="0" y="250" width="480" height="110" fill="#475569"/>
      <rect x="30" y="90" width="420" height="160" fill="#64748b" stroke="#1e293b" stroke-width="3"/>
      <path d="M30 90 L450 90 M30 130 L450 130 M30 170 L450 170 M30 210 L450 210" stroke="#cbd5e1" stroke-width="2"/>
      <rect x="190" y="150" width="100" height="100" fill="#1e293b"/>
      <text x="20" y="336" fill="#ffffff" font-family="sans-serif" font-size="15" font-weight="700">परिसर पाहणी · २</text>
    </svg>
  `),

  streetSite3: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
      <rect width="480" height="360" fill="#f1f5f9"/>
      <rect x="0" y="235" width="480" height="125" fill="#334155"/>
      <rect x="55" y="70" width="180" height="165" fill="#94a3b8"/>
      <rect x="255" y="100" width="170" height="135" fill="#cbd5e1"/>
      <rect x="75" y="95" width="45" height="45" fill="#e2e8f0"/>
      <rect x="145" y="95" width="45" height="45" fill="#e2e8f0"/>
      <rect x="275" y="130" width="130" height="34" fill="#1d4ed8"/>
      <text x="20" y="336" fill="#ffffff" font-family="sans-serif" font-size="15" font-weight="700">परिसर पाहणी · ३</text>
    </svg>
  `),

  streetSite4: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
      <rect width="480" height="360" fill="#e0f2fe"/>
      <rect x="0" y="255" width="480" height="105" fill="#475569"/>
      <rect x="25" y="110" width="430" height="145" fill="#334155"/>
      <rect x="45" y="128" width="390" height="32" fill="#0369a1"/>
      <rect x="65" y="175" width="100" height="80" fill="#94a3b8"/>
      <rect x="190" y="175" width="100" height="80" fill="#cbd5e1"/>
      <rect x="315" y="175" width="100" height="80" fill="#94a3b8"/>
      <text x="20" y="336" fill="#ffffff" font-family="sans-serif" font-size="15" font-weight="700">परिसर पाहणी · ४</text>
    </svg>
  `),

  portraitLeader: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500">
      <defs>
        <linearGradient id="bgP" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#e2e8f0"/>
          <stop offset="100%" stop-color="#94a3b8"/>
        </linearGradient>
      </defs>
      <rect width="400" height="500" fill="url(#bgP)"/>
      <circle cx="200" cy="175" r="74" fill="#334155"/>
      <path d="M75 460 C75 305 325 305 325 460 Z" fill="#1e3a8a"/>
      <path d="M165 315 L200 390 L235 315 Z" fill="#f8fafc"/>
      <rect x="20" y="446" width="360" height="34" rx="4" fill="#0f172a" opacity="0.72"/>
      <text x="36" y="468" fill="#f8fafc" font-family="sans-serif" font-size="15" font-weight="700">निवड / व्यक्तिचित्र नमुना</text>
    </svg>
  `),

  reviewMeetingLarge: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 520">
      <rect width="800" height="520" fill="#f1f5f9"/>
      <rect x="40" y="35" width="720" height="220" fill="#e2e8f0" stroke="#cbd5e1" stroke-width="2"/>
      <rect x="290" y="55" width="220" height="125" fill="#1e293b"/>
      <rect x="315" y="75" width="170" height="85" fill="#38bdf8" opacity="0.35"/>
      <rect x="90" y="320" width="620" height="150" rx="8" fill="#92400e"/>
      <circle cx="210" cy="275" r="32" fill="#334155"/>
      <circle cx="400" cy="260" r="42" fill="#0f172a"/>
      <circle cx="590" cy="275" r="32" fill="#334155"/>
      <path d="M335 320 C335 280 465 280 465 320 Z" fill="#f8fafc" stroke="#1e293b" stroke-width="3"/>
      <rect x="24" y="462" width="752" height="34" rx="4" fill="#0f172a" opacity="0.72"/>
      <text x="42" y="485" fill="#f8fafc" font-family="sans-serif" font-size="16" font-weight="700">आढावा बैठक व विकास प्रकल्प · नमुना छायाचित्र</text>
    </svg>
  `),

  coastalAction: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420">
      <defs>
        <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#bae6fd"/>
          <stop offset="55%" stop-color="#94a3b8"/>
          <stop offset="100%" stop-color="#334155"/>
        </linearGradient>
      </defs>
      <rect width="640" height="420" fill="url(#sea)"/>
      <path d="M0 245 Q160 220 320 245 T640 245 L640 420 L0 420 Z" fill="#1e293b" opacity="0.82"/>
      <rect x="110" y="175" width="140" height="75" fill="#475569"/>
      <rect x="285" y="160" width="95" height="90" fill="#64748b"/>
      <circle cx="465" cy="205" r="24" fill="#b91c1c"/>
      <rect x="24" y="366" width="592" height="32" rx="4" fill="#0f172a" opacity="0.72"/>
      <text x="40" y="388" fill="#f8fafc" font-family="sans-serif" font-size="15" font-weight="700">खाडी परिसर कारवाई · नमुना छायाचित्र</text>
    </svg>
  `),

  policeAction: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420">
      <rect width="640" height="420" fill="#1e293b"/>
      <rect x="60" y="65" width="520" height="250" fill="#334155" stroke="#475569" stroke-width="3"/>
      <rect x="110" y="130" width="180" height="120" fill="#0f172a" stroke="#64748b" stroke-width="2"/>
      <rect x="330" y="130" width="200" height="120" fill="#0f172a" stroke="#64748b" stroke-width="2"/>
      <circle cx="200" cy="190" r="28" fill="#b91c1c"/>
      <circle cx="430" cy="190" r="28" fill="#1d4ed8"/>
      <rect x="24" y="366" width="592" height="32" rx="4" fill="#0f172a" opacity="0.85"/>
      <text x="40" y="388" fill="#f8fafc" font-family="sans-serif" font-size="15" font-weight="700">पोलीस तपास व जप्ती · नमुना छायाचित्र</text>
    </svg>
  `),
};

export const DEFAULT_NEWSPAPER_IMAGE = SAMPLE_PHOTOS.civicMeeting;

export function getDefaultImageForLabel(hint = ''): string {
  const text = hint.toLowerCase();
  if (text.includes('पोलीस') || text.includes('तपास') || text.includes('कारवाई') || text.includes('ब्रेकिंग') || text.includes('crime')) {
    return SAMPLE_PHOTOS.policeAction;
  }
  if (text.includes('खाडी') || text.includes('गस्त') || text.includes('पर्यावरण') || text.includes('coastal')) {
    return SAMPLE_PHOTOS.coastalAction;
  }
  if (text.includes('व्यक्ति') || text.includes('प्रवक्ते') || text.includes('निवड') || text.includes('leader')) {
    return SAMPLE_PHOTOS.portraitLeader;
  }
  if (text.includes('परिसर') || text.includes('प्रभाग') || text.includes('पाहणी') || text.includes('जागा')) {
    return SAMPLE_PHOTOS.streetSite1;
  }
  if (text.includes('बाजार') || text.includes('गोदाम') || text.includes('कृषी') || text.includes('व्यापार')) {
    return SAMPLE_PHOTOS.inspectionWarehouse;
  }
  if (text.includes('क्रीडा') || text.includes('आढावा') || text.includes('प्रकल्प')) {
    return SAMPLE_PHOTOS.reviewMeetingLarge;
  }
  return DEFAULT_NEWSPAPER_IMAGE;
}

