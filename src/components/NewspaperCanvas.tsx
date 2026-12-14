import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  Grid,
  Lock,
  Magnet,
  Maximize2,
  Rows3,
  Ruler,
  Sparkles,
  Trash2,
  Unlock,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  NewspaperElement,
  NewspaperPage,
  Orientation,
  PageSizeId,
} from '../types/newspaper';
import type { ArticleFlowResult } from '../utils/textFlow';
import { validatePageLayout } from '../services/layoutValidator';
import {
  MM_TO_PX,
  computePageColumns,
  getPageDimensionsMm,
  roundMm,
} from '../utils/dimensions';
import { ElementRenderer } from './ElementRenderer';

interface NewspaperCanvasProps {
  page: NewspaperPage;
  allPages: NewspaperPage[];
  totalPages: number;
  pageSize: PageSizeId;
  orientation: Orientation;
  selectedElementId: string | null;
  editingElementId: string | null;
  flowMap: Map<string, ArticleFlowResult>;
  zoom: number;
  showRulers: boolean;
  showGuides: boolean;
  previewMode: boolean;
  onZoomChange: (z: number) => void;
  onToggleRulers: () => void;
  onToggleGuides: () => void;
  onTogglePreview: () => void;
  onPrevPage: () => void;
  onNextPage: () => void;
  onSelectElement: (id: string | null) => void;
  onStartEdit: (id: string | null) => void;
  onUpdateElement: (el: NewspaperElement, recordHistory?: boolean) => void;
  onUpdatePage?: (page: NewspaperPage, recordHistory?: boolean) => void;
  onCommitHistory: () => void;
  onDuplicateElement: (id: string) => void;
  onDeleteElement: (id: string) => void;
  onMoveLayer: (id: string, dir: 'up' | 'down') => void;
  onCreateContinuation?: (sourceId: string) => void;
  onSmartBalancePages?: () => void;
  onOpenNewsManager?: () => void;
}

type HandleDir = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface SnapGuide {
  axis: 'x' | 'y';
  posMm: number;
}

