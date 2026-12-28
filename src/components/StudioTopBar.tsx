import { FolderOpen, Globe, PanelRight, Redo2, Search, Sparkles, Undo2, Wand2 } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { GoogleDrivePickerButton } from './GoogleDrivePickerButton';
import type { AppMode, DockSection, LayoutId, ShadingMode } from '../types';

export type WorkspaceTab = 'layout' | 'modeling' | 'sculpting' | 'paint' | 'shading' | 'export';

interface StudioTopBarProps {
  projectName: string;
  mode: AppMode;
  layout: LayoutId;
  activeSection: DockSection;
  shading: ShadingMode;
  canUndo: boolean;
  canRedo: boolean;
  rightSidebarOpen: boolean;
  onToggleRightSidebar: () => void;
  onOpenProjects: () => void;
  onOpenCommandPalette: () => void;
  onOpenBonda: () => void;
  onOpenAI: () => void;
  onOpenCommunity: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onModeChange: (mode: AppMode) => void;
  onWorkspaceTab: (tab: WorkspaceTab) => void;
  onOpenExport: () => void;
  onOpenInstall?: (device?: 'android' | 'ios' | 'desktop') => void;
  onLoadModel?: (name: string, content: string) => void;
}

export function StudioTopBar({
  projectName,
  mode,
  layout,
  activeSection,
  shading,
  canUndo,
  canRedo,
  rightSidebarOpen,
  onToggleRightSidebar,
  onOpenProjects,
  onOpenCommandPalette,
  onOpenBonda,
  onOpenAI,
  onOpenCommunity,
  onUndo,
  onRedo,
  onModeChange,
  onWorkspaceTab,
  onOpenExport,
  onOpenInstall,
  onLoadModel,
}: StudioTopBarProps) {
  const isBlender = layout === 'blender-split';

  const activeTab: WorkspaceTab =
    activeSection === 'export'
      ? 'export'
      : mode === 'paint'
        ? 'paint'
        : mode === 'sculpt'
          ? 'sculpting'
          : mode === 'edit'
            ? 'modeling'
            : activeSection === 'material' || (shading === 'pbr' && activeSection === 'lighting')
              ? 'shading'
              : 'layout';

  return (
    <header
      className="min-h-[40px] sm:min-h-[36px] w-full flex items-center justify-between gap-1.5 shrink-0 border-b z-30"
      style={{
        backgroundColor: 'var(--bg-input)',
        borderColor: 'var(--border-hairline)',
        paddingTop: 'env(safe-area-inset-top)',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
      }}
    >
      {/* Left: Project / File menu trigger + Google Drive Picker */}
      <div className="flex items-center gap-1.5 min-w-0 shrink-0 py-1">
        <button
          type="button"
          onClick={onOpenProjects}
          className="h-7 sm:h-6 px-1.5 flex items-center gap-1.5 rounded-lg transition-colors cursor-pointer max-w-[112px] sm:max-w-[140px] lg:max-w-[190px] studio-btn-hover"
          style={{ color: 'var(--text-primary)' }}
          title="Projects & Import"
        >
          <FolderOpen className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <span className="text-[11px] font-semibold truncate">{projectName}</span>
        </button>

        <GoogleDrivePickerButton onLoadModel={onLoadModel || (() => {})} />
      </div>

      {/* Center: Compact Blender 5.3 workspace tabs */}
      <nav aria-label="Workspaces" className="hidden sm:flex items-center gap-0.5 shrink-0 min-w-0 overflow-x-auto studio-scroll py-1">
        {isBlender ? (
          ([
            { id: 'layout', label: 'Layout', short: 'Layout' },
            { id: 'modeling', label: 'Modeling', short: 'Model' },
            { id: 'sculpting', label: 'Sculpting', short: 'Sculpt' },
            { id: 'paint', label: 'Texture Paint', short: 'Paint' },
            { id: 'shading', label: 'Shading', short: 'Shade' },
            { id: 'export', label: 'Export', short: 'Export' },
          ] as const).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onWorkspaceTab(tab.id)}
                className={`h-6 px-1.5 lg:px-2.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? '' : 'studio-btn-hover'
                }`}
                style={{
                  backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                  boxShadow: active ? 'inset 0 0 0 1px var(--border-hairline)' : 'none',
                }}
              >
                <span className="lg:hidden">{tab.short}</span>
                <span className="hidden lg:inline">{tab.label}</span>
              </button>
            );
          })
        ) : (
          ([
            { id: 'object', label: 'Object' },
            { id: 'sculpt', label: 'Sculpt' },
            { id: 'edit', label: 'Edit' },
            { id: 'paint', label: 'Paint' },
          ] as const).map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onModeChange(m.id)}
                className={`h-6 px-2.5 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? '' : 'studio-btn-hover'
                }`}
                style={{
                  backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                  boxShadow: active ? 'inset 0 0 0 1px var(--border-hairline)' : 'none',
                }}
              >
                {m.label}
              </button>
            );
          })
        )}
      </nav>

      {/* Right: AI + Community + Bonda + Search + Undo/Redo + Export */}
      <div className="flex items-center gap-0.5 shrink-0 py-1">
        <button
          type="button"
          onClick={onOpenAI}
          aria-label="AI 3D Studio"
          title="AI 3D Builder & Coach"
          className="h-8 sm:h-7 px-2 flex items-center gap-1 rounded-lg cursor-pointer transition-colors studio-btn-hover"
          style={{ color: 'var(--accent)' }}
        >
          <Wand2 className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
          <span className="hidden min-[420px]:inline text-[11px] sm:text-[10px] font-semibold">AI</span>
        </button>

        <button
          type="button"
          onClick={onOpenCommunity}
          aria-label="Community Hub"
          title="Community Assets, People & Comments"
          className="h-8 sm:h-7 px-2 flex items-center gap-1 rounded-lg cursor-pointer transition-colors studio-btn-hover"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Globe className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
          <span className="hidden md:inline text-[10px] font-semibold">Community</span>
        </button>

        <button
          type="button"
          onClick={onOpenBonda}
          aria-label="Bonda Tutorial"
          title="Open Bonda Guide"
          className="h-8 sm:h-7 px-1.5 flex items-center gap-1 rounded-lg cursor-pointer transition-colors studio-btn-hover"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Sparkles className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
          <span className="hidden xl:inline text-[10px] font-semibold">Bonda</span>
        </button>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Command Search"
          title="Search Commands (Ctrl+K)"
          className="h-8 sm:h-7 px-2 flex items-center gap-1 rounded-lg cursor-pointer transition-colors studio-btn-hover"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Search className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
          <span className="hidden lg:inline text-[10px] font-mono opacity-70">⌘K</span>
        </button>

        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Undo"
          title="Undo (Ctrl+Z)"
          className="w-8 h-8 sm:w-7 sm:h-7 flex items-center justify-center rounded-lg transition-colors studio-btn-hover disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Undo2 className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="Redo"
          title="Redo (Ctrl+Shift+Z)"
          className="w-8 h-8 sm:w-7 sm:h-7 flex items-center justify-center rounded-lg transition-colors studio-btn-hover disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Redo2 className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
        </button>
        {isBlender && (
          <button
            type="button"
            onClick={onToggleRightSidebar}
            aria-label="Toggle right sidebar"
            title="Toggle Outliner & Properties (N)"
            className={`w-8 h-8 sm:w-7 sm:h-7 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
              rightSidebarOpen ? '' : 'studio-btn-hover'
            }`}
            style={{
              backgroundColor: rightSidebarOpen ? 'var(--bg-elevated)' : 'transparent',
              color: rightSidebarOpen ? 'var(--accent)' : 'var(--text-secondary)',
              boxShadow: rightSidebarOpen ? 'inset 0 0 0 1px var(--border-hairline)' : 'none',
            }}
          >
            <PanelRight className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
          </button>
        )}
        <PWAInstallButton variant="header" onOpenDrawer={onOpenInstall} />
        <button
          type="button"
          onClick={onOpenExport}
          className="ml-1 h-7 sm:h-6 px-2.5 rounded-lg text-[11px] sm:text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all hover:brightness-110 active:scale-[0.98]"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
        >
          Export
        </button>
      </div>
    </header>
  );
}
