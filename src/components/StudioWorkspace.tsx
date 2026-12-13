import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Edit3,
  FolderPlus,
  LogOut,
  Plus,
  Shield,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  MEDIA_TYPE_LABELS,
  STATUS_LABELS,
  type MediaCollection,
  type MediaItem,
  type StudioSettings,
  type ThemeId,
  type UserProfile,
} from '../types/media';
import {
  createMediaCollection,
  deleteMediaItem,
  fetchAllUsersForCurator,
  moderateMediaItem,
  saveStudioSettings,
  seedStarterExhibitionToFirestore,
  updateUserRole,
} from '../lib/mediaService';
import { THEME_PACKS } from '../data/themes';
import { ProtectedMediaFrame } from './ProtectedMediaFrame';

interface StudioWorkspaceProps {
  user: User | null;
  profile: UserProfile | null;
  isCurator: boolean;
  mySubmissions: MediaItem[];
  moderationQueue: MediaItem[];
  collections: MediaCollection[];
  studioSettings: StudioSettings;
  hasLiveCloudItems: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onOpenComposer: (editing?: MediaItem | null) => void;
  onOpenDriveSync: () => void;
  onInspectItem: (item: MediaItem) => void;
  onRefreshCollections: () => Promise<void>;
  onSettingsUpdated: (next: StudioSettings) => void;
  onNotify: (message: string) => void;
}

type StudioTab = 'submissions' | 'moderation' | 'identity';

