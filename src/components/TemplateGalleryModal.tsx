import React from 'react';
import { LayoutTemplate, X } from 'lucide-react';
import { NEWSPAPER_TEMPLATES } from '../data/templates';
import { TemplatePreviewThumb } from './TemplatePreviewThumb';

interface TemplateGalleryModalProps {
  mode: 'add-page' | 'replace-current';
  onClose: () => void;
  onSelectTemplate: (templateId: string) => void;
}

export const TemplateGalleryModal: React.FC<TemplateGalleryModalProps> = ({
  mode,
  onClose,
  onSelectTemplate,
}) => {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <LayoutTemplate className="w-5 h-5 text-[#D41724]" />
            <div>
              <h2 className="text-base font-bold text-slate-900 font-dev-sans">
                {mode === 'add-page'
                  ? 'नवीन पानासाठी टेम्पलेट निवडा (Select Page Template)'
                  : 'सध्याच्या पानाचा टेम्पलेट बदला (Switch Page Template)'}
              </h2>
              <p className="text-xs text-slate-500">
                {NEWSPAPER_TEMPLATES.length} व्यावसायिक मराठी वृत्तपत्र पृष्ठ मांडण्या — प्रत्येक पान नंतर पूर्णपणे संपादनयोग्य आहे.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-slate-100 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto studio-scroll grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {NEWSPAPER_TEMPLATES.map((tpl) => (
            <div
              key={tpl.id}
              className="border border-slate-200 rounded-xl p-3 bg-white hover:border-amber-500 hover:shadow-md transition-all flex flex-col"
            >
              <div className="aspect-[297/420] w-full mb-3">
                <TemplatePreviewThumb kind={tpl.previewKind} />
              </div>
              <div className="text-xs font-bold text-slate-900 font-dev-sans">
                {tpl.nameMr}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {tpl.nameEn} · {tpl.defaultPageSize.toUpperCase()}
              </div>
              <p className="text-[11px] text-slate-600 mt-1.5 flex-1 leading-snug font-dev-sans">
                {tpl.description}
              </p>
              <button
                type="button"
                onClick={() => {
                  onSelectTemplate(tpl.id);
                  onClose();
                }}
                className="mt-3 w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-[#D41724] text-white text-xs font-bold transition-colors"
              >
                Select Template
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
