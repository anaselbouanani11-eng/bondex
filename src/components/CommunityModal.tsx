import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowLeft,
  Download,
  Globe,
  Heart,
  Loader2,
  LogIn,
  LogOut,
  MessageSquare,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { BlueprintPreview } from './BlueprintPreview';
import { getActiveEngineConfig } from '../lib/aiEngines';
import { auth } from '../lib/firebase';
import {
  addAssetComment,
  type AssetComment,
  checkAssetLiked,
  checkIsFollowing,
  type CommunityAsset,
  deleteAssetComment,
  deleteCommunityAsset,
  ensureUserProfile,
  fetchAssetComments,
  fetchCommunityAssets,
  fetchPublicProfiles,
  incrementAssetRemix,
  type PublicProfile,
  publishCommunityAsset,
  signInWithGoogle,
  signOutUser,
  toggleAssetLike,
  toggleFollowCreator,
  updateMyProfile,
} from '../lib/community';
import {
  ALLOWED_CATEGORIES,
  type AssetBlueprint,
  type AssetCategory,
  sceneObjectsToBlueprintParts,
} from '../lib/blueprint';
import type { SceneObject } from '../types';

type CommunityTab = 'assets' | 'people' | 'publish' | 'profile';

interface CommunityModalProps {
  open: boolean;
  initialTab?: CommunityTab;
  sceneObjects: SceneObject[];
  projectName: string;
  draftBlueprint?: AssetBlueprint | null;
  onClearDraft?: () => void;
  onClose: () => void;
  onLoadAsset: (blueprint: AssetBlueprint, replaceScene: boolean) => void;
  onToast: (msg: string) => void;
}

const AVATAR_COLORS = ['#e87a2a', '#3b82f6', '#10b981', '#a855f7', '#ec4899', '#14b8a6', '#f59e0b'];

