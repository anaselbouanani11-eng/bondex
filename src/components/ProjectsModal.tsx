import { useEffect, useState } from 'react';
import { Copy, Plus, Trash2, Upload, X } from 'lucide-react';
import type { ProjectSummary } from '../types';

interface ProjectsModalProps {
  open: boolean;
  activeProjectId: string;
  activeProjectName: string;
  projects: ProjectSummary[];
  onClose: () => void;
  onRenameActive: (nextName: string) => void;
  onCreateNew: () => void;
  onSelectProject: (id: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onImportFile: (file: File) => void;
}

export function ProjectsModal({
  open,
  activeProjectId,
  activeProjectName,
  projects,
  onClose,
  onRenameActive,
  onCreateNew,
  onSelectProject,
  onDuplicateProject,
  onDeleteProject,
  onImportFile,
}: ProjectsModalProps) {
  const [nameDraft, setNameDraft] = useState(activeProjectName);

  useEffect(() => {
    if (open) {
      setNameDraft(activeProjectName);
    }
  }, [open, activeProjectName]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.52)' }}
      onClick={onClose}
    >
      <div
        className="studio-pop w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border p-5 pt-3 sm:pt-5 flex flex-col gap-4 max-h-[85vh]"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
          paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
          boxShadow: 'var(--shadow-overlay)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="sm:hidden w-10 h-1 rounded-full mx-auto opacity-50"
          style={{ backgroundColor: 'var(--border-strong)' }}
        />
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Saved projects</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close projects"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Rename current project */}
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = nameDraft.trim();
            if (trimmed) onRenameActive(trimmed);
          }}
        >
          <input
            type="text"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            placeholder={activeProjectName}
            className="flex-1 min-h-[44px] px-3 rounded-xl border text-sm focus:outline-none"
            style={{
              backgroundColor: 'var(--bg-input)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          />
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-xl text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
          >
            Rename
          </button>
        </form>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              onCreateNew();
              onClose();
            }}
            className="min-h-[44px] px-3 flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <Plus className="w-4 h-4" />
            <span>New project</span>
          </button>
          <label
            className="min-h-[44px] px-3 flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <Upload className="w-4 h-4" />
            <span>Import .glb/.obj</span>
            <input
              type="file"
              accept=".glb,.gltf,.obj"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onImportFile(file);
                  onClose();
                }
                e.target.value = '';
              }}
            />
          </label>
        </div>

        {/* Local IndexedDB project list */}
        <div className="flex flex-col gap-2 overflow-y-auto studio-scroll pr-1 max-h-[340px]">
          {projects.map((proj) => {
            const active = proj.id === activeProjectId;
            return (
              <div
                key={proj.id}
                className="flex items-center gap-1 px-3 py-1 rounded-xl border"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                  borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectProject(proj.id);
                    onClose();
                  }}
                  className="flex-1 text-left py-2 min-w-0 cursor-pointer"
                >
                  <div className="text-sm font-semibold truncate">{proj.name}</div>
                  <div className="text-[11px] font-mono tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {proj.objectCount} objs · {proj.triangleCount.toLocaleString()} tris
                  </div>
                </button>
                <button
                  type="button"
                  aria-label="Duplicate project"
                  onClick={() => onDuplicateProject(proj.id)}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg cursor-pointer"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Copy className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Delete project"
                  disabled={projects.length <= 1}
                  onClick={() => onDeleteProject(proj.id)}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg cursor-pointer disabled:opacity-30"
                  style={{ color: 'var(--danger)' }}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
