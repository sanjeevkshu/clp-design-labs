import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  BOOTSTRAP_CURATOR_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  FIELD_LIMITS,
  inferEmbedProvider,
  sanitizeString,
  type EmbedProvider,
  type MediaCollection,
  type MediaItem,
  type MediaType,
  type ModerationStatus,
  type StorybookPage,
  type StudioSettings,
  type UserProfile,
  type UserRole,
} from '../types/media';
import { STARTER_COLLECTIONS, STARTER_MEDIA_ITEMS } from '../data/curatedShowcase';

export interface MediaSubmissionInput {
  title: string;
  authorName?: string;
  mediaType: MediaType;
  mediaUrl: string;
  thumbnailUrl?: string;
  embedProvider?: EmbedProvider;
  externalId?: string;
  altText: string;
  collectionId?: string;
  poemTitle?: string;
  poemBody?: string;
  artistNotes?: string;
  storybookPages?: StorybookPage[];
  mediumLabel?: string;
  dimensionsOrDuration?: string;
  yearCreated?: string;
  tags?: string[];
  rightsNotice: string;
  watermarkEnabled: boolean;
  isLiveNow?: boolean;
  publishImmediately?: boolean;
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function buildValidatedPayload(
  input: MediaSubmissionInput,
  authorId: string,
  authorName: string,
  status: ModerationStatus,
  isCreate: boolean,
  allowAuthorNameUpdate = false
) {
  const cleanedTags = (input.tags || [])
    .map((t) => sanitizeString(t, 40))
    .filter(Boolean)
    .slice(0, FIELD_LIMITS.tagsMax);

  const cleanedPages = (input.storybookPages || [])
    .slice(0, FIELD_LIMITS.storybookPagesMax)
    .map((p, idx) => ({
      pageNumber: idx + 1,
      imageUrl: sanitizeString(p.imageUrl, FIELD_LIMITS.mediaUrlMax),
      caption: sanitizeString(p.caption || '', 240),
      stanza: sanitizeString(p.stanza || '', 1500),
    }))
    .filter((p) => p.imageUrl.length > 0);

  const mediaUrl = sanitizeString(input.mediaUrl, FIELD_LIMITS.mediaUrlMax);
  const embedProvider = input.embedProvider || inferEmbedProvider(mediaUrl);

  const payload: Record<string, unknown> = {
    title: sanitizeString(input.title, FIELD_LIMITS.titleMax) || 'Untitled Work',
    mediaType: input.mediaType,
    mediaUrl,
    thumbnailUrl: sanitizeString(input.thumbnailUrl || '', FIELD_LIMITS.thumbnailUrlMax),
    embedProvider,
    externalId: sanitizeString(input.externalId || '', FIELD_LIMITS.externalIdMax),
    altText:
      sanitizeString(input.altText, FIELD_LIMITS.altTextMax).length >= FIELD_LIMITS.altTextMin
        ? sanitizeString(input.altText, FIELD_LIMITS.altTextMax)
        : `Artwork titled ${sanitizeString(input.title, 100) || 'Untitled'}`,
    collectionId: sanitizeString(input.collectionId || '', FIELD_LIMITS.collectionIdMax),
    poemTitle: sanitizeString(input.poemTitle || '', FIELD_LIMITS.poemTitleMax),
    poemBody: sanitizeString(input.poemBody || '', FIELD_LIMITS.poemBodyMax),
    artistNotes: sanitizeString(input.artistNotes || '', FIELD_LIMITS.artistNotesMax),
    storybookPages: cleanedPages,
    mediumLabel: sanitizeString(input.mediumLabel || '', FIELD_LIMITS.mediumLabelMax),
    dimensionsOrDuration: sanitizeString(
      input.dimensionsOrDuration || '',
      FIELD_LIMITS.dimensionsMax
    ),
    yearCreated: sanitizeString(
      input.yearCreated || new Date().getFullYear().toString(),
      FIELD_LIMITS.yearCreatedMax
    ),
    tags: cleanedTags,
    rightsNotice:
      sanitizeString(input.rightsNotice, FIELD_LIMITS.rightsNoticeMax) ||
      '© CLP Design Labs · All Rights Reserved',
    watermarkEnabled: Boolean(input.watermarkEnabled),
    isLiveNow: Boolean(input.isLiveNow),
    status,
    updatedAt: serverTimestamp(),
  };

  const resolvedAuthorName =
    sanitizeString(input.authorName || authorName, FIELD_LIMITS.authorNameMax) || 'Unknown';

  if (isCreate) {
    payload.authorId = authorId;
    payload.authorName = resolvedAuthorName;
    payload.moderationNote = '';
    payload.moderatedBy = '';
    payload.createdAt = serverTimestamp();
  } else if (allowAuthorNameUpdate && input.authorName?.trim()) {
    payload.authorName = resolvedAuthorName;
  }

  return payload;
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existingData = snap.data() as UserProfile;
      // Ensure bootstrap owner is recognized as curator in client UI
      if (user.email === BOOTSTRAP_CURATOR_EMAIL && existingData.role !== 'curator') {
        return { ...existingData, role: 'curator' };
      }
      return existingData;
    }

