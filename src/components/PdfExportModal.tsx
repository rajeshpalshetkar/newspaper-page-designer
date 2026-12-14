import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileDown,
  Globe,
  Loader2,
  Printer,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import type {
  NewspaperPage,
  NewspaperProject,
  Orientation,
  PageSizeId,
  PdfExportMode,
  PrepressExportOptions,
} from '../types/newspaper';
import type { ArticleFlowResult } from '../utils/textFlow';
import {
  formatIssueKindLabel,
  validateProjectLayout,
} from '../services/layoutValidator';
import {
  autoFixProjectLayout,
  balanceAndFillProjectPages,
} from '../services/layoutComposer';
import { readNewsDrafts } from './NewsManagerModal';
import {
  checkPrepressServerStatus,
  exportNewspaperToPdf,
  type PdfExportProgress,
  type PrepressServerStatus,
} from '../services/pdfExport';

interface PdfExportModalProps {
  project: NewspaperProject;
  flowMap: Map<string, ArticleFlowResult>;
  renderPageElement: (
    page: NewspaperPage,
    layerMode?: 'all' | 'text-only'
  ) => Promise<HTMLElement>;
  onApplyBalancedProject?: (updated: NewspaperProject) => void;
  onOpenNewsManager?: () => void;
  onClose: () => void;
}

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
  project,
  flowMap,
  renderPageElement,
  onApplyBalancedProject,
  onOpenNewsManager,
  onClose,
}) => {
  const [exportMode, setExportMode] = useState<PdfExportMode>('print-ready');
  const [scope, setScope] = useState<'all' | 'selected'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>(() => project.pages.map((p) => p.id));
  const [pageSize, setPageSize] = useState<PageSizeId>(project.pageSize);
  const [orientation, setOrientation] = useState<Orientation>(project.orientation);
  const [dpi, setDpi] = useState<150 | 300>(300);
  const [bleedMm, setBleedMm] = useState<0 | 3 | 5>(3);
  const [cropMarks, setCropMarks] = useState(true);
  const [registrationMarks, setRegistrationMarks] = useState(true);
  const [printSlug, setPrintSlug] = useState(true);
  const [includeHeaderFooterNumbers, setIncludeHeaderFooterNumbers] = useState(false);
  const [colorMode, setColorMode] = useState<'rgb' | 'cmyk-server'>('rgb');

  const [serverStatus, setServerStatus] = useState<PrepressServerStatus>({
    available: false,
    version: null,
    capabilities: [],
  });
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<PdfExportProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const [balanceNotice, setBalanceNotice] = useState<string | null>(null);

  useEffect(() => {
    checkPrepressServerStatus().then((st) => {
      setServerStatus(st);
    });
  }, []);

  const applyPreset = (mode: PdfExportMode) => {
    setExportMode(mode);
    if (mode === 'print-ready') {
      setDpi(300);
      setBleedMm(3);
      setCropMarks(true);
      setRegistrationMarks(true);
      setPrintSlug(true);
      setIncludeHeaderFooterNumbers(false);
    } else {
      setDpi(150);
      setBleedMm(0);
      setCropMarks(false);
      setRegistrationMarks(false);
      setPrintSlug(false);
      setIncludeHeaderFooterNumbers(true);
      setColorMode('rgb');
    }
  };

  const layoutReport = useMemo(
    () => validateProjectLayout(project, flowMap),
    [project, flowMap]
  );

  const activeScopePageReports = useMemo(() => {
    if (scope === 'all') return layoutReport.pages;
    return layoutReport.pages.filter((p) => selectedIds.includes(p.pageId));
  }, [layoutReport, scope, selectedIds]);

  const scopeIssues = useMemo(
    () => activeScopePageReports.flatMap((p) => p.issues),
    [activeScopePageReports]
  );

  const actionableIssues = useMemo(
    () => scopeIssues.filter((i) => i.severity !== 'info'),
    [scopeIssues]
  );

  const placeholderSlotCount = useMemo(
    () => scopeIssues.filter((i) => i.kind === 'missing-image').length,
    [scopeIssues]
  );

  const handleSmartBalance = () => {
    const drafts = readNewsDrafts();
    const res = balanceAndFillProjectPages(project, drafts, flowMap);
    if (res.placedCount > 0 || res.fixedImagesCount > 0) {
      onApplyBalancedProject?.(res.project);
    }
    setBalanceNotice(res.summaryMessage);
  };

  const handleAutoFix = () => {
    const res = autoFixProjectLayout(project);
    if (res.fixesApplied > 0) {
      onApplyBalancedProject?.(res.project);
    }
    setBalanceNotice(res.summaryMessage);
  };

  const togglePageId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleExport = async () => {
    setErrorMsg(null);
    setDoneMsg(null);
    const pagesToExport =
      scope === 'all'
        ? project.pages
        : project.pages.filter((p) => selectedIds.includes(p.id));

    if (pagesToExport.length === 0) {
      setErrorMsg('कृपया किमान एक पान निवडा.');
      return;
    }

    setExporting(true);
    try {
      const opts: PrepressExportOptions = {
        scope,
        selectedPageIds: selectedIds,
        pageSize,
        orientation,
        exportMode,
        dpi,
        jpegQuality: exportMode === 'digital' ? 0.84 : 0.96,
        bleedMm,
        cropMarks,
        registrationMarks,
        printSlug,
        includeHeaderFooterNumbers,
        colorMode,
        pdfxMode: false,
      };
      const result = await exportNewspaperToPdf(
        project,
        pagesToExport,
        renderPageElement,
        opts,
        setProgress
      );

      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.filename;
      a.click();
      URL.revokeObjectURL(url);

      const sizeMb = (result.fileSizeBytes / (1024 * 1024)).toFixed(2);
      setDoneMsg(
        result.usedServerPrepress
          ? `${result.filename} (${sizeMb} MB · Ghostscript CMYK Prepress) डाउनलोड झाले!`
          : `${result.filename} (${sizeMb} MB · ${
              exportMode === 'digital' ? 'Digital Proof' : 'Print-Ready'
            } ${dpi} DPI · Hybrid Vector+Text) डाउनलोड झाले!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF Export अयशस्वी झाले.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Printer className="w-5 h-5 text-[#D41724]" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                व्यावसायिक PDF एक्सपोर्ट व गुणवत्ता तपासणी (Newspaper PDF Studio)
              </h2>
              <p className="text-xs text-slate-500">
                Hybrid Vector + Clipped Photo + Lossless Text PDF (Print-Ready 300 DPI किंवा Digital 150 DPI)
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={exporting}
            onClick={onClose}
            className="p-1.5 rounded hover:bg-slate-100 text-slate-500 disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto studio-scroll space-y-5">
          {/* Pre-Export Layout Validation & Quick Auto-Fix */}
          <section
            className={`rounded-xl border p-4 space-y-3 ${
              layoutReport.totalCritical > 0
                ? 'bg-amber-50/70 border-amber-300'
                : 'bg-emerald-50/60 border-emerald-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  {layoutReport.totalCritical > 0 ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  )}
                  <h3 className="text-xs font-extrabold text-slate-900">
                    प्री-एक्सपोर्ट पान रचना तपासणी (Layout Quality Check):{' '}
                    <span className="tabular-nums">{layoutReport.overallScore}%</span>
                  </h3>
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  सरासरी पान व्याप्ती: <strong>{layoutReport.averageCoveragePct}%</strong> (लक्ष्य ८५–९५%) · सज्ज पाने:{' '}
                  <strong>
                    {layoutReport.readyPages}/{layoutReport.totalPages}
                  </strong>{' '}
                  · गंभीर त्रुटी: <strong>{layoutReport.totalCritical}</strong> · सूचना:{' '}
                  <strong>{layoutReport.totalWarnings}</strong>
                  {placeholderSlotCount > 0 ? ` · रिक्त फोटो जागा: ${placeholderSlotCount}` : ''}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {onApplyBalancedProject && (
                  <>
                    <button
                      type="button"
                      onClick={handleAutoFix}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-[11px] font-bold flex items-center gap-1"
                    >
                      <Wrench className="w-3.5 h-3.5 text-slate-700" />
                      <span>स्वयंचलित दुरुस्ती</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSmartBalance}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>मंजूर बातम्यांनी रिकामी जागा भरा</span>
                    </button>
                  </>
                )}
                {onOpenNewsManager && (
                  <button
                    type="button"
                    onClick={onOpenNewsManager}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[11px] font-semibold"
                  >
                    News Manager उघडा
                  </button>
                )}
              </div>
            </div>

            {/* Per-page Readiness Badges */}
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
              {activeScopePageReports.map((pr) => (
                <div
                  key={pr.pageId}
                  className={`rounded-lg border px-2 py-1 text-center text-[10px] ${
                    pr.status === 'critical'
                      ? 'bg-red-50 border-red-200 text-red-900'
                      : pr.status === 'needs-attention'
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-white border-emerald-200 text-emerald-900'
                  }`}
                >
                  <div className="font-extrabold">पान {pr.pageNumber}</div>
                  <div className="tabular-nums text-[9.5px] opacity-85">
                    {pr.coveragePct}% · {pr.score}
                  </div>
                </div>
              ))}
            </div>

            {balanceNotice && (
              <div className="text-[11px] bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-800 font-semibold">
                {balanceNotice}
              </div>
            )}

            {actionableIssues.length > 0 ? (
              <ul className="max-h-28 overflow-y-auto space-y-1 text-[11px] text-slate-700 pr-1">
                {actionableIssues.slice(0, 8).map((issue) => (
                  <li key={issue.id} className="flex items-start gap-1.5">
                    <span
                      className={`font-bold shrink-0 ${
                        issue.severity === 'critical' ? 'text-red-700' : 'text-amber-700'
                      }`}
                    >
                      [पान {issue.pageNumber} · {formatIssueKindLabel(issue.kind)}]
                    </span>
                    <span>{issue.message}</span>
                  </li>
                ))}
                {actionableIssues.length > 8 && (
                  <li className="text-slate-500 font-semibold">
                    + आणखी {actionableIssues.length - 8} सूचना…
                  </li>
                )}
              </ul>
            ) : (
              <p className="text-[11px] text-emerald-800 font-semibold">
                निवडलेल्या सर्व पानांवर कोणतेही Overlap, Overflow, पान क्रमांक चूक किंवा अतिरिक्त रिकामी जागा आढळली नाही.
              </p>
            )}
          </section>

          {/* Export Mode Selection: Print-Ready vs Digital */}
          <section className="space-y-2">
            <h3 className="text-xs font-bold text-slate-800">
              १. PDF एक्सपोर्ट प्रकार निवडा (Export Mode)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => applyPreset('print-ready')}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  exportMode === 'print-ready'
                    ? 'border-[#D41724] bg-red-50/60 ring-1 ring-[#D41724]'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
                  <Printer className="w-4 h-4 text-[#D41724]" />
                  <span>Print-Ready PDF (छपाई सज्ज)</span>
                </div>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                  300 DPI उच्च रिझोल्यूशन, 3mm Bleed, Vector Crop Marks व Registration Marks. ऑफसेट व डिजिटल प्रेससाठी आदर्श.
                </p>
              </button>

              <button
                type="button"
                onClick={() => applyPreset('digital')}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  exportMode === 'digital'
                    ? 'border-slate-900 bg-slate-100 ring-1 ring-slate-900'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
                  <Globe className="w-4 h-4 text-slate-800" />
                  <span>Digital PDF (ई-पेपर / शेअरिंग)</span>
                </div>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                  150 DPI ऑप्टिमाइझ्ड फाइल आकार, 0mm Bleed, Crop Marks शिवाय स्वच्छ वाचन व WhatsApp / वेब ई-पेपरसाठी योग्य.
                </p>
              </button>
            </div>
          </section>

          {/* Page Scope */}
          <section className="space-y-2 border-t border-slate-200 pt-4">
            <h3 className="text-xs font-bold text-slate-800">२. पाने निवडा (Page Scope)</h3>
            <div className="flex gap-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  checked={scope === 'all'}
                  onChange={() => setScope('all')}
                />
                <span>संपूर्ण वृत्तपत्र ({project.pages.length} पाने)</span>
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  checked={scope === 'selected'}
                  onChange={() => setScope('selected')}
                />
                <span>निवडक पाने (Selected Pages)</span>
              </label>
            </div>
            {scope === 'selected' && (
              <div className="flex flex-wrap gap-2 pt-1">
                {project.pages.map((p) => (
                  <label
                    key={p.id}
                    className={`px-2.5 py-1 rounded border text-xs font-semibold cursor-pointer flex items-center gap-1.5 ${
                      selectedIds.includes(p.id)
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(p.id)}
                      onChange={() => togglePageId(p.id)}
                      className="hidden"
                    />
                    <span>पान {p.pageNumber}</span>
                  </label>
                ))}
              </div>
            )}
          </section>

          {/* Dimensions & DPI */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-200 pt-4">
            <label className="block">
              <span className="text-xs font-bold text-slate-700">कागद आकार (Size)</span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value as PageSizeId)}
                className="mt-1 w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="a3">A3 (297 × 420 mm)</option>
                <option value="a4">A4 (210 × 297 mm)</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-bold text-slate-700">Orientation</span>
              <select
                value={orientation}
                onChange={(e) => setOrientation(e.target.value as Orientation)}
                className="mt-1 w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="portrait">Portrait (उभे)</option>
                <option value="landscape">Landscape (आडवे)</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-bold text-slate-700">Print Resolution</span>
              <select
                value={dpi}
                onChange={(e) => setDpi(Number(e.target.value) as 150 | 300)}
                className="mt-1 w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value={300}>300 DPI (Press Print)</option>
                <option value={150}>150 DPI (Digital / Proof)</option>
              </select>
            </label>
          </section>

          {/* Prepress Bleed & Marks */}
          <section className="space-y-3 border-t border-slate-200 pt-4">
            <h3 className="text-xs font-bold text-slate-800">
              ३. प्रीप्रेस व मार्किंग (Bleed, Crop Marks &amp; Page Numbers)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">Bleed Setting</span>
                <select
                  value={bleedMm}
                  disabled={exportMode === 'digital'}
                  onChange={(e) => setBleedMm(Number(e.target.value) as 0 | 3 | 5)}
                  className="mt-1 w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold disabled:bg-slate-100"
                >
                  <option value={0}>No Bleed (0 mm)</option>
                  <option value={3}>Standard Press Bleed (3 mm)</option>
                  <option value={5}>Wide Bleed (5 mm)</option>
                </select>
              </label>

              <div className="space-y-1.5 pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    disabled={exportMode === 'digital'}
                    checked={cropMarks && exportMode !== 'digital'}
                    onChange={(e) => setCropMarks(e.target.checked)}
                  />
                  <span>Vector Crop Marks (TrimBox)</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    disabled={exportMode === 'digital'}
                    checked={registrationMarks && exportMode !== 'digital'}
                    onChange={(e) => setRegistrationMarks(e.target.checked)}
                  />
                  <span>Registration Marks</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    disabled={exportMode === 'digital'}
                    checked={printSlug && exportMode !== 'digital'}
                    onChange={(e) => setPrintSlug(e.target.checked)}
                  />
                  <span>Print Slug Info (Outside Trim)</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={includeHeaderFooterNumbers}
                    onChange={(e) => setIncludeHeaderFooterNumbers(e.target.checked)}
                  />
                  <span>Add Clean Footer Page Number</span>
                </label>
              </div>
            </div>
          </section>

          {/* Color Profile / Engine */}
          <section className="space-y-2.5 border-t border-slate-200 pt-4">
            <h3 className="text-xs font-bold text-slate-800">
              ४. कलर प्रोफाइल व PDF इंजिन (Color Profile &amp; Engine)
            </h3>

            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
              <input
                type="radio"
                checked={colorMode === 'rgb'}
                onChange={() => setColorMode('rgb')}
                className="mt-0.5"
              />
              <div>
                <div className="text-xs font-bold text-slate-900">
                  Hybrid Vector + Photo + Lossless Text ({dpi} DPI · Static-Host Compatible)
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                  वेक्टर चौकट/बॉर्डर/रेषा, थेट क्रॉप्ड छायाचित्रे आणि Lossless मराठी देवनागरी टेक्स्ट लेयरसह अचूक TrimBox/BleedBox PDF तयार होते.
                </p>
              </div>
            </label>

            <label
              className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer ${
                serverStatus.available && exportMode === 'print-ready'
                  ? 'border-slate-200 hover:bg-slate-50'
                  : 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
              }`}
            >
              <input
                type="radio"
                disabled={!serverStatus.available || exportMode === 'digital'}
                checked={colorMode === 'cmyk-server'}
                onChange={() => setColorMode('cmyk-server')}
                className="mt-0.5"
              />
              <div className="flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    Server Prepress CMYK (DeviceCMYK via Ghostscript{' '}
                    {serverStatus.version || ''})
                  </span>
                  <span className="text-[11px] font-semibold text-slate-600">
                    {serverStatus.available ? 'सर्व्हर उपलब्ध' : 'सर्व्हर अनुपलब्ध (Static Host)'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                  सर्व्हरवरील Ghostscript प्रीप्रेस इंजिनद्वारे RGB → DeviceCMYK रूपांतरण व एम्बेडेड फॉन्टसह प्रेस-सज्ज PDF तयार करते (प्रमाणित PDF/X वैधता प्रेस तपासाद्वारे करावी).
                </p>
              </div>
            </label>
          </section>

          {progress && exporting && (
            <div className="p-3 rounded-lg bg-slate-900 text-white text-xs flex items-center gap-2.5">
              <Loader2 className="w-4 h-4 animate-spin text-amber-400 shrink-0" />
              <span>
                {progress.message} ({progress.currentPage}/{progress.totalPages})
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          {doneMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{doneMsg}</span>
            </div>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <span className="text-[11px] text-slate-500">
            {exportMode === 'digital' ? 'Digital PDF' : 'Print-Ready'} · {pageSize.toUpperCase()}{' '}
            {orientation} · {dpi} DPI · Bleed {exportMode === 'digital' ? 0 : bleedMm}mm
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-white disabled:opacity-40"
            >
              बंद करा
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={handleExport}
              className="px-5 py-2 rounded-lg bg-[#D41724] hover:bg-[#b5121d] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50"
            >
              {exporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileDown className="w-3.5 h-3.5" />
              )}
              <span>{exporting ? 'PDF तयार होत आहे…' : 'PDF डाउनलोड करा'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
