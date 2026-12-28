import { useState, useEffect } from 'react';
import { Cloud, FolderSearch, LogOut, Loader2 } from 'lucide-react';
import { googleSignIn, initAuth, getAccessToken, logout } from '../lib/googleDriveAuth';
import type { User } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

declare const google: any;

interface GoogleDrivePickerButtonProps {
  onLoadModel: (name: string, content: string) => void;
}

export function GoogleDrivePickerButton({ onLoadModel }: GoogleDrivePickerButtonProps) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [pickerApiLoaded, setPickerApiLoaded] = useState(false);
  const [gapiLoaded, setGapiLoaded] = useState(false);

  useEffect(() => {
    const unsub = initAuth(
      (u, t) => {
        setUser(u);
        setToken(t);
        setIsChecking(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setIsChecking(false);
      }
    );
    return unsub;
  }, []);

  useEffect(() => {
    const loadScript = (src: string, onLoad: () => void) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        onLoad();
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.defer = true;
      script.onload = onLoad;
      document.body.appendChild(script);
    };

    loadScript('https://apis.google.com/js/api.js', () => {
      const gapi = (window as any).gapi;
      if (gapi) {
        gapi.load('picker', () => {
          setPickerApiLoaded(true);
        });
      }
      setGapiLoaded(true);
    });
  }, []);

  const handleSignIn = async () => {
    setIsLoading(true);
    try {
      const res = await googleSignIn();
      if (res) {
        setUser(res.user);
        setToken(res.accessToken);
      }
    } catch {
      // Handled
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenPicker = async () => {
    const accessToken = await getAccessToken();
    if (!accessToken || !pickerApiLoaded || !gapiLoaded) {
      alert('Google Picker is still loading or you are signed out. Please try again.');
      return;
    }

    const pickerOrigin =
      window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
        ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
        : window.location.origin;

    const view = new google.picker.DocsView(google.picker.ViewId.DOCS)
      .setMimeTypes('application/json,application/octet-stream,text/plain,model/gltf-json')
      .setSelectFolderEnabled(false);

    const picker = new google.picker.PickerBuilder()
      .addView(view)
      .setOAuthToken(accessToken)
      .setDeveloperKey(firebaseConfig.apiKey)
      .setCallback(async (data: any) => {
        if (data.action === google.picker.Action.PICKED) {
          const doc = data.docs[0];
          const fileId = doc.id;
          const fileName = doc.name;

          try {
            setIsLoading(true);
            const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
              headers: { Authorization: `Bearer ${accessToken}` },
            });
            if (!res.ok) throw new Error('Failed to fetch file from Google Drive');
            const text = await res.text();
            onLoadModel(fileName, text);
          } catch (err) {
            console.error('Error loading file from Drive:', err);
            alert('Failed to load file from Google Drive.');
          } finally {
            setIsLoading(false);
          }
        }
      })
      .setOrigin(pickerOrigin)
      .build();

    picker.setVisible(true);
  };

  if (isChecking) return null;

  if (!user || !token) {
    return (
      <button
        type="button"
        onClick={() => void handleSignIn()}
        disabled={isLoading}
        className="h-7 sm:h-6 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer studio-btn-hover"
        style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', border: '1px solid var(--border-strong)' }}
        title="Connect Google Drive & Picker"
      >
        <Cloud className="w-3.5 h-3.5 text-blue-400" />
        <span>{isLoading ? 'Connecting...' : 'Google Drive'}</span>
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => void handleOpenPicker()}
        disabled={isLoading || !pickerApiLoaded}
        className="h-7 sm:h-6 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer hover:brightness-110"
        style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
        title="Pick 3D Model from Google Drive"
      >
        {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderSearch className="w-3.5 h-3.5" />}
        <span>Drive Picker</span>
      </button>

      <button
        type="button"
        onClick={() => void logout()}
        className="h-7 sm:h-6 px-1.5 rounded-lg text-[11px] flex items-center justify-center studio-btn-hover cursor-pointer"
        style={{ color: 'var(--text-muted)' }}
        title="Disconnect Google Drive"
      >
        <LogOut className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
