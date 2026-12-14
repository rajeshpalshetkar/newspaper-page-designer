import React from 'react';
import {
  FileDown,
  FilePlus2,
  FolderOpen,
  Layers,
  Redo2,
  Save,
  Undo2,
  Eye,
} from 'lucide-react';
import type { Orientation, PageSizeId } from '../types/newspaper';

interface TopToolbarProps {
  projectName: string;
  saveStatusText: string;
  canUndo: boolean;
  canRedo: boolean;
  pageSize: PageSizeId;
  orientation: Orientation;
  previewMode: boolean;
  onRenameProject: (name: string) => void;
  onNewProject: () => void;
  onOpenProjects: () => void;
  onManualSave: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onChangePageSize: (size: PageSizeId, orientation: Orientation) => void;
  onAddPage: () => void;
  onTogglePreview: () => void;
  onExportPdf: () => void;
  onOpenNewsManager: () => void;
}

export const TopToolbar: React.FC<TopToolbarProps> = ({
  projectName,
  saveStatusText,
  canUndo,
  canRedo,
  pageSize,
  orientation,
  previewMode,
  onRenameProject,
  onNewProject,
  onOpenProjects,
  onManualSave,
  onUndo,
  onRedo,
  onChangePageSize,
  onAddPage,
  onTogglePreview,
  onExportPdf,
  onOpenNewsManager,
}) => {
  return (
    <header className="h-14 bg-[#101827] text-white px-4 flex items-center justify-between gap-4 border-b border-slate-800 shrink-0">
      {/* Zone 1: Studio Brand + Inline Project Name */}
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-sm font-extrabold tracking-tight text-white whitespace-nowrap shrink-0">
          Marathi Newspaper DTP
        </span>
        <span className="text-slate-600 hidden sm:inline">/</span>
        <input
          type="text"
          value={projectName}
          onChange={(e) => onRenameProject(e.target.value)}
          aria-label="Project Name"
          className="bg-slate-800/80 border border-slate-700 hover:border-slate-500 focus:border-amber-400 rounded px-2.5 py-1 text-xs font-semibold text-slate-100 w-44 lg:w-56 outline-none truncate font-dev-sans"
        />
        <span className="text-[11px] text-amber-300/90 hidden xl:inline whitespace-nowrap">
          {saveStatusText}
        </span>
      </div>

      {/* Zone 2: Core DTP File & Page Actions */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <button type="button" onClick={onOpenNewsManager} className="px-2.5 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold whitespace-nowrap shrink-0">✎ News Manager</button>

        <button
          type="button"
          onClick={onNewProject}
          className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <FilePlus2 className="w-3.5 h-3.5 text-amber-400" />
          <span>New Project</span>
        </button>

        <button
          type="button"
          onClick={onOpenProjects}
          className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <FolderOpen className="w-3.5 h-3.5 text-slate-300" />
          <span>Open Project</span>
        </button>

        <button
          type="button"
          onClick={onManualSave}
          className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Save className="w-3.5 h-3.5 text-emerald-400" />
          <span>Save</span>
        </button>

        <div className="h-5 w-px bg-slate-700 mx-0.5 shrink-0" />

        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 shrink-0"
          title="Undo (Ctrl+Z)"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 shrink-0"
          title="Redo (Ctrl+Y)"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <div className="h-5 w-px bg-slate-700 mx-0.5 shrink-0" />

        <select
          aria-label="Page Size"
          value={`${pageSize}-${orientation}`}
          onChange={(e) => {
            const [s, o] = e.target.value.split('-') as [PageSizeId, Orientation];
            onChangePageSize(s, o);
          }}
          className="bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-xs font-medium text-slate-100 outline-none shrink-0"
        >
          <option value="a3-portrait">A3 Portrait (297×420mm)</option>
          <option value="a3-landscape">A3 Landscape (420×297mm)</option>
          <option value="a4-portrait">A4 Portrait (210×297mm)</option>
          <option value="a4-landscape">A4 Landscape (297×210mm)</option>
        </select>

        <button
          type="button"
          onClick={onAddPage}
          className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Layers className="w-3.5 h-3.5 text-amber-400" />
          <span>Add Page</span>
        </button>

        <button
          type="button"
          onClick={onTogglePreview}
          className={`px-2.5 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            previewMode ? 'bg-amber-600 text-white' : 'bg-slate-800 hover:bg-slate-700'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Preview</span>
        </button>
      </div>

      {/* Zone 3: Primary CTA — Export PDF */}
      <button
        type="button"
        onClick={onExportPdf}
        className="px-3.5 py-1.5 rounded bg-[#D41724] hover:bg-[#b5121d] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition-colors"
      >
        <FileDown className="w-3.5 h-3.5" />
        <span>Export PDF</span>
      </button>
    </header>
  );
};
