import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Package,
  PlusSquare,
  RefreshCw,
  Share,
  ShieldCheck,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  applyAppUpdate,
  checkForAppUpdate,
  getPwaUpdateState,
  type PwaUpdateState,
  subscribePwaUpdate,
} from '../lib/pwaUpdates';

import { InstallSlideoutDrawer } from './InstallSlideoutDrawer';

interface PWAInstallButtonProps {
  variant?: 'header' | 'panel' | 'floating';
  onOpenDrawer?: (device?: 'android' | 'ios' | 'desktop') => void;
}

const DISMISS_KEY = 'meshbridge_install_banner_dismissed';

export function PWAInstallButton({ variant = 'header', onOpenDrawer }: PWAInstallButtonProps) {
  const { isInstalled, isIOS, isAndroid, isInIframe, canPromptNatively, canShowInstall, install } = usePWAInstall();
  const [updateState, setUpdateState] = useState<PwaUpdateState>(getPwaUpdateState);
  const [showDrawer, setShowDrawer] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    return subscribePwaUpdate(setUpdateState);
  }, []);

  const handleClick = async () => {
    if (onOpenDrawer) {
      onOpenDrawer(isIOS ? 'ios' : isAndroid ? 'android' : 'desktop');
      return;
    }
    setShowDrawer(true);
  };

  const handleUpdateClick = async () => {
    if (updateState.checking || updateState.applying) return;
    if (updateState.updateAvailable) {
      await applyAppUpdate();
      return;
    }
    await checkForAppUpdate();
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage failures.
    }
  };

  if (variant === 'floating') {
    if (updateState.updateAvailable) {
      return (
        <div
          className="absolute bottom-3 left-3 z-20 studio-hud rounded-xl border p-1.5 pl-2.5 flex items-center gap-2 shadow-lg studio-pop max-w-[calc(100%-1.5rem)]"
          style={{
            borderColor: 'var(--accent)',
          }}
        >
          <RefreshCw
            className={`w-4 h-4 shrink-0 ${updateState.applying ? 'animate-spin' : ''}`}
            style={{ color: 'var(--accent)' }}
          />
          <div className="min-w-0 flex flex-col leading-tight mr-1">
            <span className="text-[10.5px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
              Update Available
            </span>
            <span className="text-[9.5px] truncate" style={{ color: 'var(--text-muted)' }}>
              New version ready
            </span>
          </div>
          <button
            type="button"
            disabled={updateState.applying}
            onClick={() => void applyAppUpdate()}
            className="h-7 px-2.5 rounded-lg text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer transition-all hover:brightness-110 active:scale-[0.98] shrink-0 disabled:opacity-60"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <RefreshCw className={`w-3 h-3 ${updateState.applying ? 'animate-spin' : ''}`} />
            <span>{updateState.applying ? 'Updating...' : 'Update'}</span>
          </button>
        </div>
      );
    }

    if (!canShowInstall || dismissed) return null;

    return (
      <>
        <div
          className="absolute bottom-3 left-3 z-20 studio-hud rounded-xl border p-1.5 pl-2.5 flex items-center gap-2 shadow-lg studio-pop max-w-[calc(100%-1.5rem)]"
          style={{
            borderColor: 'color-mix(in srgb, var(--accent) 45%, var(--border-strong))',
          }}
        >
          <img src="/pwa-192x192.png" alt="MeshBridge" className="w-6 h-6 rounded-md shrink-0" />
          <div className="min-w-0 hidden sm:flex flex-col leading-tight mr-1">
            <span className="text-[10.5px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
              MeshBridge App
            </span>
            <span className="text-[9.5px] truncate" style={{ color: 'var(--text-muted)' }}>
              Offline 3D Studio
            </span>
          </div>
          <button
            type="button"
            onClick={handleClick}
            className="h-7 px-2.5 rounded-lg text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer transition-all hover:brightness-110 active:scale-[0.98] shrink-0"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <Download className="w-3 h-3" />
            <span>Install</span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss install button"
            className="w-6 h-6 rounded-md flex items-center justify-center cursor-pointer studio-btn-hover shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <InstallSlideoutDrawer
          isOpen={showDrawer}
          onClose={() => setShowDrawer(false)}
          defaultDevice={isIOS ? 'ios' : isAndroid ? 'android' : 'desktop'}
        />
      </>
    );
  }

  if (variant === 'header') {
    const isFr = typeof navigator !== 'undefined' && /^(fr|fr-)/i.test(navigator.language || '');
    const updateLabel = updateState.applying
      ? isFr
        ? 'Mise à jour...'
        : 'Updating...'
      : updateState.checking
        ? isFr
          ? 'Vérification...'
          : 'Checking...'
        : updateState.updateAvailable
          ? isFr
            ? 'Mise à jour prête'
            : 'Update Ready'
          : updateState.statusText || (isFr ? 'Mettre à jour' : 'Update');

    const installLabel = isFr ? 'Installer' : 'Install';

    return (
      <>
        <button
          type="button"
          onClick={() => void handleUpdateClick()}
          disabled={updateState.checking || updateState.applying}
          aria-label={isFr ? 'Mettre à jour le site' : 'Check for website updates'}
          title={
            updateState.updateAvailable
              ? isFr
                ? 'Nouvelle version disponible — cliquez pour appliquer et recharger'
                : 'New update ready — click to update & reload'
              : isFr
                ? 'Mettre à jour le site (vérifier les mises à jour)'
                : 'Check for updates / Mettre à jour'
          }
          className="ml-0.5 h-7 sm:h-6 px-2 flex items-center gap-1 rounded-lg border cursor-pointer transition-all hover:brightness-110 active:scale-[0.98] shrink-0 disabled:opacity-70"
          style={{
            color: updateState.updateAvailable ? 'var(--accent-fg)' : 'var(--text-secondary)',
            borderColor: updateState.updateAvailable ? 'var(--accent)' : 'var(--border-hairline)',
            backgroundColor: updateState.updateAvailable ? 'var(--accent)' : 'var(--bg-elevated)',
          }}
        >
          <RefreshCw
            className={`w-3 h-3 shrink-0 ${updateState.checking || updateState.applying ? 'animate-spin' : ''}`}
          />
          <span
            className={`${
              updateState.updateAvailable || updateState.statusText ? 'inline' : 'hidden min-[420px]:inline'
            } text-[10.5px] sm:text-[10px] font-semibold whitespace-nowrap`}
          >
            {updateLabel}
          </span>
        </button>

        {canShowInstall && (
          <button
            type="button"
            onClick={handleClick}
            aria-label={isFr ? "Installer l'application MeshBridge" : 'Install MeshBridge App'}
            title={
              canPromptNatively
                ? isFr
                  ? "Installer l'application sur cet appareil"
                  : 'Install MeshBridge App on Device'
                : isFr
                  ? "Installer l'application"
                  : 'Install MeshBridge App'
            }
            className="ml-0.5 h-7 sm:h-6 px-2 flex items-center gap-1 rounded-lg border cursor-pointer transition-all hover:brightness-110 active:scale-[0.98] shrink-0"
            style={{
              color: 'var(--accent)',
              borderColor: 'color-mix(in srgb, var(--accent) 45%, transparent)',
              backgroundColor: 'color-mix(in srgb, var(--accent) 14%, transparent)',
            }}
          >
            <Download className="w-3 h-3 shrink-0" />
            <span className="text-[10.5px] sm:text-[10px] font-semibold whitespace-nowrap">{installLabel}</span>
          </button>
        )}

        <InstallSlideoutDrawer
          isOpen={showDrawer}
          onClose={() => setShowDrawer(false)}
          defaultDevice={isIOS ? 'ios' : isAndroid ? 'android' : 'desktop'}
        />
      </>
    );
  }

  return (
    <div
      className="pt-2 border-t flex flex-col gap-1.5"
      style={{ borderColor: 'var(--border-hairline)' }}
    >
      <div className="flex items-center justify-between text-[10px]">
        <span className="font-semibold flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
          <Smartphone className="w-3 h-3" style={{ color: 'var(--accent)' }} /> Install App &amp; Updates
        </span>
        {isInstalled && (
          <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold" style={{ color: 'var(--success)' }}>
            <Check className="w-2.5 h-2.5" /> Installed
          </span>
        )}
      </div>

      {isInstalled ? (
        <p className="text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
          Running in standalone app mode with offline caching enabled.
        </p>
      ) : (
        <>
          <button
            type="button"
            onClick={handleClick}
            className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all hover:brightness-110 active:scale-[0.98]"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <Download className="w-3 h-3" />
            {canPromptNatively ? 'Install App Now' : isIOS ? 'Install on iPhone / iPad' : 'Install as App'}
          </button>
          <p className="text-[9.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>
            Installs as a standalone Windows, Mac, Android, or iOS app with offline saves.
          </p>
        </>
      )}

      <button
        type="button"
        disabled={updateState.checking || updateState.applying}
        onClick={() => void handleUpdateClick()}
        className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all studio-btn-hover disabled:opacity-60"
        style={{
          borderColor: updateState.updateAvailable ? 'var(--accent)' : 'var(--border-strong)',
          backgroundColor: updateState.updateAvailable ? 'var(--accent)' : 'var(--bg-input)',
          color: updateState.updateAvailable ? 'var(--accent-fg)' : 'var(--text-primary)',
        }}
      >
        <RefreshCw
          className={`w-3 h-3 ${updateState.checking || updateState.applying ? 'animate-spin' : ''}`}
          style={{ color: updateState.updateAvailable ? 'var(--accent-fg)' : 'var(--accent)' }}
        />
        {updateState.applying
          ? 'Applying Update...'
          : updateState.checking
            ? 'Checking for Updates...'
            : updateState.updateAvailable
              ? 'Update Ready — Apply & Reload'
              : updateState.statusText
                ? `Check for Updates (${updateState.statusText})`
                : 'Check for Updates'}
      </button>

      <button
        type="button"
        onClick={() => {
          if (onOpenDrawer) onOpenDrawer('android');
          else setShowDrawer(true);
        }}
        className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all studio-btn-hover"
        style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)' }}
      >
        <Package className="w-3 h-3" style={{ color: 'var(--accent)' }} />
        Android APK / Play Store Kit
      </button>

      <InstallSlideoutDrawer
        isOpen={showDrawer}
        onClose={() => setShowDrawer(false)}
        defaultDevice={isIOS ? 'ios' : isAndroid ? 'android' : 'desktop'}
      />
    </div>
  );
}

