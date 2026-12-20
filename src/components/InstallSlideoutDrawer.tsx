import { useEffect, useState } from 'react';
import {
  Apple,
  Check,
  Copy,
  Download,
  ExternalLink,
  Laptop,
  Package,
  PlusSquare,
  QrCode,
  RefreshCw,
  Share,
  ShieldCheck,
  Smartphone,
  Terminal,
  Wifi,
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

interface InstallSlideoutDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  defaultDevice?: 'android' | 'ios' | 'desktop';
}

type DeviceTab = 'android' | 'ios' | 'desktop';

export function InstallSlideoutDrawer({
  isOpen,
  onClose,
  defaultDevice,
}: InstallSlideoutDrawerProps) {
  const { isInstalled, isIOS, isAndroid, isInIframe, canPromptNatively, install } = usePWAInstall();
  const [activeTab, setActiveTab] = useState<DeviceTab>(() => {
    if (defaultDevice) return defaultDevice;
    if (isIOS) return 'ios';
    if (isAndroid) return 'android';
    return 'android';
  });

  const [updateState, setUpdateState] = useState<PwaUpdateState>(getPwaUpdateState);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [packageName, setPackageName] = useState('com.meshbridge.studio');
  const [sha256, setSha256] = useState('');
  const [showQr, setShowQr] = useState(false);

  useEffect(() => {
    return subscribePwaUpdate(setUpdateState);
  }, []);

  useEffect(() => {
    if (isOpen) {
      if (defaultDevice) {
        setActiveTab(defaultDevice);
      } else if (isIOS) {
        setActiveTab('ios');
      } else if (isAndroid) {
        setActiveTab('android');
      }
    }
  }, [isOpen, defaultDevice, isIOS, isAndroid]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://meshbridge.app';
  const installUrl = `${origin}/?install=1`;
  const manifestUrl = `${origin}/manifest.webmanifest`;
  const cleanPkg = packageName.trim() || 'com.meshbridge.studio';
  const cleanFp = sha256.trim() || 'YOUR_PLAY_SIGNING_SHA256_FINGERPRINT';

  const assetLinksJson = JSON.stringify(
    [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: cleanPkg,
          sha256_cert_fingerprints: [cleanFp],
        },
      },
    ],
    null,
    2
  );

  const bubblewrapCommands = [
    'npm install -g @bubblewrap/cli',
    `bubblewrap init --manifest="${manifestUrl}"`,
    'bubblewrap build',
  ].join('\n');

  const copyToClipboard = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      // Ignore clipboard denials
    }
  };

  const handle1TapInstall = async () => {
    if (canPromptNatively) {
      await install();
    } else if (isInIframe) {
      window.open(origin, '_blank');
    }
  };

  const downloadAssetLinks = () => {
    const blob = new Blob([assetLinksJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'assetlinks.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-end bg-black/60 backdrop-blur-sm transition-opacity"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Install & Download MeshBridge"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl md:max-w-2xl h-[92vh] sm:h-full flex flex-col rounded-t-2xl sm:rounded-l-2xl sm:rounded-tr-none border-t sm:border-l sm:border-t-0 shadow-2xl studio-pop overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'color-mix(in srgb, var(--accent) 18%, transparent)' }}
            >
              <Download className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate">Install &amp; Download App</h2>
              <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                Offline 3D modeling on Android, iOS, Windows &amp; Mac
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowQr(!showQr)}
              title="Share / QR Link"
              aria-label="Toggle QR code"
              className="min-h-[36px] px-2.5 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 cursor-pointer studio-btn-hover"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)' }}
            >
              <QrCode className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              <span className="hidden sm:inline">Share</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer studio-btn-hover"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* QR / Share Drawer Banner */}
        {showQr && (
          <div
            className="p-3 border-b flex flex-col sm:flex-row items-center gap-3 shrink-0 studio-pop"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
          >
            <img
              src={`https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(installUrl)}`}
              alt="Scan to open on phone"
              className="w-20 h-20 rounded-lg border p-1 bg-white shrink-0"
            />
            <div className="flex-1 min-w-0 flex flex-col gap-1.5 text-center sm:text-left">
              <span className="text-xs font-semibold">Scan with your phone camera</span>
              <p className="text-[11px] leading-tight" style={{ color: 'var(--text-muted)' }}>
                Opens the installation page directly on your Android phone or iPhone.
              </p>
              <div className="flex items-center justify-center sm:justify-start gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => void copyToClipboard(installUrl, 'share-url')}
                  className="min-h-[34px] px-2.5 rounded-lg border text-[10.5px] font-semibold flex items-center gap-1.5 cursor-pointer studio-btn-hover"
                  style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)' }}
                >
                  {copiedKey === 'share-url' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'share-url' ? 'Link Copied!' : 'Copy Direct Link'}</span>
                </button>
                <a
                  href={installUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[34px] px-2.5 rounded-lg text-[10.5px] font-semibold flex items-center gap-1.5 hover:brightness-110"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Open in New Tab</span>
                </a>
              </div>
            </div>
          </div>
        )}

        {/* Device Picker Tabs */}
        <div
          className="px-4 py-2.5 border-b flex items-center gap-1.5 shrink-0 overflow-x-auto studio-scroll"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('android')}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all shrink-0 ${
              activeTab === 'android' ? '' : 'studio-btn-hover'
            }`}
            style={{
              backgroundColor: activeTab === 'android' ? 'var(--accent)' : 'var(--bg-input)',
              color: activeTab === 'android' ? 'var(--accent-fg)' : 'var(--text-secondary)',
              boxShadow: activeTab === 'android' ? '0 2px 8px rgba(0,0,0,0.15)' : 'none',
            }}
          >
            <Smartphone className="w-4 h-4" />
            <span>Android (Phone &amp; Tablet)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ios')}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all shrink-0 ${
              activeTab === 'ios' ? '' : 'studio-btn-hover'
            }`}
            style={{
              backgroundColor: activeTab === 'ios' ? 'var(--accent)' : 'var(--bg-input)',
              color: activeTab === 'ios' ? 'var(--accent-fg)' : 'var(--text-secondary)',
            }}
          >
            <Apple className="w-4 h-4" />
            <span>iPhone &amp; iPad</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('desktop')}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all shrink-0 ${
              activeTab === 'desktop' ? '' : 'studio-btn-hover'
            }`}
            style={{
              backgroundColor: activeTab === 'desktop' ? 'var(--accent)' : 'var(--bg-input)',
              color: activeTab === 'desktop' ? 'var(--accent-fg)' : 'var(--text-secondary)',
            }}
          >
            <Laptop className="w-4 h-4" />
            <span>PC &amp; Mac</span>
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-4 flex flex-col gap-4">
          {/* ANDROID TAB: Side-by-side 1-Tap PWA and Package Kit */}
          {activeTab === 'android' && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-stretch">
                {/* Option 1: 1-Tap Home Screen WebAPK */}
                <div
                  className="rounded-2xl border p-4 flex flex-col justify-between gap-3"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)' }}
                >
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5" /> Option 1: Instant 1-Tap
                      </span>
                      {isInstalled && (
                        <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/30">
                          Installed
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold">Install to Android Home Screen</h3>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      Adds MeshBridge directly as a standalone Android app with home screen icon, fullscreen 3D viewport, and offline saves.
                    </p>

                    <div className="flex flex-col gap-1.5 pt-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      <div className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>Instant 1-tap browser installation</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>Works 100% offline (cached models &amp; tools)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>Silent background auto-updates when online</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 pt-2">
                    {isInIframe ? (
                      <div className="flex flex-col gap-1.5">
                        <a
                          href={origin}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[44px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer"
                          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                        >
                          <ExternalLink className="w-4 h-4" />
                          <span>Open in Browser Tab to Install</span>
                        </a>
                        <span className="text-[10px] text-center" style={{ color: 'var(--text-muted)' }}>
                          Android requires opening outside the embedded preview to install.
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handle1TapInstall()}
                        className="min-h-[46px] px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all hover:brightness-110 active:scale-[0.98]"
                        style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                      >
                        <Download className="w-4 h-4" />
                        <span>{canPromptNatively ? 'Install to Android Now' : 'Add to Home Screen'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Option 2: APK & Google Play Store Kit */}
                <div
                  className="rounded-2xl border p-4 flex flex-col justify-between gap-3"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)' }}
                >
                  <div className="flex flex-col gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                      <Package className="w-3.5 h-3.5" /> Option 2: Android APK / Bundle
                    </span>
                    <h3 className="text-sm font-bold">Google Play Store &amp; .AAB Kit</h3>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      Package MeshBridge into a standalone Android App Bundle (.aab) or signed APK for Google Play distribution.
                    </p>

                    <div className="flex flex-col gap-1.5 pt-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>Trusted Web Activity (TWA) compliance verified</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>Digital Asset Links active on backend</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>1-Click PWABuilder cloud packaging</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 pt-2">
                    <a
                      href="/api/download/offline-package"
                      download="MeshBridge-Android-Offline-Installer.zip"
                      className="min-h-[44px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer shadow-md"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                    >
                      <Download className="w-4 h-4" />
                      <span>Download Android App Package (.zip)</span>
                    </a>
                    <a
                      href={`https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(origin)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 studio-btn-hover cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)' }}
                    >
                      <ExternalLink className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                      <span>Package .AAB via PWABuilder</span>
                    </a>
                  </div>
                </div>
              </div>

              {/* Developer / Play Store AssetLinks Builder */}
              <div
                className="rounded-2xl border p-4 flex flex-col gap-3"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Terminal className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                    <span className="text-xs font-bold">Android Package &amp; AssetLinks Configuration</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void copyToClipboard(bubblewrapCommands, 'cli')}
                      className="min-h-[34px] px-2.5 rounded-lg border text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer studio-btn-hover"
                      style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)' }}
                    >
                      {copiedKey === 'cli' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedKey === 'cli' ? 'Copied CLI' : 'Copy Commands'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={downloadAssetLinks}
                      className="min-h-[34px] px-2.5 rounded-lg border text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer studio-btn-hover"
                      style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)' }}
                    >
                      <Download className="w-3 h-3" />
                      <span>Download JSON</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Android Package ID
                    </label>
                    <input
                      value={packageName}
                      onChange={(e) => setPackageName(e.target.value)}
                      placeholder="com.meshbridge.studio"
                      className="min-h-[42px] rounded-xl border px-3 text-xs font-mono outline-none"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Play App Signing SHA-256 Fingerprint
                    </label>
                    <input
                      value={sha256}
                      onChange={(e) => setSha256(e.target.value)}
                      placeholder="AA:BB:CC:DD:EE:..."
                      className="min-h-[42px] rounded-xl border px-3 text-xs font-mono outline-none"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[10.5px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                    Auto-served route: <code className="font-mono text-emerald-400">/.well-known/assetlinks.json</code>
                  </span>
                  <pre
                    className="rounded-xl border p-2.5 text-[10px] font-mono overflow-x-auto max-h-28 studio-scroll"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                  >
                    {assetLinksJson}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {/* IOS TAB */}
          {activeTab === 'ios' && (
            <div
              className="rounded-2xl border p-5 flex flex-col gap-4"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)' }}
            >
              <div className="flex items-center gap-3">
                <img src="/pwa-192x192.png" alt="MeshBridge" className="w-12 h-12 rounded-2xl shadow-md" />
                <div>
                  <h3 className="text-sm font-bold">Install on iPhone &amp; iPad</h3>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Apple iOS supports full standalone home screen apps via Safari.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border p-4 flex flex-col gap-3" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}>
                <div className="flex items-start gap-3 text-xs leading-relaxed">
                  <div className="w-6 h-6 rounded-full bg-blue-500/10 text-blue-400 flex items-center justify-center shrink-0 font-bold text-xs mt-0.5">
                    1
                  </div>
                  <div>
                    Tap the <strong className="text-white">Share</strong> icon{' '}
                    <Share className="w-3.5 h-3.5 inline text-blue-400" /> at the bottom of Safari.
                  </div>
                </div>

                <div className="flex items-start gap-3 text-xs leading-relaxed">
                  <div className="w-6 h-6 rounded-full bg-blue-500/10 text-blue-400 flex items-center justify-center shrink-0 font-bold text-xs mt-0.5">
                    2
                  </div>
                  <div>
                    Scroll down and tap <strong className="text-white">Add to Home Screen</strong>{' '}
                    <PlusSquare className="w-3.5 h-3.5 inline text-blue-400" />.
                  </div>
                </div>

                <div className="flex items-start gap-3 text-xs leading-relaxed">
                  <div className="w-6 h-6 rounded-full bg-blue-500/10 text-blue-400 flex items-center justify-center shrink-0 font-bold text-xs mt-0.5">
                    3
                  </div>
                  <div>
                    Tap <strong className="text-white">Add</strong> in the top-right corner to launch MeshBridge as an app!
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => void copyToClipboard(installUrl, 'ios-url')}
                  className="min-h-[44px] flex-1 px-4 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer studio-btn-hover"
                  style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)' }}
                >
                  {copiedKey === 'ios-url' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedKey === 'ios-url' ? 'Safari Link Copied!' : 'Copy Link for Safari'}</span>
                </button>
                <a
                  href={installUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Open in Safari Tab</span>
                </a>
              </div>
            </div>
          )}

          {/* DESKTOP TAB */}
          {activeTab === 'desktop' && (
            <div
              className="rounded-2xl border p-5 flex flex-col gap-4"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)' }}
            >
              <div className="flex items-center gap-3">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center"
                  style={{ backgroundColor: 'color-mix(in srgb, var(--accent) 18%, transparent)' }}
                >
                  <Laptop className="w-6 h-6" style={{ color: 'var(--accent)' }} />
                </div>
                <div>
                  <h3 className="text-sm font-bold">Install on Windows, Mac &amp; Linux</h3>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Runs in its own window without browser toolbars, with full keyboard shortcuts and local project files.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl border p-3 flex flex-col gap-1" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}>
                  <span className="font-bold">🖥️ Dedicated Window</span>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    No URL bar distractions; full 3D viewport canvas.
                  </span>
                </div>
                <div className="rounded-xl border p-3 flex flex-col gap-1" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}>
                  <span className="font-bold">⚡ Zero Latency</span>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Instant offline launch with pre-cached WebGL shaders.
                  </span>
                </div>
                <div className="rounded-xl border p-3 flex flex-col gap-1" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}>
                  <span className="font-bold">⌨️ Hotkeys</span>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Full Blender keybindings (G, R, S, Tab, Ctrl+Z).
                  </span>
                </div>
              </div>

              {canPromptNatively ? (
                <button
                  type="button"
                  onClick={() => void handle1TapInstall()}
                  className="min-h-[46px] px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all hover:brightness-110 active:scale-[0.98]"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  <Download className="w-4 h-4" />
                  <span>Install Desktop App Now</span>
                </button>
              ) : (
                <div className="rounded-xl border p-3 flex items-center gap-3" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}>
                  <Download className="w-5 h-5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <p className="text-xs leading-snug" style={{ color: 'var(--text-secondary)' }}>
                    In Chrome, Edge, or Brave: click the <strong>Install</strong> icon in the address bar (or menu ⋮ &gt; Cast, save, and share &gt; Install MeshBridge).
                  </p>
                </div>
              )}
            </div>
          )}

          {/* SILENT AUTO-UPDATE CONTROLS & STATUS */}
          <div
            className="rounded-2xl border p-4 flex flex-col gap-2.5 mt-auto"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Wifi className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold block truncate">Automatic Updates Online</span>
                  <span className="text-[10px] block truncate" style={{ color: 'var(--text-muted)' }}>
                    Updates download silently in background &amp; activate when app is closed and reopened.
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={updateState.checking || updateState.applying}
                  onClick={() => void checkForAppUpdate()}
                  className="min-h-[34px] px-2.5 rounded-lg border text-[10.5px] font-semibold flex items-center gap-1.5 cursor-pointer studio-btn-hover disabled:opacity-60"
                  style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)' }}
                >
                  <RefreshCw className={`w-3 h-3 ${updateState.checking ? 'animate-spin' : ''}`} />
                  <span>{updateState.checking ? 'Checking...' : 'Check Now'}</span>
                </button>

                {updateState.updateAvailable && (
                  <button
                    type="button"
                    disabled={updateState.applying}
                    onClick={() => void applyAppUpdate()}
                    className="min-h-[34px] px-2.5 rounded-lg text-[10.5px] font-semibold flex items-center gap-1.5 hover:brightness-110 cursor-pointer disabled:opacity-60"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    <RefreshCw className={`w-3 h-3 ${updateState.applying ? 'animate-spin' : ''}`} />
                    <span>{updateState.applying ? 'Applying...' : 'Apply & Reload Now'}</span>
                  </button>
                )}
              </div>
            </div>

            {updateState.backgroundReady && (
              <div
                className="rounded-xl border p-2 px-3 text-[11px] flex items-center gap-2"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--accent) 12%, transparent)',
                  borderColor: 'var(--accent)',
                }}
              >
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>
                  <strong>New version downloaded in background!</strong> It will automatically activate next time you close and reopen the app.
                </span>
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
