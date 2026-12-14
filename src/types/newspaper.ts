export type PageSizeId = 'a3' | 'a4';
export type Orientation = 'portrait' | 'landscape';

export type DevanagariFont =
  | 'Noto Serif Devanagari'
  | 'Noto Sans Devanagari'
  | 'Hind'
  | 'Mukta';

export type TextAlign = 'left' | 'center' | 'right' | 'justify';

export interface TextStyle {
  fontFamily: DevanagariFont;
  fontSizePt: number;
  fontWeight: 400 | 500 | 600 | 700 | 800;
  lineHeight: number;
  align: TextAlign;
  color: string;
}

export type TypographyRole =
  | 'masthead'
  | 'mainHeadline'
  | 'secondaryHeadline'
  | 'articleHeadline'
  | 'subheadline'
  | 'body'
  | 'shortNews'
  | 'byline'
  | 'dateline'
  | 'caption'
  | 'editorialHeading'
  | 'pageNumber'
  | 'publication';

export type ElementType =
  | 'masthead'
  | 'running-header'
  | 'headline'
  | 'article'
  | 'image'
  | 'ad'
  | 'imprint'
  | 'divider'
  | 'frame';

export type HeadlineVariant =
  | 'plain'
  | 'red'
  | 'purple-banner'
  | 'blue-banner'
  | 'crimson-box'
  | 'editorial-banner';

export interface ImageCrop {
  xPct: number; // 0 to 100 focal offset X
  yPct: number; // 0 to 100 focal offset Y
  zoom: number; // 1 to 3
  aspectRatio?: string; // e.g. 'free', '16:9', '4:3', '1:1', '3:4'
  cropBox?: {
    x: number; // 0..1 normalized
    y: number; // 0..1 normalized
    width: number; // 0..1 normalized
    height: number; // 0..1 normalized
  };
}

export interface NewspaperElement {
  id: string;
  type: ElementType;
  label: string;
  // Coordinates in millimeters relative to the top-left of the page
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  locked: boolean;
  paddingMm: number;
  backgroundColor: string;
  borderWidth: number; // px / pt equivalent
  borderColor: string;
  borderStyle: 'none' | 'solid' | 'dashed' | 'double';
  borderRadiusMm: number;

  // Masthead payload
  masthead?: {
    tagline: string;
    email: string;
    title: string;
    editorText: string;
    rniText: string;
    metaItems: string[];
    titleStyle: TextStyle;
    metaStyle: TextStyle;
    barBackgroundColor: string;
    barTextColor: string;
  };

  // Running Header (Pages 2+)
  runningHeader?: {
    pageNumberText: string;
    paperTitle: string;
    dateText: string;
    style: TextStyle;
    showBottomRule: boolean;
  };

  // Headline / Banner payload
  headline?: {
    text: string;
    subtext?: string;
    variant: HeadlineVariant;
    style: TextStyle;
    subtextStyle?: TextStyle;
  };

  // Multi-column Article payload (supports linked overflow)
  article?: {
    category?: string;
    headline: string;
    subheadline?: string;
    dateline?: string;
    byline?: string;
    source?: string;
    body: string;
    showCategory?: boolean;
    showSubheadline?: boolean;
    showDateline?: boolean;
    showByline?: boolean;
    showSource?: boolean;
    paragraphSpacingBeforePt?: number;
    paragraphSpacingAfterPt?: number;
    firstLineIndentMm?: number;
    columns: 1 | 2 | 3 | 4 | 5 | 6;
    columnGapMm: number;
    columnRule: boolean;
    columnRuleColor: string;
    headlineStyle: TextStyle;
    subheadlineStyle: TextStyle;
    datelineStyle?: TextStyle;
    bylineStyle: TextStyle;
    bodyStyle: TextStyle;
    // Linked flow
    linkedToId?: string;
    continuedFromId?: string;
    continuationOutLabel?: string; // e.g. "पान २ वर"
    continuationInLabel?: string; // e.g. "पान १ वरून"
    insetImage?: {
      src: string;
      assetId?: string;
      caption?: string;
      credit?: string;
      showCaption?: boolean;
      captionStyle?: TextStyle;
      position: 'top-left' | 'top-right' | 'top-full' | 'center';
      widthPct: number;
      heightMm: number;
      fit: 'cover' | 'contain';
      isPlaceholder?: boolean;
      placeholderLabel?: string;
      allowRepeat?: boolean;
      aspectRatioLabel?: string;
      naturalWidth?: number;
      naturalHeight?: number;
    };
  };

  // Image Frame payload
  image?: {
    src: string;
    assetId?: string;
    alt: string;
    caption: string;
    credit?: string;
    showCaption: boolean;
    fit: 'cover' | 'contain';
    aspectLocked: boolean;
    crop: ImageCrop;
    naturalWidth?: number;
    naturalHeight?: number;
    captionStyle: TextStyle;
    isPlaceholder?: boolean;
    placeholderLabel?: string;
    allowRepeat?: boolean;
    aspectRatioLabel?: string;
  };

  // Advertisement Box payload
  ad?: {
    kicker: string;
    title: string;
    body: string;
    contact: string;
    accentColor: string;
    titleStyle: TextStyle;
    bodyStyle: TextStyle;
  };

  // Back-page Publication Imprint Footer payload
  imprint?: {
    text: string;
    emailLine: string;
    style: TextStyle;
  };

  // Divider line payload
  divider?: {
    orientation: 'horizontal' | 'vertical';
    thicknessPt: number;
    color: string;
    lineStyle: 'solid' | 'dashed' | 'double';
  };
}

