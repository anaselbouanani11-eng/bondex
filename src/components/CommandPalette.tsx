import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { CommandItem } from '../types';

interface CommandPaletteProps {
  open: boolean;
  commands: CommandItem[];
  onClose: () => void;
}

export function CommandPalette({ open, commands, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands.slice(0, 28);
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        (c.shortcut && c.shortcut.toLowerCase().includes(q))
    );
  }, [commands, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] sm:pt-[12vh] px-3 backdrop-blur-sm"
      style={{ backgroundColor: 'rgba(0,0,0,0.48)' }}
      onClick={onClose}
    >
      <div
        className="studio-pop w-full max-w-md rounded-2xl border overflow-hidden flex flex-col max-h-[72vh]"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-overlay)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-11 px-3 border-b flex items-center gap-2 shrink-0"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && filtered[activeIdx]) {
                filtered[activeIdx].run();
                onClose();
              }
            }}
            placeholder="Search tools, brushes, modifiers, lights, export..."
            className="flex-1 bg-transparent text-xs sm:text-sm focus:outline-none min-w-0"
            style={{ color: 'var(--text-primary)' }}
          />
          <button
            type="button"
            aria-label="Close search"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg cursor-pointer studio-btn-hover"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto studio-scroll py-1.5">
          {filtered.length === 0 ? (
            <p className="text-xs px-3 py-6 text-center" style={{ color: 'var(--text-muted)' }}>
              No matching command
            </p>
          ) : (
            filtered.map((cmd, idx) => (
              <button
                key={cmd.id}
                type="button"
                onClick={() => {
                  cmd.run();
                  onClose();
                }}
                onMouseEnter={() => setActiveIdx(idx)}
                className="w-full min-h-[40px] sm:min-h-[34px] px-3.5 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                style={{
                  backgroundColor: idx === activeIdx ? 'var(--accent-soft)' : 'transparent',
                  color: idx === activeIdx ? 'var(--accent)' : 'var(--text-primary)',
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-medium truncate">{cmd.label}</span>
                  <span className="text-[10px] shrink-0 opacity-70" style={{ color: 'var(--text-muted)' }}>
                    {cmd.group}
                  </span>
                </div>
                {cmd.shortcut && (
                  <kbd
                    className="text-[9px] font-mono px-1.5 py-0.5 rounded shrink-0 border"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                  >
                    {cmd.shortcut}
                  </kbd>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
