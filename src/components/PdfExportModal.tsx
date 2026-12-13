import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileDown, Loader2, Printer, X } from 'lucide-react';
import type {
  NewspaperPage,
  NewspaperProject,
  Orientation,
  PageSizeId,
  PrepressExportOptions,
} from '../types/newspaper';
import {
  checkPrepressServerStatus,
  exportNewspaperToPdf,
  type PdfExportProgress,
  type PrepressServerStatus,
} from '../services/pdfExport';

interface PdfExportModalProps {
  project: NewspaperProject;
  renderPageElement: (page: NewspaperPage) => Promise<HTMLElement>;
  onClose: () => void;
}

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
  project,
  renderPageElement,
  onClose,
}) => {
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
  const [pdfxMode, setPdfxMode] = useState(false);

  const [serverStatus, setServerStatus] = useState<PrepressServerStatus>({
    available: false,
    version: null,
    capabilities: [],
  });
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<PdfExportProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  useEffect(() => {
    checkPrepressServerStatus().then((st) => {
      setServerStatus(st);
    });
  }, []);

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
        dpi,
        bleedMm,
        cropMarks,
        registrationMarks,
        printSlug,
        includeHeaderFooterNumbers,
        colorMode,
        pdfxMode,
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

      setDoneMsg(
        result.usedServerPrepress
          ? `${result.filename} (Ghostscript CMYK Prepress) डाउनलोड झाले!`
          : `${result.filename} (${dpi} DPI Print PDF) डाउनलोड झाले!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF Export अयशस्वी झाले.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Printer className="w-5 h-5 text-[#D41724]" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                व्यावसायिक PDF एक्सपोर्ट (Newspaper PDF & Prepress Export)
              </h2>
              <p className="text-xs text-slate-500">
                उच्च-रिझोल्यूशन Devanagari फॉन्ट रेंडरिंग, Bleed, Crop Marks आणि CMYK Prepress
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
          {/* Page Scope */}
          <section className="space-y-2">
            <h3 className="text-xs font-bold text-slate-800">१. पाने निवडा (Page Scope)</h3>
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
                <option value={150}>150 DPI (Fast Proof)</option>
              </select>
            </label>
          </section>

          {/* Prepress Bleed & Marks */}
          <section className="space-y-3 border-t border-slate-200 pt-4">
            <h3 className="text-xs font-bold text-slate-800">
              २. प्रीप्रेस व मार्किंग (Bleed, Crop Marks & Page Numbers)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">Bleed Setting</span>
                <select
                  value={bleedMm}
                  onChange={(e) => setBleedMm(Number(e.target.value) as 0 | 3 | 5)}
                  className="mt-1 w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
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
                    checked={cropMarks}
                    onChange={(e) => setCropMarks(e.target.checked)}
                  />
                  <span>Vector Crop Marks (TrimBox)</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={registrationMarks}
                    onChange={(e) => setRegistrationMarks(e.target.checked)}
                  />
                  <span>Registration Marks</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={printSlug}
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
                  <span>Add Footer Page Number Stamp</span>
                </label>
              </div>
            </div>
          </section>

          {/* Color Profile / Engine */}
          <section className="space-y-2.5 border-t border-slate-200 pt-4">
            <h3 className="text-xs font-bold text-slate-800">
              ३. कलर प्रोफाइल व PDF इंजिन (Color Profile & Engine)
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
                  Client-Side Print PDF ({dpi} DPI RGB · Static-Host Compatible)
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                  थेट ब्राउझरमध्ये अचूक मराठी देवनागरी शेपिंग, {dpi} DPI पृष्ठ रेंडरिंग, TrimBox/BleedBox आणि Vector Crop Marks सह तयार होते.
                </p>
              </div>
            </label>

            <label
              className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer ${
                serverStatus.available
                  ? 'border-slate-200 hover:bg-slate-50'
                  : 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
              }`}
            >
              <input
                type="radio"
                disabled={!serverStatus.available}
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
                  सर्व्हरवरील Ghostscript प्रीप्रेस इंजिनद्वारे RGB → DeviceCMYK रूपांतरण, फॉन्ट एम्बेडिंग आणि ऑफसेट प्रेस सज्ज PDF तयार करते.
                </p>
                {colorMode === 'cmyk-server' && serverStatus.available && (
                  <label className="flex items-center gap-2 text-xs text-slate-800 mt-2 font-semibold">
                    <input
                      type="checkbox"
                      checked={pdfxMode}
                      onChange={(e) => setPdfxMode(e.target.checked)}
                    />
                    <span>PDF/X Prepress Compatibility Mode लागू करा</span>
                  </label>
                )}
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
            {pageSize.toUpperCase()} {orientation} · {dpi} DPI · Bleed {bleedMm}mm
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
