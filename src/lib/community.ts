import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import {
  type AssetBlueprint,
  type AssetCategory,
  type BlueprintPart,
  estimateBlueprintTriangles,
  MAX_BLUEPRINT_PARTS,
  sanitizeBlueprintPart,
} from './blueprint';

export interface PublicProfile {
  uid: string;
  displayName: string;
  handle: string;
  bio: string;
  avatarColor: string;
  photoUrl?: string;
  isPublic: boolean;
  assetCount: number;
  followerCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CommunityAsset {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarColor: string;
  title: string;
  description: string;
  category: AssetCategory;
  source: 'manual' | 'ai';
  tags: string[];
  parts: BlueprintPart[];
  partCount: number;
  triangleEstimate: number;
  accentColor: string;
  visibility: 'public';
  likeCount: number;
  commentCount: number;
  remixCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AssetComment {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarColor: string;
  assetId: string;
  body: string;
  createdAt?: Timestamp;
}

const AVATAR_PALETTE = ['#e87a2a', '#3b82f6', '#10b981', '#a855f7', '#ec4899', '#14b8a6', '#f59e0b'];

function pickAvatarColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return AVATAR_PALETTE[h % AVATAR_PALETTE.length];
}

function makeHandle(name: string, uid: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20);
  const suffix = uid.slice(0, 5).toLowerCase().replace(/[^a-z0-9]/g, 'x');
  const combined = cleaned ? `${cleaned}_${suffix}` : `creator_${suffix}`;
  return combined.slice(0, 32);
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  await ensureUserProfile(cred.user);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfile(user: User): Promise<PublicProfile> {
  const profilePath = `profiles/${user.uid}`;
  const privatePath = `users_private/${user.uid}`;
  try {
    const profileRef = doc(db, 'profiles', user.uid);
    const snap = await getDoc(profileRef);
    if (snap.exists()) {
      return snap.data() as PublicProfile;
    }

    const displayName = (user.displayName || user.email?.split('@')[0] || 'Creator').trim().slice(0, 60);
    const handle = makeHandle(displayName, user.uid);
    const avatarColor = pickAvatarColor(user.uid);
    const photoUrl = user.photoURL && user.photoURL.startsWith('https://') ? user.photoURL.slice(0, 500) : '';

    const batch = writeBatch(db);
    const publicData: Record<string, unknown> = {
      uid: user.uid,
      displayName,
      handle,
      bio: 'Building 3D worlds in MeshBridge.',
      avatarColor,
      photoUrl,
      isPublic: true,
      assetCount: 0,
      followerCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(profileRef, publicData);

    if (user.email) {
      batch.set(doc(db, 'users_private', user.uid), {
        uid: user.uid,
        email: user.email.slice(0, 254),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    return {
      uid: user.uid,
      displayName,
      handle,
      bio: 'Building 3D worlds in MeshBridge.',
      avatarColor,
      photoUrl,
      isPublic: true,
      assetCount: 0,
      followerCount: 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${profilePath} | ${privatePath}`);
  }
}

export async function updateMyProfile(
  uid: string,
  patch: { displayName: string; handle: string; bio: string; avatarColor: string }
): Promise<void> {
  const path = `profiles/${uid}`;
  const cleanHandle = patch.handle.trim().toLowerCase().replace(/[^a-z0-9_\-]/g, '').slice(0, 32);
  const cleanName = patch.displayName.trim().slice(0, 60);
  const cleanBio = patch.bio.trim().slice(0, 240);
  const cleanColor = /^#[0-9a-fA-F]{6}$/.test(patch.avatarColor) ? patch.avatarColor.toLowerCase() : '#e87a2a';

  if (cleanName.length < 1 || cleanHandle.length < 2) {
    throw new Error('Display name and handle (min 2 letters/numbers) are required.');
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'profiles', uid), {
      displayName: cleanName,
      handle: cleanHandle,
      bio: cleanBio,
      avatarColor: cleanColor,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchPublicProfiles(maxCount = 30): Promise<PublicProfile[]> {
  const path = 'profiles';
  try {
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      orderBy('assetCount', 'desc'),
      limit(Math.min(50, maxCount))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PublicProfile);
  } catch (error) {
    // Fallback without orderBy if composite index is still building
    try {
      const qFallback = query(
        collection(db, path),
        where('isPublic', '==', true),
        limit(Math.min(50, maxCount))
      );
      const snap = await getDocs(qFallback);
      return snap.docs
        .map((d) => d.data() as PublicProfile)
        .sort((a, b) => (b.assetCount || 0) - (a.assetCount || 0));
    } catch (inner) {
      handleFirestoreError(inner, OperationType.LIST, path);
    }
  }
}

export async function fetchCommunityAssets(maxCount = 40): Promise<CommunityAsset[]> {
  const path = 'assets';
  try {
    const q = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      orderBy('createdAt', 'desc'),
      limit(Math.min(60, maxCount))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CommunityAsset);
  } catch {
    try {
      const qFallback = query(
        collection(db, path),
        where('visibility', '==', 'public'),
        limit(Math.min(60, maxCount))
      );
      const snap = await getDocs(qFallback);
      return snap.docs
        .map((d) => d.data() as CommunityAsset)
        .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
    } catch (inner) {
      handleFirestoreError(inner, OperationType.LIST, path);
    }
  }
}

export async function publishCommunityAsset(
  user: User,
  profile: PublicProfile,
  blueprint: AssetBlueprint
): Promise<CommunityAsset> {
  const assetId = makeDocId('asset');
  const assetPath = `assets/${assetId}`;

  const cleanParts = blueprint.parts
    .slice(0, MAX_BLUEPRINT_PARTS)
    .map((p, i) => sanitizeBlueprintPart(p, i))
    .filter((p): p is BlueprintPart => p !== null);

  if (cleanParts.length === 0) {
    throw new Error('Add at least one visible mesh object before publishing.');
  }

  const title = blueprint.title.trim().slice(0, 80) || 'Untitled Creation';
  const description = blueprint.description.trim().slice(0, 400);
  const tags = blueprint.tags
    .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9\-]/g, '').slice(0, 24))
    .filter(Boolean)
    .slice(0, 8);
  const accentColor = /^#[0-9a-fA-F]{6}$/.test(blueprint.accentColor)
    ? blueprint.accentColor.toLowerCase()
    : cleanParts[0].color;
  const triangleEstimate = Math.max(1, Math.min(500000, Math.round(estimateBlueprintTriangles(cleanParts))));

  const payload = {
    id: assetId,
    authorId: user.uid,
    authorName: profile.displayName.slice(0, 60),
    authorAvatarColor: /^#[0-9a-fA-F]{6}$/.test(profile.avatarColor) ? profile.avatarColor.toLowerCase() : '#e87a2a',
    title,
    description,
    category: blueprint.category,
    source: blueprint.source,
    tags,
    parts: cleanParts,
    partCount: cleanParts.length,
    triangleEstimate,
    accentColor,
    visibility: 'public' as const,
    likeCount: 0,
    commentCount: 0,
    remixCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'assets', assetId), payload);
    batch.update(doc(db, 'profiles', user.uid), {
      assetCount: increment(1),
      lastAssetId: assetId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      ...payload,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, assetPath);
  }
}

export async function deleteCommunityAsset(assetId: string, authorId: string): Promise<void> {
  const path = `assets/${assetId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'assets', assetId));
    batch.update(doc(db, 'profiles', authorId), {
      assetCount: increment(-1),
      lastAssetId: assetId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function checkAssetLiked(assetId: string, uid: string): Promise<boolean> {
  const path = `assets/${assetId}/likes/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'assets', assetId, 'likes', uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function toggleAssetLike(assetId: string, uid: string, currentlyLiked: boolean): Promise<boolean> {
  const likePath = `assets/${assetId}/likes/${uid}`;
  try {
    const batch = writeBatch(db);
    const likeRef = doc(db, 'assets', assetId, 'likes', uid);
    const assetRef = doc(db, 'assets', assetId);
    if (currentlyLiked) {
      batch.delete(likeRef);
      batch.update(assetRef, {
        likeCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(likeRef, {
        userId: uid,
        assetId,
        createdAt: serverTimestamp(),
      });
      batch.update(assetRef, {
        likeCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return !currentlyLiked;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, likePath);
  }
}

export async function incrementAssetRemix(assetId: string): Promise<void> {
  const path = `assets/${assetId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'assets', assetId), {
      remixCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch {
    // Non-blocking analytics counter
  }
}

export async function fetchAssetComments(assetId: string): Promise<AssetComment[]> {
  const path = `assets/${assetId}/comments`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssetComment, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addAssetComment(
  assetId: string,
  user: User,
  profile: PublicProfile,
  body: string
): Promise<AssetComment> {
  const commentId = makeDocId('cmt');
  const path = `assets/${assetId}/comments/${commentId}`;
  const cleanBody = body.trim().slice(0, 500);
  if (!cleanBody) {
    throw new Error('Comment cannot be empty.');
  }

  const payload = {
    authorId: user.uid,
    authorName: profile.displayName.slice(0, 60),
    authorAvatarColor: /^#[0-9a-fA-F]{6}$/.test(profile.avatarColor) ? profile.avatarColor.toLowerCase() : '#e87a2a',
    assetId,
    body: cleanBody,
    createdAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'assets', assetId, 'comments', commentId), payload);
    batch.update(doc(db, 'assets', assetId), {
      commentCount: increment(1),
      lastCommentId: commentId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      id: commentId,
      ...payload,
      createdAt: Timestamp.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAssetComment(assetId: string, commentId: string): Promise<void> {
  const path = `assets/${assetId}/comments/${commentId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'assets', assetId, 'comments', commentId));
    batch.update(doc(db, 'assets', assetId), {
      commentCount: increment(-1),
      lastCommentId: commentId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function checkIsFollowing(targetUserId: string, followerId: string): Promise<boolean> {
  if (targetUserId === followerId) return false;
  const path = `profiles/${targetUserId}/follows/${followerId}`;
  try {
    const snap = await getDoc(doc(db, 'profiles', targetUserId, 'follows', followerId));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function toggleFollowCreator(
  targetUserId: string,
  followerId: string,
  currentlyFollowing: boolean
): Promise<boolean> {
  if (targetUserId === followerId) return false;
  const path = `profiles/${targetUserId}/follows/${followerId}`;
  try {
    const batch = writeBatch(db);
    const followRef = doc(db, 'profiles', targetUserId, 'follows', followerId);
    const targetRef = doc(db, 'profiles', targetUserId);
    if (currentlyFollowing) {
      batch.delete(followRef);
      batch.update(targetRef, {
        followerCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(followRef, {
        followerId,
        targetUserId,
        createdAt: serverTimestamp(),
      });
      batch.update(targetRef, {
        followerCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return !currentlyFollowing;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
