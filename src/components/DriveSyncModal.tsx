import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Feather, Folder, FolderOpen, Image as ImageIcon, Link2, RefreshCw, Search, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  buildDriveMediaUrls,
  extractDriveFolderId,
  fetchDriveTextFile,
  formatDriveDimensions,
  getBaseFilename,
  inferMediaTypeFromMime,
  listDriveFolders,
  listDriveMediaFiles,
  listDriveSidecarFiles,
  parseClpMarkdownSidecar,
  scanDriveFolderTree,
  type DriveFolder,
  type DriveMediaFile,
  type DriveSidecarFile,
} from '../lib/drive';
import { buildDriveMediaRecord, isDriveCoverPosterFile } from '../lib/driveSyncCore';
import { getDriveAccessToken, googleSignIn } from '../lib/firebase';
import { createMediaCollection, upsertDriveMediaItem } from '../lib/mediaService';
import type { MediaCollection } from '../types/media';
import { ClpMotionImage } from './ClpMotionImage';

const SAVED_DRIVE_LINK_KEY = 'clp_drive_folder_link_v1';

interface DriveSyncModalProps {
  open: boolean;
  user: User;
  isCurator: boolean;
  collections: MediaCollection[];
  onClose: () => void;
  onImported: (message: string) => void;
}

