import React, { useEffect, useState } from 'react';
import type { NewspaperElement, TextStyle } from '../types/newspaper';
import { computeArticleTextFlow, type ArticleFlowResult } from '../utils/textFlow';
import { MM_TO_PX, PT_TO_PX } from '../utils/dimensions';
import {
  computeAspectRatioLabel,
  createEditorialPlaceholderLabel,
  isPlaceholderImageSrc,
} from '../utils/samplePhotos';

interface ElementRendererProps {
  element: NewspaperElement;
  flowResult?: ArticleFlowResult;
  isInteractive?: boolean;
  isEditing?: boolean;
  exportLayerMode?: 'all' | 'text-only';
  onStartEdit?: () => void;
  onEndEdit?: () => void;
  onChangeElement?: (updated: NewspaperElement) => void;
}

function textStyleToCss(style: TextStyle, overrideAlign?: TextStyle['align']): React.CSSProperties {
  const align = overrideAlign ?? style.align;
  return {
    fontFamily: `"${style.fontFamily}", "Noto Sans Devanagari", sans-serif`,
    fontSize: `${style.fontSizePt * PT_TO_PX}px`,
    fontWeight: style.fontWeight,
    lineHeight: style.lineHeight,
    textAlign: align,
    ...(align === 'justify'
      ? {
          textAlignLast: 'left',
          textJustify: 'inter-word',
        }
      : {}),
    letterSpacing: '0px',
    color: style.color,
  };
}