export function StudioWorkspace({
  user,
  profile,
  isCurator,
  mySubmissions,
  moderationQueue,
  collections,
  studioSettings,
  hasLiveCloudItems,
  onSignIn,
  onSignOut,
  onOpenComposer,
  onOpenDriveSync,
  onInspectItem,
  onRefreshCollections,
  onSettingsUpdated,
  onNotify,
}: StudioWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>(isCurator ? 'moderation' : 'submissions');
  const [selectedQueueId, setSelectedQueueId] = useState<string | null>(null);
  const [moderationNote, setModerationNote] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  // Confirm delete dialog state (no window.confirm)
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<MediaItem | null>(null);

  // Studio identity & collection creation
  const [studioName, setStudioName] = useState(studioSettings.studioName);
  const [artistName, setArtistName] = useState(studioSettings.artistName);
  const [artistTagline, setArtistTagline] = useState(studioSettings.artistTagline || '');
  const [watermarkLabel, setWatermarkLabel] = useState(studioSettings.watermarkLabel);
  const [defaultThemeId, setDefaultThemeId] = useState<ThemeId>(studioSettings.defaultThemeId);
  const [newColTitle, setNewColTitle] = useState('');
  const [newColDesc, setNewColDesc] = useState('');
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);

  useEffect(() => {
    setStudioName(studioSettings.studioName);
    setArtistName(studioSettings.artistName);
    setArtistTagline(studioSettings.artistTagline || '');
    setWatermarkLabel(studioSettings.watermarkLabel);
    setDefaultThemeId(studioSettings.defaultThemeId);
  }, [studioSettings]);

  useEffect(() => {
    if (isCurator && activeTab === 'identity') {
      void fetchAllUsersForCurator()
        .then(setAllUsers)
        .catch(() => {
          // handled gracefully
        });
    }
  }, [isCurator, activeTab]);

  useEffect(() => {
    if (moderationQueue.length > 0 && !moderationQueue.some((i) => i.id === selectedQueueId)) {
      setSelectedQueueId(moderationQueue[0].id);
      setModerationNote(moderationQueue[0].moderationNote || '');
    } else if (moderationQueue.length === 0) {
      setSelectedQueueId(null);
    }
  }, [moderationQueue, selectedQueueId]);

  if (!user) {
    return (
      <section aria-labelledby="studio-signin-heading" className="py-10 sm:py-16">
        <div
          className="max-w-2xl mx-auto p-6 sm:p-10 border text-center space-y-6"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          <div className="space-y-2">
            <p className="clp-eyebrow mx-auto">
              Studio Collaboration &amp; Moderation
            </p>
            <h2 id="studio-signin-heading" className="clp-h2">
              Sign in to Contribute or Curate
            </h2>
            <p className="clp-body mx-auto" style={{ color: 'var(--clp-muted)' }}>
              Public visitors may freely explore approved illustrations, story books, films, audio
              clips, and live sessions with digital rights protection. Sign in with Google to upload
              new works, attach poetic writeups, sync albums from Google Drive, or review the
              moderation queue.
            </p>
          </div>

          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="inline-flex items-center justify-center gap-3 min-h-[48px] px-6 border text-sm font-medium shadow-xs cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
                borderColor: 'var(--border-strong)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              <svg className="w-4 h-4" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
              <span>Sign in with Google</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  const selectedQueueItem = moderationQueue.find((i) => i.id === selectedQueueId) || null;

  const handleModerate = async (
    item: MediaItem,
    nextStatus: 'approved' | 'revision_requested' | 'archived'
  ) => {
    setBusyAction(true);
    try {
      await moderateMediaItem(item.id, nextStatus, moderationNote, user.uid);
      setModerationNote('');
      onNotify(
        nextStatus === 'approved'
          ? `Approved and published “${item.title}”.`
          : nextStatus === 'revision_requested'
            ? `Requested revision on “${item.title}”.`
            : `Archived “${item.title}”.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Moderation action failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteItem) return;
    setBusyAction(true);
    try {
      await deleteMediaItem(confirmDeleteItem.id);
      onNotify(`Deleted “${confirmDeleteItem.title}”.`);
      setConfirmDeleteItem(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete item.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      await saveStudioSettings(
        {
          studioName,
          artistName,
          artistTagline,
          watermarkLabel,
          defaultThemeId,
        },
        user.uid
      );
      onSettingsUpdated({
        studioName,
        artistName,
        artistTagline,
        watermarkLabel,
        defaultThemeId,
        updatedBy: user.uid,
      });
      onNotify('Studio identity and watermark settings saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColTitle.trim()) return;
    setBusyAction(true);
    try {
      await createMediaCollection(
        {
          title: newColTitle.trim(),
          description: newColDesc.trim(),
          sourceType: 'manual',
        },
        user.uid
      );
      setNewColTitle('');
      setNewColDesc('');
      await onRefreshCollections();
      onNotify(`Created collection “${newColTitle.trim()}”.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create collection.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSeedStarter = async () => {
    setBusyAction(true);
    try {
      const count = await seedStarterExhibitionToFirestore(user);
      await onRefreshCollections();
      onNotify(`Seeded ${count} curated exhibition works into your Firestore database.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to seed starter exhibition.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleRole = async (target: UserProfile) => {
    const nextRole = target.role === 'curator' ? 'collaborator' : 'curator';
    setBusyAction(true);
    try {
      await updateUserRole(target.uid, nextRole);
      setAllUsers((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, role: nextRole } : u))
      );
      onNotify(`Updated ${target.displayName} to ${nextRole}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update role.');
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <section aria-labelledby="studio-heading" className="space-y-6">
      {/* Studio Account Header */}
      <div
        className="p-5 sm:p-6 border flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)',
          borderRadius: 'var(--radius-card)',
        }}
      >
        <div className="space-y-1 min-w-0">
          <div className="clp-eyebrow break-words">
            {isCurator ? 'Curator & Moderator Access' : 'Collaborator Access'} ·{' '}
            <span className="break-all">{user.email}</span>
          </div>
          <h2 id="studio-heading" className="clp-h2 break-words">
            Welcome, {profile?.displayName || user.displayName || 'Artist'}
          </h2>
          <p className="clp-body" style={{ color: 'var(--clp-muted)' }}>
            Upload artworks, connect external streaming URLs, sync Google Drive albums, and manage poetic metadata.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenComposer(null)}
            className="min-h-[44px] px-4 text-xs sm:text-sm font-medium flex items-center gap-2 cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
              borderRadius: 'var(--radius-control)',
            }}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Upload Media</span>
          </button>

          <button
            type="button"
            onClick={onOpenDriveSync}
            className="min-h-[44px] px-4 text-xs sm:text-sm font-medium border flex items-center gap-2 cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              borderRadius: 'var(--radius-control)',
            }}
          >
            <Cloud className="w-4 h-4" aria-hidden="true" />
            <span>Sync Google Drive</span>
          </button>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="min-h-[44px] px-3.5 text-xs sm:text-sm font-medium border flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'transparent',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-muted)',
              borderRadius: 'var(--radius-control)',
            }}
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* One-click seed banner strictly for curator when cloud collection has 0 live docs */}
      {isCurator && !hasLiveCloudItems && (
        <div
          className="p-4 sm:p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--accent)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold">Initialize Your Cloud Exhibition</h3>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Your Firestore catalog is currently empty—visitors are seeing the built-in starter preview.
              Publish the 6 starter works and 3 collections directly to Firestore so you can edit or curate them live.
            </p>
          </div>
          <button
            type="button"
            disabled={busyAction}
            onClick={() => void handleSeedStarter()}
            className="min-h-[44px] px-4 text-xs font-medium flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
              borderRadius: 'var(--radius-control)',
            }}
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>Seed Starter Exhibition</span>
          </button>
        </div>
      )}

      {/* Studio Sub-Navigation Tabs */}
      <div
        className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b"
        style={{ borderColor: 'var(--border-hairline)' }}
        role="tablist"
        aria-label="Studio workspace views"
      >
        {isCurator && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'moderation'}
            onClick={() => setActiveTab('moderation')}
            className="clp-interactive-text min-h-[44px] px-4 text-sm font-medium border-b-2 whitespace-nowrap cursor-pointer"
            style={{
              borderColor: activeTab === 'moderation' ? 'var(--clp-text-accent)' : 'transparent',
            }}
          >
            Moderation Queue ({moderationQueue.length})
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'submissions'}
          onClick={() => setActiveTab('submissions')}
          className="clp-interactive-text min-h-[44px] px-4 text-sm font-medium border-b-2 whitespace-nowrap cursor-pointer"
          style={{
            borderColor: activeTab === 'submissions' ? 'var(--clp-text-accent)' : 'transparent',
          }}
        >
          My Submissions ({mySubmissions.length})
        </button>
        {isCurator && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'identity'}
            onClick={() => setActiveTab('identity')}
            className="clp-interactive-text min-h-[44px] px-4 text-sm font-medium border-b-2 whitespace-nowrap cursor-pointer"
            style={{
              borderColor: activeTab === 'identity' ? 'var(--clp-text-accent)' : 'transparent',
            }}
          >
            Studio Identity, Albums & Roles
          </button>
        )}
      </div>

      {/* TAB 1: CURATOR MODERATION QUEUE (Adaptive Split Desktop / Stacked Mobile) */}
      {isCurator && activeTab === 'moderation' && (
        <div>
          {moderationQueue.length === 0 ? (
            <div
              className="py-12 px-6 text-center border space-y-2"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <CheckCircle2
                className="w-7 h-7 mx-auto"
                style={{ color: 'var(--status-success)' }}
                aria-hidden="true"
              />
              <h3 className="clp-h3 !text-lg">Moderation Queue Clear</h3>
              <p className="clp-muted mx-auto" style={{ color: 'var(--clp-muted)' }}>
                All collaborator submissions have been reviewed. New uploads awaiting approval will appear here in real time.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Queue List */}
              <div className="lg:col-span-5 space-y-2.5">
                {moderationQueue.map((item) => {
                  const active = item.id === selectedQueueItem?.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedQueueId(item.id);
                        setModerationNote(item.moderationNote || '');
                      }}
                      className="w-full text-left p-3.5 border flex items-center gap-3.5 cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                        borderRadius: 'var(--radius-card)',
                      }}
                    >
                      <ProtectedMediaFrame
                        src={item.thumbnailUrl || item.mediaUrl}
                        alt={item.altText}
                        title={item.title}
                        watermarkEnabled={false}
                        motion="static"
                        className="w-16 h-16 rounded shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium truncate">{item.title}</div>
                        <div className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                          {MEDIA_TYPE_LABELS[item.mediaType]} · by {item.authorName}
                        </div>
                        <div
                          className="text-xs font-medium mt-1"
                          style={{
                            color:
                              item.status === 'revision_requested'
                                ? 'var(--status-warning)'
                                : 'var(--clp-text-accent)',
                          }}
                        >
                          {STATUS_LABELS[item.status]}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Inspector Detail */}
              {selectedQueueItem && (
                <div
                  className="lg:col-span-7 p-5 sm:p-6 border space-y-5"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-hairline)',
                    borderRadius: 'var(--radius-card)',
                  }}
                >
                  <div className="flex flex-col sm:flex-row gap-4">
                    <ProtectedMediaFrame
                      key={selectedQueueItem.id}
                      src={selectedQueueItem.thumbnailUrl || selectedQueueItem.mediaUrl}
                      alt={selectedQueueItem.altText}
                      title={selectedQueueItem.title}
                      watermarkEnabled={selectedQueueItem.watermarkEnabled}
                      watermarkLabel={studioSettings.watermarkLabel}
                      motion="reveal"
                      className="w-full sm:w-48 aspect-[4/3] rounded-lg shrink-0"
                    />
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="clp-mono !text-xs" style={{ color: 'var(--clp-muted)' }}>
                        {MEDIA_TYPE_LABELS[selectedQueueItem.mediaType]} · {selectedQueueItem.yearCreated}
                      </div>
                      <h3 className="clp-h3 !text-xl">{selectedQueueItem.title}</h3>
                      <p className="clp-muted !text-xs" style={{ color: 'var(--clp-muted)' }}>
                        Submitted by <strong style={{ color: 'var(--clp-ink)' }}>{selectedQueueItem.authorName}</strong>
                      </p>
                      <p className="clp-muted !text-xs pt-1" style={{ color: 'var(--clp-muted)' }}>
                        <strong style={{ color: 'var(--clp-ink)' }}>WCAG Alt Text:</strong> {selectedQueueItem.altText}
                      </p>
                      <p className="clp-muted !text-xs flex items-center gap-1.5" style={{ color: 'var(--clp-muted)' }}>
                        <Shield className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{selectedQueueItem.rightsNotice}</span>
                      </p>
                    </div>
                  </div>

                  {selectedQueueItem.poemBody && (
                    <div
                      className="p-4 border"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                        borderRadius: 'var(--radius-control)',
                      }}
                    >
                      <div className="clp-eyebrow mb-1.5">
                        Attached Poetic Writeup — {selectedQueueItem.poemTitle || 'Untitled'}
                      </div>
                      <p className="clp-quote !text-sm whitespace-pre-line">
                        {selectedQueueItem.poemBody}
                      </p>
                    </div>
                  )}

                  <div>
                    <label htmlFor="mod-note" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                      Curator Feedback Note (visible to contributor)
                    </label>
                    <textarea
                      id="mod-note"
                      rows={2}
                      value={moderationNote}
                      onChange={(e) => setModerationNote(e.target.value)}
                      placeholder="Optional note on curation, alt text, rights, or poem formatting..."
                      className="w-full p-3 text-sm border resize-y"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                        borderRadius: 'var(--radius-control)',
                      }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-2">
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleModerate(selectedQueueItem, 'approved')}
                      className="min-h-[44px] px-5 text-sm font-medium cursor-pointer disabled:opacity-50"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-contrast)',
                        borderRadius: 'var(--radius-control)',
                      }}
                    >
                      Approve & Publish
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleModerate(selectedQueueItem, 'revision_requested')}
                      className="min-h-[44px] px-4 text-sm font-medium border cursor-pointer disabled:opacity-50"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        borderRadius: 'var(--radius-control)',
                      }}
                    >
                      Request Revision
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleModerate(selectedQueueItem, 'archived')}
                      className="min-h-[44px] px-4 text-sm font-medium border cursor-pointer disabled:opacity-50"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--status-danger)',
                        borderRadius: 'var(--radius-control)',
                      }}
                    >
                      Archive
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectItem(selectedQueueItem)}
                      className="clp-link min-h-[44px] px-3 !text-xs cursor-pointer ml-auto"
                      style={{ color: 'var(--clp-text-accent)' }}
                    >
                      Fullscreen Preview
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MY SUBMISSIONS */}
      {activeTab === 'submissions' && (
        <div className="space-y-3">
          {mySubmissions.length === 0 ? (
            <div
              className="py-12 px-6 text-center border space-y-3"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <h3 className="clp-h3 !text-lg">No submissions yet</h3>
              <p className="clp-muted mx-auto" style={{ color: 'var(--clp-muted)' }}>
                Upload an illustration, video reel, illustrated story book, audio clip, or import directly from Google Drive.
              </p>
              <button
                type="button"
                onClick={() => onOpenComposer(null)}
                className="min-h-[44px] px-5 text-sm font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                Create First Submission
              </button>
            </div>
          ) : (
            mySubmissions.map((item) => {
              const canEdit = isCurator || item.status === 'pending' || item.status === 'revision_requested';
              return (
                <div
                  key={item.id}
                  className="p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-hairline)',
                    borderRadius: 'var(--radius-card)',
                  }}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <ProtectedMediaFrame
                      src={item.thumbnailUrl || item.mediaUrl}
                      alt={item.altText}
                      title={item.title}
                      watermarkEnabled={false}
                      motion="static"
                      className="w-16 h-16 rounded shrink-0"
                    />
                    <div className="min-w-0">
                      <h3 className="clp-h3 !text-base truncate">{item.title}</h3>
                      <div className="clp-mono !text-xs mt-0.5 flex flex-wrap gap-x-2" style={{ color: 'var(--clp-muted)' }}>
                        <span>{MEDIA_TYPE_LABELS[item.mediaType]}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className="font-medium"
                          style={{
                            color:
                              item.status === 'approved'
                                ? 'var(--status-success)'
                                : item.status === 'revision_requested'
                                  ? 'var(--status-warning)'
                                  : 'var(--clp-text-accent)',
                          }}
                        >
                          {STATUS_LABELS[item.status]}
                        </span>
                      </div>
                      {item.moderationNote && (
                        <p className="text-xs mt-1 italic" style={{ color: 'var(--text-secondary)' }}>
                          Curator note: “{item.moderationNote}”
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onInspectItem(item)}
                      className="min-h-[40px] px-3 text-xs font-medium border cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                        borderRadius: 'var(--radius-control)',
                      }}
                    >
                      View
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => onOpenComposer(item)}
                        className="min-h-[40px] px-3 text-xs font-medium border flex items-center gap-1.5 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                          borderRadius: 'var(--radius-control)',
                        }}
                      >
                        <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteItem(item)}
                        aria-label={`Delete ${item.title}`}
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center border cursor-pointer"
                        style={{
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--status-danger)',
                          borderRadius: 'var(--radius-control)',
                        }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: STUDIO IDENTITY, COLLECTIONS & ROLES (CURATOR ONLY) */}
      {isCurator && activeTab === 'identity' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Studio Branding Form */}
          <form
            onSubmit={handleSaveIdentity}
            className="p-5 sm:p-6 border space-y-4"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
              borderRadius: 'var(--radius-card)',
            }}
          >
            <h3 className="clp-h3 !text-lg">Studio Identity &amp; Default Protection</h3>
            <div>
              <label htmlFor="studio-name-input" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                Hub Brand Title
              </label>
              <input
                id="studio-name-input"
                type="text"
                maxLength={80}
                value={studioName}
                onChange={(e) => setStudioName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-sm border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              />
            </div>
            <div>
              <label htmlFor="artist-name-input" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                Featured Artist Name
              </label>
              <input
                id="artist-name-input"
                type="text"
                maxLength={100}
                value={artistName}
                onChange={(e) => setArtistName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-sm border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              />
            </div>
            <div>
              <label htmlFor="artist-tagline-input" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                Exhibition Statement
              </label>
              <textarea
                id="artist-tagline-input"
                rows={2}
                maxLength={280}
                value={artistTagline}
                onChange={(e) => setArtistTagline(e.target.value)}
                className="w-full p-3 text-sm border resize-y"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              />
            </div>
            <div>
              <label htmlFor="watermark-input" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                Public Digital Rights Watermark Label
              </label>
              <input
                id="watermark-input"
                type="text"
                maxLength={100}
                value={watermarkLabel}
                onChange={(e) => setWatermarkLabel(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-sm border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              />
            </div>
            <div>
              <label htmlFor="default-theme-select" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                Default Visitor Theme Pack
              </label>
              <select
                id="default-theme-select"
                value={defaultThemeId}
                onChange={(e) => setDefaultThemeId(e.target.value as ThemeId)}
                className="w-full min-h-[44px] px-3 text-sm border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                {THEME_PACKS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={busyAction}
              className="min-h-[44px] px-5 text-sm font-medium cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              Save Studio Settings
            </button>
          </form>

          {/* Collections & Collaborator Roles */}
          <div className="space-y-6">
            <form
              onSubmit={handleCreateCollection}
              className="p-5 sm:p-6 border space-y-3"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <h3 className="clp-h3 !text-lg flex items-center gap-2">
                <FolderPlus className="w-4 h-4" aria-hidden="true" />
                <span>Create Curated Album</span>
              </h3>
              <input
                type="text"
                required
                maxLength={120}
                value={newColTitle}
                onChange={(e) => setNewColTitle(e.target.value)}
                placeholder="Collection title (e.g., Monsoon Ink Studies)"
                className="w-full min-h-[44px] px-3.5 text-sm border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              />
              <input
                type="text"
                maxLength={600}
                value={newColDesc}
                onChange={(e) => setNewColDesc(e.target.value)}
                placeholder="Brief curatorial description"
                className="w-full min-h-[44px] px-3.5 text-sm border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              />
              <button
                type="submit"
                disabled={busyAction}
                className="min-h-[42px] px-4 text-xs font-medium border cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                Add Collection ({collections.length} active)
              </button>
            </form>

            <div
              className="p-5 sm:p-6 border space-y-3"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <h3 className="clp-h3 !text-lg flex items-center gap-2">
                <Users className="w-4 h-4" aria-hidden="true" />
                <span>Collaborators &amp; Moderators</span>
              </h3>
              {allUsers.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Signed-in collaborators appear here so you can grant or revoke Curator moderation privileges.
                </p>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                  {allUsers.map((u) => (
                    <div key={u.uid} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{u.displayName}</div>
                        <div className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                          {u.email} · {u.role}
                        </div>
                      </div>
                      {u.uid !== user.uid && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleToggleRole(u)}
                          className="min-h-[40px] px-3 text-xs font-medium border cursor-pointer shrink-0"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--text-primary)',
                            borderRadius: 'var(--radius-control)',
                          }}
                        >
                          {u.role === 'curator' ? 'Set Collaborator' : 'Promote Curator'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal for Destructive Delete */}
      {confirmDeleteItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-del-title"
        >
          <div
            className="max-w-md w-full p-6 border space-y-4"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-card)',
            }}
          >
            <h3 id="confirm-del-title" className="clp-h3 !text-xl">
              Remove “{confirmDeleteItem.title}”?
            </h3>
            <p className="clp-body !text-sm" style={{ color: 'var(--clp-muted)' }}>
              This permanently removes the catalog entry and poetic writeup from CLP Design Labs.
              External files in Google Drive or your CDN are not affected.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                className="min-h-[44px] px-4 text-sm font-medium border cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleConfirmDelete()}
                className="min-h-[44px] px-4 text-sm font-medium cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--status-danger)',
                  color: 'var(--status-danger-contrast)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
