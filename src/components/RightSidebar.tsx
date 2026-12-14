import React, { useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Copy,
  Crop,
  Link2,
  Lock,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import type {
  DevanagariFont,
  NewspaperElement,
  NewspaperPage,
  Orientation,
  PageSizeId,
  TextStyle,
  TypographyRole,
} from '../types/newspaper';
import type { ArticleFlowResult } from '../utils/textFlow';
import { calculateEffectiveDpi, getPageDimensionsMm, roundMm } from '../utils/dimensions';
import { getDefaultImageForLabel } from '../utils/samplePhotos';

interface RightSidebarProps {
  page: NewspaperPage;
  allPages: NewspaperPage[];
  pageSize: PageSizeId;
  orientation: Orientation;
  selectedElement: NewspaperElement | null;
  flowMap: Map<string, ArticleFlowResult>;
  onUpdateElement: (el: NewspaperElement, recordHistory?: boolean) => void;
  onUpdatePage: (page: NewspaperPage, recordHistory?: boolean) => void;
  onChangePageSize: (size: PageSizeId, orientation: Orientation) => void;
  onDuplicateElement: (id: string) => void;
  onDeleteElement: (id: string) => void;
  onMoveLayer: (id: string, dir: 'up' | 'down') => void;
  onOpenImageCrop: (elementId: string) => void;
  onUploadImageForElement: (elementId: string, file: File) => void;
  onCreateContinuation: (sourceId: string) => void;
  onOpenTemplateGallery: () => void;
}

const FONT_OPTIONS: { label: string; value: DevanagariFont }[] = [
  { label: 'Noto Serif Devanagari', value: 'Noto Serif Devanagari' },
  { label: 'Noto Sans Devanagari', value: 'Noto Sans Devanagari' },
  { label: 'Hind', value: 'Hind' },
  { label: 'Mukta', value: 'Mukta' },
];

const SWATCHES = [
  'transparent',
  '#ffffff',
  '#f8fafc',
  '#fffbeb',
  '#D41724',
  '#7D247B',
  '#282A7E',
  '#111111',
];

export const RightSidebar: React.FC<RightSidebarProps> = ({
  page,
  allPages,
  pageSize,
  orientation,
  selectedElement,
  flowMap,
  onUpdateElement,
  onUpdatePage,
  onChangePageSize,
  onDuplicateElement,
  onDeleteElement,
  onMoveLayer,
  onOpenImageCrop,
  onUploadImageForElement,
  onCreateContinuation,
  onOpenTemplateGallery,
}) => {
  const [tab, setTab] = useState<'element' | 'page'>('element');
  const [typoRole, setTypoRole] = useState<TypographyRole>('body');

  const { widthMm, heightMm } = getPageDimensionsMm(pageSize, orientation);

  // Gather all article frames across all pages for overflow linking
  const allArticleTargets = allPages.flatMap((p) =>
    p.elements
      .filter((e) => e.type === 'article' && e.id !== selectedElement?.id)
      .map((e) => ({
        id: e.id,
        label: `पान ${p.pageNumber} · ${e.article?.headline || e.label}`,
      }))
  );

  const alignElementToMargins = (mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => {
    if (!selectedElement) return;
    const next = { ...selectedElement };
    const usableW = widthMm - page.marginsMm.left - page.marginsMm.right;
    const usableH = heightMm - page.marginsMm.top - page.marginsMm.bottom;
    if (mode === 'left') next.x = page.marginsMm.left;
    if (mode === 'center') next.x = roundMm(page.marginsMm.left + (usableW - next.width) / 2);
    if (mode === 'right') next.x = roundMm(widthMm - page.marginsMm.right - next.width);
    if (mode === 'top') next.y = page.marginsMm.top;
    if (mode === 'middle') next.y = roundMm(page.marginsMm.top + (usableH - next.height) / 2);
    if (mode === 'bottom') next.y = roundMm(heightMm - page.marginsMm.bottom - next.height);
    onUpdateElement(next, true);
  };

  // Resolve the active TextStyle being edited based on element type & role
  const getActiveTextStyle = (): {
    style: TextStyle;
    apply: (s: TextStyle) => void;
    label: string;
  } | null => {
    if (!selectedElement) return null;
    if (selectedElement.type === 'headline' && selectedElement.headline) {
      const h = selectedElement.headline;
      return {
        label: 'हेडलाईन शैली',
        style: h.style,
        apply: (s) =>
          onUpdateElement({ ...selectedElement, headline: { ...h, style: s } }, true),
      };
    }
    if (selectedElement.type === 'masthead' && selectedElement.masthead) {
      const m = selectedElement.masthead;
      if (typoRole === 'publication') {
        return {
          label: 'प्रकाशन माहिती पट्टी',
          style: m.metaStyle,
          apply: (s) =>
            onUpdateElement({ ...selectedElement, masthead: { ...m, metaStyle: s } }, true),
        };
      }
      return {
        label: 'मास्टहेड शीर्षक',
        style: m.titleStyle,
        apply: (s) =>
          onUpdateElement({ ...selectedElement, masthead: { ...m, titleStyle: s } }, true),
      };
    }
    if (selectedElement.type === 'running-header' && selectedElement.runningHeader) {
      const rh = selectedElement.runningHeader;
      return {
        label: 'पान शीर्षक तारीख',
        style: rh.style,
        apply: (s) =>
          onUpdateElement({ ...selectedElement, runningHeader: { ...rh, style: s } }, true),
      };
    }
    if (selectedElement.type === 'image' && selectedElement.image) {
      const im = selectedElement.image;
      return {
        label: 'फोटो कॅप्शन',
        style: im.captionStyle,
        apply: (s) =>
          onUpdateElement({ ...selectedElement, image: { ...im, captionStyle: s } }, true),
      };
    }
    if (selectedElement.type === 'ad' && selectedElement.ad) {
      const ad = selectedElement.ad;
      if (typoRole === 'mainHeadline' || typoRole === 'secondaryHeadline') {
        return {
          label: 'जाहिरात शीर्षक',
          style: ad.titleStyle,
          apply: (s) =>
            onUpdateElement({ ...selectedElement, ad: { ...ad, titleStyle: s } }, true),
        };
      }
      return {
        label: 'जाहिरात मजकूर',
        style: ad.bodyStyle,
        apply: (s) =>
          onUpdateElement({ ...selectedElement, ad: { ...ad, bodyStyle: s } }, true),
      };
    }
    if (selectedElement.type === 'imprint' && selectedElement.imprint) {
      const imp = selectedElement.imprint;
      return {
        label: 'प्रकाशन तळटीप',
        style: imp.style,
        apply: (s) =>
          onUpdateElement({ ...selectedElement, imprint: { ...imp, style: s } }, true),
      };
    }
    if (selectedElement.type === 'article' && selectedElement.article) {
      const a = selectedElement.article;
      if (typoRole === 'mainHeadline' || typoRole === 'secondaryHeadline') {
        return {
          label: 'बातमी मथळा (Headline)',
          style: a.headlineStyle,
          apply: (s) =>
            onUpdateElement({ ...selectedElement, article: { ...a, headlineStyle: s } }, true),
        };
      }
      if (typoRole === 'subheadline') {
        return {
          label: 'उपमथळा (Subheadline)',
          style: a.subheadlineStyle,
          apply: (s) =>
            onUpdateElement({ ...selectedElement, article: { ...a, subheadlineStyle: s } }, true),
        };
      }
      if (typoRole === 'byline') {
        return {
          label: 'प्रतिनिधी / बायलाईन',
          style: a.bylineStyle,
          apply: (s) =>
            onUpdateElement({ ...selectedElement, article: { ...a, bylineStyle: s } }, true),
        };
      }
      return {
        label: 'बातमी मजकूर (News Body)',
        style: a.bodyStyle,
        apply: (s) =>
          onUpdateElement({ ...selectedElement, article: { ...a, bodyStyle: s } }, true),
      };
    }
    return null;
  };

  const activeTypo = getActiveTextStyle();
  const articleFlow = selectedElement?.type === 'article' ? flowMap.get(selectedElement.id) : undefined;
  const imageDpi =
    selectedElement?.type === 'image' && selectedElement.image
      ? calculateEffectiveDpi(
          selectedElement.image.naturalWidth,
          selectedElement.image.naturalHeight,
          selectedElement.width,
          selectedElement.height
        )
      : null;

  return (
    <aside className="w-[300px] bg-white border-l border-slate-200 flex flex-col shrink-0 select-none">
      {/* Tabs */}
      <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 p-1 gap-1 shrink-0">
        <button
          type="button"
          onClick={() => setTab('element')}
          className={`py-1.5 px-2 rounded text-xs font-semibold transition-colors ${
            tab === 'element'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          घटक गुणधर्म (Inspector)
        </button>
        <button
          type="button"
          onClick={() => setTab('page')}
          className={`py-1.5 px-2 rounded text-xs font-semibold transition-colors ${
            tab === 'page'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          पान व स्तंभ (Page)
        </button>
      </div>

      <div className="flex-1 overflow-y-auto studio-scroll p-3.5 space-y-4">
        {tab === 'element' && !selectedElement && (
          <div className="text-center py-8 px-3 border border-dashed border-slate-200 rounded-lg bg-slate-50/70">
            <p className="text-xs font-semibold text-slate-700">कोणताही घटक निवडलेला नाही</p>
            <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
              पानावरील कोणत्याही बातमी, हेडलाईन, फोटो किंवा जाहिरातीवर क्लिक करा. डबल-क्लिक करून थेट मराठी मजकूर संपादित करा.
            </p>
          </div>
        )}

        {tab === 'element' && selectedElement && (
          <>
            {/* Quick Header & Actions */}
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 truncate font-dev-sans">
                  {selectedElement.label}
                </div>
                <div className="text-[10px] text-slate-500 uppercase tracking-wider">
                  {selectedElement.type}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateElement({ ...selectedElement, locked: !selectedElement.locked }, true)
                  }
                  className={`p-1.5 rounded border text-xs ${
                    selectedElement.locked
                      ? 'bg-amber-50 border-amber-400 text-amber-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                  title="Lock / Unlock"
                >
                  {selectedElement.locked ? (
                    <Lock className="w-3.5 h-3.5" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onMoveLayer(selectedElement.id, 'up')}
                  className="p-1.5 rounded border border-slate-200 hover:bg-slate-50 text-slate-600"
                  title="Bring Forward"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onMoveLayer(selectedElement.id, 'down')}
                  className="p-1.5 rounded border border-slate-200 hover:bg-slate-50 text-slate-600"
                  title="Send Backward"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDuplicateElement(selectedElement.id)}
                  className="p-1.5 rounded border border-slate-200 hover:bg-slate-50 text-slate-600"
                  title="Duplicate"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteElement(selectedElement.id)}
                  className="p-1.5 rounded border border-red-200 hover:bg-red-50 text-red-600"
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Frame Dimensions & Alignment */}
            <section className="space-y-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                चौकट आकार व स्थान (mm)
              </h4>
              <div className="grid grid-cols-2 gap-2">
                {(['x', 'y', 'width', 'height'] as const).map((field) => (
                  <label key={field} className="block">
                    <span className="text-[10px] font-semibold text-slate-500 uppercase">
                      {field === 'width' ? 'W (mm)' : field === 'height' ? 'H (mm)' : `${field.toUpperCase()} (mm)`}
                    </span>
                    <input
                      type="number"
                      step={0.5}
                      disabled={selectedElement.locked}
                      value={selectedElement[field]}
                      onChange={(e) =>
                        onUpdateElement(
                          { ...selectedElement, [field]: Number(e.target.value) || 0 },
                          true
                        )
                      }
                      className="mt-0.5 w-full border border-slate-200 rounded px-2 py-1 text-xs font-ui-mono tabular-nums disabled:bg-slate-100"
                    />
                  </label>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1 pt-1">
                <button
                  type="button"
                  onClick={() => alignElementToMargins('left')}
                  className="py-1 px-1.5 border border-slate-200 rounded text-[11px] hover:bg-slate-50"
                >
                  Align Left
                </button>
                <button
                  type="button"
                  onClick={() => alignElementToMargins('center')}
                  className="py-1 px-1.5 border border-slate-200 rounded text-[11px] hover:bg-slate-50"
                >
                  Align Center
                </button>
                <button
                  type="button"
                  onClick={() => alignElementToMargins('right')}
                  className="py-1 px-1.5 border border-slate-200 rounded text-[11px] hover:bg-slate-50"
                >
                  Align Right
                </button>
              </div>
            </section>

            {/* Content Editors per element type */}
            {selectedElement.type === 'headline' && selectedElement.headline && (
              <section className="space-y-2 border-t border-slate-200 pt-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  मथळा मजकूर (Headline Text)
                </h4>
                <textarea
                  rows={3}
                  value={selectedElement.headline.text}
                  onChange={(e) =>
                    onUpdateElement(
                      {
                        ...selectedElement,
                        headline: { ...selectedElement.headline!, text: e.target.value },
                      },
                      true
                    )
                  }
                  className="w-full border border-slate-200 rounded p-2 text-xs font-dev-serif"
                />
              </section>
            )}

            {selectedElement.type === 'article' && selectedElement.article && (
              <>
                <section className="space-y-2 border-t border-slate-200 pt-3">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    बातमी मजकूर (Article Content)
                  </h4>
                  <input
                    type="text"
                    placeholder="बातमीचा मथळा (Headline)"
                    value={selectedElement.article.headline}
                    onChange={(e) =>
                      onUpdateElement(
                        {
                          ...selectedElement,
                          article: { ...selectedElement.article!, headline: e.target.value },
                        },
                        true
                      )
                    }
                    className="w-full border border-slate-200 rounded px-2 py-1.5 text-xs font-dev-serif font-bold"
                  />
                  <input
                    type="text"
                    placeholder="प्रतिनिधी / ठिकाण (Byline)"
                    value={selectedElement.article.byline || ''}
                    onChange={(e) =>
                      onUpdateElement(
                        {
                          ...selectedElement,
                          article: { ...selectedElement.article!, byline: e.target.value },
                        },
                        true
                      )
                    }
                    className="w-full border border-slate-200 rounded px-2 py-1 text-xs font-dev-sans"
                  />
                  <textarea
                    rows={5}
                    placeholder="सविस्तर बातमी येथे लिहा..."
                    value={selectedElement.article.body}
                    onChange={(e) =>
                      onUpdateElement(
                        {
                          ...selectedElement,
                          article: { ...selectedElement.article!, body: e.target.value },
                        },
                        true
                      )
                    }
                    className="w-full border border-slate-200 rounded p-2 text-xs font-dev-serif leading-relaxed"
                  />
                </section>

                {/* Article Column & Linked Text Flow Controls */}
                <section className="space-y-2 border-t border-slate-200 pt-3">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    स्तंभ व मजकूर प्रवाह (Columns & Flow)
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[10px] font-semibold text-slate-500">स्तंभ (Columns)</span>
                      <select
                        value={selectedElement.article.columns}
                        onChange={(e) =>
                          onUpdateElement(
                            {
                              ...selectedElement,
                              article: {
                                ...selectedElement.article!,
                                columns: Number(e.target.value) as 1 | 2 | 3 | 4 | 5 | 6,
                              },
                            },
                            true
                          )
                        }
                        className="mt-0.5 w-full border border-slate-200 rounded px-2 py-1 text-xs"
                      >
                        {[1, 2, 3, 4, 5, 6].map((c) => (
                          <option key={c} value={c}>
                            {c} स्तंभ
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-semibold text-slate-500">गॅप (mm)</span>
                      <input
                        type="number"
                        step={0.5}
                        min={1}
                        max={12}
                        value={selectedElement.article.columnGapMm}
                        onChange={(e) =>
                          onUpdateElement(
                            {
                              ...selectedElement,
                              article: {
                                ...selectedElement.article!,
                                columnGapMm: Number(e.target.value) || 3,
                              },
                            },
                            true
                          )
                        }
                        className="mt-0.5 w-full border border-slate-200 rounded px-2 py-1 text-xs font-ui-mono"
                      />
                    </label>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-700 pt-1">
                    <input
                      type="checkbox"
                      checked={selectedElement.article.columnRule}
                      onChange={(e) =>
                        onUpdateElement(
                          {
                            ...selectedElement,
                            article: { ...selectedElement.article!, columnRule: e.target.checked },
                          },
                          true
                        )
                      }
                    />
                    <span>स्तंभांमध्ये उभी रेषा दाखवा (Column Rule)</span>
                  </label>

                  {/* Overflow linking */}
                  <div className="bg-slate-50 border border-slate-200 rounded p-2 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
                      <span className="flex items-center gap-1">
                        <Link2 className="w-3.5 h-3.5 text-amber-600" />
                        <span>पुढील चौकट (Linked Flow)</span>
                      </span>
                      {articleFlow?.hasOverflow && (
                        <span className="text-amber-700 font-bold">Overflow आहे</span>
                      )}
                    </div>
                    <select
                      value={selectedElement.article.linkedToId || ''}
                      onChange={(e) =>
                        onUpdateElement(
                          {
                            ...selectedElement,
                            article: {
                              ...selectedElement.article!,
                              linkedToId: e.target.value || undefined,
                            },
                          },
                          true
                        )
                      }
                      className="w-full border border-slate-200 rounded px-2 py-1 text-xs bg-white"
                    >
                      <option value="">-- लिंक नाही (None) --</option>
                      {allArticleTargets.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => onCreateContinuation(selectedElement.id)}
                      className="w-full py-1.5 px-2 rounded bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold"
                    >
                      + नवीन पुढील बातमी चौकट तयार करा
                    </button>
                  </div>
                </section>
              </>
            )}

            {/* Image Controls */}
            {selectedElement.type === 'image' && selectedElement.image && (
              <section className="space-y-2.5 border-t border-slate-200 pt-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    छायाचित्र गुणधर्म (Image)
                  </h4>
                  {imageDpi !== null && (
                    <span
                      className={`text-[10px] font-ui-mono font-bold ${
                        imageDpi >= 250 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {imageDpi} DPI
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <label className="py-1.5 px-2 rounded border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center justify-center gap-1 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>बदला (Replace)</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) onUploadImageForElement(selectedElement.id, f);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => onOpenImageCrop(selectedElement.id)}
                    className="py-1.5 px-2 rounded bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1"
                  >
                    <Crop className="w-3.5 h-3.5 text-amber-400" />
                    <span>Crop & Pan</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateElement(
                      {
                        ...selectedElement,
                        image: {
                          ...selectedElement.image!,
                          src: getDefaultImageForLabel(
                            selectedElement.label || selectedElement.image!.caption
                          ),
                          crop: { xPct: 50, yPct: 50, zoom: 1 },
                        },
                      },
                      true
                    )
                  }
                  className="w-full py-1 px-2 rounded border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700"
                >
                  डीफॉल्ट संपादकीय फोटो वापरा
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[10px] font-semibold text-slate-500">Fit / Fill</span>
                    <select
                      value={selectedElement.image.fit}
                      onChange={(e) =>
                        onUpdateElement(
                          {
                            ...selectedElement,
                            image: {
                              ...selectedElement.image!,
                              fit: e.target.value as 'cover' | 'contain',
                            },
                          },
                          true
                        )
                      }
                      className="mt-0.5 w-full border border-slate-200 rounded px-2 py-1 text-xs"
                    >
                      <option value="cover">Fill Frame (Cover)</option>
                      <option value="contain">Fit Inside (Contain)</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5 pt-4 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={selectedElement.image.aspectLocked}
                      onChange={(e) =>
                        onUpdateElement(
                          {
                            ...selectedElement,
                            image: { ...selectedElement.image!, aspectLocked: e.target.checked },
                          },
                          true
                        )
                      }
                    />
                    <span>Aspect Lock</span>
                  </label>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={selectedElement.image.showCaption}
                    onChange={(e) =>
                      onUpdateElement(
                        {
                          ...selectedElement,
                          image: { ...selectedElement.image!, showCaption: e.target.checked },
                        },
                        true
                      )
                    }
                  />
                  <span>फोटो कॅप्शन दाखवा</span>
                </label>

                {selectedElement.image.showCaption && (
                  <input
                    type="text"
                    placeholder="फोटोचे वर्णन / छायाचित्रकाराचे नाव"
                    value={selectedElement.image.caption}
                    onChange={(e) =>
                      onUpdateElement(
                        {
                          ...selectedElement,
                          image: { ...selectedElement.image!, caption: e.target.value },
                        },
                        true
                      )
                    }
                    className="w-full border border-slate-200 rounded px-2 py-1 text-xs font-dev-sans"
                  />
                )}
              </section>
            )}

            {/* Typography Controls */}
            {activeTypo && (
              <section className="space-y-2 border-t border-slate-200 pt-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    मराठी टायपोग्राफी (Typography)
                  </h4>
                </div>

                {(selectedElement.type === 'article' ||
                  selectedElement.type === 'masthead' ||
                  selectedElement.type === 'ad') && (
                  <select
                    value={typoRole}
                    onChange={(e) => setTypoRole(e.target.value as TypographyRole)}
                    className="w-full border border-slate-200 rounded px-2 py-1 text-xs bg-slate-50 font-semibold"
                  >
                    {selectedElement.type === 'article' && (
                      <>
                        <option value="body">News Body (बातमी मजकूर)</option>
                        <option value="mainHeadline">Main Headline (मुख्य मथळा)</option>
                        <option value="subheadline">Subheadline (उपमथळा)</option>
                        <option value="byline">Byline (प्रतिनिधी)</option>
                      </>
                    )}
                    {selectedElement.type === 'masthead' && (
                      <>
                        <option value="mainHeadline">Masthead Title (वृत्तपत्राचे नाव)</option>
                        <option value="publication">Publication Details (माहिती पट्टी)</option>
                      </>
                    )}
                    {selectedElement.type === 'ad' && (
                      <>
                        <option value="mainHeadline">Ad Headline (जाहिरात मथळा)</option>
                        <option value="body">Ad Body (जाहिरात मजकूर)</option>
                      </>
                    )}
                  </select>
                )}

                <label className="block">
                  <span className="text-[10px] font-semibold text-slate-500">
                    फॉन्ट ({activeTypo.label})
                  </span>
                  <select
                    value={activeTypo.style.fontFamily}
                    onChange={(e) =>
                      activeTypo.apply({
                        ...activeTypo.style,
                        fontFamily: e.target.value as DevanagariFont,
                      })
                    }
                    className="mt-0.5 w-full border border-slate-200 rounded px-2 py-1 text-xs"
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-3 gap-1.5">
                  <label className="block">
                    <span className="text-[10px] font-semibold text-slate-500">Size (pt)</span>
                    <input
                      type="number"
                      step={0.5}
                      min={6}
                      max={72}
                      value={activeTypo.style.fontSizePt}
                      onChange={(e) =>
                        activeTypo.apply({
                          ...activeTypo.style,
                          fontSizePt: Number(e.target.value) || 9,
                        })
                      }
                      className="mt-0.5 w-full border border-slate-200 rounded px-1.5 py-1 text-xs font-ui-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-semibold text-slate-500">Weight</span>
                    <select
                      value={activeTypo.style.fontWeight}
                      onChange={(e) =>
                        activeTypo.apply({
                          ...activeTypo.style,
                          fontWeight: Number(e.target.value) as TextStyle['fontWeight'],
                        })
                      }
                      className="mt-0.5 w-full border border-slate-200 rounded px-1 py-1 text-xs"
                    >
                      <option value={400}>400</option>
                      <option value={500}>500</option>
                      <option value={600}>600</option>
                      <option value={700}>700</option>
                      <option value={800}>800</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-semibold text-slate-500">Line H.</span>
                    <input
                      type="number"
                      step={0.05}
                      min={0.9}
                      max={2.4}
                      value={activeTypo.style.lineHeight}
                      onChange={(e) =>
                        activeTypo.apply({
                          ...activeTypo.style,
                          lineHeight: Number(e.target.value) || 1.4,
                        })
                      }
                      className="mt-0.5 w-full border border-slate-200 rounded px-1.5 py-1 text-xs font-ui-mono"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex border border-slate-200 rounded overflow-hidden">
                    {(
                      [
                        { id: 'left', icon: AlignLeft },
                        { id: 'center', icon: AlignCenter },
                        { id: 'right', icon: AlignRight },
                        { id: 'justify', icon: AlignJustify },
                      ] as const
                    ).map((btn) => {
                      const Icon = btn.icon;
                      return (
                        <button
                          key={btn.id}
                          type="button"
                          onClick={() =>
                            activeTypo.apply({ ...activeTypo.style, align: btn.id })
                          }
                          className={`p-1.5 ${
                            activeTypo.style.align === btn.id
                              ? 'bg-slate-900 text-white'
                              : 'bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </button>
                      );
                    })}
                  </div>
                  <label className="flex items-center gap-1.5 text-xs">
                    <span className="text-[10px] text-slate-500">रंग</span>
                    <input
                      type="color"
                      value={activeTypo.style.color}
                      onChange={(e) =>
                        activeTypo.apply({ ...activeTypo.style, color: e.target.value })
                      }
                      className="w-7 h-7 rounded border border-slate-200 cursor-pointer"
                    />
                  </label>
                </div>
              </section>
            )}

            {/* Background, Border & Padding */}
            <section className="space-y-2 border-t border-slate-200 pt-3">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                पार्श्वभूमी, बॉर्डर व पॅडिंग (Style)
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {SWATCHES.map((sw) => (
                  <button
                    key={sw}
                    type="button"
                    onClick={() =>
                      onUpdateElement({ ...selectedElement, backgroundColor: sw }, true)
                    }
                    style={{
                      backgroundColor: sw === 'transparent' ? '#ffffff' : sw,
                    }}
                    className={`w-6 h-6 rounded border text-[9px] flex items-center justify-center ${
                      selectedElement.backgroundColor === sw
                        ? 'ring-2 ring-amber-500 border-amber-500'
                        : 'border-slate-300'
                    }`}
                    title={sw}
                  >
                    {sw === 'transparent' ? '×' : ''}
                  </button>
                ))}
                <input
                  type="color"
                  value={
                    selectedElement.backgroundColor === 'transparent'
                      ? '#ffffff'
                      : selectedElement.backgroundColor
                  }
                  onChange={(e) =>
                    onUpdateElement(
                      { ...selectedElement, backgroundColor: e.target.value },
                      true
                    )
                  }
                  className="w-6 h-6 rounded border border-slate-300 cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <label className="block">
                  <span className="text-[10px] font-semibold text-slate-500">Border</span>
                  <select
                    value={selectedElement.borderStyle}
                    onChange={(e) =>
                      onUpdateElement(
                        {
                          ...selectedElement,
                          borderStyle: e.target.value as 'none' | 'solid' | 'dashed' | 'double',
                          borderWidth:
                            e.target.value === 'none'
                              ? 0
                              : Math.max(1, selectedElement.borderWidth),
                        },
                        true
                      )
                    }
                    className="mt-0.5 w-full border border-slate-200 rounded px-1 py-1 text-xs"
                  >
                    <option value="none">None</option>
                    <option value="solid">Solid</option>
                    <option value="dashed">Dashed</option>
                    <option value="double">Double</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold text-slate-500">Width (px)</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={0.5}
                    value={selectedElement.borderWidth}
                    onChange={(e) =>
                      onUpdateElement(
                        { ...selectedElement, borderWidth: Number(e.target.value) || 0 },
                        true
                      )
                    }
                    className="mt-0.5 w-full border border-slate-200 rounded px-1.5 py-1 text-xs font-ui-mono"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold text-slate-500">Pad (mm)</span>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    step={0.5}
                    value={selectedElement.paddingMm}
                    onChange={(e) =>
                      onUpdateElement(
                        { ...selectedElement, paddingMm: Number(e.target.value) || 0 },
                        true
                      )
                    }
                    className="mt-0.5 w-full border border-slate-200 rounded px-1.5 py-1 text-xs font-ui-mono"
                  />
                </label>
              </div>
            </section>
          </>
        )}

        {tab === 'page' && (
          <div className="space-y-4">
            <section className="space-y-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                पानाचे नाव व टेम्पलेट
              </h4>
              <input
                type="text"
                value={page.name}
                onChange={(e) => onUpdatePage({ ...page, name: e.target.value }, true)}
                className="w-full border border-slate-200 rounded px-2.5 py-1.5 text-xs font-semibold font-dev-sans"
              />
              <button
                type="button"
                onClick={onOpenTemplateGallery}
                className="w-full py-1.5 px-3 rounded border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800"
              >
                टेम्पलेट बदला (Change Template)
              </button>
            </section>

            <section className="space-y-2 border-t border-slate-200 pt-3">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                कागदाचा आकार (Print Dimensions)
              </h4>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={pageSize}
                  onChange={(e) => onChangePageSize(e.target.value as PageSizeId, orientation)}
                  className="border border-slate-200 rounded px-2 py-1.5 text-xs font-semibold"
                >
                  <option value="a3">A3 (297×420 mm)</option>
                  <option value="a4">A4 (210×297 mm)</option>
                </select>
                <select
                  value={orientation}
                  onChange={(e) => onChangePageSize(pageSize, e.target.value as Orientation)}
                  className="border border-slate-200 rounded px-2 py-1.5 text-xs font-semibold"
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </div>
            </section>

            <section className="space-y-2 border-t border-slate-200 pt-3">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                समास (Page Margins in mm)
              </h4>
              <div className="grid grid-cols-2 gap-2">
                {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
                  <label key={side} className="block">
                    <span className="text-[10px] font-semibold text-slate-500 uppercase">
                      {side}
                    </span>
                    <input
                      type="number"
                      min={4}
                      max={30}
                      step={0.5}
                      value={page.marginsMm[side]}
                      onChange={(e) =>
                        onUpdatePage(
                          {
                            ...page,
                            marginsMm: {
                              ...page.marginsMm,
                              [side]: Number(e.target.value) || 8,
                            },
                          },
                          true
                        )
                      }
                      className="mt-0.5 w-full border border-slate-200 rounded px-2 py-1 text-xs font-ui-mono"
                    />
                  </label>
                ))}
              </div>
            </section>

            <section className="space-y-2 border-t border-slate-200 pt-3">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                वृत्तपत्र स्तंभ ग्रिड (Page Columns)
              </h4>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[10px] font-semibold text-slate-500">स्तंभ संख्या</span>
                  <select
                    value={page.columnCount}
                    onChange={(e) => {
                      const count = Number(e.target.value) as 2 | 3 | 4 | 5 | 6;
                      onUpdatePage(
                        {
                          ...page,
                          columnCount: count,
                          columnWeights: Array.from({ length: count }, () => 1),
                        },
                        true
                      );
                    }}
                    className="mt-0.5 w-full border border-slate-200 rounded px-2 py-1 text-xs"
                  >
                    {[2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} Columns
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold text-slate-500">Gutter (mm)</span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    step={0.5}
                    value={page.columnGapMm}
                    onChange={(e) =>
                      onUpdatePage(
                        { ...page, columnGapMm: Number(e.target.value) || 4 },
                        true
                      )
                    }
                    className="mt-0.5 w-full border border-slate-200 rounded px-2 py-1 text-xs font-ui-mono"
                  />
                </label>
              </div>

              {/* Independent Column Width Weights */}
              <div>
                <span className="text-[10px] font-semibold text-slate-500 block mb-1">
                  स्वतंत्र स्तंभ रुंदी प्रमाण (Column Width Ratios)
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {page.columnWeights.map((w, idx) => (
                    <label key={idx} className="block">
                      <span className="text-[9px] text-slate-400">Col {idx + 1}</span>
                      <input
                        type="number"
                        min={0.5}
                        max={3}
                        step={0.1}
                        value={w}
                        onChange={(e) => {
                          const next = [...page.columnWeights];
                          next[idx] = Math.max(0.4, Number(e.target.value) || 1);
                          onUpdatePage({ ...page, columnWeights: next }, true);
                        }}
                        className="w-full border border-slate-200 rounded px-1.5 py-0.5 text-xs font-ui-mono"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 pt-1">
                <input
                  type="checkbox"
                  checked={page.showColumnRules}
                  onChange={(e) =>
                    onUpdatePage({ ...page, showColumnRules: e.target.checked }, true)
                  }
                />
                <span>स्तंभ विभाजक रेषा दाखवा (Vertical Rules)</span>
              </label>
            </section>
          </div>
        )}
      </div>
    </aside>
  );
};