function splitNonEmptyParagraphs(raw: string): string[] {
  return (raw || '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

interface EditorialPlaceholderBoxProps {
  label: string;
  widthMm: number;
  heightMm: number;
  aspectRatioLabel?: string;
  textOnly?: boolean;
}

const EditorialPlaceholderBox: React.FC<EditorialPlaceholderBoxProps> = ({
  label,
  widthMm,
  heightMm,
  aspectRatioLabel,
  textOnly = false,
}) => {
  const ratio = aspectRatioLabel || computeAspectRatioLabel(widthMm, heightMm);
  const compact = widthMm < 58 || heightMm < 36;
  return (
    <div
      data-pdf-rect="placeholder-box"
      className="w-full h-full flex flex-col items-center justify-center text-center px-2 py-1.5 select-none"
      style={{
        backgroundColor: textOnly ? 'transparent' : '#f8fafc',
        border: textOnly ? '1px dashed transparent' : '1px dashed #94a3b8',
      }}
    >
      {!compact && (
        <div
          className="mb-1 px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wide uppercase font-ui-mono"
          style={{
            backgroundColor: textOnly ? 'transparent' : '#e2e8f0',
            color: '#334155',
          }}
        >
          PHOTO SLOT · {ratio}
        </div>
      )}
      <div className="font-dev-sans font-bold text-[10.5px] leading-snug text-slate-800 line-clamp-2">
        {label}
      </div>
      <div className="font-ui-mono text-[9.5px] font-semibold text-slate-600 mt-0.5 tabular-nums">
        {Math.round(widthMm)}×{Math.round(heightMm)} mm{compact ? ` · ${ratio}` : ' · फोटो अपलोड करा'}
      </div>
    </div>
  );
};

export const ElementRenderer: React.FC<ElementRendererProps> = ({
  element,
  flowResult,
  isInteractive = false,
  isEditing = false,
  exportLayerMode = 'all',
  onStartEdit,
  onEndEdit,
  onChangeElement,
}) => {
  const [imgError, setImgError] = useState(false);
  const [insetImgError, setInsetImgError] = useState(false);
  const textOnly = exportLayerMode === 'text-only';

  const imageUrl = element.image?.src;
  const insetUrl = element.article?.insetImage?.src;

  useEffect(() => {
    setImgError(false);
  }, [imageUrl]);

  useEffect(() => {
    setInsetImgError(false);
  }, [insetUrl]);

  const containerStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    padding: `${element.paddingMm * MM_TO_PX}px`,
    backgroundColor: textOnly
      ? 'transparent'
      : element.backgroundColor === 'transparent'
        ? 'transparent'
        : element.backgroundColor,
    borderWidth: element.borderStyle === 'none' ? 0 : `${element.borderWidth}px`,
    borderStyle: element.borderStyle === 'none' ? 'none' : element.borderStyle,
    borderColor: textOnly ? 'transparent' : element.borderColor,
    borderRadius: `${element.borderRadiusMm * MM_TO_PX}px`,
    overflow: 'hidden',
    position: 'relative',
  };

  if (element.type === 'masthead' && element.masthead) {
    const m = element.masthead;
    return (
      <div style={containerStyle} className="flex flex-col justify-between select-none">
        <div className="flex items-center justify-between text-[9.5px] font-bold text-neutral-900 leading-tight">
          {isEditing && onChangeElement ? (
            <input
              type="text"
              value={m.tagline}
              onChange={(e) =>
                onChangeElement({ ...element, masthead: { ...m, tagline: e.target.value } })
              }
              className="bg-amber-50 border border-amber-400 px-1 rounded text-[9.5px] font-bold w-1/2"
            />
          ) : (
            <span className="font-dev-sans">{m.tagline}</span>
          )}
          {isEditing && onChangeElement ? (
            <input
              type="text"
              value={m.email}
              onChange={(e) =>
                onChangeElement({ ...element, masthead: { ...m, email: e.target.value } })
              }
              className="bg-amber-50 border border-amber-400 px-1 rounded text-[9.5px] text-right w-1/3"
            />
          ) : (
            <span>{m.email}</span>
          )}
        </div>

        <div className="my-0.5 text-center">
          {isEditing && onChangeElement ? (
            <input
              type="text"
              value={m.title}
              onChange={(e) =>
                onChangeElement({ ...element, masthead: { ...m, title: e.target.value } })
              }
              style={textStyleToCss(m.titleStyle)}
              className="w-full bg-amber-50 border border-amber-400 rounded text-center outline-none"
            />
          ) : (
            <div style={textStyleToCss(m.titleStyle)} className="tracking-tight">
              {m.title}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between text-[11px] font-bold text-neutral-900 mb-1">
          {isEditing && onChangeElement ? (
            <>
              <input
                type="text"
                value={m.editorText}
                onChange={(e) =>
                  onChangeElement({ ...element, masthead: { ...m, editorText: e.target.value } })
                }
                className="bg-amber-50 border border-amber-400 px-1 rounded w-1/2"
              />
              <input
                type="text"
                value={m.rniText}
                onChange={(e) =>
                  onChangeElement({ ...element, masthead: { ...m, rniText: e.target.value } })
                }
                className="bg-amber-50 border border-amber-400 px-1 rounded text-right w-1/3"
              />
            </>
          ) : (
            <>
              <span className="font-dev-sans">{m.editorText}</span>
              <span className="font-bold tracking-wide">{m.rniText}</span>
            </>
          )}
        </div>

        <div
          data-pdf-rect="masthead-bar"
          data-pdf-bg={m.barBackgroundColor}
          style={{
            backgroundColor: textOnly ? 'transparent' : m.barBackgroundColor,
            color: m.barTextColor,
            ...textStyleToCss(m.metaStyle),
          }}
          className="flex items-center justify-between px-3 py-1.5 rounded-[1px]"
        >
          {m.metaItems.map((item, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && (
                <span
                  aria-hidden="true"
                  className="inline-block w-2 h-2 rounded-full bg-white shrink-0"
                />
              )}
              {isEditing && onChangeElement ? (
                <input
                  type="text"
                  value={item}
                  onChange={(e) => {
                    const next = [...m.metaItems];
                    next[idx] = e.target.value;
                    onChangeElement({ ...element, masthead: { ...m, metaItems: next } });
                  }}
                  className="bg-neutral-800 text-white border border-amber-400 px-1 rounded text-[10px] w-24 text-center"
                />
              ) : (
                <span className="whitespace-nowrap">{item}</span>
              )}
            </React.Fragment>
          ))}
        </div>

        {isEditing && onEndEdit && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEndEdit();
            }}
            className="editor-only absolute top-1 right-1 bg-amber-500 text-slate-950 text-[10px] font-bold px-2 py-0.5 rounded shadow"
          >
            पूर्ण (Done)
          </button>
        )}
      </div>
    );
  }

  if (element.type === 'running-header' && element.runningHeader) {
    const rh = element.runningHeader;
    return (
      <div
        style={{
          ...containerStyle,
          borderBottom:
            rh.showBottomRule && !textOnly
              ? '1.5px solid #111111'
              : rh.showBottomRule && textOnly
                ? '1.5px solid transparent'
                : 'none',
        }}
        className="flex items-center justify-between pb-1"
      >
        <div className="flex items-center gap-2">
          <div
            data-pdf-rect="rh-circle"
            data-pdf-bg="#171717"
            style={{ backgroundColor: textOnly ? 'transparent' : '#171717' }}
            className="w-7 h-7 rounded-full text-white flex items-center justify-center font-bold text-sm tabular-nums shrink-0"
          >
            {isEditing && onChangeElement ? (
              <input
                type="text"
                value={rh.pageNumberText}
                onChange={(e) =>
                  onChangeElement({
                    ...element,
                    runningHeader: { ...rh, pageNumberText: e.target.value },
                  })
                }
                className="w-5 bg-transparent text-center text-white outline-none"
              />
            ) : (
              rh.pageNumberText
            )}
          </div>
          <div
            data-pdf-rect="rh-title"
            data-pdf-bg="#171717"
            style={{ backgroundColor: textOnly ? 'transparent' : '#171717' }}
            className="text-white px-3 py-1 font-dev-serif font-extrabold text-[15px] tracking-tight leading-none"
          >
            {isEditing && onChangeElement ? (
              <input
                type="text"
                value={rh.paperTitle}
                onChange={(e) =>
                  onChangeElement({
                    ...element,
                    runningHeader: { ...rh, paperTitle: e.target.value },
                  })
                }
                className="bg-neutral-800 text-white px-1 outline-none w-48"
              />
            ) : (
              rh.paperTitle
            )}
          </div>
        </div>
        <div style={textStyleToCss(rh.style)} className="text-right">
          {isEditing && onChangeElement ? (
            <input
              type="text"
              value={rh.dateText}
              onChange={(e) =>
                onChangeElement({
                  ...element,
                  runningHeader: { ...rh, dateText: e.target.value },
                })
              }
              className="bg-amber-50 border border-amber-400 px-1 rounded text-right"
            />
          ) : (
            rh.dateText
          )}
        </div>
      </div>
    );
  }

  if (element.type === 'headline' && element.headline) {
    const h = element.headline;
    const isBanner =
      h.variant === 'purple-banner' ||
      h.variant === 'blue-banner' ||
      h.variant === 'crimson-box' ||
      h.variant === 'editorial-banner';

    return (
      <div
        style={containerStyle}
        className={`flex flex-col ${isBanner ? 'justify-center' : 'justify-start'}`}
        onDoubleClick={() => isInteractive && onStartEdit?.()}
      >
        {isEditing && onChangeElement ? (
          <div className="flex flex-col gap-1 h-full">
            <textarea
              autoFocus
              value={h.text}
              onChange={(e) =>
                onChangeElement({ ...element, headline: { ...h, text: e.target.value } })
              }
              onBlur={() => onEndEdit?.()}
              style={{
                ...textStyleToCss(h.style),
                backgroundColor: isBanner ? 'rgba(0,0,0,0.2)' : '#fffbeb',
              }}
              className="w-full flex-1 resize-none border border-amber-400 rounded p-1 outline-none"
            />
          </div>
        ) : (
          <>
            <div style={textStyleToCss(h.style)} className="w-full break-words">
              {h.text}
            </div>
            {h.subtext && h.subtextStyle && (
              <div
                style={textStyleToCss(h.subtextStyle)}
                className="w-full mt-1 text-center break-words"
              >
                {h.subtext}
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  if (element.type === 'article' && element.article) {
    const a = element.article;
    const isLinkedChain = Boolean(a.linkedToId || a.continuedFromId);
    const effectiveFlow =
      flowResult ?? (a.insetImage && a.insetImage.position !== 'top-full' ? computeArticleTextFlow(element) : undefined);

    const displayBody = isLinkedChain && effectiveFlow ? effectiveFlow.visibleText : a.body;
    const hasOverflow = effectiveFlow ? effectiveFlow.hasOverflow && !a.linkedToId : false;

    const innerW = Math.max(24, element.width - element.paddingMm * 2);
    // Preserve full newspaper justification across all column widths with proper Unicode/Devanagari shaping
    const resolvedBodyAlign: TextStyle['align'] = a.bodyStyle.align || 'justify';
    const paraBeforePt = a.paragraphSpacingBeforePt ?? 0;
    const paraAfterPt = a.paragraphSpacingAfterPt ?? 2.2;
    const firstIndentMm = a.firstLineIndentMm ?? 0;

    const showCategory = Boolean(a.category?.trim()) && a.showCategory !== false;
    const showSubheadline = Boolean(a.subheadline?.trim()) && a.showSubheadline !== false;
    const showDateline = Boolean(a.dateline?.trim()) && a.showDateline !== false;
    const showByline = Boolean(a.byline?.trim()) && a.showByline !== false;
    const showSource = Boolean(a.source?.trim()) && a.showSource !== false;

    const inset = a.insetImage;
    const insetIsPlaceholder = Boolean(
      inset && (insetImgError || inset.isPlaceholder || isPlaceholderImageSrc(inset.src))
    );
    const insetClampedPct = inset ? Math.min(50, Math.max(32, inset.widthPct)) : 44;
    const insetWidthMm = inset
      ? inset.position === 'top-full'
        ? innerW
        : (innerW * insetClampedPct) / 100
      : 0;
    const insetHeightPx = inset ? inset.heightMm * MM_TO_PX : 0;

    // Non-overlapping upper/lower text slices when insetImage sits beside intro text
    const useSideSplit = Boolean(inset && inset.position !== 'top-full');
    const upperText = useSideSplit ? effectiveFlow?.upperText || '' : '';
    const lowerText = useSideSplit
      ? isLinkedChain
        ? effectiveFlow?.lowerText || ''
        : effectiveFlow?.lowerText ?? ''
      : displayBody;

    const renderProseParagraphs = (rawText: string, includeLeadPrefix: boolean) => {
      const paras = splitNonEmptyParagraphs(rawText);
      const leadBylineInline =
        includeLeadPrefix && showByline && !a.headline && a.byline
          ? a.byline.trim()
          : '';
      const leadDatelineInline =
        includeLeadPrefix && showDateline && a.dateline ? a.dateline.trim() : '';

      if (paras.length === 0) {
        if (!leadBylineInline && !leadDatelineInline) return null;
        return (
          <p style={{ marginTop: `${paraBeforePt}pt`, marginBottom: `${paraAfterPt}pt` }}>
            {leadBylineInline && (
              <span style={textStyleToCss(a.bylineStyle)} className="mr-1 font-bold">
                {leadBylineInline}
              </span>
            )}
            {leadDatelineInline && (
              <span
                style={textStyleToCss(a.datelineStyle ?? a.bylineStyle)}
                className="mr-1 font-bold"
              >
                {leadDatelineInline}
              </span>
            )}
          </p>
        );
      }

      return paras.map((paraText, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === paras.length - 1;
        return (
          <p
            key={idx}
            style={{
              marginTop: idx === 0 ? '0pt' : `${paraBeforePt}pt`,
              marginBottom: isLast ? '0pt' : `${paraAfterPt}pt`,
              textIndent: firstIndentMm > 0 ? `${firstIndentMm * MM_TO_PX}px` : undefined,
              textAlign: resolvedBodyAlign,
              ...(resolvedBodyAlign === 'justify'
                ? { textAlignLast: 'left', textJustify: 'inter-word' }
                : {}),
              orphans: 2,
              widows: 2,
            }}
          >
            {isFirst && leadBylineInline && (
              <span style={textStyleToCss(a.bylineStyle)} className="mr-1 font-bold">
                {leadBylineInline}{' '}
              </span>
            )}
            {isFirst && leadDatelineInline && (
              <span
                style={textStyleToCss(a.datelineStyle ?? a.bylineStyle)}
                className="mr-1 font-bold"
              >
                {leadDatelineInline}{' '}
              </span>
            )}
            {paraText}
          </p>
        );
      });
    };

    const renderInsetBox = () => {
      if (!inset) return null;
      const phLabel =
        inset.placeholderLabel ||
        createEditorialPlaceholderLabel(inset.caption || element.label || a.headline);
      const showInsetCaption =
        inset.showCaption !== false && Boolean(inset.caption?.trim() || inset.credit?.trim());
      const insetCaptionLine = [
        inset.caption?.trim(),
        inset.credit?.trim() ? `छायाचित्र : ${inset.credit.trim()}` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      return (
        <div className="flex flex-col shrink-0">
          <div
            data-pdf-rect={insetIsPlaceholder ? undefined : 'inset-frame'}
            data-pdf-element-id={element.id}
            style={{
              height: `${insetHeightPx}px`,
              backgroundColor: textOnly ? 'transparent' : '#f8fafc',
              borderColor: textOnly ? 'transparent' : '#cbd5e1',
            }}
            className="w-full overflow-hidden border"
          >
            {insetIsPlaceholder ? (
              <EditorialPlaceholderBox
                label={phLabel}
                widthMm={insetWidthMm}
                heightMm={inset.heightMm}
                aspectRatioLabel={inset.aspectRatioLabel}
                textOnly={textOnly}
              />
            ) : (
              <img
                src={inset.src}
                alt={inset.caption || 'बातमी छायाचित्र'}
                referrerPolicy="no-referrer"
                onError={() => setInsetImgError(true)}
                style={{
                  height: `${insetHeightPx}px`,
                  objectFit: inset.fit,
                  visibility: textOnly ? 'hidden' : 'visible',
                }}
                className="w-full block"
              />
            )}
          </div>
          {showInsetCaption && (
            <div
              style={
                inset.captionStyle
                  ? textStyleToCss(inset.captionStyle)
                  : undefined
              }
              className="text-[9px] font-bold text-center text-neutral-800 mt-0.5 font-dev-sans leading-tight"
            >
              {insetCaptionLine}
            </div>
          )}
        </div>
      );
    };

    const insetCaptionActive = Boolean(
      inset && inset.showCaption !== false && (inset.caption?.trim() || inset.credit?.trim())
    );

    return (
      <div
        style={containerStyle}
        className="flex flex-col"
        onDoubleClick={() => isInteractive && onStartEdit?.()}
      >
        {a.continuationInLabel && (
          <div className="text-[10px] font-bold italic text-neutral-700 mb-0.5 font-dev-sans shrink-0">
            {a.continuationInLabel}
          </div>
        )}

        {isEditing && onChangeElement ? (
          <div className="flex flex-col gap-1.5 h-full bg-amber-50/95 p-1 rounded border border-amber-400 z-20">
            <input
              type="text"
              placeholder="शीर्षक (Headline)"
              value={a.headline}
              onChange={(e) =>
                onChangeElement({ ...element, article: { ...a, headline: e.target.value } })
              }
              className="w-full bg-white border border-slate-300 rounded px-1.5 py-0.5 text-xs font-bold font-dev-serif"
            />
            <input
              type="text"
              placeholder="प्रतिनिधी / ठिकाण (Byline)"
              value={a.byline || ''}
              onChange={(e) =>
                onChangeElement({ ...element, article: { ...a, byline: e.target.value } })
              }
              className="w-full bg-white border border-slate-300 rounded px-1.5 py-0.5 text-[11px] font-dev-sans"
            />
            <textarea
              autoFocus
              value={a.body}
              onChange={(e) =>
                onChangeElement({ ...element, article: { ...a, body: e.target.value } })
              }
              className="w-full flex-1 bg-white border border-slate-300 rounded p-1.5 text-xs font-dev-serif resize-none outline-none leading-relaxed"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEndEdit?.();
                }}
                className="bg-slate-900 text-white text-[10px] font-semibold px-2.5 py-1 rounded"
              >
                संपादन पूर्ण (Done)
              </button>
            </div>
          </div>
        ) : (
          <>
            {showCategory && (
              <div className="text-[9px] font-extrabold uppercase tracking-wide text-[#b91c1c] font-dev-sans mb-0.5 shrink-0 border-b border-slate-200 pb-0.5">
                {a.category}
              </div>
            )}
            {a.headline && (
              <div
                style={textStyleToCss(a.headlineStyle)}
                className="newspaper-headline-keep mb-1 break-words shrink-0"
              >
                {a.headline}
              </div>
            )}
            {showSubheadline && (
              <div
                style={textStyleToCss(a.subheadlineStyle)}
                className="newspaper-headline-keep mb-1 break-words shrink-0"
              >
                {a.subheadline}
              </div>
            )}
            {showByline && a.headline && (
              <div
                style={textStyleToCss(a.bylineStyle)}
                className="mb-1 font-bold shrink-0"
              >
                {a.byline}
              </div>
            )}

            {inset && inset.position === 'top-full' && (
              <div className="w-full mb-1.5 shrink-0">{renderInsetBox()}</div>
            )}

            {useSideSplit && inset ? (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                {/* Strict Non-Overlapping Side-by-Side Photo + Intro Text Row */}
                <div
                  className={`flex items-start gap-2 mb-1.5 shrink-0 ${
                    inset.position === 'top-right' ? 'flex-row-reverse' : 'flex-row'
                  }`}
                >
                  <div style={{ width: `${insetClampedPct}%` }} className="shrink-0">
                    {renderInsetBox()}
                  </div>
                  <div
                    className={`newspaper-body-prose flex-1 min-w-0 overflow-hidden ${
                      resolvedBodyAlign === 'justify' ? 'is-justified' : ''
                    }`}
                    style={{
                      maxHeight: `${insetHeightPx + (insetCaptionActive ? 16 : 2)}px`,
                      ...textStyleToCss(a.bodyStyle, resolvedBodyAlign),
                    }}
                  >
                    {renderProseParagraphs(upperText, true)}
                  </div>
                </div>

                {/* Remaining Prose in Clean Multi-Column Grid Underneath */}
                {lowerText && (
                  <div
                    className={`newspaper-columns newspaper-body-prose flex-1 min-h-0 overflow-hidden ${
                      resolvedBodyAlign === 'justify' ? 'is-justified' : ''
                    }`}
                    style={{
                      columnCount: a.columns,
                      columnGap: `${a.columnGapMm * MM_TO_PX}px`,
                      columnRule: a.columnRule ? `1px solid ${a.columnRuleColor}` : 'none',
                      columnFill: isLinkedChain || hasOverflow ? 'auto' : 'balance',
                      ...textStyleToCss(a.bodyStyle, resolvedBodyAlign),
                    }}
                  >
                    {renderProseParagraphs(lowerText, !upperText.trim())}
                  </div>
                )}
              </div>
            ) : (
              <div
                className={`newspaper-columns newspaper-body-prose flex-1 min-h-0 overflow-hidden ${
                  resolvedBodyAlign === 'justify' ? 'is-justified' : ''
                }`}
                style={{
                  columnCount: a.columns,
                  columnGap: `${a.columnGapMm * MM_TO_PX}px`,
                  columnRule: a.columnRule ? `1px solid ${a.columnRuleColor}` : 'none',
                  columnFill: isLinkedChain || hasOverflow ? 'auto' : 'balance',
                  ...textStyleToCss(a.bodyStyle, resolvedBodyAlign),
                }}
              >
                {renderProseParagraphs(displayBody, true)}
              </div>
            )}

            {showSource && (
              <div className="text-[8.5px] font-medium italic text-slate-600 font-dev-sans mt-0.5 text-right shrink-0">
                {a.source}
              </div>
            )}

            {a.linkedToId && a.continuationOutLabel && (
              <div className="text-right text-[10px] font-bold italic text-neutral-800 mt-0.5 font-dev-sans shrink-0">
                {a.continuationOutLabel}
              </div>
            )}

            {hasOverflow && (
              <div
                title="मजकूर चौकटपेक्षा मोठा आहे — Properties मधून दुसऱ्या चौकटीला जोडा"
                className="editor-only absolute bottom-1 right-1 bg-amber-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow pointer-events-none"
              >
                + Overflow
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  if (element.type === 'image' && element.image) {
    const im = element.image;
    const captionH = im.showCaption ? 18 : 0;
    const box = im.crop.cropBox;
    const isPh = imgError || Boolean(im.isPlaceholder) || isPlaceholderImageSrc(im.src);
    const innerW = Math.max(10, element.width - element.paddingMm * 2);
    const innerH = Math.max(10, element.height - element.paddingMm * 2 - (im.showCaption ? 4.8 : 0));
    const phLabel =
      im.placeholderLabel ||
      createEditorialPlaceholderLabel(im.caption || element.label || im.alt);

    return (
      <div style={containerStyle} className="flex flex-col">
        <div
          data-pdf-rect={isPh ? undefined : 'image-frame'}
          data-pdf-element-id={element.id}
          className="relative w-full overflow-hidden flex-1 min-h-0"
          style={{
            height: `calc(100% - ${captionH}px)`,
            backgroundColor: textOnly ? 'transparent' : '#f8fafc',
          }}
        >
          {isPh ? (
            <EditorialPlaceholderBox
              label={phLabel}
              widthMm={innerW}
              heightMm={innerH}
              aspectRatioLabel={im.aspectRatioLabel}
              textOnly={textOnly}
            />
          ) : (
            <img
              src={im.src}
              alt={im.alt || 'वृत्तपत्र छायाचित्र'}
              referrerPolicy="no-referrer"
              onError={() => {
                if (!imgError) setImgError(true);
              }}
              style={{
                width: '100%',
                height: '100%',
                objectFit: im.fit,
                objectPosition: `${im.crop.xPct}% ${im.crop.yPct}%`,
                transform: `scale(${im.crop.zoom})`,
                transformOrigin: `${im.crop.xPct}% ${im.crop.yPct}%`,
                visibility: textOnly ? 'hidden' : 'visible',
                clipPath: box
                  ? `inset(${box.y * 100}% ${(1 - box.x - box.width) * 100}% ${(1 - box.y - box.height) * 100}% ${box.x * 100}%)`
                  : undefined,
              }}
              className="block select-none"
              draggable={false}
            />
          )}
        </div>
        {im.showCaption && (
          <div
            style={textStyleToCss(im.captionStyle)}
            className="pt-0.5 truncate shrink-0"
            onDoubleClick={() => isInteractive && onStartEdit?.()}
          >
            {isEditing && onChangeElement ? (
              <input
                type="text"
                autoFocus
                value={im.caption}
                onChange={(e) =>
                  onChangeElement({ ...element, image: { ...im, caption: e.target.value } })
                }
                onBlur={() => onEndEdit?.()}
                className="w-full bg-amber-50 border border-amber-400 px-1 text-center text-[10px]"
              />
            ) : (
              [im.caption?.trim(), im.credit?.trim() ? `छायाचित्र : ${im.credit.trim()}` : '']
                .filter(Boolean)
                .join(' · ')
            )}
          </div>
        )}
      </div>
    );
  }

  if (element.type === 'ad' && element.ad) {
    const ad = element.ad;
    return (
      <div
        style={containerStyle}
        className="flex flex-col items-center justify-between text-center"
        onDoubleClick={() => isInteractive && onStartEdit?.()}
      >
        {isEditing && onChangeElement ? (
          <div className="flex flex-col gap-1.5 w-full h-full bg-white p-1.5 rounded border border-amber-400">
            <input
              type="text"
              value={ad.kicker}
              onChange={(e) =>
                onChangeElement({ ...element, ad: { ...ad, kicker: e.target.value } })
              }
              className="border border-slate-300 rounded px-1 py-0.5 text-[11px] text-center"
            />
            <input
              type="text"
              value={ad.title}
              onChange={(e) =>
                onChangeElement({ ...element, ad: { ...ad, title: e.target.value } })
              }
              className="border border-slate-300 rounded px-1 py-0.5 text-sm font-bold text-center"
            />
            <textarea
              value={ad.body}
              onChange={(e) =>
                onChangeElement({ ...element, ad: { ...ad, body: e.target.value } })
              }
              className="border border-slate-300 rounded px-1 py-0.5 text-xs flex-1 resize-none text-center"
            />
            <input
              type="text"
              value={ad.contact}
              onChange={(e) =>
                onChangeElement({ ...element, ad: { ...ad, contact: e.target.value } })
              }
              className="border border-slate-300 rounded px-1 py-0.5 text-[11px] text-center"
            />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEndEdit?.();
              }}
              className="bg-slate-900 text-white text-[10px] py-1 rounded font-semibold"
            >
              पूर्ण
            </button>
          </div>
        ) : (
          <>
            <div
              style={{ color: ad.accentColor }}
              className="text-[11px] font-bold tracking-wide font-dev-sans"
            >
              {ad.kicker}
            </div>
            <div style={textStyleToCss(ad.titleStyle)} className="my-1 px-1">
              {ad.title}
            </div>
            <div style={textStyleToCss(ad.bodyStyle)} className="px-2">
              {ad.body}
            </div>
            <div
              data-pdf-rect="ad-divider"
              data-pdf-color={ad.accentColor}
              style={{
                borderTopColor: textOnly ? 'transparent' : ad.accentColor,
                color: ad.accentColor,
              }}
              className="w-full border-t pt-1.5 mt-1 text-[10px] font-bold font-dev-sans"
            >
              {ad.contact}
            </div>
          </>
        )}
      </div>
    );
  }

  if (element.type === 'imprint' && element.imprint) {
    const imp = element.imprint;
    return (
      <div
        style={containerStyle}
        className="flex flex-col justify-center items-center text-center"
        onDoubleClick={() => isInteractive && onStartEdit?.()}
      >
        {isEditing && onChangeElement ? (
          <div className="w-full h-full flex flex-col gap-1">
            <textarea
              autoFocus
              value={imp.text}
              onChange={(e) =>
                onChangeElement({ ...element, imprint: { ...imp, text: e.target.value } })
              }
              className="w-full flex-1 bg-neutral-900 text-white border border-amber-400 p-1 text-[10px] resize-none"
            />
            <div className="flex gap-1">
              <input
                type="text"
                value={imp.emailLine}
                onChange={(e) =>
                  onChangeElement({ ...element, imprint: { ...imp, emailLine: e.target.value } })
                }
                className="flex-1 bg-neutral-900 text-white border border-amber-400 px-1 text-[10px]"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEndEdit?.();
                }}
                className="bg-amber-500 text-slate-950 text-[10px] font-bold px-2 rounded"
              >
                पूर्ण
              </button>
            </div>
          </div>
        ) : (
          <>
            <div style={textStyleToCss(imp.style)} className="leading-relaxed">
              {imp.text}
            </div>
            <div style={textStyleToCss(imp.style)} className="mt-1 font-bold">
              {imp.emailLine}
            </div>
          </>
        )}
      </div>
    );
  }

  if (element.type === 'divider' && element.divider) {
    const d = element.divider;
    if (textOnly) {
      return <div className="w-full h-full" />;
    }
    return (
      <div className="w-full h-full flex items-center justify-center">
        {d.orientation === 'horizontal' ? (
          <div
            style={{
              width: '100%',
              borderTop: `${d.thicknessPt}pt ${d.lineStyle} ${d.color}`,
            }}
          />
        ) : (
          <div
            style={{
              height: '100%',
              borderLeft: `${d.thicknessPt}pt ${d.lineStyle} ${d.color}`,
            }}
          />
        )}
      </div>
    );
  }

  return <div style={containerStyle} />;
};