function formatTime(ms?: number): string {
  if (!ms) return 'just now';
  const diff = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export function CommunityModal({
  open,
  initialTab = 'assets',
  sceneObjects,
  projectName,
  draftBlueprint,
  onClearDraft,
  onClose,
  onLoadAsset,
  onToast,
}: CommunityModalProps) {
  const [tab, setTab] = useState<CommunityTab>(initialTab);
  const [user, setUser] = useState<User | null>(null);
  const [myProfile, setMyProfile] = useState<PublicProfile | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [assets, setAssets] = useState<CommunityAsset[]>([]);
  const [profiles, setProfiles] = useState<PublicProfile[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'ai' | AssetCategory>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'likes'>('newest');
  const [authorFilter, setAuthorFilter] = useState<string | null>(null);

  // Asset detail + comments view
  const [selectedAsset, setSelectedAsset] = useState<CommunityAsset | null>(null);
  const [comments, setComments] = useState<AssetComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentBody, setCommentBody] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [likedMap, setLikedMap] = useState<Record<string, boolean>>({});
  const [followMap, setFollowMap] = useState<Record<string, boolean>>({});

  // Publish form
  const [pubTitle, setPubTitle] = useState('');
  const [pubDesc, setPubDesc] = useState('');
  const [pubCategory, setPubCategory] = useState<AssetCategory>('props');
  const [pubTags, setPubTags] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [aiFillingMeta, setAiFillingMeta] = useState(false);

  // Profile form
  const [profName, setProfName] = useState('');
  const [profHandle, setProfHandle] = useState('');
  const [profBio, setProfBio] = useState('');
  const [profColor, setProfColor] = useState('#e87a2a');
  const [savingProfile, setSavingProfile] = useState(false);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          const prof = await ensureUserProfile(nextUser);
          setMyProfile(prof);
          setProfName(prof.displayName);
          setProfHandle(prof.handle);
          setProfBio(prof.bio);
          setProfColor(prof.avatarColor);
        } catch {
          // Graceful fallback if offline or initial profile setup delayed
        }
      } else {
        setMyProfile(null);
        setLikedMap({});
        setFollowMap({});
      }
    });
    return unsub;
  }, []);

  // Pre-fill tab & publish draft when modal opens
  useEffect(() => {
    if (!open) return;
    if (draftBlueprint) {
      setTab('publish');
      setPubTitle(draftBlueprint.title);
      setPubDesc(draftBlueprint.description);
      setPubCategory(draftBlueprint.category);
      setPubTags(draftBlueprint.tags.join(', '));
    } else {
      setTab(initialTab);
      if (!pubTitle) setPubTitle(projectName || 'Untitled Creation');
    }
  }, [open, draftBlueprint, initialTab, projectName]);

  const loadData = useCallback(async () => {
    setLoadingFeed(true);
    setError(null);
    try {
      const [fetchedAssets, fetchedProfiles] = await Promise.all([
        fetchCommunityAssets(40),
        fetchPublicProfiles(30),
      ]);
      setAssets(fetchedAssets);
      setProfiles(fetchedProfiles);
    } catch (err) {
      setError(err instanceof Error ? 'Could not load community data right now.' : 'Failed to load.');
    } finally {
      setLoadingFeed(false);
    }
  }, []);

  useEffect(() => {
    if (open) void loadData();
  }, [open, loadData]);

  // Open detail view -> fetch comments + like status
  const openAssetDetail = useCallback(
    async (asset: CommunityAsset) => {
      setSelectedAsset(asset);
      setComments([]);
      setLoadingComments(true);
      try {
        const list = await fetchAssetComments(asset.id);
        setComments(list);
        if (user) {
          const liked = await checkAssetLiked(asset.id, user.uid);
          setLikedMap((prev) => ({ ...prev, [asset.id]: liked }));
        }
      } catch {
        setError('Could not load comments for this asset.');
      } finally {
        setLoadingComments(false);
      }
    },
    [user]
  );

  // Check follow status when entering People tab while signed in
  useEffect(() => {
    if (!open || tab !== 'people' || !user || profiles.length === 0) return;
    let active = true;
    const checkList = profiles.filter((p) => p.uid !== user.uid && followMap[p.uid] === undefined).slice(0, 12);
    if (checkList.length === 0) return;
    Promise.all(
      checkList.map(async (p) => ({ uid: p.uid, following: await checkIsFollowing(p.uid, user.uid) }))
    )
      .then((results) => {
        if (!active) return;
        setFollowMap((prev) => {
          const next = { ...prev };
          for (const r of results) next[r.uid] = r.following;
          return next;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, tab, user, profiles]);

  const draftPreview = useMemo(() => {
    if (draftBlueprint) return draftBlueprint;
    const extracted = sceneObjectsToBlueprintParts(sceneObjects);
    return {
      title: pubTitle || projectName || 'Untitled Creation',
      description: pubDesc,
      category: pubCategory,
      tags: pubTags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8),
      accentColor: extracted.accentColor,
      parts: extracted.parts,
      source: 'manual' as const,
    };
  }, [draftBlueprint, sceneObjects, pubTitle, pubDesc, pubCategory, pubTags, projectName]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets
      .filter((a) => {
        if (authorFilter && a.authorId !== authorFilter) return false;
        if (categoryFilter === 'ai') {
          if (a.source !== 'ai') return false;
        } else if (categoryFilter !== 'all' && a.category !== categoryFilter) {
          return false;
        }
        if (q) {
          const hay = `${a.title} ${a.description} ${a.authorName} ${a.tags.join(' ')}`.toLowerCase();
          return hay.includes(q);
        }
        return true;
      })
      .sort((a, b) =>
        sortBy === 'likes'
          ? (b.likeCount || 0) - (a.likeCount || 0)
          : (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0)
      );
  }, [assets, search, categoryFilter, sortBy, authorFilter]);

  const filteredProfiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter((p) => `${p.displayName} ${p.handle} ${p.bio}`.toLowerCase().includes(q));
  }, [profiles, search]);

  if (!open) return null;

  const handleSignIn = async () => {
    setAuthBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
      onToast('Signed in to MeshBridge Community');
      void loadData();
    } catch (err) {
      setError(err instanceof Error && err.message.includes('popup-closed') ? null : 'Google Sign-In failed. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleToggleLike = async (asset: CommunityAsset) => {
    if (!user) {
      void handleSignIn();
      return;
    }
    const prevLiked = Boolean(likedMap[asset.id]);
    try {
      const nextLiked = await toggleAssetLike(asset.id, user.uid, prevLiked);
      setLikedMap((prev) => ({ ...prev, [asset.id]: nextLiked }));
      const delta = nextLiked ? 1 : -1;
      setAssets((prev) => prev.map((a) => (a.id === asset.id ? { ...a, likeCount: Math.max(0, a.likeCount + delta) } : a)));
      setSelectedAsset((prev) => (prev && prev.id === asset.id ? { ...prev, likeCount: Math.max(0, prev.likeCount + delta) } : prev));
    } catch {
      setError('Could not update like right now.');
    }
  };

  const handlePostComment = async () => {
    if (!selectedAsset || !commentBody.trim()) return;
    if (!user || !myProfile) {
      void handleSignIn();
      return;
    }
    setPostingComment(true);
    setError(null);
    try {
      const created = await addAssetComment(selectedAsset.id, user, myProfile, commentBody);
      setComments((prev) => [...prev, created]);
      setCommentBody('');
      setAssets((prev) => prev.map((a) => (a.id === selectedAsset.id ? { ...a, commentCount: a.commentCount + 1 } : a)));
      setSelectedAsset((prev) => (prev ? { ...prev, commentCount: prev.commentCount + 1 } : prev));
    } catch {
      setError('Could not post comment.');
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteComment = async (comment: AssetComment) => {
    if (!selectedAsset) return;
    try {
      await deleteAssetComment(selectedAsset.id, comment.id);
      setComments((prev) => prev.filter((c) => c.id !== comment.id));
      setAssets((prev) =>
        prev.map((a) => (a.id === selectedAsset.id ? { ...a, commentCount: Math.max(0, a.commentCount - 1) } : a))
      );
      setSelectedAsset((prev) => (prev ? { ...prev, commentCount: Math.max(0, prev.commentCount - 1) } : prev));
    } catch {
      setError('Could not delete comment.');
    }
  };

  const handlePublish = async () => {
    if (!user || !myProfile) {
      void handleSignIn();
      return;
    }
    if (draftPreview.parts.length === 0) {
      setError('Add at least one visible mesh in the viewport before publishing.');
      return;
    }
    setPublishing(true);
    setError(null);
    try {
      const created = await publishCommunityAsset(user, myProfile, {
        ...draftPreview,
        title: pubTitle.trim() || 'Untitled Creation',
        description: pubDesc.trim(),
        category: pubCategory,
        tags: pubTags.split(',').map((t) => t.trim()).filter(Boolean),
      });
      setAssets((prev) => [created, ...prev]);
      setMyProfile((prev) => (prev ? { ...prev, assetCount: prev.assetCount + 1 } : prev));
      setProfiles((prev) => prev.map((p) => (p.uid === user.uid ? { ...p, assetCount: p.assetCount + 1 } : p)));
      setPubTitle('');
      setPubDesc('');
      setPubTags('');
      onClearDraft?.();
      setTab('assets');
      onToast('Published to Community!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish asset.');
    } finally {
      setPublishing(false);
    }
  };

  const handleAutoFillMeta = async () => {
    if (aiFillingMeta || draftPreview.parts.length === 0) return;
    setAiFillingMeta(true);
    setError(null);
    try {
      const activeEngine = getActiveEngineConfig();
      const res = await fetch('/api/ai/metadata', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: pubTitle || projectName,
          partNames: draftPreview.parts.map((p) => p.name),
          engine: {
            id: activeEngine.id,
            name: activeEngine.name,
            provider: activeEngine.provider,
            model: activeEngine.model,
            baseUrl: activeEngine.baseUrl,
            systemPrompt: activeEngine.systemPrompt,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Could not auto-fill with AI.');
        return;
      }
      if (data?.meta) {
        setPubTitle(data.meta.title || pubTitle);
        setPubDesc(data.meta.description || pubDesc);
        if ((ALLOWED_CATEGORIES as readonly string[]).includes(data.meta.category)) {
          setPubCategory(data.meta.category as AssetCategory);
        }
        if (Array.isArray(data.meta.tags)) {
          setPubTags(data.meta.tags.join(', '));
        }
        onToast('Auto-filled listing with AI');
      }
    } catch {
      setError('Network error reaching AI.');
    } finally {
      setAiFillingMeta(false);
    }
  };

  const handleDeleteAsset = async (asset: CommunityAsset) => {
    if (!user || user.uid !== asset.authorId) return;
    try {
      await deleteCommunityAsset(asset.id, asset.authorId);
      setAssets((prev) => prev.filter((a) => a.id !== asset.id));
      setMyProfile((prev) => (prev ? { ...prev, assetCount: Math.max(0, prev.assetCount - 1) } : prev));
      if (selectedAsset?.id === asset.id) setSelectedAsset(null);
      onToast('Removed asset');
    } catch {
      setError('Could not delete asset.');
    }
  };

  const handleToggleFollow = async (target: PublicProfile) => {
    if (!user) {
      void handleSignIn();
      return;
    }
    const prevFollowing = Boolean(followMap[target.uid]);
    try {
      const next = await toggleFollowCreator(target.uid, user.uid, prevFollowing);
      setFollowMap((prev) => ({ ...prev, [target.uid]: next }));
      const delta = next ? 1 : -1;
      setProfiles((prev) =>
        prev.map((p) => (p.uid === target.uid ? { ...p, followerCount: Math.max(0, p.followerCount + delta) } : p))
      );
    } catch {
      setError('Could not update follow status.');
    }
  };

  const handleSaveProfile = async () => {
    if (!user) return;
    setSavingProfile(true);
    setError(null);
    try {
      await updateMyProfile(user.uid, {
        displayName: profName,
        handle: profHandle,
        bio: profBio,
        avatarColor: profColor,
      });
      setMyProfile((prev) =>
        prev ? { ...prev, displayName: profName.trim(), handle: profHandle.trim().toLowerCase(), bio: profBio.trim(), avatarColor: profColor } : prev
      );
      setProfiles((prev) =>
        prev.map((p) =>
          p.uid === user.uid
            ? { ...p, displayName: profName.trim(), handle: profHandle.trim().toLowerCase(), bio: profBio.trim(), avatarColor: profColor }
            : p
        )
      );
      onToast('Profile saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLoadIntoViewport = (asset: CommunityAsset, replaceScene: boolean) => {
    onLoadAsset(
      {
        title: asset.title,
        description: asset.description,
        category: asset.category,
        tags: asset.tags,
        accentColor: asset.accentColor,
        parts: asset.parts,
        source: asset.source,
      },
      replaceScene
    );
    if (user) void incrementAssetRemix(asset.id);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="MeshBridge Community Hub"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-3xl h-[90vh] sm:h-[82vh] flex flex-col rounded-t-2xl sm:rounded-2xl border overflow-hidden studio-pop"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-overlay)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Top bar */}
        <div
          className="h-12 px-3.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Globe className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <span className="text-xs font-bold truncate">Community</span>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto studio-scroll">
            {([
              { id: 'assets', label: 'Assets', Icon: Globe },
              { id: 'people', label: 'People', Icon: Users },
              { id: 'publish', label: 'Publish', Icon: Plus },
            ] as const).map(({ id, label, Icon }) => {
              const active = tab === id && !selectedAsset;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => { setSelectedAsset(null); setAuthorFilter(null); setTab(id); setError(null); }}
                  className="h-7 px-2.5 rounded-lg text-[10px] font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--text-muted)',
                  }}
                >
                  <Icon className="w-3 h-3" /> {label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {user && myProfile ? (
              <button
                type="button"
                onClick={() => { setSelectedAsset(null); setTab('profile'); }}
                className="h-7 pl-1 pr-2 rounded-full border flex items-center gap-1.5 cursor-pointer studio-btn-hover"
                style={{ borderColor: 'var(--border-hairline)' }}
                title="My Profile"
              >
                <span
                  className="w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center text-white"
                  style={{ backgroundColor: myProfile.avatarColor }}
                >
                  {myProfile.displayName.charAt(0).toUpperCase()}
                </span>
                <span className="hidden sm:inline text-[10px] font-medium max-w-[80px] truncate">
                  {myProfile.displayName}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleSignIn()}
                className="h-7 px-2.5 rounded-lg text-[10px] font-semibold flex items-center gap-1 cursor-pointer hover:brightness-110"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                <LogIn className="w-3 h-3" />
                <span className="hidden sm:inline">Sign In</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Close Community"
              onClick={onClose}
              className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer studio-btn-hover"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-3.5 flex flex-col gap-3">
          {error && (
            <div
              className="rounded-xl border px-3 py-2 text-[11px] flex items-center justify-between gap-2"
              style={{
                borderColor: 'var(--danger)',
                backgroundColor: 'color-mix(in srgb, var(--danger) 12%, transparent)',
              }}
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void loadData()}
                className="px-2 py-0.5 rounded-md border text-[10px] font-semibold cursor-pointer shrink-0 studio-btn-hover"
                style={{ borderColor: 'var(--danger)', color: 'var(--text-primary)' }}
              >
                Retry
              </button>
            </div>
          )}

          {/* ASSET DETAIL + LIVE COMMENTS */}
          {selectedAsset ? (
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => setSelectedAsset(null)}
                className="self-start h-7 px-2 rounded-lg text-[11px] font-medium flex items-center gap-1 cursor-pointer studio-btn-hover"
                style={{ color: 'var(--text-secondary)' }}
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Assets
              </button>

              <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-3">
                <BlueprintPreview
                  parts={selectedAsset.parts}
                  accentColor={selectedAsset.accentColor}
                  className="h-52 md:h-60 rounded-2xl border"
                />
                <div className="flex flex-col gap-2 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold truncate">{selectedAsset.title}</h2>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        <span
                          className="w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: selectedAsset.authorAvatarColor }}
                        >
                          {selectedAsset.authorName.charAt(0).toUpperCase()}
                        </span>
                        <span className="truncate">{selectedAsset.authorName}</span>
                        <span>·</span>
                        <span>{formatTime(selectedAsset.createdAt?.toMillis())}</span>
                        {selectedAsset.source === 'ai' && (
                          <span className="inline-flex items-center gap-0.5 font-semibold" style={{ color: 'var(--accent)' }}>
                            <Sparkles className="w-2.5 h-2.5" /> AI
                          </span>
                        )}
                      </div>
                    </div>
                    {user?.uid === selectedAsset.authorId && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteAsset(selectedAsset)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer studio-btn-hover"
                        style={{ color: 'var(--danger)' }}
                        title="Delete my asset"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {selectedAsset.description || 'Shared 3D asset built in MeshBridge.'}
                  </p>

                  <div className="flex flex-wrap gap-1.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    <span className="px-2 py-0.5 rounded-lg capitalize" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      {selectedAsset.category}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg font-mono" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      {selectedAsset.partCount} parts
                    </span>
                    <span className="px-2 py-0.5 rounded-lg font-mono" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      ~{selectedAsset.triangleEstimate.toLocaleString()} tris
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-2 mt-auto">
                    <button
                      type="button"
                      onClick={() => handleLoadIntoViewport(selectedAsset, false)}
                      className="h-8 px-3 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer hover:brightness-110"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                    >
                      <Download className="w-3.5 h-3.5" /> Add to Viewport
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadIntoViewport(selectedAsset, true)}
                      className="h-8 px-2.5 rounded-xl border text-[11px] font-medium cursor-pointer studio-btn-hover"
                      style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                    >
                      Replace Scene
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleLike(selectedAsset)}
                      className="h-8 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1 cursor-pointer studio-btn-hover"
                      style={{
                        borderColor: likedMap[selectedAsset.id] ? 'var(--accent)' : 'var(--border-strong)',
                        color: likedMap[selectedAsset.id] ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      <Heart className="w-3.5 h-3.5" fill={likedMap[selectedAsset.id] ? 'currentColor' : 'none'} />
                      {selectedAsset.likeCount}
                    </button>
                  </div>
                </div>
              </div>

              {/* Comments thread */}
              <div className="pt-3 border-t flex flex-col gap-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <MessageSquare className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  Comments ({comments.length})
                </div>

                {loadingComments ? (
                  <div className="flex items-center gap-1.5 text-[11px] py-3" style={{ color: 'var(--text-muted)' }}>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading comments...
                  </div>
                ) : comments.length === 0 ? (
                  <p className="text-[11px] py-2" style={{ color: 'var(--text-muted)' }}>
                    No comments yet — share feedback or remix ideas!
                  </p>
                ) : (
                  <div className="space-y-2">
                    {comments.map((c) => {
                      const canDelete = user && (user.uid === c.authorId || user.uid === selectedAsset.authorId);
                      return (
                        <div
                          key={c.id}
                          className="rounded-xl border px-3 py-2 flex items-start gap-2"
                          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
                        >
                          <span
                            className="w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center text-white shrink-0 mt-0.5"
                            style={{ backgroundColor: c.authorAvatarColor }}
                          >
                            {c.authorName.charAt(0).toUpperCase()}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold truncate">{c.authorName}</span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="text-[9.5px]" style={{ color: 'var(--text-muted)' }}>
                                  {formatTime(c.createdAt?.toMillis())}
                                </span>
                                {canDelete && (
                                  <button
                                    type="button"
                                    aria-label="Delete comment"
                                    onClick={() => void handleDeleteComment(c)}
                                    className="cursor-pointer opacity-60 hover:opacity-100"
                                    style={{ color: 'var(--danger)' }}
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="text-[11px] leading-snug mt-0.5 break-words" style={{ color: 'var(--text-secondary)' }}>
                              {c.body}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handlePostComment();
                  }}
                  className="flex items-center gap-1.5 pt-1"
                >
                  <input
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder={user ? 'Write a comment...' : 'Sign in to leave a comment...'}
                    maxLength={500}
                    className="flex-1 h-9 rounded-xl border px-3 text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <button
                    type="submit"
                    disabled={postingComment || (Boolean(user) && !commentBody.trim())}
                    className="h-9 px-3 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-45 shrink-0"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    {user ? <Send className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
                  </button>
                </form>
              </div>
            </div>
          ) : tab === 'assets' ? (
            /* ASSETS GALLERY */
            <>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search assets, tags, creators..."
                    className="w-full h-8 pl-8 pr-3 rounded-xl border text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'newest' | 'likes')}
                  className="h-8 px-2.5 rounded-xl border text-[11px] outline-none cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="newest">Newest</option>
                  <option value="likes">Most Liked</option>
                </select>
              </div>

              <div className="flex items-center gap-1 overflow-x-auto studio-scroll pb-0.5">
                {(['all', 'ai', ...ALLOWED_CATEGORIES] as const).map((cat) => {
                  const active = categoryFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className="h-6 px-2.5 rounded-lg border text-[10px] font-medium capitalize whitespace-nowrap shrink-0 cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                        color: active ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {cat === 'ai' ? 'AI Creations' : cat}
                    </button>
                  );
                })}
                {authorFilter && (
                  <button
                    type="button"
                    onClick={() => setAuthorFilter(null)}
                    className="h-6 px-2 rounded-lg border text-[10px] flex items-center gap-1 cursor-pointer shrink-0"
                    style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                  >
                    Filtered by creator <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>

              {loadingFeed ? (
                <div className="flex-1 flex items-center justify-center gap-2 py-12 text-xs" style={{ color: 'var(--text-muted)' }}>
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading community assets...
                </div>
              ) : filteredAssets.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-12 gap-2">
                  <Globe className="w-8 h-8 opacity-35" />
                  <p className="text-xs font-semibold">No shared assets yet</p>
                  <p className="text-[11px] max-w-xs" style={{ color: 'var(--text-muted)' }}>
                    Be the first to publish your 3D creation — or generate something wild with AI and share it here!
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('publish')}
                    className="mt-1 h-8 px-3.5 rounded-xl text-[11px] font-semibold cursor-pointer hover:brightness-110"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    Publish Current Scene
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {filteredAssets.map((asset) => (
                    <div
                      key={asset.id}
                      className="rounded-2xl border overflow-hidden flex flex-col group"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
                    >
                      <button
                        type="button"
                        onClick={() => void openAssetDetail(asset)}
                        className="relative h-32 w-full cursor-pointer overflow-hidden"
                      >
                        <BlueprintPreview parts={asset.parts} accentColor={asset.accentColor} className="w-full h-full" />
                        {asset.source === 'ai' && (
                          <span
                            className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md text-[9px] font-bold flex items-center gap-0.5"
                            style={{ backgroundColor: 'var(--hud-bg)', color: 'var(--accent)' }}
                          >
                            <Sparkles className="w-2.5 h-2.5" /> AI
                          </span>
                        )}
                      </button>

                      <div className="p-2.5 flex flex-col gap-1.5 flex-1">
                        <button
                          type="button"
                          onClick={() => void openAssetDetail(asset)}
                          className="text-left cursor-pointer"
                        >
                          <h3 className="text-[11px] font-bold truncate group-hover:underline">{asset.title}</h3>
                          <p className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                            by {asset.authorName} · {asset.partCount} parts
                          </p>
                        </button>

                        <div className="flex items-center justify-between pt-1 mt-auto">
                          <div className="flex items-center gap-2 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            <button
                              type="button"
                              onClick={() => void handleToggleLike(asset)}
                              className="flex items-center gap-0.5 cursor-pointer hover:opacity-80"
                              style={{ color: likedMap[asset.id] ? 'var(--accent)' : 'var(--text-muted)' }}
                            >
                              <Heart className="w-3 h-3" fill={likedMap[asset.id] ? 'currentColor' : 'none'} />
                              {asset.likeCount}
                            </button>
                            <button
                              type="button"
                              onClick={() => void openAssetDetail(asset)}
                              className="flex items-center gap-0.5 cursor-pointer hover:opacity-80"
                            >
                              <MessageSquare className="w-3 h-3" />
                              {asset.commentCount}
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleLoadIntoViewport(asset, false)}
                            className="h-6 px-2 rounded-lg text-[10px] font-semibold cursor-pointer hover:brightness-110"
                            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                          >
                            Load
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : tab === 'people' ? (
            /* CREATORS / PEOPLE DIRECTORY */
            <>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Find creators by name or handle..."
                  className="w-full h-8 pl-8 pr-3 rounded-xl border text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              {loadingFeed ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs" style={{ color: 'var(--text-muted)' }}>
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading creators...
                </div>
              ) : filteredProfiles.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-12 gap-2">
                  <Users className="w-8 h-8 opacity-35" />
                  <p className="text-xs font-semibold">No creators yet</p>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Sign in with Google to create your public creator card.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredProfiles.map((p) => {
                    const isMe = user?.uid === p.uid;
                    const isFollowing = Boolean(followMap[p.uid]);
                    return (
                      <div
                        key={p.uid}
                        className="rounded-2xl border p-3 flex items-start gap-2.5"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
                      >
                        <div
                          className="w-10 h-10 rounded-full text-sm font-bold flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: p.avatarColor }}
                        >
                          {p.displayName.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-bold truncate">{p.displayName}</p>
                              <p className="text-[10px] font-mono truncate" style={{ color: 'var(--text-muted)' }}>
                                @{p.handle}
                              </p>
                            </div>
                            {!isMe && (
                              <button
                                type="button"
                                onClick={() => void handleToggleFollow(p)}
                                className="h-7 px-2 rounded-lg border text-[10px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                                style={{
                                  borderColor: isFollowing ? 'var(--accent)' : 'var(--border-strong)',
                                  color: isFollowing ? 'var(--accent)' : 'var(--text-primary)',
                                }}
                              >
                                {isFollowing ? <UserCheck className="w-3 h-3" /> : <UserPlus className="w-3 h-3" />}
                                {isFollowing ? 'Following' : 'Follow'}
                              </button>
                            )}
                          </div>
                          <p className="text-[10.5px] leading-snug mt-1 line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                            {p.bio || 'MeshBridge creator'}
                          </p>
                          <div className="flex items-center gap-3 mt-2 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            <button
                              type="button"
                              onClick={() => { setAuthorFilter(p.uid); setTab('assets'); }}
                              className="cursor-pointer hover:underline"
                              style={{ color: 'var(--accent)' }}
                            >
                              {p.assetCount} assets
                            </button>
                            <span>{p.followerCount} followers</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : tab === 'publish' ? (
            /* PUBLISH ASSET */
            <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-3.5">
              <div className="flex flex-col gap-2">
                <BlueprintPreview
                  parts={draftPreview.parts}
                  accentColor={draftPreview.accentColor}
                  className="h-44 rounded-2xl border"
                />
                <div className="text-[10px] font-mono text-center" style={{ color: 'var(--text-muted)' }}>
                  {draftPreview.parts.length} parts ready to share
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                {!user && (
                  <div
                    className="rounded-xl border p-2.5 flex items-center justify-between gap-2"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--accent)' }}
                  >
                    <span className="text-[11px]">Sign in with Google to publish your asset.</span>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void handleSignIn()}
                      className="h-7 px-2.5 rounded-lg text-[10px] font-semibold cursor-pointer shrink-0"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                    >
                      Sign In
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Asset details
                  </span>
                  <button
                    type="button"
                    disabled={aiFillingMeta || draftPreview.parts.length === 0}
                    onClick={() => void handleAutoFillMeta()}
                    className="h-7 px-2.5 rounded-lg border text-[10px] font-semibold flex items-center gap-1 cursor-pointer studio-btn-hover disabled:opacity-45"
                    style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                  >
                    {aiFillingMeta ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                    AI Write
                  </button>
                </div>

                <input
                  value={pubTitle}
                  onChange={(e) => setPubTitle(e.target.value)}
                  placeholder="Asset title (e.g. Low-Poly Lighthouse)"
                  maxLength={80}
                  className="h-9 rounded-xl border px-3 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                />
                <textarea
                  value={pubDesc}
                  onChange={(e) => setPubDesc(e.target.value)}
                  placeholder="Short description or tips for remixers..."
                  rows={3}
                  maxLength={400}
                  className="rounded-xl border px-3 py-2 text-xs resize-none outline-none"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={pubCategory}
                    onChange={(e) => setPubCategory(e.target.value as AssetCategory)}
                    className="h-8 px-2.5 rounded-xl border text-[11px] capitalize outline-none"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {ALLOWED_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <input
                    value={pubTags}
                    onChange={(e) => setPubTags(e.target.value)}
                    placeholder="Tags: robot, cute, sci-fi"
                    className="h-8 rounded-xl border px-2.5 text-[11px] outline-none"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>

                <button
                  type="button"
                  disabled={publishing || draftPreview.parts.length === 0}
                  onClick={() => void handlePublish()}
                  className="h-9 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110 disabled:opacity-45"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  {user ? 'Publish to Community' : 'Sign In & Publish'}
                </button>
              </div>
            </div>
          ) : (
            /* PROFILE TAB */
            <div className="max-w-md flex flex-col gap-3">
              {user && myProfile ? (
                <>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-11 h-11 rounded-full text-base font-bold flex items-center justify-center text-white"
                        style={{ backgroundColor: profColor }}
                      >
                        {(profName || myProfile.displayName).charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="text-xs font-bold">{myProfile.displayName}</p>
                        <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {myProfile.assetCount} assets · {myProfile.followerCount} followers
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => { void signOutUser(); setTab('assets'); }}
                      className="h-7 px-2.5 rounded-lg border text-[10px] font-medium flex items-center gap-1 cursor-pointer studio-btn-hover"
                      style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
                    >
                      <LogOut className="w-3 h-3" /> Sign Out
                    </button>
                  </div>

                  <input
                    value={profName}
                    onChange={(e) => setProfName(e.target.value)}
                    placeholder="Display name"
                    maxLength={60}
                    className="h-9 rounded-xl border px-3 text-xs outline-none"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                  />
                  <input
                    value={profHandle}
                    onChange={(e) => setProfHandle(e.target.value)}
                    placeholder="Handle (letters, numbers, _)"
                    maxLength={32}
                    className="h-9 rounded-xl border px-3 text-xs font-mono outline-none"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                  />
                  <textarea
                    value={profBio}
                    onChange={(e) => setProfBio(e.target.value)}
                    placeholder="Short bio about what you love building..."
                    rows={3}
                    maxLength={240}
                    className="rounded-xl border px-3 py-2 text-xs resize-none outline-none"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                  />
                  <div className="flex items-center gap-2">
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Badge color:</span>
                    {AVATAR_COLORS.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setProfColor(col)}
                        className="w-6 h-6 rounded-full cursor-pointer border-2 transition-transform active:scale-90"
                        style={{
                          backgroundColor: col,
                          borderColor: profColor === col ? 'var(--text-primary)' : 'transparent',
                        }}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={savingProfile}
                    onClick={() => void handleSaveProfile()}
                    className="h-9 rounded-xl text-xs font-semibold cursor-pointer hover:brightness-110 disabled:opacity-45"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    {savingProfile ? 'Saving...' : 'Save Profile'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  className="h-9 px-4 rounded-xl text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  Sign In with Google
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
