import React, { useEffect, useState } from 'react';
import {
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  Pencil,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { NewspaperProject, Orientation, PageSizeId } from '../types/newspaper';
import type { ProjectSummary } from '../services/storage';
import { NEWSPAPER_TEMPLATES } from '../data/templates';

interface ProjectManagerModalProps {
  activeProject: NewspaperProject;
  summaries: ProjectSummary[];
  initialTab?: 'open' | 'new';
  onClose: () => void;
  onCreateProject: (opts: {
    name: string;
    newspaperTitle: string;
    pageSize: PageSizeId;
    orientation: Orientation;
    firstTemplateId: string;
  }) => void;
  onOpenProject: (id: string) => void;
  onDuplicateProject: (id: string) => void;
  onRenameProject: (id: string, newName: string) => void;
  onDeleteProject: (id: string) => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onResetToSample: () => void;
}

export const ProjectManagerModal: React.FC<ProjectManagerModalProps> = ({
  activeProject,
  summaries,
  initialTab = 'open',
  onClose,
  onCreateProject,
  onOpenProject,
  onDuplicateProject,
  onRenameProject,
  onDeleteProject,
  onExportJson,
  onImportJson,
  onResetToSample,
}) => {
  const [tab, setTab] = useState<'open' | 'new'>(initialTab);
  const [newName, setNewName] = useState('नवीन मराठी वृत्तपत्र अंक');
  const [paperTitle, setPaperTitle] = useState(activeProject.newspaperTitle || 'महाराष्ट्र गुन्हे समाचार');
  const [pageSize, setPageSize] = useState<PageSizeId>('a3');
  const [orientation, setOrientation] = useState<Orientation>('portrait');
  const [firstTemplateId, setFirstTemplateId] = useState('front-page');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FolderOpen className="w-5 h-5 text-amber-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                वृत्तपत्र प्रकल्प व्यवस्थापन (Project Manager)
              </h2>
              <p className="text-xs text-slate-500">
                IndexedDB Local AutoSave · संपूर्ण प्रकल्प व छायाचित्रे सुरक्षितपणे जतन होतात.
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

        <div className="px-6 pt-3 border-b border-slate-200 flex gap-2 bg-slate-50">
          <button
            type="button"
            onClick={() => setTab('open')}
            className={`px-4 py-2 text-xs font-bold border-b-2 transition-colors ${
              tab === 'open'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            जतन केलेले प्रकल्प ({summaries.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('new')}
            className={`px-4 py-2 text-xs font-bold border-b-2 transition-colors ${
              tab === 'new'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            + नवीन प्रकल्प तयार करा (New A3 Project)
          </button>
        </div>

        <div className="p-6 overflow-y-auto studio-scroll flex-1">
          {tab === 'open' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onExportJson}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-amber-400" />
                    <span>JSON Backup डाउनलोड</span>
                  </button>
                  <label className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>JSON Backup Restore</span>
                    <input
                      type="file"
                      accept="application/json"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) onImportJson(f);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={onResetToSample}
                  className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-semibold"
                >
                  ८-पानांचा पूर्ण संदर्भ अंक उघडा
                </button>
              </div>

              <div className="space-y-2.5">
                {summaries.map((s) => {
                  const isCurrent = s.id === activeProject.id;
                  const isRenaming = editingId === s.id;
                  return (
                    <div
                      key={s.id}
                      className={`rounded-lg border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isCurrent
                          ? 'border-amber-500 bg-amber-50/40'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        {isRenaming ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              autoFocus
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              className="border border-slate-300 rounded px-2 py-1 text-xs font-bold w-64"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (renameDraft.trim()) {
                                  onRenameProject(s.id, renameDraft.trim());
                                }
                                setEditingId(null);
                              }}
                              className="px-2.5 py-1 rounded bg-slate-900 text-white text-xs font-semibold"
                            >
                              सेव्ह
                            </button>
                          </div>
                        ) : (
                          <div className="text-sm font-bold text-slate-900 truncate font-dev-sans">
                            {s.name}
                          </div>
                        )}
                        <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {s.newspaperTitle} · {s.pageSize.toUpperCase()} {s.orientation} ·{' '}
                          {s.pageCount} पाने · शेवटचा बदल:{' '}
                          {new Date(s.updatedAt).toLocaleString('mr-IN')}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isCurrent && (
                          <button
                            type="button"
                            onClick={() => {
                              onOpenProject(s.id);
                              onClose();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                          >
                            उघडा (Open)
                          </button>
                        )}
                        {isCurrent && (
                          <span className="text-xs font-bold text-amber-800 px-2">
                            सक्रिय प्रकल्प
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(s.id);
                            setRenameDraft(s.name);
                          }}
                          className="p-1.5 rounded border border-slate-200 hover:bg-slate-50 text-slate-600"
                          title="Rename"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateProject(s.id)}
                          className="p-1.5 rounded border border-slate-200 hover:bg-slate-50 text-slate-600"
                          title="Duplicate Project"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProject(s.id)}
                          className="p-1.5 rounded border border-red-200 hover:bg-red-50 text-red-600"
                          title="Delete Project"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4 max-w-xl">
              <label className="block">
                <span className="text-xs font-bold text-slate-700">प्रकल्पाचे नाव (Project Name)</span>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-dev-sans"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold text-slate-700">वृत्तपत्राचे नाव (Masthead Title)</span>
                <input
                  type="text"
                  value={paperTitle}
                  onChange={(e) => setPaperTitle(e.target.value)}
                  className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-dev-serif font-bold"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-bold text-slate-700">कागदाचा आकार (Default A3)</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(e.target.value as PageSizeId)}
                    className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold"
                  >
                    <option value="a3">A3 (297 × 420 mm) · Default</option>
                    <option value="a4">A4 (210 × 297 mm)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-bold text-slate-700">ओरिएंटेशन (Orientation)</span>
                  <select
                    value={orientation}
                    onChange={(e) => setOrientation(e.target.value as Orientation)}
                    className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold"
                  >
                    <option value="portrait">Portrait (उभे)</option>
                    <option value="landscape">Landscape (आडवे)</option>
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-bold text-slate-700">पहिल्या पानाचा टेम्पलेट</span>
                <select
                  value={firstTemplateId}
                  onChange={(e) => setFirstTemplateId(e.target.value)}
                  className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold font-dev-sans"
                >
                  {NEWSPAPER_TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nameMr} ({t.nameEn})
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={() => {
                  onCreateProject({
                    name: newName.trim() || 'नवीन वृत्तपत्र प्रकल्प',
                    newspaperTitle: paperTitle.trim() || 'महाराष्ट्र गुन्हे समाचार',
                    pageSize,
                    orientation,
                    firstTemplateId,
                  });
                  onClose();
                }}
                className="px-5 py-2.5 rounded-lg bg-[#D41724] hover:bg-[#b5121d] text-white text-xs font-bold flex items-center gap-2"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>नवीन वृत्तपत्र प्रकल्प तयार करा</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
