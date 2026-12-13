import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  FileText,
  Image as ImageIcon,
  LayoutTemplate,
  Megaphone,
  Minus,
  Newspaper,
  Plus,
  RectangleHorizontal,
  Square,
  Trash2,
  Type,
} from 'lucide-react';
import type {
  ElementType,
  NewspaperPage,
  Orientation,
  PageSizeId,
} from '../types/newspaper';
import type { ArticleFlowResult } from '../utils/textFlow';
import { NEWSPAPER_TEMPLATES } from '../data/templates';
import { MM_TO_PX, getPageDimensionsMm } from '../utils/dimensions';
import { ElementRenderer } from './ElementRenderer';
import { TemplatePreviewThumb } from './TemplatePreviewThumb';

interface LeftSidebarProps {
  pages: NewspaperPage[];
  activePageId: string;
  pageSize: PageSizeId;
  orientation: Orientation;
  flowMap: Map<string, ArticleFlowResult>;
  onSelectPage: (id: string) => void;
  onAddPageWithPicker: () => void;
  onDuplicatePage: (id: string) => void;
  onDeletePage: (id: string) => void;
  onMovePage: (id: string, dir: 'up' | 'down') => void;
  onAddPageFromTemplate: (templateId: string) => void;
  onApplyTemplateToCurrent: (templateId: string) => void;
  onAddElement: (
    kind:
      | ElementType
      | 'purple-banner'
      | 'blue-banner'
      | 'red-headline'
      | 'editorial-box',
    uploadedImage?: { src: string; width: number; height: number; name: string }
  ) => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  pages,
  activePageId,
  pageSize,
  orientation,
  flowMap,
  onSelectPage,
  onAddPageWithPicker,
  onDuplicatePage,
  onDeletePage,
  onMovePage,
  onAddPageFromTemplate,
  onApplyTemplateToCurrent,
  onAddElement,
}) => {
  const [tab, setTab] = useState<'pages' | 'templates' | 'elements'>('pages');

  const { widthMm, heightMm } = getPageDimensionsMm(pageSize, orientation);
  const thumbW = 144;
  const thumbScale = thumbW / (widthMm * MM_TO_PX);
  const thumbH = heightMm * MM_TO_PX * thumbScale;

  const handleQuickImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const img = new Image();
      img.onload = () => {
        onAddElement('image', {
          src: dataUrl,
          width: img.naturalWidth,
          height: img.naturalHeight,
          name: file.name,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <aside className="w-[268px] bg-white border-r border-slate-200 flex flex-col shrink-0 select-none">
      {/* Tab Bar */}
      <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 p-1 gap-1 shrink-0">
        <button
          type="button"
          onClick={() => setTab('pages')}
          className={`py-1.5 px-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
            tab === 'pages'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          पाने ({pages.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('templates')}
          className={`py-1.5 px-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
            tab === 'templates'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          टेम्पलेट्स
        </button>
        <button
          type="button"
          onClick={() => setTab('elements')}
          className={`py-1.5 px-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
            tab === 'elements'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          घटक जोडा
        </button>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto studio-scroll p-3">
        {tab === 'pages' && (
          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={onAddPageWithPicker}
              className="w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-amber-400" />
              <span>नवीन पान जोडा (Add Page)</span>
            </button>

            <div className="flex flex-col gap-3">
              {pages.map((p, idx) => {
                const isActive = p.id === activePageId;
                return (
                  <div
                    key={p.id}
                    onClick={() => onSelectPage(p.id)}
                    className={`rounded-lg border p-2 cursor-pointer transition-colors ${
                      isActive
                        ? 'border-amber-500 bg-amber-50/40 ring-1 ring-amber-400'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-bold text-slate-900 truncate font-dev-sans">
                        पान {p.pageNumber}
                      </span>
                      <div
                        className="flex items-center gap-0.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onMovePage(p.id, 'up')}
                          className="p-1 rounded hover:bg-slate-200 disabled:opacity-30"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === pages.length - 1}
                          onClick={() => onMovePage(p.id, 'down')}
                          className="p-1 rounded hover:bg-slate-200 disabled:opacity-30"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicatePage(p.id)}
                          className="p-1 rounded hover:bg-slate-200"
                          title="Duplicate Page"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={pages.length <= 1}
                          onClick={() => onDeletePage(p.id)}
                          className="p-1 rounded hover:bg-red-100 text-red-600 disabled:opacity-30"
                          title="Delete Page"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Live Scaled Miniature Page Preview */}
                    <div className="flex justify-center bg-slate-100 py-2 rounded border border-slate-200 overflow-hidden">
                      <div
                        style={{
                          width: thumbW,
                          height: thumbH,
                          backgroundColor: p.backgroundColor || '#ffffff',
                          position: 'relative',
                          overflow: 'hidden',
                        }}
                        className="shadow-xs pointer-events-none"
                      >
                        <div
                          style={{
                            width: widthMm * MM_TO_PX,
                            height: heightMm * MM_TO_PX,
                            transform: `scale(${thumbScale})`,
                            transformOrigin: 'top left',
                            position: 'relative',
                          }}
                        >
                          {[...p.elements]
                            .sort((a, b) => a.zIndex - b.zIndex)
                            .map((el) => (
                              <div
                                key={el.id}
                                style={{
                                  position: 'absolute',
                                  left: el.x * MM_TO_PX,
                                  top: el.y * MM_TO_PX,
                                  width: el.width * MM_TO_PX,
                                  height: el.height * MM_TO_PX,
                                  zIndex: el.zIndex,
                                }}
                              >
                                <ElementRenderer
                                  element={el}
                                  flowResult={el.type === 'article' ? flowMap.get(el.id) : undefined}
                                />
                              </div>
                            ))}
                        </div>
                      </div>
                    </div>

                    <div className="mt-1.5 text-[11px] text-slate-600 truncate font-dev-sans">
                      {p.name}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'templates' && (
          <div className="flex flex-col gap-3">
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {NEWSPAPER_TEMPLATES.length} व्यावसायिक मराठी वृत्तपत्र टेम्पलेट्स. नवीन पान जोडा किंवा सध्याच्या पानावर लागू करा.
            </p>
            {NEWSPAPER_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="border border-slate-200 rounded-lg p-2.5 bg-white hover:border-slate-300 transition-colors"
              >
                <div className="flex gap-2.5">
                  <div className="w-16 h-22 shrink-0">
                    <TemplatePreviewThumb kind={tpl.previewKind} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-slate-900 font-dev-sans leading-snug">
                      {tpl.nameMr}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {tpl.nameEn} · {tpl.defaultPageSize.toUpperCase()}
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1 line-clamp-2 leading-snug font-dev-sans">
                      {tpl.description}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5 mt-2.5">
                  <button
                    type="button"
                    onClick={() => onAddPageFromTemplate(tpl.id)}
                    className="py-1.5 px-2 rounded bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold whitespace-nowrap"
                  >
                    + नवीन पान
                  </button>
                  <button
                    type="button"
                    onClick={() => onApplyTemplateToCurrent(tpl.id)}
                    className="py-1.5 px-2 rounded border border-slate-300 hover:bg-slate-50 text-slate-800 text-[11px] font-semibold whitespace-nowrap"
                  >
                    पानावर लागू करा
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'elements' && (
          <div className="flex flex-col gap-4">
            {/* News Elements */}
            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                बातमी व संपादकीय घटक (News)
              </h3>
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => onAddElement('article')}
                  className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-amber-400 hover:bg-amber-50/40 flex items-center gap-2.5 text-xs font-semibold text-slate-800"
                >
                  <FileText className="w-4 h-4 text-slate-600 shrink-0" />
                  <span>बातमी चौकट (Multi-Column Article)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddElement('red-headline')}
                  className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-amber-400 hover:bg-amber-50/40 flex items-center gap-2.5 text-xs font-semibold text-slate-800"
                >
                  <Type className="w-4 h-4 text-[#D41724] shrink-0" />
                  <span>लाल मुख्य हेडलाईन (Red Headline)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddElement('purple-banner')}
                  className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-amber-400 hover:bg-amber-50/40 flex items-center gap-2.5 text-xs font-semibold text-slate-800"
                >
                  <RectangleHorizontal className="w-4 h-4 text-[#7D247B] shrink-0" />
                  <span>जांभळा बॅनर (Purple Banner)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddElement('blue-banner')}
                  className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-amber-400 hover:bg-amber-50/40 flex items-center gap-2.5 text-xs font-semibold text-slate-800"
                >
                  <RectangleHorizontal className="w-4 h-4 text-[#282A7E] shrink-0" />
                  <span>निळा बॅनर (Blue Banner)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddElement('masthead')}
                  className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-amber-400 hover:bg-amber-50/40 flex items-center gap-2.5 text-xs font-semibold text-slate-800"
                >
                  <Newspaper className="w-4 h-4 text-[#D41724] shrink-0" />
                  <span>वृत्तपत्र मास्टहेड (Masthead)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddElement('running-header')}
                  className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-amber-400 hover:bg-amber-50/40 flex items-center gap-2.5 text-xs font-semibold text-slate-800"
                >
                  <LayoutTemplate className="w-4 h-4 text-slate-700 shrink-0" />
                  <span>पान शीर्षक पट्टी (Running Header)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddElement('divider')}
                  className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-amber-400 hover:bg-amber-50/40 flex items-center gap-2.5 text-xs font-semibold text-slate-800"
                >
                  <Minus className="w-4 h-4 text-slate-700 shrink-0" />
                  <span>विभाजक रेषा (Column/Horizontal Rule)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddElement('editorial-box')}
                  className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-amber-400 hover:bg-amber-50/40 flex items-center gap-2.5 text-xs font-semibold text-slate-800"
                >
                  <Square className="w-4 h-4 text-slate-700 shrink-0" />
                  <span>चौकट / बॉक्स (Border Frame)</span>
                </button>
              </div>
            </div>

            {/* Image Elements */}
            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                छायाचित्र घटक (Images)
              </h3>
              <div className="flex flex-col gap-1.5">
                <label className="w-full text-left px-3 py-2 rounded-lg bg-amber-50 border border-amber-300 hover:bg-amber-100 flex items-center gap-2.5 text-xs font-bold text-amber-950 cursor-pointer">
                  <ImageIcon className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>डिव्हाइसवरून फोटो अपलोड करा</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleQuickImageUpload}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => onAddElement('image')}
                  className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-amber-400 hover:bg-amber-50/40 flex items-center gap-2.5 text-xs font-semibold text-slate-800"
                >
                  <ImageIcon className="w-4 h-4 text-slate-600 shrink-0" />
                  <span>रिकामी फोटो चौकट जोडा</span>
                </button>
              </div>
            </div>

            {/* Advertisement Elements */}
            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                जाहिरात व तळटीप (Ads & Imprint)
              </h3>
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => onAddElement('ad')}
                  className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-amber-400 hover:bg-amber-50/40 flex items-center gap-2.5 text-xs font-semibold text-slate-800"
                >
                  <Megaphone className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>जाहिरात चौकट (Display Ad Box)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddElement('imprint')}
                  className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-amber-400 hover:bg-amber-50/40 flex items-center gap-2.5 text-xs font-semibold text-slate-800"
                >
                  <Newspaper className="w-4 h-4 text-slate-900 shrink-0" />
                  <span>प्रकाशन पत्ता तळटीप (Back Imprint)</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