export function DriveSyncModal({
  open,
  user,
  isCurator,
  collections,
  onClose,
  onImported,
}: DriveSyncModalProps) {
  const [accessToken, setAccessToken] = useState<string | null>(() => getDriveAccessToken());
  const [folderLinkInput, setFolderLinkInput] = useState<string>(() => {
    try {
      return localStorage.getItem(SAVED_DRIVE_LINK_KEY) || '';
    } catch {
      return '';
    }
  });
  const [linkedRootFolder, setLinkedRootFolder] = useState<DriveFolder | null>(null);
  const [folders, setFolders] = useState<DriveFolder[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<string>('');
  const [files, setFiles] = useState<DriveMediaFile[]>([]);
  const [sidecars, setSidecars] = useState<DriveSidecarFile[]>([]);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [poemNote, setPoemNote] = useState('');
  const [targetCollectionId, setTargetCollectionId] = useState('');
  const [publishDirectly, setPublishDirectly] = useState(isCurator);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const sidecarLookup = useMemo(() => {
    const byFolderAndName = new Map<string, DriveSidecarFile>();
    const byBaseName = new Map<string, DriveSidecarFile>();
    for (const sc of sidecars) {
      const base = getBaseFilename(sc.name);
      if (sc.folderId) {
        byFolderAndName.set(`${sc.folderId}::${base}`, sc);
      }
      if (!byBaseName.has(base)) {
        byBaseName.set(base, sc);
      }
    }
    return { byFolderAndName, byBaseName };
  }, [sidecars]);

  const findMatchedSidecar = useCallback(
    (file: DriveMediaFile): DriveSidecarFile | undefined => {
      const base = getBaseFilename(file.name);
      if (file.folderId) {
        const exact = sidecarLookup.byFolderAndName.get(`${file.folderId}::${base}`);
        if (exact) return exact;
      }
      return sidecarLookup.byBaseName.get(base);
    },
    [sidecarLookup]
  );

  const loadLinkedFolder = useCallback(
    async (token: string, folderId: string, queryText: string) => {
      setLoading(true);
      setErrorMsg('');
      try {
        const scan = await scanDriveFolderTree(token, folderId, queryText || undefined);
        setLinkedRootFolder(scan.rootFolder);
        setFolders(scan.subfolders);
        setFiles(scan.files);
        setSidecars(scan.sidecars);
        setSelectedFolderId('');
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to open that Google Drive folder link. Verify the link and Drive permissions.'
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const loadDriveContent = useCallback(
    async (token: string, folderId: string, queryText: string) => {
      setLoading(true);
      setErrorMsg('');
      try {
        const [folderList, fileList, sidecarList] = await Promise.all([
          listDriveFolders(token),
          listDriveMediaFiles(token, folderId || undefined, queryText || undefined),
          listDriveSidecarFiles(token, folderId || undefined),
        ]);
        setLinkedRootFolder(null);
        setFolders(folderList);
        setFiles(fileList);
        setSidecars(sidecarList);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to read Google Drive. Reconnect your Drive access to refresh permissions.'
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!open) return;
    const token = getDriveAccessToken();
    setAccessToken(token);
    setSelectedIds({});
    setTargetCollectionId('');
    if (token) {
      const savedId = extractDriveFolderId(folderLinkInput);
      if (savedId) {
        void loadLinkedFolder(token, savedId, searchTerm);
      } else {
        void loadDriveContent(token, selectedFolderId, searchTerm);
      }
    }
    // Only auto-load when modal opens or collections update; manual changes trigger explicit handlers
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const visibleFiles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return files.filter((file) => {
      if (linkedRootFolder && selectedFolderId && file.folderId !== selectedFolderId) {
        return false;
      }
      if (q) {
        const hay = `${file.name} ${file.folderPath || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [files, linkedRootFolder, selectedFolderId, searchTerm]);

  if (!open) return null;

  const persistFolderLink = (value: string) => {
    setFolderLinkInput(value);
    try {
      if (value.trim()) {
        localStorage.setItem(SAVED_DRIVE_LINK_KEY, value.trim());
      } else {
        localStorage.removeItem(SAVED_DRIVE_LINK_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleConnectDrive = async (explicitLink?: string) => {
    setErrorMsg('');
    const linkToUse = explicitLink !== undefined ? explicitLink : folderLinkInput;
    const parsedFolderId = linkToUse.trim() ? extractDriveFolderId(linkToUse) : null;
    if (linkToUse.trim() && !parsedFolderId) {
      setErrorMsg(
        'That does not look like a valid Google Drive folder link or ID. Paste a link like https://drive.google.com/drive/folders/...'
      );
      return;
    }

    try {
      const res = await googleSignIn(true);
      if (res.accessToken) {
        setAccessToken(res.accessToken);
        if (parsedFolderId) {
          await loadLinkedFolder(res.accessToken, parsedFolderId, searchTerm);
        } else {
          await loadDriveContent(res.accessToken, selectedFolderId, searchTerm);
        }
      } else {
        setErrorMsg('Drive permission was not returned. Please accept read-only Drive access.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Drive connection canceled.');
    }
  };

  const handleApplyFolderLink = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    const trimmed = folderLinkInput.trim();
    if (!trimmed) {
      if (accessToken) {
        setLinkedRootFolder(null);
        setSelectedFolderId('');
        await loadDriveContent(accessToken, '', searchTerm);
      }
      return;
    }

    const parsedId = extractDriveFolderId(trimmed);
    if (!parsedId) {
      setErrorMsg(
        'Could not find a folder ID in that link. Copy the share link of your clp-design-lab folder (e.g. https://drive.google.com/drive/folders/1AbC...).'
      );
      return;
    }

    if (!accessToken) {
      await handleConnectDrive(trimmed);
      return;
    }

    setSelectedIds({});
    await loadLinkedFolder(accessToken, parsedId, searchTerm);
  };

  const handleClearLinkedFolder = async () => {
    persistFolderLink('');
    setLinkedRootFolder(null);
    setSelectedFolderId('');
    setSelectedIds({});
    if (accessToken) {
      await loadDriveContent(accessToken, '', searchTerm);
    }
  };

  const handleRefresh = async () => {
    if (!accessToken) return;
    if (linkedRootFolder) {
      await loadLinkedFolder(accessToken, linkedRootFolder.id, searchTerm);
    } else {
      await loadDriveContent(accessToken, selectedFolderId, searchTerm);
    }
  };

  const handleFolderSelectChange = async (nextFolderId: string) => {
    setSelectedFolderId(nextFolderId);
    // In linked-root mode, files are already loaded for all subfolders — filter locally
    if (!linkedRootFolder && accessToken) {
      await loadDriveContent(accessToken, nextFolderId, searchTerm);
    }
  };


  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleToggleSelectAllVisible = () => {
    const allVisibleSelected =
      visibleFiles.length > 0 && visibleFiles.every((f) => Boolean(selectedIds[f.id]));
    if (allVisibleSelected) {
      setSelectedIds((prev) => {
        const next = { ...prev };
        for (const f of visibleFiles) delete next[f.id];
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = { ...prev };
        for (const f of visibleFiles) next[f.id] = true;
        return next;
      });
    }
  };

  const selectedFiles = files.filter((f) => selectedIds[f.id]);

  const handleImportSelected = async () => {
    if (selectedFiles.length === 0) return;
    setImporting(true);
    setErrorMsg('');
    try {
      let resolvedCollectionId = targetCollectionId;
      const activeFolder =
        folders.find((f) => f.id === selectedFolderId) || linkedRootFolder || undefined;

      if (resolvedCollectionId === '__create_from_folder__' && activeFolder) {
        const existingForFolder = collections.find((c) => c.driveFolderId === activeFolder.id);
        if (existingForFolder) {
          resolvedCollectionId = existingForFolder.id;
        } else {
          const nonCoverSample = selectedFiles.find(
            (f) => !isDriveCoverPosterFile(f, linkedRootFolder?.name, activeFolder.name)
          );
          const created = await createMediaCollection(
            {
              title: activeFolder.name,
              description: 'Synced album imported from Google Drive.',
              coverUrl: nonCoverSample ? buildDriveMediaUrls(nonCoverSample).thumbnailUrl : '',
              sourceType: 'google_drive',
              driveFolderId: activeFolder.id,
            },
            user.uid
          );
          resolvedCollectionId = created.id;
        }
      } else if (resolvedCollectionId === '__create_from_folder__') {
        resolvedCollectionId = '';
      }

      let linkedSidecarCount = 0;
      let filenameInferredCount = 0;
      let coverPosterCount = 0;
      let updatedCount = 0;
      let skippedDuplicateCount = 0;

      for (const file of selectedFiles) {
        const detectedPoster = isDriveCoverPosterFile(
          file,
          linkedRootFolder?.name,
          activeFolder?.name
        );

        let parsed: ReturnType<typeof parseClpMarkdownSidecar> = {};
        // Exclude poster images and poster videos from .md sidecar lookup
        if (!detectedPoster) {
          const matchedSidecar = findMatchedSidecar(file);
          if (matchedSidecar && accessToken) {
            try {
              const rawMd = await fetchDriveTextFile(accessToken, matchedSidecar.id);
              parsed = parseClpMarkdownSidecar(rawMd);
              linkedSidecarCount += 1;
            } catch {
              filenameInferredCount += 1;
            }
          } else {
            filenameInferredCount += 1;
          }
        }

        const record = buildDriveMediaRecord({
          file,
          parsedSidecar: parsed,
          rootFolderName: linkedRootFolder?.name,
          activeFolderName: activeFolder?.name,
          collectionId: resolvedCollectionId,
          fallbackPoemNote: poemNote,
          status: isCurator && publishDirectly ? 'approved' : 'pending',
        });

        if (record.isCoverPoster) {
          coverPosterCount += 1;
        }

        const result = await upsertDriveMediaItem(
          record.docId,
          {
            title: record.title,
            authorName: record.authorName,
            mediaType: record.mediaType,
            mediaUrl: record.mediaUrl,
            thumbnailUrl: record.thumbnailUrl,
            embedProvider: record.embedProvider,
            externalId: record.externalId,
            altText: record.altText,
            collectionId: record.collectionId,
            poemTitle: record.poemTitle,
            poemBody: record.poemBody,
            artistNotes: record.artistNotes,
            mediumLabel: record.mediumLabel,
            dimensionsOrDuration: record.dimensionsOrDuration,
            yearCreated: record.yearCreated,
            tags: record.tags,
            rightsNotice: record.rightsNotice,
            watermarkEnabled: record.watermarkEnabled,
            publishImmediately: isCurator && publishDirectly,
          },
          user,
          isCurator
        );

        if (result.action === 'updated') {
          updatedCount += 1;
        } else if (result.action === 'unchanged') {
          skippedDuplicateCount += 1;
        }
      }

      const detailParts: string[] = [];
      if (coverPosterCount > 0) {
        detailParts.push(
          `${coverPosterCount} cover poster${coverPosterCount === 1 ? '' : 's'}`
        );
      }
      if (linkedSidecarCount > 0) {
        detailParts.push(`${linkedSidecarCount} paired with .md`);
      }
      if (filenameInferredCount > 0) {
        detailParts.push(`${filenameInferredCount} auto-tagged from filename`);
      }
      if (updatedCount > 0) {
        detailParts.push(`${updatedCount} updated in place`);
      }
      if (skippedDuplicateCount > 0) {
        detailParts.push(`${skippedDuplicateCount} already synced`);
      }

      onImported(
        `Synced ${selectedFiles.length} item${selectedFiles.length === 1 ? '' : 's'} from Google Drive${
          detailParts.length > 0 ? ` (${detailParts.join(', ')})` : ''
        }${isCurator && publishDirectly ? ' directly to the exhibition.' : ' into the Moderation Queue.'}`
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to import selected Drive items.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6 bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-sync-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full sm:max-w-4xl max-h-[92dvh] flex flex-col border overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--text-primary)',
          borderRadius: 'var(--radius-card)',
        }}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0" aria-hidden="true">
          <div className="w-10 h-1.5 rounded-full" style={{ backgroundColor: 'var(--border-strong)' }} />
        </div>

        <div
          className="px-5 sm:px-6 py-4 border-b flex items-center justify-between gap-4 shrink-0"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div>
            <h2
              id="drive-sync-title"
              className="clp-h2 !text-xl"
              style={{ color: 'var(--clp-ink)' }}
            >
              Google Drive On-Demand Sync
            </h2>
            <p className="clp-muted !text-xs mt-0.5" style={{ color: 'var(--clp-muted)' }}>
              Immediate sync for artefacts, cover posters (image &amp; video), and .md sidecars (complements the daily 8:00 AM IST GitHub Actions sync)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Google Drive sync"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-control)',
            }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 text-sm border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--status-danger)',
                color: 'var(--status-danger)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              {errorMsg}
            </div>
          )}

          {/* Direct Google Drive Folder Link Input (Always visible before and after connecting) */}
          <form
            onSubmit={handleApplyFolderLink}
            className="p-4 border space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              borderRadius: 'var(--radius-card)',
            }}
          >
            <label
              htmlFor="drive-folder-link-input"
              className="flex items-center gap-2 text-xs font-semibold"
              style={{ color: 'var(--clp-ink)' }}
            >
              <Link2 className="w-3.5 h-3.5" style={{ color: 'var(--clp-text-accent)' }} aria-hidden="true" />
              <span>Google Drive Folder Link or Folder ID</span>
            </label>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="drive-folder-link-input"
                type="text"
                value={folderLinkInput}
                onChange={(e) => persistFolderLink(e.target.value)}
                placeholder="https://drive.google.com/drive/folders/... (your clp-design-lab folder)"
                className="flex-1 min-h-[44px] px-3.5 text-sm border"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-control)',
                }}
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[44px] px-4 text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                    borderRadius: 'var(--radius-control)',
                  }}
                >
                  {!accessToken
                    ? folderLinkInput.trim()
                      ? 'Connect & Load Folder'
                      : 'Connect Google Drive'
                    : loading
                      ? 'Scanning…'
                      : 'Load Folder'}
                </button>
                {linkedRootFolder && (
                  <button
                    type="button"
                    onClick={() => void handleClearLinkedFolder()}
                    className="min-h-[44px] px-3 text-xs font-medium border cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-muted)',
                      borderRadius: 'var(--radius-control)',
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <p className="text-xs leading-relaxed" style={{ color: 'var(--clp-muted)' }}>
              Paste the share link to your root <code className="clp-mono !text-[11px]">clp-design-lab</code> folder (or any subfolder like <code className="clp-mono !text-[11px]">original-creations</code>). Subfolders, matching <code className="clp-mono !text-[11px]">.md</code> poem files, and <code className="clp-mono !text-[11px]">poster.*</code> / <code className="clp-mono !text-[11px]">hero-banner.*</code> cover images are detected automatically.
            </p>
          </form>

          {!accessToken ? (
            <div
              className="py-9 px-6 text-center border space-y-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <h3 className="clp-h3 !text-lg">Authorize Read-Only Google Drive Access</h3>
              <p className="clp-body !text-sm mx-auto" style={{ color: 'var(--clp-muted)' }}>
                Sign in with Google to scan your pasted folder link or browse Drive albums, pair matching{' '}
                <code className="clp-mono !text-xs">.md</code> poem files, and import selected works. Access tokens stay strictly in memory.
              </p>
              <button
                type="button"
                onClick={() => void handleConnectDrive()}
                className="inline-flex items-center justify-center gap-3 min-h-[46px] px-5 border text-sm font-medium shadow-xs cursor-pointer transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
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
                <span>{folderLinkInput.trim() ? 'Sign in & Scan Linked Folder' : 'Sign in with Google Drive'}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Active Linked Folder Summary */}
              {linkedRootFolder && (
                <div
                  className="px-4 py-3 border flex flex-wrap items-center justify-between gap-2 text-xs"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent)',
                    borderRadius: 'var(--radius-control)',
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FolderOpen
                      className="w-4 h-4 shrink-0"
                      style={{ color: 'var(--clp-text-accent)' }}
                      aria-hidden="true"
                    />
                    <span className="font-semibold truncate">
                      Linked Root: {linkedRootFolder.name}
                    </span>
                    <span className="clp-mono !text-[11px]" style={{ color: 'var(--clp-muted)' }}>
                      · {folders.length} subfolder{folders.length === 1 ? '' : 's'} · {files.length} media · {sidecars.length} .md
                    </span>
                  </div>
                </div>
              )}

              {/* Filter Row */}
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
                    style={{ color: 'var(--text-muted)' }}
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Filter scanned files by name or subfolder..."
                    aria-label="Filter Google Drive files"
                    className="w-full min-h-[44px] pl-10 pr-3.5 text-sm border"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      borderRadius: 'var(--radius-control)',
                    }}
                  />
                </div>

                <div className="flex items-center gap-2">
                  <select
                    aria-label="Select Google Drive folder"
                    value={selectedFolderId}
                    onChange={(e) => void handleFolderSelectChange(e.target.value)}
                    className="min-h-[44px] px-3 text-sm border max-w-[240px]"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      borderRadius: 'var(--radius-control)',
                    }}
                  >
                    <option value="">
                      {linkedRootFolder
                        ? `All inside ${linkedRootFolder.name}`
                        : 'All Media Files'}
                    </option>
                    {folders.map((folder) => (
                      <option key={folder.id} value={folder.id}>
                        {folder.path || folder.name}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => void handleRefresh()}
                    aria-label="Refresh Google Drive listing"
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center border cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      borderRadius: 'var(--radius-control)',
                    }}
                  >
                    <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Quick Select All Bar */}
              {!loading && visibleFiles.length > 0 && (
                <div className="flex items-center justify-between text-xs">
                  <span className="clp-mono !text-[11px]" style={{ color: 'var(--clp-muted)' }}>
                    Showing {visibleFiles.length} item{visibleFiles.length === 1 ? '' : 's'}
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleSelectAllVisible}
                    className="clp-interactive-text font-medium cursor-pointer"
                  >
                    {visibleFiles.every((f) => Boolean(selectedIds[f.id]))
                      ? 'Clear visible selection'
                      : `Select all ${visibleFiles.length}`}
                  </button>
                </div>
              )}

              {/* Files Grid */}
              {loading ? (
                <div className="py-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                  Scanning Google Drive folders and .md poem sidecars…
                </div>
              ) : visibleFiles.length === 0 ? (
                <div
                  className="py-12 text-center border text-sm space-y-2"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    borderRadius: 'var(--radius-card)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <Folder className="w-6 h-6 mx-auto opacity-60" aria-hidden="true" />
                  <p>No image, video, or audio files matched this folder or search.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {visibleFiles.map((file) => {
                    const checked = Boolean(selectedIds[file.id]);
                    const { previewUrl } = buildDriveMediaUrls(file);
                    const detectedCover = isDriveCoverPosterFile(file, linkedRootFolder?.name);
                    const hasSidecar = !detectedCover && Boolean(findMatchedSidecar(file));
                    const dimLabel = formatDriveDimensions(file);
                    return (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => toggleSelect(file.id)}
                        aria-pressed={checked}
                        className="text-left border p-2.5 flex gap-3 items-center cursor-pointer transition-colors"
                        style={{
                          backgroundColor: checked ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          borderColor: checked ? 'var(--accent)' : 'var(--border-hairline)',
                          borderRadius: 'var(--radius-control)',
                        }}
                      >
                        <ClpMotionImage
                          src={previewUrl}
                          alt={file.name}
                          motion="static"
                          aspectRatio="aspect-square"
                          roundedClassName="rounded"
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium truncate">{file.name}</div>
                          <div className="clp-mono !text-[11px] mt-0.5 truncate" style={{ color: 'var(--clp-muted)' }}>
                            {[
                              inferMediaTypeFromMime(file.mimeType, file.name, file.folderPath),
                              dimLabel,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                          {file.folderPath && (
                            <div
                              className="clp-mono !text-[10px] mt-0.5 truncate"
                              style={{ color: 'var(--clp-muted)' }}
                              title={file.folderPath}
                            >
                              {file.folderPath}
                            </div>
                          )}
                          {detectedCover && (
                            <div
                              className="inline-flex items-center gap-1 mt-1 mr-2 clp-mono !text-[10px] font-medium"
                              style={{ color: 'var(--clp-text-accent)' }}
                              title={`Assigned to ${detectedCover.scopeLabel} (kept separate from gallery artefacts & .md sidecars)`}
                            >
                              <ImageIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span className="truncate">Cover · {detectedCover.scopeLabel}</span>
                            </div>
                          )}
                          {hasSidecar && (
                            <div
                              className="inline-flex items-center gap-1 mt-1 clp-mono !text-[10px] font-medium"
                              style={{ color: 'var(--clp-text-accent)' }}
                            >
                              <Feather className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>.md metadata paired</span>
                            </div>
                          )}
                        </div>
                        <div
                          className="w-5 h-5 rounded-full border flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: checked ? 'var(--accent)' : 'transparent',
                            borderColor: checked ? 'var(--accent)' : 'var(--border-strong)',
                            color: 'var(--accent-contrast)',
                          }}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Import Enrichment Options */}
              {selectedFiles.length > 0 && (
                <div
                  className="p-4 border space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    borderRadius: 'var(--radius-card)',
                  }}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="drive-target-col" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                        Destination Collection
                      </label>
                      <select
                        id="drive-target-col"
                        value={targetCollectionId}
                        onChange={(e) => setTargetCollectionId(e.target.value)}
                        className="w-full min-h-[42px] px-3 text-sm border"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-hairline)',
                          borderRadius: 'var(--radius-control)',
                        }}
                      >
                        <option value="">General Exhibition (preserve existing)</option>
                        {(selectedFolderId || linkedRootFolder) && (
                          <option value="__create_from_folder__">
                            Create / link album for “{(folders.find((f) => f.id === selectedFolderId) || linkedRootFolder)?.name}”
                          </option>
                        )}
                        {collections.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="drive-poem-note" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                        Fallback Poetic Note (if no .md sidecar)
                      </label>
                      <input
                        id="drive-poem-note"
                        type="text"
                        value={poemNote}
                        onChange={(e) => setPoemNote(e.target.value)}
                        placeholder="Optional verse or memory note attached to imported items"
                        className="w-full min-h-[42px] px-3 text-sm border"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-hairline)',
                          borderRadius: 'var(--radius-control)',
                        }}
                      />
                    </div>
                  </div>
                  {isCurator && (
                    <label className="flex items-center gap-2.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={publishDirectly}
                        onChange={(e) => setPublishDirectly(e.target.checked)}
                        className="w-4 h-4 accent-[var(--accent)]"
                      />
                      <span>Publish imported items directly (uncheck to review in Moderation Queue first)</span>
                    </label>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div
          className="px-5 sm:px-6 py-4 border-t pb-safe flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-elevated)' }}
        >
          <span className="clp-mono !text-xs" style={{ color: 'var(--clp-muted)' }}>
            {selectedFiles.length} selected
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 text-sm font-medium border cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              Close
            </button>
            {accessToken && (
              <button
                type="button"
                disabled={selectedFiles.length === 0 || importing}
                onClick={handleImportSelected}
                className="min-h-[44px] px-5 text-sm font-medium cursor-pointer disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                {importing ? 'Importing…' : `Import ${selectedFiles.length || ''} Selected`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