export interface PageMarginsMm {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface NewspaperPage {
  id: string;
  pageNumber: number;
  name: string;
  templateId: string;
  marginsMm: PageMarginsMm;
  columnCount: 2 | 3 | 4 | 5 | 6;
  columnGapMm: number;
  columnWeights: number[]; // length === columnCount
  showColumnRules: boolean;
  columnRuleColor: string;
  backgroundColor: string;
  baselineGridMm?: number;
  showBaselineGrid?: boolean;
  snapToGrid?: boolean;
  elements: NewspaperElement[];
}

export interface NewspaperProject {
  id: string;
  name: string;
  newspaperTitle: string;
  tagline: string;
  email: string;
  editorName: string;
  rniNumber: string;
  editionInfo: string;
  pageSize: PageSizeId;
  orientation: Orientation;
  pages: NewspaperPage[];
  createdAt: string;
  updatedAt: string;
  schemaVersion: number;
}

export interface PageTemplateDefinition {
  id: string;
  nameMr: string;
  nameEn: string;
  category: string;
  description: string;
  defaultPageSize: PageSizeId;
  defaultOrientation: Orientation;
  previewKind:
    | 'front'
    | 'editorial'
    | 'standard'
    | 'photo'
    | 'breaking'
    | 'political'
    | 'feature'
    | 'ad'
    | 'district'
    | 'back'
    | 'crime'
    | 'civic'
    | 'sports'
    | 'business';
  buildPage: (
    pageNumber: number,
    meta: {
      newspaperTitle: string;
      tagline: string;
      email: string;
      editorName: string;
      rniNumber: string;
      editionInfo: string;
      pageSize: PageSizeId;
      orientation: Orientation;
    }
  ) => NewspaperPage;
}

export type PdfExportMode = 'print-ready' | 'digital';

export interface PrepressExportOptions {
  scope: 'all' | 'selected';
  selectedPageIds: string[];
  pageSize: PageSizeId;
  orientation: Orientation;
  exportMode?: PdfExportMode;
  dpi: 150 | 300;
  jpegQuality?: number;
  bleedMm: 0 | 3 | 5;
  cropMarks: boolean;
  registrationMarks: boolean;
  printSlug: boolean;
  includeHeaderFooterNumbers: boolean;
  colorMode: 'rgb' | 'cmyk-server';
  pdfxMode: boolean;
}

export type NewsCategory =
  | 'Maharashtra'
  | 'District'
  | 'Local'
  | 'National'
  | 'Business'
  | 'Education'
  | 'Agriculture'
  | 'Crime'
  | 'Politics'
  | 'Sports'
  | 'Technology'
  | 'Health'
  | 'Public Interest';

export type NewsVerificationStatus = 'verified' | 'ai-sample';
export type NewsApprovalStatus = 'approved' | 'pending' | 'rejected';
export type NewsLengthVariant = 'short' | 'medium' | 'long';

export type NewsBoxFormat = 'standard' | 'fact-box' | 'public-info' | 'district-brief';

export interface NewsDraft {
  id: string;
  headline: string;
  subheadline: string;
  byline: string;
  body: string;
  category: NewsCategory;
  language: 'Marathi' | 'Hindi' | 'English';
  lengthVariant: NewsLengthVariant;
  boxFormat?: NewsBoxFormat;
  targetPageNumber?: number;
  publicationDate: string;
  verificationStatus: NewsVerificationStatus;
  approvalStatus: NewsApprovalStatus;
  verificationLabel?: string;
  imageSrc?: string;
  updatedAt: string;
}

export interface EditorialPagePlan {
  pageNumber: number;
  titleMr: string;
  templateId: string;
  categories: NewsCategory[];
  summaryMr: string;
  recommendedStories: number;
  includeFactBox?: boolean;
}

export type LayoutIssueKind =
  | 'unused-space'
  | 'overflow'
  | 'overlap'
  | 'duplicate-headline'
  | 'duplicate-article'
  | 'missing-image'
  | 'repeated-image'
  | 'outside-margins'
  | 'clipped-headline'
  | 'z-index-conflict'
  | 'page-numbering'
  | 'non-justified-body'
  | 'headline-alignment-inconsistent'
  | 'unequal-columns'
  | 'inconsistent-gutter'
  | 'inconsistent-margins'
  | 'missing-caption'
  | 'missing-byline'
  | 'low-image-resolution'
  | 'excessive-paragraph-spacing'
  | 'widow-orphan'
  | 'small-text';

export type LayoutIssueSeverity = 'critical' | 'warning' | 'info';

export interface UnusedRegionMm {
  x: number;
  y: number;
  width: number;
  height: number;
  areaMm2: number;
}

export interface PageLayoutIssue {
  id: string;
  pageId: string;
  pageNumber: number;
  kind: LayoutIssueKind;
  severity: LayoutIssueSeverity;
  elementId?: string;
  message: string;
}

export interface PageLayoutReport {
  pageId: string;
  pageNumber: number;
  pageName: string;
  score: number; // 0..100
  coveragePct: number; // 0..100
  blankPct: number; // 0..100
  status: 'ready' | 'needs-attention' | 'critical';
  unusedRegions: UnusedRegionMm[];
  issues: PageLayoutIssue[];
}

export interface ProjectLayoutReport {
  overallScore: number;
  averageCoveragePct: number;
  readyPages: number;
  totalPages: number;
  pages: PageLayoutReport[];
  totalCritical: number;
  totalWarnings: number;
}