export const NewspaperCanvas: React.FC<NewspaperCanvasProps> = ({
  page,
  allPages,
  totalPages,
  pageSize,
  orientation,
  selectedElementId,
  editingElementId,
  flowMap,
  zoom,
  showRulers,
  showGuides,
  previewMode,
  onZoomChange,
  onToggleRulers,
  onToggleGuides,
  onTogglePreview,
  onPrevPage,
  onNextPage,
  onSelectElement,
  onStartEdit,
  onUpdateElement,
  onUpdatePage,
  onCommitHistory,
  onDuplicateElement,
  onDeleteElement,
  onMoveLayer,
  onCreateContinuation,
  onSmartBalancePages,
  onOpenNewsManager,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([]);
  const [showQualityPopover, setShowQualityPopover] = useState(false);
  const dragStateRef = useRef<{
    mode: 'move' | 'resize';
    handle?: HandleDir;
    el: NewspaperElement;
    startClientX: number;
    startClientY: number;
    moved: boolean;
  } | null>(null);

  const pageQuality = useMemo(
    () => validatePageLayout(page, allPages, pageSize, orientation, flowMap),
    [page, allPages, pageSize, orientation, flowMap]
  );

  const { widthMm, heightMm } = useMemo(
    () => getPageDimensionsMm(pageSize, orientation),
    [pageSize, orientation]
  );

  const pageWidthPx = widthMm * MM_TO_PX * zoom;
  const pageHeightPx = heightMm * MM_TO_PX * zoom;
  const mmPx = MM_TO_PX * zoom;

  const columns = useMemo(
    () =>
      computePageColumns(
        widthMm,
        page.marginsMm,
        page.columnCount,
        page.columnGapMm,
        page.columnWeights
      ),
    [widthMm, page.marginsMm, page.columnCount, page.columnGapMm, page.columnWeights]
  );

  const sortedElements = useMemo(
    () => [...page.elements].sort((a, b) => a.zIndex - b.zIndex),
    [page.elements]
  );

  const selectedElement = useMemo(
    () => page.elements.find((e) => e.id === selectedElementId) ?? null,
    [page.elements, selectedElementId]
  );

  const fitToViewport = () => {
    const el = scrollRef.current;
    if (!el) return;
    const availW = Math.max(300, el.clientWidth - 72);
    const availH = Math.max(300, el.clientHeight - 72);
    const fitW = availW / (widthMm * MM_TO_PX);
    const fitH = availH / (heightMm * MM_TO_PX);
    const next = Math.max(0.25, Math.min(1.5, Math.round(Math.min(fitW, fitH) * 100) / 100));
    onZoomChange(next);
  };

  const baselineStepMm = Math.max(2, page.baselineGridMm ?? 4.23);
  const snapEnabled = page.snapToGrid !== false;
  const showBaselineGrid = Boolean(page.showBaselineGrid);

  const baselineLinesMm = useMemo(() => {
    const lines: number[] = [];
    const maxY = heightMm - page.marginsMm.bottom;
    for (let y = page.marginsMm.top + baselineStepMm; y < maxY; y += baselineStepMm) {
      lines.push(roundMm(y));
    }
    return lines;
  }, [heightMm, page.marginsMm.top, page.marginsMm.bottom, baselineStepMm]);

  // Global pointer drag/resize handlers
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag) return;

      const dxMm = (e.clientX - drag.startClientX) / mmPx;
      const dyMm = (e.clientY - drag.startClientY) / mmPx;
      if (Math.abs(dxMm) > 0.2 || Math.abs(dyMm) > 0.2) {
        drag.moved = true;
      }

      if (drag.mode === 'move') {
        let nextX = drag.el.x + dxMm;
        let nextY = drag.el.y + dyMm;
        const guides: SnapGuide[] = [];

        if (snapEnabled) {
          // Smart snap against margins, column edges, baseline grid, page center, and sibling elements
          const threshold = 1.4;
          const xTargets = [
            page.marginsMm.left,
            widthMm - page.marginsMm.right,
            widthMm / 2,
            ...columns.flatMap((c) => [c.x, c.x + c.width]),
          ];
          const yTargets = [page.marginsMm.top, heightMm - page.marginsMm.bottom, heightMm / 2];

          for (const other of page.elements) {
            if (other.id === drag.el.id) continue;
            xTargets.push(other.x, other.x + other.width, other.x + other.width / 2);
            yTargets.push(other.y, other.y + other.height, other.y + other.height / 2);
          }

          // Snap left, right, or center X
          for (const tx of xTargets) {
            if (Math.abs(nextX - tx) < threshold) {
              nextX = tx;
              guides.push({ axis: 'x', posMm: tx });
              break;
            }
            if (Math.abs(nextX + drag.el.width - tx) < threshold) {
              nextX = tx - drag.el.width;
              guides.push({ axis: 'x', posMm: tx });
              break;
            }
            if (Math.abs(nextX + drag.el.width / 2 - tx) < threshold) {
              nextX = tx - drag.el.width / 2;
              guides.push({ axis: 'x', posMm: tx });
              break;
            }
          }

          // Snap top, bottom, or center Y to page/siblings first, then baseline grid
          let snappedY = false;
          for (const ty of yTargets) {
            if (Math.abs(nextY - ty) < threshold) {
              nextY = ty;
              guides.push({ axis: 'y', posMm: ty });
              snappedY = true;
              break;
            }
            if (Math.abs(nextY + drag.el.height - ty) < threshold) {
              nextY = ty - drag.el.height;
              guides.push({ axis: 'y', posMm: ty });
              snappedY = true;
              break;
            }
            if (Math.abs(nextY + drag.el.height / 2 - ty) < threshold) {
              nextY = ty - drag.el.height / 2;
              guides.push({ axis: 'y', posMm: ty });
              snappedY = true;
              break;
            }
          }

          if (!snappedY) {
            const k = Math.round((nextY - page.marginsMm.top) / baselineStepMm);
            const baselineY = page.marginsMm.top + k * baselineStepMm;
            if (Math.abs(nextY - baselineY) < 1.05) {
              nextY = baselineY;
              guides.push({ axis: 'y', posMm: baselineY });
            }
          }
        }

        setSnapGuides(guides);
        onUpdateElement(
          {
            ...drag.el,
            x: roundMm(Math.max(-20, Math.min(widthMm - 5, nextX))),
            y: roundMm(Math.max(-20, Math.min(heightMm - 5, nextY))),
          },
          false
        );
      } else if (drag.mode === 'resize' && drag.handle) {
        const minW = 8;
        const minH = drag.el.type === 'divider' ? 0.5 : 6;
        let { x, y, width, height } = drag.el;
        const h = drag.handle;
        const guides: SnapGuide[] = [];

        if (h.includes('e')) {
          width = Math.max(minW, drag.el.width + dxMm);
        }
        if (h.includes('s')) {
          height = Math.max(minH, drag.el.height + dyMm);
        }
        if (h.includes('w')) {
          const newW = Math.max(minW, drag.el.width - dxMm);
          x = drag.el.x + (drag.el.width - newW);
          width = newW;
        }
        if (h.includes('n')) {
          const newH = Math.max(minH, drag.el.height - dyMm);
          y = drag.el.y + (drag.el.height - newH);
          height = newH;
        }

        if (snapEnabled) {
          const xTargets = [
            page.marginsMm.left,
            widthMm - page.marginsMm.right,
            ...columns.flatMap((c) => [c.x, c.x + c.width]),
          ];
          if (h.includes('e')) {
            const rightEdge = x + width;
            for (const tx of xTargets) {
              if (Math.abs(rightEdge - tx) < 1.2) {
                width = Math.max(minW, tx - x);
                guides.push({ axis: 'x', posMm: tx });
                break;
              }
            }
          }
          if (h.includes('w')) {
            for (const tx of xTargets) {
              if (Math.abs(x - tx) < 1.2) {
                const diff = x - tx;
                x = tx;
                width = Math.max(minW, width + diff);
                guides.push({ axis: 'x', posMm: tx });
                break;
              }
            }
          }
          if (h.includes('s')) {
            const bottomEdge = y + height;
            const k = Math.round((bottomEdge - page.marginsMm.top) / baselineStepMm);
            const baselineY = page.marginsMm.top + k * baselineStepMm;
            if (Math.abs(bottomEdge - baselineY) < 1.0) {
              height = Math.max(minH, baselineY - y);
              guides.push({ axis: 'y', posMm: baselineY });
            }
          }
        }

        // Preserve aspect ratio on corner resize if image aspectLocked
        if (
          drag.el.type === 'image' &&
          drag.el.image?.aspectLocked &&
          h.length === 2 &&
          drag.el.height > 0
        ) {
          const ratio = drag.el.width / drag.el.height;
          height = width / ratio;
        }

        setSnapGuides(guides);
        onUpdateElement(
          {
            ...drag.el,
            x: roundMm(x),
            y: roundMm(y),
            width: roundMm(width),
            height: roundMm(height),
          },
          false
        );
      }
    };

    const handlePointerUp = () => {
      const drag = dragStateRef.current;
      if (drag) {
        if (drag.moved) {
          onCommitHistory();
        }
        dragStateRef.current = null;
        setSnapGuides([]);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [
    mmPx,
    page.elements,
    page.marginsMm,
    columns,
    widthMm,
    heightMm,
    snapEnabled,
    baselineStepMm,
    onUpdateElement,
    onCommitHistory,
  ]);

  const startMove = (e: React.PointerEvent, el: NewspaperElement) => {
    if (previewMode || editingElementId === el.id) return;
    e.stopPropagation();
    onSelectElement(el.id);
    if (el.locked) return;
    dragStateRef.current = {
      mode: 'move',
      el,
      startClientX: e.clientX,
      startClientY: e.clientY,
      moved: false,
    };
  };

  const startResize = (e: React.PointerEvent, el: NewspaperElement, handle: HandleDir) => {
    if (previewMode || el.locked) return;
    e.stopPropagation();
    e.preventDefault();
    dragStateRef.current = {
      mode: 'resize',
      handle,
      el,
      startClientX: e.clientX,
      startClientY: e.clientY,
      moved: false,
    };
  };

  const rulerTicksX = useMemo(() => {
    const ticks: { mm: number; major: boolean; mid: boolean }[] = [];
    for (let mm = 0; mm <= widthMm; mm += 5) {
      ticks.push({ mm, major: mm % 20 === 0, mid: mm % 10 === 0 });
    }
    return ticks;
  }, [widthMm]);

  const rulerTicksY = useMemo(() => {
    const ticks: { mm: number; major: boolean; mid: boolean }[] = [];
    for (let mm = 0; mm <= heightMm; mm += 5) {
      ticks.push({ mm, major: mm % 20 === 0, mid: mm % 10 === 0 });
    }
    return ticks;
  }, [heightMm]);

  const selectedFlow = selectedElement ? flowMap.get(selectedElement.id) : undefined;

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#dfe3ea] relative overflow-hidden">
      {/* Canvas Sub-Toolbar (Page Nav, Zoom, Rulers, Guides, Preview) */}
      <div className="h-11 bg-white border-b border-slate-200 px-3 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrevPage}
            disabled={page.pageNumber <= 1}
            className="p-1.5 rounded border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
            title="मागील पान"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-semibold text-slate-800 tabular-nums whitespace-nowrap px-1">
            पान {page.pageNumber} / {totalPages}
          </span>
          <button
            type="button"
            onClick={onNextPage}
            disabled={page.pageNumber >= totalPages}
            className="p-1.5 rounded border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
            title="पुढील पान"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="text-xs text-slate-500 hidden lg:inline truncate max-w-[200px]">
            · {page.name}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleRulers}
            className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
              showRulers && !previewMode
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
            title="Rulers (mm)"
          >
            <Ruler className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Rulers</span>
          </button>
          <button
            type="button"
            onClick={onToggleGuides}
            className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
              showGuides && !previewMode
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
            title="Margins & Column Guides"
          >
            <Grid className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Guides</span>
          </button>
          {onUpdatePage && (
            <>
              <button
                type="button"
                onClick={() =>
                  onUpdatePage({ ...page, showBaselineGrid: !showBaselineGrid }, false)
                }
                className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 border transition-colors whitespace-nowrap ${
                  showBaselineGrid && !previewMode
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
                title={`Baseline Grid (${baselineStepMm}mm)`}
              >
                <Rows3 className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Baseline</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdatePage({ ...page, snapToGrid: !snapEnabled }, false)}
                className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 border transition-colors whitespace-nowrap ${
                  snapEnabled && !previewMode
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
                title="Snap to Column & Baseline Grid"
              >
                <Magnet className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Snap</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onTogglePreview}
            className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
              previewMode
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
            title="Print Preview Mode"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{previewMode ? 'Edit Mode' : 'Preview'}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowQualityPopover((s) => !s)}
              className={`px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                pageQuality.status === 'ready'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                  : pageQuality.status === 'needs-attention'
                    ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                    : 'bg-red-50 text-red-800 border-red-200 hover:bg-red-100'
              }`}
              title="Page Layout Quality & Coverage"
            >
              {pageQuality.status === 'ready' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              )}
              <span className="tabular-nums">Quality {pageQuality.score}%</span>
            </button>

            {showQualityPopover && (
              <div className="absolute right-0 mt-1.5 w-80 bg-white rounded-xl shadow-xl border border-slate-200 p-3.5 z-50 space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <div>
                    <p className="text-xs font-extrabold text-slate-900">
                      पान {page.pageNumber} रचना गुणवत्ता ({pageQuality.score}%)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      व्याप्ती: {pageQuality.coveragePct}% · रिकामी जागा: {pageQuality.blankPct}%
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowQualityPopover(false)}
                    className="text-[11px] text-slate-500 hover:text-slate-800 font-semibold"
                  >
                    बंद
                  </button>
                </div>

                {pageQuality.issues.length > 0 ? (
                  <ul className="space-y-1 max-h-40 overflow-y-auto text-[11px] text-slate-700">
                    {pageQuality.issues.map((issue) => (
                      <li key={issue.id} className="leading-snug flex items-start gap-1.5">
                        <span
                          className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${
                            issue.severity === 'critical' ? 'bg-red-600' : 'bg-amber-500'
                          }`}
                        />
                        <span>{issue.message}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] text-emerald-700 font-semibold">
                    हे पान छपाई व ई-पेपरसाठी पूर्णपणे संतुलित आहे.
                  </p>
                )}

                <div className="flex gap-1.5 pt-1 border-t border-slate-100">
                  {onSmartBalancePages && (
                    <button
                      type="button"
                      onClick={() => {
                        onSmartBalancePages();
                        setShowQualityPopover(false);
                      }}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center gap-1"
                    >
                      <Sparkles className="w-3 h-3 text-amber-300" />
                      <span>Approved बातम्या भरा</span>
                    </button>
                  )}
                  {onOpenNewsManager && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowQualityPopover(false);
                        onOpenNewsManager();
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-[11px] font-semibold text-slate-700"
                    >
                      News Manager
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onZoomChange(Math.max(0.25, Math.round((zoom - 0.1) * 100) / 100))}
            className="p-1.5 rounded border border-slate-200 hover:bg-slate-50"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-xs font-ui-mono tabular-nums w-12 text-center font-semibold text-slate-700">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => onZoomChange(Math.min(2.0, Math.round((zoom + 0.1) * 100) / 100))}
            className="p-1.5 rounded border border-slate-200 hover:bg-slate-50"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={fitToViewport}
            className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 text-xs font-medium flex items-center gap-1"
            title="Fit Page to Screen"
          >
            <Maximize2 className="w-3 h-3" />
            <span>Fit</span>
          </button>
        </div>
      </div>

      {/* Main Workspace Scroll Area */}
      <div
        ref={scrollRef}
        onClick={() => {
          onSelectElement(null);
          onStartEdit(null);
        }}
        className="flex-1 overflow-auto studio-scroll p-8 flex justify-center items-start relative"
      >
        <div className="relative" style={{ paddingTop: showRulers && !previewMode ? 24 : 0, paddingLeft: showRulers && !previewMode ? 24 : 0 }}>
          {/* Top Millimeter Ruler */}
          {showRulers && !previewMode && (
            <div
              className="absolute top-0 bg-slate-100 border-b border-slate-300 select-none pointer-events-none overflow-hidden"
              style={{ left: 24, width: pageWidthPx, height: 22 }}
            >
              {rulerTicksX.map((t) => (
                <div
                  key={t.mm}
                  style={{ left: t.mm * mmPx }}
                  className="absolute bottom-0 border-l border-slate-400"
                >
                  <div style={{ height: t.major ? 12 : t.mid ? 8 : 4 }} />
                  {t.major && (
                    <span className="absolute -top-2.5 left-0.5 text-[9px] font-ui-mono text-slate-600 tabular-nums">
                      {t.mm}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Left Millimeter Ruler */}
          {showRulers && !previewMode && (
            <div
              className="absolute left-0 bg-slate-100 border-r border-slate-300 select-none pointer-events-none overflow-hidden"
              style={{ top: 24, width: 22, height: pageHeightPx }}
            >
              {rulerTicksY.map((t) => (
                <div
                  key={t.mm}
                  style={{ top: t.mm * mmPx }}
                  className="absolute right-0 border-t border-slate-400"
                >
                  <div style={{ width: t.major ? 12 : t.mid ? 8 : 4 }} />
                  {t.major && (
                    <span className="absolute left-0.5 top-0.5 text-[8px] font-ui-mono text-slate-600 tabular-nums">
                      {t.mm}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Actual Newspaper Sheet */}
          <div
            className="relative shadow-[0_14px_38px_rgba(15,23,42,0.22)] ring-1 ring-slate-300"
            style={{
              width: pageWidthPx,
              height: pageHeightPx,
              backgroundColor: page.backgroundColor || '#ffffff',
            }}
          >
            {/* Scaled Logical 96-DPI Coordinate Layer */}
            <div
              style={{
                width: widthMm * MM_TO_PX,
                height: heightMm * MM_TO_PX,
                transform: `scale(${zoom})`,
                transformOrigin: 'top left',
                position: 'relative',
              }}
            >
              {/* Margin & Column Guides Overlay */}
              {showGuides && !previewMode && (
                <div className="absolute inset-0 pointer-events-none z-0">
                  {/* Margin Box */}
                  <div
                    style={{
                      left: page.marginsMm.left * MM_TO_PX,
                      top: page.marginsMm.top * MM_TO_PX,
                      width: (widthMm - page.marginsMm.left - page.marginsMm.right) * MM_TO_PX,
                      height: (heightMm - page.marginsMm.top - page.marginsMm.bottom) * MM_TO_PX,
                    }}
                    className="absolute border border-dashed border-cyan-500/60"
                  />
                  {/* Columns */}
                  {columns.map((col) => (
                    <div
                      key={col.index}
                      style={{
                        left: col.x * MM_TO_PX,
                        top: page.marginsMm.top * MM_TO_PX,
                        width: col.width * MM_TO_PX,
                        height: (heightMm - page.marginsMm.top - page.marginsMm.bottom) * MM_TO_PX,
                      }}
                      className="absolute bg-cyan-500/[0.03] border-x border-cyan-500/20"
                    />
                  ))}
                </div>
              )}

              {/* Baseline Grid Overlay */}
              {showBaselineGrid && !previewMode && (
                <div className="absolute inset-0 pointer-events-none z-0">
                  {baselineLinesMm.map((yMm) => (
                    <div
                      key={yMm}
                      style={{
                        left: page.marginsMm.left * MM_TO_PX,
                        width: (widthMm - page.marginsMm.left - page.marginsMm.right) * MM_TO_PX,
                        top: yMm * MM_TO_PX,
                      }}
                      className="absolute h-px bg-blue-500/15"
                    />
                  ))}
                </div>
              )}

              {/* Page-wide Vertical Column Separator Rules (if enabled) */}
              {page.showColumnRules &&
                columns.slice(0, -1).map((col) => {
                  const ruleX = (col.x + col.width + page.columnGapMm / 2) * MM_TO_PX;
                  return (
                    <div
                      key={`rule-${col.index}`}
                      style={{
                        left: ruleX,
                        top: (page.marginsMm.top + 16) * MM_TO_PX,
                        height: (heightMm - page.marginsMm.top - page.marginsMm.bottom - 18) * MM_TO_PX,
                        borderLeft: `1px solid ${page.columnRuleColor}`,
                      }}
                      className="absolute pointer-events-none z-0 opacity-50"
                    />
                  );
                })}

              {/* Smart Snap Alignment Guides */}
              {!previewMode &&
                snapGuides.map((g, i) =>
                  g.axis === 'x' ? (
                    <div
                      key={`gx-${i}`}
                      style={{ left: g.posMm * MM_TO_PX }}
                      className="absolute top-0 bottom-0 w-px bg-fuchsia-600 pointer-events-none z-50"
                    />
                  ) : (
                    <div
                      key={`gy-${i}`}
                      style={{ top: g.posMm * MM_TO_PX }}
                      className="absolute left-0 right-0 h-px bg-fuchsia-600 pointer-events-none z-50"
                    />
                  )
                )}

              {/* Newspaper Elements */}
              {sortedElements.map((el) => {
                const isSelected = !previewMode && el.id === selectedElementId;
                const isEditing = !previewMode && el.id === editingElementId;
                const leftPx = el.x * MM_TO_PX;
                const topPx = el.y * MM_TO_PX;
                const wPx = el.width * MM_TO_PX;
                const hPx = el.height * MM_TO_PX;

                return (
                  <div
                    key={el.id}
                    onPointerDown={(e) => startMove(e, el)}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!previewMode) onSelectElement(el.id);
                    }}
                    style={{
                      position: 'absolute',
                      left: leftPx,
                      top: topPx,
                      width: wPx,
                      height: hPx,
                      zIndex: el.zIndex,
                      cursor: previewMode
                        ? 'default'
                        : el.locked
                        ? 'not-allowed'
                        : isEditing
                        ? 'text'
                        : 'move',
                    }}
                    className={`group ${
                      isSelected
                        ? 'outline-2 outline-amber-500'
                        : !previewMode
                        ? 'hover:outline-1 hover:outline-amber-400/70'
                        : ''
                    }`}
                  >
                    <ElementRenderer
                      element={el}
                      flowResult={el.type === 'article' ? flowMap.get(el.id) : undefined}
                      isInteractive={!previewMode}
                      isEditing={isEditing}
                      onStartEdit={() => onStartEdit(el.id)}
                      onEndEdit={() => {
                        onStartEdit(null);
                        onCommitHistory();
                      }}
                      onChangeElement={(updated) => onUpdateElement(updated, false)}
                    />

                    {/* Selection Resize Handles & Lock Tag */}
                    {isSelected && !isEditing && (
                      <>
                        {el.locked ? (
                          <div className="editor-only absolute -top-6 left-0 bg-slate-900 text-amber-300 text-[10px] px-1.5 py-0.5 rounded flex items-center gap-1 shadow">
                            <Lock className="w-2.5 h-2.5" /> Locked
                          </div>
                        ) : (
                          (['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as HandleDir[]).map(
                            (dir) => {
                              const posStyle: React.CSSProperties = {
                                position: 'absolute',
                                width: 9,
                                height: 9,
                                backgroundColor: '#ffffff',
                                border: '2px solid #d97706',
                                borderRadius: 2,
                                zIndex: 60,
                              };
                              if (dir.includes('n')) posStyle.top = -5;
                              else if (dir.includes('s')) posStyle.bottom = -5;
                              else posStyle.top = 'calc(50% - 4.5px)';

                              if (dir.includes('w')) posStyle.left = -5;
                              else if (dir.includes('e')) posStyle.right = -5;
                              else posStyle.left = 'calc(50% - 4.5px)';

                              const cursorMap: Record<HandleDir, string> = {
                                nw: 'nwse-resize',
                                se: 'nwse-resize',
                                ne: 'nesw-resize',
                                sw: 'nesw-resize',
                                n: 'ns-resize',
                                s: 'ns-resize',
                                e: 'ew-resize',
                                w: 'ew-resize',
                              };
                              posStyle.cursor = cursorMap[dir];

                              return (
                                <div
                                  key={dir}
                                  onPointerDown={(e) => startResize(e, el, dir)}
                                  style={posStyle}
                                />
                              );
                            }
                          )
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Floating Quick Context Bar for Selected Element */}
      {selectedElement && !previewMode && (
        <div className="h-10 bg-slate-900 text-white px-4 flex items-center justify-between text-xs shrink-0 border-t border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-semibold text-amber-300 truncate max-w-[200px]">
              {selectedElement.label}
            </span>
            <span className="text-slate-400 font-ui-mono tabular-nums hidden md:inline">
              X:{selectedElement.x}mm · Y:{selectedElement.y}mm · W:{selectedElement.width}mm · H:
              {selectedElement.height}mm
            </span>
            {selectedFlow?.hasOverflow && !selectedElement.article?.linkedToId && onCreateContinuation && (
              <button
                type="button"
                onClick={() => onCreateContinuation(selectedElement.id)}
                className="bg-amber-500 text-slate-950 font-bold px-2.5 py-0.5 rounded hover:bg-amber-400 transition-colors whitespace-nowrap"
              >
                + पुढील चौकट जोडा (Flow Overflow)
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onUpdateElement({ ...selectedElement, locked: !selectedElement.locked }, true)
              }
              className="px-2 py-1 rounded hover:bg-slate-800 flex items-center gap-1"
              title={selectedElement.locked ? 'Unlock' : 'Lock'}
            >
              {selectedElement.locked ? (
                <Lock className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Unlock className="w-3.5 h-3.5" />
              )}
              <span>{selectedElement.locked ? 'Unlock' : 'Lock'}</span>
            </button>
            <button
              type="button"
              onClick={() => onMoveLayer(selectedElement.id, 'up')}
              className="p-1.5 rounded hover:bg-slate-800"
              title="Bring Forward"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onMoveLayer(selectedElement.id, 'down')}
              className="p-1.5 rounded hover:bg-slate-800"
              title="Send Backward"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDuplicateElement(selectedElement.id)}
              className="p-1.5 rounded hover:bg-slate-800"
              title="Duplicate (Ctrl+D)"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteElement(selectedElement.id)}
              className="p-1.5 rounded hover:bg-red-900/60 text-red-300"
              title="Delete"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