    const assignedRole: UserRole =
      user.email === BOOTSTRAP_CURATOR_EMAIL && user.emailVerified ? 'curator' : 'collaborator';

    const newProfile = {
      uid: user.uid,
      displayName: sanitizeString(user.displayName || user.email?.split('@')[0] || 'Artist', 100),
      email: sanitizeString(user.email || '', 254),
      photoURL: sanitizeString(user.photoURL || '', 1000),
      role: assignedRole,
      bio: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, newProfile);
    return {
      ...newProfile,
      role: assignedRole,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPublicStudioSettings(): Promise<StudioSettings | null> {
  const path = 'studio_settings/public_profile';
  try {
    const snap = await getDoc(doc(db, 'studio_settings', 'public_profile'));
    if (!snap.exists()) return null;
    return snap.data() as StudioSettings;
  } catch {
    return null;
  }
}

export async function saveStudioSettings(
  settings: Omit<StudioSettings, 'updatedAt' | 'updatedBy'>,
  curatorUid: string
): Promise<void> {
  const path = 'studio_settings/public_profile';
  try {
    await setDoc(doc(db, 'studio_settings', 'public_profile'), {
      studioName: sanitizeString(settings.studioName, FIELD_LIMITS.studioNameMax) || 'CLP Design Labs',
      artistName: sanitizeString(settings.artistName, FIELD_LIMITS.artistNameMax) || 'Studio Artist',
      artistTagline: sanitizeString(settings.artistTagline || '', FIELD_LIMITS.artistTaglineMax),
      watermarkLabel:
        sanitizeString(settings.watermarkLabel, FIELD_LIMITS.watermarkLabelMax) ||
        '© CLP Design Labs · Protected Original',
      defaultThemeId: settings.defaultThemeId,
      updatedBy: curatorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPublicCollections(): Promise<MediaCollection[]> {
  const path = 'collections';
  try {
    const q = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MediaCollection, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createMediaCollection(
  input: {
    title: string;
    description?: string;
    coverUrl?: string;
    sourceType: 'manual' | 'google_drive';
    driveFolderId?: string;
  },
  authorId: string
): Promise<MediaCollection> {
  const id = makeDocId('col');
  const path = `collections/${id}`;
  try {
    const docData = {
      title: sanitizeString(input.title, 120) || 'Untitled Collection',
      description: sanitizeString(input.description || '', 600),
      coverUrl: sanitizeString(input.coverUrl || '', 2000),
      sourceType: input.sourceType,
      driveFolderId: sanitizeString(input.driveFolderId || '', 256),
      visibility: 'public' as const,
      authorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'collections', id), docData);
    return { id, ...docData };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeApprovedMedia(
  onData: (items: MediaItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'media_items';
  const q = query(collection(db, path), where('status', '==', 'approved'), limit(250));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MediaItem, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export function subscribeMySubmissions(
  uid: string,
  onData: (items: MediaItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'media_items';
  const q = query(collection(db, path), where('authorId', '==', uid), limit(60));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MediaItem, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export function subscribeModerationQueue(
  onData: (items: MediaItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'media_items';
  const q = query(
    collection(db, path),
    where('status', 'in', ['pending', 'revision_requested']),
    limit(60)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MediaItem, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function submitMediaItem(
  input: MediaSubmissionInput,
  user: User,
  isCurator: boolean
): Promise<string> {
  const id = makeDocId('work');
  const path = `media_items/${id}`;
  const status: ModerationStatus = isCurator && input.publishImmediately ? 'approved' : 'pending';
  const payload = buildValidatedPayload(
    input,
    user.uid,
    user.displayName || user.email?.split('@')[0] || 'Contributor',
    status,
    true
  );

  try {
    await setDoc(doc(db, 'media_items', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Deterministic upsert for Google Drive synced media items (`drive_<fileId>`).
 * Updates existing records cleanly when curators run on-demand sync (avoiding duplicates
 * with the scheduled GitHub Actions sync workflow), and falls back to create for new items.
 */
export async function upsertDriveMediaItem(
  docId: string,
  input: MediaSubmissionInput,
  user: User,
  isCurator: boolean
): Promise<{ id: string; action: 'created' | 'updated' | 'unchanged' }> {
  const safeId = docId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `media_items/${safeId}`;
  const ref = doc(db, 'media_items', safeId);
  const status: ModerationStatus = isCurator && input.publishImmediately ? 'approved' : 'pending';

  try {
    let existingData: Partial<MediaItem> | null = null;
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        existingData = snap.data() as Partial<MediaItem>;
      }
    } catch {
      // Non-curators may not have read access to another author's unapproved doc
      existingData = null;
    }

    if (existingData) {
      const isOwnEditableSubmission =
        existingData.authorId === user.uid &&
        (existingData.status === 'pending' || existingData.status === 'revision_requested');

      if (isCurator || isOwnEditableSubmission) {
        const mergedInput: MediaSubmissionInput = {
          ...input,
          collectionId:
            input.collectionId !== undefined && input.collectionId !== ''
              ? input.collectionId
              : existingData.collectionId || '',
        };
        const updatePayload = buildValidatedPayload(
          mergedInput,
          user.uid,
          user.displayName || user.email?.split('@')[0] || 'Contributor',
          isCurator ? status : 'pending',
          false,
          isCurator
        );
        await updateDoc(ref, updatePayload);
        return { id: safeId, action: 'updated' };
      }

      // Already synced and locked (e.g. approved by curator or GitHub Actions) — never duplicate!
      return { id: safeId, action: 'unchanged' };
    }

    const createPayload = buildValidatedPayload(
      input,
      user.uid,
      user.displayName || user.email?.split('@')[0] || 'Contributor',
      status,
      true
    );
    await setDoc(ref, createPayload);
    return { id: safeId, action: 'created' };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function reviseMediaItem(
  id: string,
  input: MediaSubmissionInput,
  user: User,
  isCurator: boolean
): Promise<void> {
  const path = `media_items/${id}`;
  const nextStatus: ModerationStatus =
    isCurator && input.publishImmediately ? 'approved' : 'pending';
  const payload = buildValidatedPayload(
    input,
    user.uid,
    user.displayName || user.email?.split('@')[0] || 'Contributor',
    nextStatus,
    false
  );

  try {
    await updateDoc(doc(db, 'media_items', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function moderateMediaItem(
  id: string,
  status: ModerationStatus,
  moderationNote: string,
  curatorUid: string
): Promise<void> {
  const path = `media_items/${id}`;
  try {
    await updateDoc(doc(db, 'media_items', id), {
      status,
      moderationNote: sanitizeString(moderationNote, FIELD_LIMITS.moderationNoteMax),
      moderatedBy: curatorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMediaItem(id: string): Promise<void> {
  const path = `media_items/${id}`;
  try {
    await deleteDoc(doc(db, 'media_items', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAllUsersForCurator(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateUserRole(targetUid: string, role: UserRole): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function seedStarterExhibitionToFirestore(user: User): Promise<number> {
  const path = 'media_items';
  try {
    const batch = writeBatch(db);
    for (const col of STARTER_COLLECTIONS) {
      batch.set(doc(db, 'collections', col.id), {
        title: col.title,
        description: col.description || '',
        coverUrl: col.coverUrl || '',
        sourceType: col.sourceType,
        driveFolderId: '',
        visibility: 'public',
        authorId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const item of STARTER_MEDIA_ITEMS) {
      batch.set(doc(db, 'media_items', item.id), {
        title: item.title,
        mediaType: item.mediaType,
        mediaUrl: item.mediaUrl,
        thumbnailUrl: item.thumbnailUrl || '',
        embedProvider: item.embedProvider,
        externalId: '',
        altText: item.altText,
        collectionId: item.collectionId || '',
        poemTitle: item.poemTitle || '',
        poemBody: item.poemBody || '',
        artistNotes: item.artistNotes || '',
        storybookPages: item.storybookPages || [],
        mediumLabel: item.mediumLabel || '',
        dimensionsOrDuration: item.dimensionsOrDuration || '',
        yearCreated: item.yearCreated || '2026',
        tags: item.tags || [],
        rightsNotice: item.rightsNotice,
        watermarkEnabled: item.watermarkEnabled,
        isLiveNow: item.isLiveNow,
        status: 'approved',
        authorId: user.uid,
        authorName: sanitizeString(user.displayName || item.authorName, 120),
        moderationNote: '',
        moderatedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return STARTER_MEDIA_ITEMS.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
