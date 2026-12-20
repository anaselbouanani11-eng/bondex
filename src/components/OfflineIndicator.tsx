import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-16 md:bottom-12 left-3 z-40 studio-hud rounded-xl px-2.5 py-1.5 flex items-center gap-1.5 text-[10px] font-medium shadow-lg studio-pop"
      style={{
        borderColor: 'var(--warning)',
        color: 'var(--text-primary)',
      }}
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--warning)' }} />
      <span>Offline — local saves active</span>
    </div>
  );
}
