import type { Quiz } from '@ping-world/contracts';
import {
  createStorageOwnerController,
  createStorageQueueKeys,
  createStorageTemplateResponseKey,
  normalizeQuizCustomUrl,
} from '@ping-world/core';
import {
  abandonedNamespaceCleanup,
  CACHE_STORE_NAME,
  cacheRecordKey,
  countCachedAttempts,
  deleteCacheValue,
  openCacheDb,
  pruneEmptyCacheStore,
  readCacheValue,
  removeLocalDurableCopies,
  writeCacheValue,
} from './storage-cache';

import { supabase, supabaseStorage } from './supabase';
import { optimizeImageForStorage } from './media-optimization';
import { unpackPingWorldMediaUrl } from '@/lib/quiz/quiz-piping';

// Add composer_history to StorageItem type
export type StorageItem = {
  id: string;
  ownerId?: string;
  type:
    | 'quiz'
    | 'message'
    | 'post'
    | 'link'
    | 'games'
    | 'document'
    | 'composer_history'
    | 'draft';
  content: any;
  updated_at: string;
  is_synced: boolean;
};

type StorageName = { bucket: string; table?: string };

/** Check browser/Node navigator.onLine — fastest possible signal */
const isOnline = (): boolean =>
  typeof navigator !== 'undefined' ? navigator.onLine : true;

function reportSyncFailure(
  type: StorageItem['type'],
  id: string,
  error: unknown,
  title?: string,
) {
  if (typeof window === 'undefined') return;
  const message =
    error instanceof Error ? error.message : 'Remote save failed.';
  window.dispatchEvent(
    new CustomEvent('pw_sync_error', { detail: { type, id, title, message } }),
  );
}

function reportResponseSyncFailure(error: unknown) {
  if (typeof window === 'undefined') return;
  const message =
    error instanceof Error ? error.message : 'Response media upload failed.';
  window.dispatchEvent(
    new CustomEvent('pw_quiz_response_sync_error', { detail: { message } }),
  );
}

const storageNames: Record<StorageItem['type'], StorageName> = {
  quiz: { bucket: 'quizzes', table: 'quizzes' },
  message: { bucket: 'messages', table: 'messages' },
  post: { bucket: 'posts' },
  link: { bucket: 'links', table: 'short_links' },
  games: { bucket: 'games', table: 'tournaments' },
  document: { bucket: 'documents' },
  composer_history: { bucket: 'composer_history' },
  draft: { bucket: 'quiz_drafts' },
};

const LOCAL_ONLY_TYPES: StorageItem['type'][] = [
  'post',
  'document',
  'composer_history',
  'draft',
];

const tableName = (type: StorageItem['type']) => {
  const table = storageNames[type].table;
  if (!table)
    throw new Error(
      `Storage type "${type}" is local-only and has no Supabase table`,
    );
  return table;
};

const storageOwner = createStorageOwnerController('guest');
let localAttemptSessionId: string | null = null;
function getAttemptSessionId() {
  if (localAttemptSessionId) return localAttemptSessionId;
  if (typeof window !== 'undefined') {
    try {
      const existing = sessionStorage.getItem('pw_attempt_session_v1');
      if (existing) return (localAttemptSessionId = existing);
      const created = createUuid();
      sessionStorage.setItem('pw_attempt_session_v1', created);
      return (localAttemptSessionId = created);
    } catch {
      // Keep the cache isolated for this page lifetime if session storage is disabled.
    }
  }
  return (localAttemptSessionId = createUuid());
}

function createUuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
    return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

async function readLocal(
  type: StorageItem['type'],
  owner = storageOwner.ownerId,
): Promise<StorageItem[]> {
  removeLocalDurableCopies();
  try {
    const db = await openCacheDb();
    if (db && db.objectStoreNames.contains(CACHE_STORE_NAME)) {
      await abandonedNamespaceCleanup;
      const record = await new Promise<any>((resolve) => {
        let done = false;
        const timer = setTimeout(() => {
          if (!done) {
            done = true;
            resolve(null);
          }
        }, 1000);
        try {
          const tx = db.transaction(CACHE_STORE_NAME, 'readonly');
          const req = tx
            .objectStore(CACHE_STORE_NAME)
            .get(cacheRecordKey(type, owner));
          req.onsuccess = () => {
            if (!done) {
              done = true;
              clearTimeout(timer);
              resolve(req.result);
            }
          };
          req.onerror = () => {
            if (!done) {
              done = true;
              clearTimeout(timer);
              resolve(null);
            }
          };
          tx.onerror = () => {
            if (!done) {
              done = true;
              clearTimeout(timer);
              resolve(null);
            }
          };
          tx.onabort = () => {
            if (!done) {
              done = true;
              clearTimeout(timer);
              resolve(null);
            }
          };
        } catch {
          if (!done) {
            done = true;
            clearTimeout(timer);
            resolve(null);
          }
        }
      });
      if (Array.isArray(record?.items)) {
        return record.items.filter(
          (item: StorageItem) => !item.ownerId || item.ownerId === owner,
        );
      }
      await pruneEmptyCacheStore(db);
    }
  } catch {}
  return [];
}

async function writeLocal(
  type: StorageItem['type'],
  list: StorageItem[],
  owner = storageOwner.ownerId,
  ownerRevision?: number,
): Promise<boolean> {
  if (
    ownerRevision !== undefined &&
    !isCurrentStorageOwner(owner, ownerRevision)
  )
    return false;
  const scopedList = list
    .filter((item) => !item.ownerId || item.ownerId === owner)
    .map((item) => ({ ...item, ownerId: owner }));
  // Empty collections are represented by absence. Do not create a database
  // or object store merely because a page requested an empty list.
  if (scopedList.length === 0) {
    const existingDb = await openCacheDb();
    if (
      ownerRevision !== undefined &&
      !isCurrentStorageOwner(owner, ownerRevision)
    )
      return false;
    if (!existingDb || !existingDb.objectStoreNames.contains(CACHE_STORE_NAME))
      return true;
    const removed = await new Promise<boolean>((resolve) => {
      try {
        const transaction = existingDb.transaction(
          CACHE_STORE_NAME,
          'readwrite',
        );
        transaction
          .objectStore(CACHE_STORE_NAME)
          .delete(cacheRecordKey(type, owner));
        transaction.oncomplete = () => resolve(true);
        transaction.onerror = () => resolve(false);
        transaction.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    if (removed) await pruneEmptyCacheStore(existingDb);
    return removed;
  }
  let persisted = false;
  try {
    const db = await openCacheDb(true);
    if (
      ownerRevision !== undefined &&
      !isCurrentStorageOwner(owner, ownerRevision)
    )
      return false;
    if (db) {
      await new Promise<void>((resolve) => {
        let done = false;
        const timer = setTimeout(() => {
          if (!done) {
            done = true;
            resolve();
          }
        }, 1000);
        try {
          const transaction = db.transaction(CACHE_STORE_NAME, 'readwrite');
          transaction.objectStore(CACHE_STORE_NAME).put({
            key: cacheRecordKey(type, owner),
            items: scopedList,
            updatedAt: Date.now(),
          });
          transaction.oncomplete = () => {
            persisted = true;
            if (!done) {
              done = true;
              clearTimeout(timer);
              resolve();
            }
          };
          transaction.onerror = () => {
            if (!done) {
              done = true;
              clearTimeout(timer);
              resolve();
            }
          };
          transaction.onabort = () => {
            if (!done) {
              done = true;
              clearTimeout(timer);
              resolve();
            }
          };
        } catch {
          if (!done) {
            done = true;
            clearTimeout(timer);
            resolve();
          }
        }
      });
    }
  } catch (error) {
    console.warn(`[HybridStorage] Local ${type} cache write failed:`, error);
  }
  return persisted;
}

async function setActiveStorageUser(userId?: string | null) {
  storageOwner.activate(userId || 'guest');
}

/** Check both owner identity and generation to reject stale A→B→A operations. */
function isCurrentStorageOwner(ownerId: string, revision: number) {
  return storageOwner.isCurrent({ ownerId, revision });
}

// ---------------------------------------------------------------------------
// Local helpers
// ---------------------------------------------------------------------------

async function mergeIntoLocal(
  type: StorageItem['type'],
  remoteRows: any[],
  owner = storageOwner.ownerId,
  ownerRevision = storageOwner.revision,
) {
  if (!isCurrentStorageOwner(owner, ownerRevision)) return [];
  const local = await readLocal(type, owner);
  if (!isCurrentStorageOwner(owner, ownerRevision)) return [];
  const map = new Map<string, StorageItem>();
  const remoteIds = new Set(remoteRows.map((row) => String(row.id)));

  // Keep unsynced drafts. A previously synced item missing remotely was
  // deleted on another device and must not be resurrected from this cache.
  local.forEach((item) => {
    if (!item.is_synced || remoteIds.has(item.id)) map.set(item.id, item);
  });

  // Remote wins for synced items
  remoteRows.forEach((row) => {
    const normalizedRow = type === 'quiz' ? normalizeQuizRow(row) : row;
    const existing = map.get(row.id);
    if (existing && !existing.is_synced) return;
    map.set(row.id, {
      ...(existing || {}),
      id: row.id,
      ownerId:
        row.user_id ||
        row.creator_id ||
        row.recipient_id ||
        owner,
      type,
      content: { ...(existing?.content || {}), ...normalizedRow },
      updated_at: row.updated_at || new Date().toISOString(),
      is_synced: true,
    });
  });

  const merged = [...map.values()];
  if (!isCurrentStorageOwner(owner, ownerRevision)) return [];
  await writeLocal(type, merged, owner, ownerRevision);
  return isCurrentStorageOwner(owner, ownerRevision) ? merged : [];
}

function flattenItems(items: StorageItem[]): any[] {
  return items.map((item) => ({
    ...(item.content || item),
    is_synced: item.is_synced,
  }));
}

function normalizeQuizRow(row: any) {
  const settings =
    row?.settings && typeof row.settings === 'object' ? row.settings : {};
  return {
    ...row,
    ...settings,
    id: row?.id,
    user_id: row?.user_id,
    title: row?.title || settings.title || '',
    description: row?.description ?? settings.description ?? '',
    type: row?.type || settings.type || 'quiz',
    questions:
      Array.isArray(row?.questions) ? row.questions : settings.questions || [],
    responses:
      Array.isArray(row?.responses) ? row.responses : settings.responses || [],
    customUrl: normalizeQuizCustomUrl(row?.custom_id) ?? normalizeQuizCustomUrl(settings.customUrl) ?? normalizeQuizCustomUrl(row?.customUrl) ?? '',
  };
}

//Safe utility to get active user ID from either Firebase Auth or Supabase Auth
async function getActiveUserId(): Promise<string | null> {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.user?.id) return session.user.id;
  } catch {}

  try {
    const { auth } = await import('@/lib/firebase');
    if (auth.currentUser && !auth.currentUser.isAnonymous)
      return auth.currentUser.uid;
  } catch {}

  return null;
}

/**
 * Resolve the current account and capture its generation before account-scoped work.
 * Explicit owner hints are accepted only while that owner is still active.
 */
async function resolveStorageOwnerScope(
  ownerHint?: string,
): Promise<{ ownerId: string; revision: number } | null> {
  const startingRevision = storageOwner.revision;
  const currentUserId = await getActiveUserId();
  if (storageOwner.revision !== startingRevision) return null;
  if (ownerHint && ownerHint !== storageOwner.ownerId) return null;
  if (ownerHint && currentUserId && currentUserId !== ownerHint) return null;
  const ownerId = ownerHint || currentUserId || storageOwner.ownerId;
  if (ownerId !== storageOwner.ownerId) await setActiveStorageUser(ownerId);
  const revision = storageOwner.revision;
  return isCurrentStorageOwner(ownerId, revision) ? { ownerId, revision } : null;
}

// ---------------------------------------------------------------------------

// Safely construct payloads mapping local state directly to DB schema columns
function safeStorageSegment(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100) || 'media';
}

async function blobFingerprint(blob: Blob) {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest(
      'SHA-256',
      await blob.arrayBuffer(),
    );
    return Array.from(new Uint8Array(digest))
      .slice(0, 12)
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${blob.size}-${blob.type.replace(/[^a-z0-9]/gi, '')}`;
}

async function persistQuizMedia(value: any, path: string) {
  if (typeof value !== 'string') return value;
  const unpacked = unpackPingWorldMediaUrl(value);
  const source = unpacked.url || value;
  if (!source.startsWith('data:')) {
    const ownerQuizPrefix = path.split('/').slice(0, 2).join('/') + '/';
    if (!source.startsWith('http') && source.startsWith(ownerQuizPrefix)) {
      return supabaseStorage.storage.from('quiz-media').getPublicUrl(source)
        .data.publicUrl;
    }
    return value;
  }

  const response = await fetch(source);
  if (!response.ok)
    throw new Error('Could not read uploaded assessment media.');
  const blob = await optimizeImageForStorage(await response.blob());
  if (blob.size > 50 * 1024 * 1024)
    throw new Error('Quiz images must be smaller than 50 MB to upload.');
  const imageExtensions: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/apng': 'apng',
    'image/avif': 'avif',
    'image/svg+xml': 'svg',
    'image/bmp': 'bmp',
  };
  const normalizedType = blob.type.toLowerCase().split(';')[0];
  const extension = imageExtensions[normalizedType] ||
    (normalizedType.split('/')[1] || 'bin').replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'bin';
  const storagePath = `${path}-${await blobFingerprint(blob)}.${extension}`;
  const contentType = blob.type || unpacked.type || 'application/octet-stream';
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token)
    throw new Error(
      'Sign in with your Ping World account before uploading quiz images.',
    );

  const signingResponse = await fetch('/api/quiz-media', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      accessToken: session.access_token,
      quizId: path.split('/')[1] || '',
      objectPath: storagePath,
      contentType,
    }),
  });
  const signedUpload = await signingResponse.json().catch(() => null);
  if (!signingResponse.ok || typeof signedUpload?.token !== 'string') {
    throw new Error(
      signedUpload?.error ||
        `Could not authorize quiz image upload (HTTP ${signingResponse.status}).`,
    );
  }
  const { error: uploadError } = await supabaseStorage.storage
    .from('quiz-media')
    .uploadToSignedUrl(storagePath, signedUpload.token, blob, {
      contentType,
      cacheControl: '3600',
      upsert: true,
    });
  if (uploadError) {
    console.error('[QuizMedia] Signed Storage upload failed:', {
      message: uploadError.message,
      status: (uploadError as any).status,
      statusCode: (uploadError as any).statusCode,
      bucket: 'quiz-media',
      storagePath,
      blobType: contentType,
      blobSize: blob.size,
    });
    throw new Error(`Supabase image upload failed: ${uploadError.message}`);
  }
  if (typeof signedUpload.publicUrl !== 'string' || !signedUpload.publicUrl) {
    throw new Error(
      'Quiz image uploaded, but Supabase did not return its public URL.',
    );
  }
  return signedUpload.publicUrl;
}

async function externalizeQuizMedia(quiz: any, userId: string) {
  const safeUser = safeStorageSegment(userId);
  const safeQuiz = safeStorageSegment(quiz.id || 'quiz');
  const output = { ...quiz };
  if (Array.isArray(quiz.questions)) {
    output.questions = await Promise.all(
      quiz.questions.map(async (question: any, questionIndex: number) => {
        const q = { ...question };
        const questionPath = `${safeUser}/${safeQuiz}/${safeStorageSegment(String(q.id || `question-${questionIndex}`))}`;
        for (const field of ['uploadUrl', 'imageUrl']) {
          if (typeof q[field] === 'string')
            q[field] = await persistQuizMedia(
              q[field],
              `${questionPath}/${field}`,
            );
        }
        if (Array.isArray(q.options)) {
          q.options = await Promise.all(
            q.options.map(async (option: any, optionIndex: number) => {
              if (!option || typeof option !== 'object') return option;
              const next = { ...option };
              const optionPath = `${questionPath}/${safeStorageSegment(String(next.id || `option-${optionIndex}`))}`;
              for (const field of ['uploadUrl', 'imageUrl']) {
                if (typeof next[field] === 'string')
                  next[field] = await persistQuizMedia(
                    next[field],
                    `${optionPath}/${field}`,
                  );
              }
              return next;
            }),
          );
        }
        return q;
      }),
    );
  }
  if (quiz.branding && typeof quiz.branding === 'object') {
    output.branding = {
      ...quiz.branding,
      ...(typeof quiz.branding?.image === 'string' ?
        {
          image: await persistQuizMedia(
            quiz.branding.image,
            `${safeUser}/${safeQuiz}/branding/image`,
          ),
        }
      : {}),
      ...(typeof quiz.branding?.icon === 'string' ?
        {
          icon: await persistQuizMedia(
            quiz.branding.icon,
            `${safeUser}/${safeQuiz}/branding/icon`,
          ),
        }
      : {}),
    };
  }
  return output;
}

async function saveQuizPayloadThroughApi(payload: Record<string, unknown>): Promise<void> {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();
  if (sessionError || !session?.access_token) {
    throw new Error('Sign in again to sync this assessment.');
  }

  const response = await fetch(
    `/api/quizzes/${encodeURIComponent(String(payload.id || ''))}`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      cache: 'no-store',
    },
  );
  const result = await response.json().catch(() => null) as
    | { error?: unknown }
    | null;
  if (!response.ok) {
    throw new Error(
      typeof result?.error === 'string'
        ? result.error
        : 'The assessment could not be synced.',
    );
  }
}

async function buildSupabasePayload(
  type: StorageItem['type'],
  content: any,
  userId: string,
  timestamp: string,
) {
  const baseId = content.id;

  if (type === 'quiz') {
    const remoteContent = await externalizeQuizMedia(content, userId);
    const settings = { ...remoteContent };
    // Moderation state is server-owned. The quiz persistence API preserves it
    // atomically so offline drafts cannot unpause an assessment under review.
    delete settings.moderationStatus;
    delete settings.moderationPausedAt;
    [
      'id',
      'user_id',
      'userId',
      'ownerId',
      'title',
      'description',
      'type',
      'questions',
      'responses',
      'canGoBack',
      'showScore',
      'hasTimer',
      'correctOption',
      'correctOptionDes',
      'randomizeOptions',
      'randomizeQuestions',
      'allowRetry',
      'enforceSecurity',
      'enforceIdentity',
      'endScreen',
      'expires_at',
      'customUrl',
      'custom_id',
      'settings',
      'is_synced',
    ].forEach((field) => delete settings[field]);

    // This affects only response scoring; keep it with the server-owned
    // assessment settings so the final denominator cannot be client-edited.
    settings.calculateAllBranches = remoteContent.calculateAllBranches === true;

    return {
      id: baseId,
      user_id: userId,
      title: remoteContent.title,
      description: remoteContent.description,
      type: remoteContent.type,
      questions: remoteContent.questions,
      responses: remoteContent.responses,
      canGoBack: remoteContent.canGoBack,
      showScore: remoteContent.showScore,
      hasTimer:
        typeof remoteContent.hasTimer === 'boolean' ?
          remoteContent.hasTimer
        : Boolean(remoteContent.timer?.hasTimer),
      correctOption: remoteContent.correctOption,
      correctOptionDes: remoteContent.correctOptionDes,
      randomizeOptions: remoteContent.randomizeOptions,
      randomizeQuestions: remoteContent.randomizeQuestions,
      allowRetry: remoteContent.allowRetry,
      enforceSecurity: remoteContent.enforceSecurity,
      enforceIdentity: remoteContent.enforceIdentity,
      endScreen: remoteContent.endScreen,
      expires_at: remoteContent.expires_at,
      custom_id: normalizeQuizCustomUrl(remoteContent.customUrl) ?? normalizeQuizCustomUrl(remoteContent.custom_id) ?? null,
      settings,
      updated_at: timestamp,
    };
  } else if (type === 'link') {
    return {
      id: baseId,
      creator_id: userId, // Schema uses creator_id
      original_url: content.originalUrl || content.original_url,
      clicks: content.clicks || 0,
    };
  } else if (type === 'message') {
    return {
      id: baseId,
      recipient_id: content.recipientId || content.recipient_id || userId,
      content: content.content,
      is_seen: content.isSeen || content.is_seen || false,
      // updated_at does not exist on messages
    };
  } else if (type === 'games') {
    return {
      id: baseId,
      user_id: userId,
      name: content.name || 'Tournament Standings',
      teams: content.teams || [],
      updated_at: timestamp,
    };
  }

  // Fallback for unexpected types (like 'post' if ever created)
  const result = {
    ...content,
    id: baseId,
    user_id: userId,
    updated_at: timestamp,
  };
  delete result.createdAt;
  delete result.updatedAt;
  return result;
}

// Background remote fetch → merge → optional callback
// ---------------------------------------------------------------------------

async function syncFromRemote(
  type: StorageItem['type'],
  onUpdate?: (items: any[]) => void,
  ownerId = storageOwner.ownerId,
) {
  if (!isOnline() || LOCAL_ONLY_TYPES.includes(type)) return;
  const cacheOwner = ownerId;
  const ownerRevision = storageOwner.revision;

  try {
    // Route 'games' (Tournament Standings) directly to Firebase Firestore collections
    if (type === 'games') {
      const userId = await getActiveUserId();
      if (!userId || userId !== cacheOwner) return;

      const { db } = await import('@/lib/firebase');
      const { collection, getDocs, query, where, limit } = await import(
        'firebase/firestore'
      );

      const q = query(
        collection(db, 'tournaments'),
        where('user_id', '==', userId),
        limit(50),
      );

      const querySnapshot = await getDocs(q);
      if (!isCurrentStorageOwner(cacheOwner, ownerRevision)) return;
      const rows: any[] = [];
      querySnapshot.forEach((docSnapshot) => {
        rows.push(docSnapshot.data());
      });

      if (rows.length > 0) {
        const merged = await mergeIntoLocal(type, rows, cacheOwner, ownerRevision);
        if (!isCurrentStorageOwner(cacheOwner, ownerRevision)) return;
        onUpdate?.(flattenItems(merged));
      }
      return;
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!isCurrentStorageOwner(cacheOwner, ownerRevision)) return;

    // The auth session and local cache must belong to the same account.
    // A stale module selector must never merge another account's remote rows.
    if (!session || session.user.id !== cacheOwner || cacheOwner === 'guest')
      return;

    if (!session.user.email_confirmed_at) return;

    if (type === 'quiz') {
      const rows: any[] = [];
      let offset = 0;
      while (true) {
        const response = await fetch(
          `/api/quizzes?offset=${offset}&limit=500`,
          {
            headers: { Authorization: `Bearer ${session.access_token}` },
            cache: 'no-store',
          },
        );
        if (!response.ok) {
          console.warn('[HybridStorage] Could not load quiz library through the API:', response.status);
          return;
        }
        const payload = await response.json() as {
          quizzes?: unknown[];
          nextOffset?: number | null;
        };
        if (!Array.isArray(payload.quizzes)) return;
        rows.push(...payload.quizzes);
        if (
          typeof payload.nextOffset !== 'number' ||
          payload.nextOffset <= offset
        ) break;
        offset = payload.nextOffset;
        if (!isCurrentStorageOwner(cacheOwner, ownerRevision)) return;
      }
      if (!isCurrentStorageOwner(cacheOwner, ownerRevision)) return;
      const merged = await mergeIntoLocal('quiz', rows, cacheOwner, ownerRevision);
      if (!isCurrentStorageOwner(cacheOwner, ownerRevision)) return;
      onUpdate?.(flattenItems(merged));
      return;
    }

    const rows: any[] = [];
    let offset = 0;
    let remoteReadComplete = false;
    while (true) {
      const orderColumn =
        type === 'message' || type === 'link' ?
          'created_at'
        : 'updated_at';
      let query = supabase
        .from(tableName(type))
        .select('*')
        .order(orderColumn, { ascending: false })
        .range(offset, offset + 999);
      if (session) {
        if (!session.user.email_confirmed_at) return;
        const userCol =
          type === 'link' ? 'creator_id'
          : type === 'message' ? 'recipient_id'
          : 'user_id';
        query = query.eq(userCol, session.user.id) as any;
      }
      const { data, error } = await query;
      if (error) {
        console.warn(`[HybridStorage] Could not load ${type}:`, error.message);
        break;
      }
      if (!data?.length) {
        remoteReadComplete = true;
        break;
      }
      rows.push(...data);
      if (data.length < 1000) {
        remoteReadComplete = true;
        break;
      }
      offset += 1000;
    }

    if (!isCurrentStorageOwner(cacheOwner, ownerRevision)) return;

    if (remoteReadComplete) {
      const merged = await mergeIntoLocal(type, rows, cacheOwner, ownerRevision);
      if (!isCurrentStorageOwner(cacheOwner, ownerRevision)) return;
      onUpdate?.(flattenItems(merged));
    }
  } catch (e) {
    console.warn('[HybridStorage] Background sync failed:', e);
  }
}

// ---------------------------------------------------------------------------
// Push unsynced local items to remote
// ---------------------------------------------------------------------------

async function pushUnsyncedItems(
  type: StorageItem['type'],
  ownerId = storageOwner.ownerId,
) {
  if (!isOnline() || LOCAL_ONLY_TYPES.includes(type)) return;
  const syncOwner = ownerId;
  const ownerRevision = storageOwner.revision;

  try {
    const userId = await getActiveUserId();
    if (!userId || userId !== syncOwner) return;

    const local = await readLocal(type, syncOwner);
    const unsynced = local.filter((i) => !i.is_synced);
    if (unsynced.length === 0) return;

    for (const item of unsynced) {
      if (!isCurrentStorageOwner(syncOwner, ownerRevision)) return;
      try {
        // Route 'games' (Tournament Standings) push to Firebase Firestore collections
        if (type === 'games') {
          const { db } = await import('@/lib/firebase');
          const { doc, setDoc } = await import('firebase/firestore');

          await setDoc(doc(db, 'tournaments', item.id), {
            id: item.id,
            user_id: userId,
            name: item.content.name || 'Tournament Standings',
            teams: item.content.teams || [],
            updated_at: new Date().toISOString(),
          });

          item.is_synced = true;
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('pw_sync_status', {
                detail: { type, id: item.id, is_synced: true },
              }),
            );
          }
        } else {
          const payload = await buildSupabasePayload(
            type,
            item.content,
            userId,
            new Date().toISOString(),
          );

          let { error } = await supabase.from(tableName(type)).upsert(payload);

          // Auto-heal missing profile if trigger failed
          if (error?.code === '23503' && error.message.includes('profiles')) {
            await supabase.from('profiles').upsert({
              id: userId,
              username: 'user_' + userId.substring(0, 8),
              display_name: 'User',
            });
            // Retry original upsert
            const retry = await supabase.from(tableName(type)).upsert(payload);
            error = retry.error;
          }

          if (!error) {
            item.is_synced = true;
            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('pw_sync_status', {
                  detail: { type, id: item.id, is_synced: true },
                }),
              );
            }
          } else throw error;
        }
      } catch (e) {
        reportSyncFailure(
          type,
          item.id,
          e,
          item.content?.title || item.content?.name,
        );
        console.error(`[HybridStorage] Failed to push item ${item.id}:`, e);
      }
    }

    if (isCurrentStorageOwner(syncOwner, ownerRevision))
      await writeLocal(type, local, syncOwner, ownerRevision);
  } catch (e) {
    console.warn('[HybridStorage] Push failed:', e);
  }
}

// ---------------------------------------------------------------------------
// Listen for connectivity restoration → auto-sync all types
// ---------------------------------------------------------------------------

const ALL_TYPES: StorageItem['type'][] = ['quiz', 'message', 'link', 'games'];

const pendingResponsesKey = (ownerId = storageOwner.ownerId) =>
  createStorageQueueKeys(ownerId).responses;
const pendingAttemptQuitsKey = (ownerId = storageOwner.ownerId) =>
  createStorageQueueKeys(ownerId).attemptQuits;
const pendingQuizDeletesKey = (ownerId = storageOwner.ownerId) =>
  createStorageQueueKeys(ownerId).quizDeletes;

async function flushPendingQuizDeletes(ownerId = storageOwner.ownerId) {
  if (!isOnline() || ownerId === 'guest') return;
  const queueKey = pendingQuizDeletesKey(ownerId);
  const ownerRevision = storageOwner.revision;
  if (!isCurrentStorageOwner(ownerId, ownerRevision)) return;
  const pending = (await readCacheValue<string[]>(queueKey)) || [];
  if (!isCurrentStorageOwner(ownerId, ownerRevision)) return;
  for (let index = 0; index < pending.length; index++) {
    if (!isCurrentStorageOwner(ownerId, ownerRevision)) return;
    const id = pending[index];
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (
        !isCurrentStorageOwner(ownerId, ownerRevision) ||
        !session?.access_token ||
        session.user?.id !== ownerId
      )
        return;
      const response = await fetch(`/api/quizzes/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: 'no-store',
      });
      if (!response.ok && response.status !== 404) break;
      pending.splice(index, 1);
      index--;
      if (!isCurrentStorageOwner(ownerId, ownerRevision)) return;
      await writeCacheValue(queueKey, pending);
    } catch {
      break;
    }
  }
}

async function clearScopedCache(
  scopeId: string,
  removeCompletionMarker = false,
  type?: StorageItem['type'],
  ownerId = storageOwner.ownerId,
  ownerRevision = storageOwner.revision,
) {
  if (!isCurrentStorageOwner(ownerId, ownerRevision)) return;
  if (typeof window === 'undefined' || !scopeId) return;
  const encodedId = encodeURIComponent(scopeId);
  const encodedOwnerId = encodeURIComponent(ownerId);
  const db = await openCacheDb();
  const dbType = type || 'quiz';
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(CACHE_STORE_NAME, 'readwrite');
        const store = tx.objectStore(CACHE_STORE_NAME);
        const keysRequest = store.getAllKeys();
        keysRequest.onsuccess = () => {
          for (const rawKey of keysRequest.result) {
            if (dbType === 'quiz') {
              const key = String(rawKey);
              const isCurrentOwnerData =
                key.startsWith(`quiz_attempt:${encodedOwnerId}:`) ||
                key.startsWith(`quiz_submission:${encodedOwnerId}:`) ||
                key.startsWith(`quiz_responses:${encodedOwnerId}:`);
              const scopedData =
                (key.includes('quiz_attempt:') ||
                  key.includes('quiz_submission:') ||
                  key.includes('quiz_responses:')) &&
                (key.includes(scopeId) || key.includes(encodedId)) &&
                isCurrentOwnerData;
              if (scopedData) store.delete(rawKey);
              if (
                removeCompletionMarker &&
                key === cacheRecordKey('draft', ownerId)
              ) {
                const draftRequest = store.get(rawKey);
                draftRequest.onsuccess = () => {
                  const record = draftRequest.result;
                  if (!Array.isArray(record?.items)) return;
                  const items = record.items.filter(
                    (item: StorageItem) => item.id !== `draft-${scopeId}`,
                  );
                  if (items.length !== record.items.length)
                    store.put({ ...record, items, updatedAt: Date.now() });
                };
              }
              if (
                key === pendingResponsesKey(ownerId)
              ) {
                const queueRequest = store.get(rawKey);
                queueRequest.onsuccess = () => {
                  const record = queueRequest.result;
                  const queue =
                    Array.isArray(record?.value) ? record.value : [];
                  const filtered = queue.filter(
                    (entry: any) => entry?.quizId !== scopeId,
                  );
                  if (filtered.length === queue.length) return;
                  if (filtered.length)
                    store.put({
                      ...record,
                      value: filtered,
                      updatedAt: Date.now(),
                    });
                  else store.delete(rawKey);
                };
              }
              if (removeCompletionMarker && key === cacheRecordKey('quiz', ownerId)) {
                const quizRequest = store.get(rawKey);
                quizRequest.onsuccess = () => {
                  const record = quizRequest.result;
                  if (!Array.isArray(record?.items)) return;
                  const items = record.items.filter(
                    (item: StorageItem) => item.id !== scopeId,
                  );
                  if (items.length !== record.items.length)
                    store.put({ ...record, items, updatedAt: Date.now() });
                };
              }
            }
          }
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  if (dbType === 'quiz') {
    for (const type of ['attempt', 'submission', 'responses'] as const) {
      for (const key of Object.keys(localStorage)) {
        if (
          key.includes(encodedId) &&
          key.includes(`quiz_${type}:`) &&
          key.includes(encodedOwnerId)
        ) {
          localStorage.removeItem(key);
        }
      }
    }

    // Remove only queued submissions for this assessment. Other assessment
    // queues must survive a successful save or response cleanup.
    for (const key of Object.keys(localStorage)) {
      if (
        !key.startsWith('pw_queue:') &&
        !key.startsWith('pw_quiz_response_queue_')
      )
        continue;
      if (!key.includes(encodedOwnerId)) continue;
      try {
        const parsed = JSON.parse(localStorage.getItem(key) || 'null');
        const queue =
          Array.isArray(parsed) ? parsed
          : Array.isArray(parsed?.value) ? parsed.value
          : null;
        if (!queue) continue;
        const filtered = queue.filter(
          (entry: any) => entry?.quizId !== scopeId,
        );
        if (filtered.length === queue.length) continue;
        if (Array.isArray(parsed)) {
          if (filtered.length)
            localStorage.setItem(key, JSON.stringify(filtered));
          else localStorage.removeItem(key);
        } else if (filtered.length) {
          localStorage.setItem(
            key,
            JSON.stringify({ ...parsed, value: filtered }),
          );
        } else localStorage.removeItem(key);
      } catch {
        /* Keep an unreadable queue; cleanup must not destroy unrelated data. */
      }
    }

    // Assessment deletion clears its builder draft too. A submitted response
    // only clears taker attempt/submission data and must not erase setter edits.
    if (removeCompletionMarker) {
      try {
        const draftKey = `draft-${scopeId}`;
        const draftRows = await readLocal('draft', ownerId);
        if (draftRows.some((row) => row.id === draftKey)) {
          await writeLocal(
            'draft',
            draftRows.filter((row) => row.id !== draftKey),
            ownerId,
            ownerRevision,
          );
        }
        // Legacy draft snapshots are keyed by assessment id; remove only matching
        // serialized values and preserve unrelated drafts in the same browser.
        for (const key of Object.keys(localStorage)) {
          if (!key.startsWith('pw_quiz_drafts_') || !key.includes(encodedOwnerId)) continue;
          try {
            const raw = localStorage.getItem(key) || '';
            const parsed = JSON.parse(raw);
            if (
              parsed?.id === scopeId ||
              parsed?.quizId === scopeId ||
              parsed?.id === `draft-${scopeId}`
            )
              localStorage.removeItem(key);
          } catch {
            /* Leave malformed legacy storage untouched. */
          }
        }
      } catch {}
    }
    if (removeCompletionMarker) {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith('pw_quizzes_') && key.includes(encodedOwnerId))
          localStorage.removeItem(key);
      }
      await deleteCacheValue(
        `app:${encodedOwnerId}:completed_quiz_${scopeId}`,
      );
    }
  }
  if (db) await pruneEmptyCacheStore(db);
}

async function clearQuizResponsePageCache(
  quizId: string,
  ownerId = storageOwner.ownerId,
) {
  const ownerRevision = storageOwner.revision;
  if (!isCurrentStorageOwner(ownerId, ownerRevision)) return;
  if (typeof window === 'undefined' || !quizId) return;
  const encodedQuizId = encodeURIComponent(quizId);
  const encodedOwnerId = encodeURIComponent(ownerId);
  const db = await openCacheDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(CACHE_STORE_NAME, 'readwrite');
        const store = tx.objectStore(CACHE_STORE_NAME);
        const request = store.getAllKeys();
        request.onsuccess = () => {
          for (const rawKey of request.result) {
            const key = String(rawKey);
            if (
              key.includes('quiz_responses:') &&
              key.includes(encodedOwnerId) &&
              (key.includes(quizId) || key.includes(encodedQuizId))
            )
              store.delete(rawKey);
          }
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  for (const key of Object.keys(localStorage)) {
    if (
      key.includes('quiz_responses:') &&
      key.includes(encodedOwnerId) &&
      (key.includes(quizId) || key.includes(encodedQuizId))
    )
      localStorage.removeItem(key);
  }

  // Remove response snapshots from local quiz objects while retaining the
  // quiz and its authoring data.
  for (const owner of [ownerId]) {
    const quizzes = await readLocal('quiz', owner);
    let changed = false;
    const updated = quizzes.map((item) => {
      if (item.id !== quizId || !Array.isArray(item.content?.responses))
        return item;
      const responses: any[] = [];
      if (responses.length === item.content.responses.length) return item;
      changed = true;
      return { ...item, content: { ...item.content, responses } };
    });
    if (changed) await writeLocal('quiz', updated, owner, ownerRevision);
  }
  if (db) await pruneEmptyCacheStore(db);
}

async function insertQuizResponse(
  quizId: string,
  response: any,
  ownerId = storageOwner.ownerId,
  ownerRevision = storageOwner.revision,
) {
  if (!isCurrentStorageOwner(ownerId, ownerRevision)) return false;
  // A previous request may have committed the response even if the browser
  // lost its confirmation. Check the attempt's idempotency key before trying
  // to re-upload files, since the successful save removes upload authorization.
  if (response.attemptId && response.attemptToken && response.submissionId) {
    const check = await fetch('/api/quiz-responses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quizId,
        response: {
          submissionId: response.submissionId,
          attemptToken: response.attemptToken,
          idempotencyCheck: true,
        },
      }),
      cache: 'no-store',
    }).catch(() => null);
    if (check?.ok) {
      const prior = await check.json().catch(() => null);
      if (prior?.success === true && prior?.responseId) return prior;
    }
  }
  const persistedResponse =
    response.attemptId ?
      (await HybridStorage.getAttemptResponseDraft(
        quizId,
        response.attemptId,
        ownerId,
      )) || response
    : response;
  if (!isCurrentStorageOwner(ownerId, ownerRevision)) return false;
  const answers =
    persistedResponse.responseMediaExternalized ?
      persistedResponse.answers || []
    : await externalizeResponseMedia(quizId, persistedResponse);
  if (!isCurrentStorageOwner(ownerId, ownerRevision)) return false;
  if (response.attemptId && response.attemptToken) {
    const draft = await HybridStorage.getQuizAttemptDraft(quizId, ownerId);
    if (
      !draft ||
      draft.attemptId !== response.attemptId ||
      !Array.isArray(draft.questionOrder)
    )
      return false;
    const attemptAnswers = Object.fromEntries(
      (answers || [])
        .filter((answer: any) => answer?.questionId)
        .map((answer: any) => [String(answer.questionId), answer]),
    );
    const attemptSync = await fetch('/api/quiz-attempts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: draft.remoteStarted ? 'save' : 'start',
        quizId,
        attemptId: response.attemptId,
        attemptToken: response.attemptToken,
        answers: attemptAnswers,
        questionOrder: draft.questionOrder,
        deviceKey: draft.deviceKey,
        userData: response.userData || draft.userData || {},
        currentQuestionIndex: draft.currentQuestionIndex || 0,
        visitedQuestionIds:
          response.visitedQuestionIds || draft.visitedQuestionIds || [],
        branchHistory: response.branchHistory || draft.branchHistory || [],
      }),
    });
    // A previously submitted attempt is safe to retry through the idempotent response endpoint.
    if (!attemptSync.ok && attemptSync.status !== 409) {
      const failure = await attemptSync.json().catch(() => null);
      throw new Error(
        failure?.error ||
          `Could not synchronize answers (HTTP ${attemptSync.status}).`,
      );
    }
    draft.answers = attemptAnswers;
    draft.remoteStarted = true;
    await HybridStorage.saveQuizAttemptDraft(quizId, draft, ownerId);
  }
  const { data: authSession } = await supabase.auth.getSession();
  if (
    !isCurrentStorageOwner(ownerId, ownerRevision) ||
    (ownerId !== 'guest' && authSession.session?.user?.id !== ownerId)
  )
    return false;
  const accessToken =
    ownerId !== 'guest' ? authSession.session?.access_token || '' : '';
  const result = await fetch('/api/quiz-responses', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify({
      quizId,
      response: {
        ...response,
        answers,
        userData: {
          ...(persistedResponse.userData || {}),
          country: persistedResponse.country || null,
          continent: persistedResponse.continent || null,
          timezone: persistedResponse.timezone || null,
          submissionReason: persistedResponse.submissionReason || 'completion',
          assessmentType: persistedResponse.assessmentType || 'quiz',
          categoryScores: persistedResponse.categoryScores || null,
          branchHistory: persistedResponse.branchHistory || [],
          startedAt: persistedResponse.startedAt || null,
          answeredQuestions:
            persistedResponse.answeredQuestions ?? answers.length,
        },
      },
    }),
  });
  const payload = await result.json().catch(() => null);
  if (!result.ok)
    throw new Error(
      payload?.error ||
        `The server could not save this response (HTTP ${result.status}).`,
    );
  return payload as {
    success: true;
    responseId: string;
    score: number;
    totalQuestions: number;
    answeredQuestions?: number;
    scorePossible?: number;
    categoryScores?: Record<string, { correct: number; total: number }>;
  };
}

async function externalizeResponseMedia(quizId: string, response: any) {
  const answers = Array.isArray(response.answers) ? response.answers : [];
  return Promise.all(
    answers.map(async (answer: any, index: number) => {
      if (!answer || typeof answer.fileUrl !== 'string') return answer;
      const unpacked = unpackPingWorldMediaUrl(answer.fileUrl);
      const source = unpacked.url || answer.fileUrl;
      if (!source.startsWith('data:')) return answer;
      const media = await fetch(source);
      if (!media.ok) throw new Error('Could not read uploaded response file.');
      const blob = await optimizeImageForStorage(await media.blob());
      if (blob.size > 50 * 1024 * 1024)
        throw new Error('Response files must be smaller than 50 MB to upload.');
      const mimeType = (blob.type || unpacked.type || '')
        .toLowerCase()
        .split(';')[0];
      const knownExtensions: Record<string, string> = {
        'application/pdf': 'pdf',
        'application/json': 'json',
        'application/zip': 'zip',
        'application/msword': 'doc',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
          'docx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
          'xlsx',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation':
          'pptx',
        'text/plain': 'txt',
        'text/csv': 'csv',
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'image/gif': 'gif',
        'image/apng': 'apng',
        'image/avif': 'avif',
        'image/svg+xml': 'svg',
        'image/bmp': 'bmp',
      };
      const extension =
        knownExtensions[mimeType] ||
        mimeType
          .split('/')[1]
          ?.replace(/[^a-zA-Z0-9]/g, '')
          .slice(0, 12) ||
        'bin';
      const path = `${safeStorageSegment(quizId)}/${safeStorageSegment(String(response.attemptId))}/${safeStorageSegment(String(answer.questionId || index))}-${await blobFingerprint(blob)}.${extension}`;
      if (!response.attemptId || !response.attemptToken) {
        throw new Error(
          'This response upload has no active attempt authorization. Keep the response saved locally and retry from the assessment.',
        );
      }
      const contentType =
        blob.type || unpacked.type || 'application/octet-stream';
      const signingResponse = await fetch('/api/quiz-response-media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quizId,
          attemptId: response.attemptId,
          attemptToken: response.attemptToken,
          questionId: String(answer.questionId || ''),
          objectPath: path,
          contentType,
          fileSize: blob.size,
        }),
      });
      const signed = await signingResponse.json().catch(() => null);
      if (!signingResponse.ok || typeof signed?.token !== 'string') {
        throw new Error(
          signed?.error ||
            `Could not authorize response file upload (HTTP ${signingResponse.status}).`,
        );
      }
      const { error: uploadError } = await supabaseStorage.storage
        .from('quiz-response-media')
        .uploadToSignedUrl(path, signed.token, blob, {
          contentType,
          cacheControl: '3600',
          upsert: true,
        });
      if (uploadError)
        throw new Error(`Response file upload failed: ${uploadError.message}`);
      return { ...answer, fileUrl: path, fileType: blob.type || unpacked.type };
    }),
  );
}

async function flushPendingResponses(ownerId = storageOwner.ownerId) {
  if (!isOnline() || typeof window === 'undefined') return;
  const ownerRevision = storageOwner.revision;
  if (!isCurrentStorageOwner(ownerId, ownerRevision)) return;
  const queueKey = pendingResponsesKey(ownerId);
  let pending: Array<{ quizId: string; response: any }>;
  try {
    pending =
      (await readCacheValue<Array<{ quizId: string; response: any }>>(
        queueKey,
      )) || [];
    if (!Array.isArray(pending) || pending.length === 0) return;
  } catch {
    return;
  }

  for (let index = 0; index < pending.length; index++) {
    if (!isCurrentStorageOwner(ownerId, ownerRevision)) return;
    const item = pending[index];
    try {
      const saved = await insertQuizResponse(item.quizId, item.response, ownerId, ownerRevision);
      if (!saved || typeof saved !== 'object' || saved.success !== true) break;
      if (item.response?.attemptId) {
        const draftKey = `quiz_attempt:${encodeURIComponent(ownerId)}:${getAttemptSessionId()}:${encodeURIComponent(item.quizId)}`;
        await deleteCacheValue(draftKey).catch(() => false);
      }
      pending.splice(index, 1);
      index--;
      if (!isCurrentStorageOwner(ownerId, ownerRevision)) return;
      await writeCacheValue(queueKey, pending);
    } catch (error) {
      reportResponseSyncFailure(error);
      break;
    }
  }
}

async function flushPendingAttemptQuits(ownerId = storageOwner.ownerId) {
  if (!isOnline() || typeof window === 'undefined') return;
  const ownerRevision = storageOwner.revision;
  if (!isCurrentStorageOwner(ownerId, ownerRevision)) return;
  const queueKey = pendingAttemptQuitsKey(ownerId);
  const pending =
    (await readCacheValue<
      Array<{ quizId: string; attemptId: string; attemptToken: string }>
    >(queueKey)) || [];
  if (!isCurrentStorageOwner(ownerId, ownerRevision)) return;
  for (let index = 0; index < pending.length; index++) {
    if (!isCurrentStorageOwner(ownerId, ownerRevision)) return;
    const item = pending[index];
    try {
      const response = await fetch('/api/quiz-attempts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'quit',
          quizId: item.quizId,
          attemptId: item.attemptId,
          attemptToken: item.attemptToken,
        }),
      });
      if (!response.ok) break;
      pending.splice(index, 1);
      index--;
      if (!isCurrentStorageOwner(ownerId, ownerRevision)) return;
      await writeCacheValue(queueKey, pending);
    } catch {
      break;
    }
  }
}

if (typeof window !== 'undefined') {
  let onlineRetryInFlight = false;
  window.addEventListener('online', () => {
    if (onlineRetryInFlight) return;
    onlineRetryInFlight = true;
    void (async () => {
      try {
        const userId = await getActiveUserId();
        if (!userId) return;
        if (userId !== storageOwner.ownerId) await setActiveStorageUser(userId);
        for (const type of ALL_TYPES) {
          await pushUnsyncedItems(type, userId);
          await syncFromRemote(type, undefined, userId);
        }
        await flushPendingResponses(userId);
        await flushPendingAttemptQuits(userId);
        await flushPendingQuizDeletes(userId);
      } finally {
        onlineRetryInFlight = false;
      }
    })();
  });
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export const HybridStorage = {
  async getOfflineValue<T>(key: string): Promise<T | null> {
    const currentUserId = await getActiveUserId();
    const owner = currentUserId || storageOwner.ownerId;
    if (owner !== storageOwner.ownerId) await setActiveStorageUser(owner);
    const ownerRevision = storageOwner.revision;
    if (!isCurrentStorageOwner(owner, ownerRevision)) return null;
    const value = await readCacheValue<T>(`app:${encodeURIComponent(owner)}:${key}`);
    return isCurrentStorageOwner(owner, ownerRevision) ? value : null;

  },
  async setOfflineValue<T>(key: string, value: T): Promise<void> {
    const currentUserId = await getActiveUserId();
    const owner = currentUserId || storageOwner.ownerId;
    if (owner !== storageOwner.ownerId) await setActiveStorageUser(owner);
    const ownerRevision = storageOwner.revision;
    if (!isCurrentStorageOwner(owner, ownerRevision))
      throw new Error('The active account changed before the cache write.');
    if (
      !(await writeCacheValue(
        `app:${encodeURIComponent(owner)}:${key}`,
        value,
      ))
    )
      throw new Error('Could not save data to IndexedDB on this device.');
    if (!isCurrentStorageOwner(owner, ownerRevision))
      throw new Error('The active account changed while saving the cache value.');
  },
  async removeOfflineValue(key: string): Promise<void> {
    const currentUserId = await getActiveUserId();
    const owner = currentUserId || storageOwner.ownerId;
    if (owner !== storageOwner.ownerId) await setActiveStorageUser(owner);
    const ownerRevision = storageOwner.revision;
    if (!isCurrentStorageOwner(owner, ownerRevision))
      throw new Error('The active account changed before the cache removal.');
    if (
      !(await deleteCacheValue(
        `app:${encodeURIComponent(owner)}:${key}`,
      ))
    )
      throw new Error('Could not remove data from IndexedDB on this device.');
    if (!isCurrentStorageOwner(owner, ownerRevision))
      throw new Error('The active account changed while removing the cache value.');
  },
  /** Select the isolated browser cache for the active account. */
  setUserId(userId?: string | null) {
    return setActiveStorageUser(userId);
  },

  async flushPendingResponses() {
    const scope = await resolveStorageOwnerScope();
    if (!scope) return;
    return flushPendingResponses(scope.ownerId);
  },
  async quitQuizAttempt(
    quizId: string,
    attemptId: string,
    attemptToken: string,
  ) {
    const scope = await resolveStorageOwnerScope();
    if (!scope) throw new Error('The active account changed before the attempt could be closed.');
    const queueOwner = scope.ownerId;
    const ownerRevision = scope.revision;
    const queueKey = pendingAttemptQuitsKey(queueOwner);
    if (!isOnline()) {
      const pending =
        (await readCacheValue<
          Array<{ quizId: string; attemptId: string; attemptToken: string }>
        >(queueKey)) || [];
      if (!isCurrentStorageOwner(queueOwner, ownerRevision))
        throw new Error('The active account changed while closing the attempt.');
      if (
        !(await writeCacheValue(queueKey, [
          ...pending,
          { quizId, attemptId, attemptToken },
        ]))
      )
        throw new Error(
          'The quit request could not be saved for later cleanup.',
        );
      if (!isCurrentStorageOwner(queueOwner, ownerRevision))
        throw new Error('The active account changed while closing the attempt.');
      await this.deleteQuizAttemptDraft(quizId, queueOwner);
      if (!isCurrentStorageOwner(queueOwner, ownerRevision))
        throw new Error('The active account changed while closing the attempt.');
      return { success: true, queued: true };
    }
    const response = await fetch('/api/quiz-attempts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'quit', quizId, attemptId, attemptToken }),
      signal: AbortSignal.timeout(8000),
    });
    const payload = await response.json().catch(() => null);
    if (!isCurrentStorageOwner(queueOwner, ownerRevision))
      throw new Error('The active account changed while closing the attempt.');
    if (!response.ok || payload?.success !== true)
      throw new Error(
        payload?.error || 'The attempt could not be closed. Please retry.',
      );
    await this.deleteQuizAttemptDraft(quizId, queueOwner);
    if (!isCurrentStorageOwner(queueOwner, ownerRevision))
      throw new Error('The active account changed while closing the attempt.');
    return payload as { success: true; completed?: boolean };
  },
  async getCacheCounts() {
    const currentUserId = await getActiveUserId();
    const owner = currentUserId || storageOwner.ownerId;
    if (owner !== storageOwner.ownerId) await setActiveStorageUser(owner);
    const ownerRevision = storageOwner.revision;
    const [quizzes, drafts, messages, documents, links, history] =
      await Promise.all([
        readLocal('quiz', owner),
        readLocal('draft', owner),
        readLocal('message', owner),
        readLocal('document', owner),
        readLocal('link', owner),
        readLocal('composer_history', owner),
      ]);
    if (!isCurrentStorageOwner(owner, ownerRevision))
      return { quizzes: 0, messages: 0, documents: 0, links: 0, history: 0 };
    return {
      quizzes: quizzes.length + drafts.length,
      messages: messages.length,
      documents: documents.length,
      links: links.length,
      history: history.length,
    };
  },
  /**
   * Count records for the current account without fetching their payloads.
   * `quiz_response` optionally scopes to a quiz id and includes active attempts.
   */
  async count(
    type: StorageItem['type'] | 'quiz_response',
    id?: string,
  ): Promise<number> {
    const currentUserId = await getActiveUserId();
    const owner = currentUserId || storageOwner.ownerId;
    if (owner !== storageOwner.ownerId) await setActiveStorageUser(owner);
    const ownerRevision = storageOwner.revision;
    if (type === 'quiz_response') {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!isCurrentStorageOwner(owner, ownerRevision)) return 0;
        if (
          owner !== 'guest' &&
          session?.access_token &&
          session.user?.id === owner &&
          isOnline()
        ) {
          const endpoint =
            id ?
              `/api/quiz-response-counts?quizId=${encodeURIComponent(id)}`
            : '/api/quiz-response-counts';
          const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ accessToken: session.access_token }),
            cache: 'no-store',
          });
          if (response.ok && isCurrentStorageOwner(owner, ownerRevision)) {
            const payload = await response.json();
            if (!isCurrentStorageOwner(owner, ownerRevision)) return 0;
            if (typeof payload.count === 'number') return payload.count;
            return Object.values(payload.counts || {}).reduce<number>(
              (sum, value) => sum + Math.max(0, Number(value) || 0),
              0,
            );
          }
        }
      } catch {
        /* local cache remains useful while offline or auth refreshes */
      }
      if (id) {
        const localQuizzes = await readLocal('quiz', owner);
        const guestQuizzes =
          owner === 'guest' ? [] : await readLocal('quiz', 'guest');
        const quiz = [...flattenItems(localQuizzes), ...flattenItems(guestQuizzes)]
          .find((item) => item.id === id);
        const local = Array.isArray(quiz?.responses) ? quiz.responses.length : 0;
        const attempts = await countCachedAttempts(owner, id, getAttemptSessionId());
        return isCurrentStorageOwner(owner, ownerRevision) ? local + attempts : 0;
      }
      const quizzes = await readLocal('quiz', owner);
      const guest = owner === 'guest' ? [] : await readLocal('quiz', 'guest');
      const attempts =
        (await countCachedAttempts(owner, undefined, getAttemptSessionId())) +
        (owner === 'guest' ? 0 : (
          await countCachedAttempts('guest', undefined, getAttemptSessionId())
        ));
      if (!isCurrentStorageOwner(owner, ownerRevision)) return 0;
      return (
        [...quizzes, ...guest].reduce(
          (sum, quiz) =>
            sum +
            (Array.isArray(quiz.content?.responses) ?
              quiz.content.responses.length
            : 0),
          0,
        ) + attempts
      );
    }
    if (type === 'quiz' && isOnline() && owner !== 'guest') {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (
          session?.access_token &&
          session.user?.id === owner &&
          session.user.email_confirmed_at
        ) {
          const response = await fetch(
            `/api/quizzes?count=1${id ? `&id=${encodeURIComponent(id)}` : ''}`,
            {
              headers: { Authorization: `Bearer ${session.access_token}` },
              cache: 'no-store',
            },
          );
          if (response.ok && isCurrentStorageOwner(owner, ownerRevision)) {
            const payload = await response.json() as { totalCount?: unknown };
            if (typeof payload.totalCount === 'number') {
              const pendingLocal = (
                await readLocal('quiz', owner)
              ).filter((item) => !item.is_synced && (!id || item.id === id)).length;
              return isCurrentStorageOwner(owner, ownerRevision) ? payload.totalCount + pendingLocal : 0;
            }
          }
        }
      } catch {
        /* Fall back to the local cache when the quiz API is unavailable. */
      }
    }
    const localMatch = (item: StorageItem) => !id || item.id === id;
    const table = storageNames[type].table;
    if (type !== 'quiz' && table && !LOCAL_ONLY_TYPES.includes(type) && isOnline() && owner !== 'guest') {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (isCurrentStorageOwner(owner, ownerRevision) && session?.user?.id === owner) {
          const ownerColumn =
            type === 'message' ? 'recipient_id'
            : type === 'link' ? 'creator_id'
            : 'user_id';
          let query = supabase
            .from(table)
            .select('id', { count: 'exact', head: true })
            .eq(ownerColumn, owner);
          if (id) query = query.eq('id', id);
          const { count, error } = await query;
          if (!error && typeof count === 'number' && isCurrentStorageOwner(owner, ownerRevision)) {
            // The server count is metadata-only. Read the local record bundle
            // only to add writes that have not reached the server yet.
            const pendingLocal = (
              await readLocal(type, owner)
            ).filter((item) => localMatch(item) && !item.is_synced).length;
            return isCurrentStorageOwner(owner, ownerRevision) ? count + pendingLocal : 0;
          }
        }
      } catch {
        /* use the local count when remote counting is unavailable */
      }
    }
    const localRows = await readLocal(type, owner);
    return isCurrentStorageOwner(owner, ownerRevision) ? localRows.filter(localMatch).length : 0;
  },
  async clearLocalCache() {
    const db = await openCacheDb();

    if (db && db.objectStoreNames.contains(CACHE_STORE_NAME)) {
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(CACHE_STORE_NAME, 'readwrite');
        const store = transaction.objectStore(CACHE_STORE_NAME);
        store.clear();
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
      await pruneEmptyCacheStore(db);
    }
    const cachePrefixes = [
      'pw_quizzes',
      'pw_messages',
      'pw_posts',
      'pw_links',
      'pw_games',
      'pw_documents',
      'pw_composer_history',
      'pw_quiz_drafts',
      'pw2_',
      'pw_v2:',
      'pw_queue:',
      'pw_quiz_responses_pending_',
      'pw_storage_legacy_migrated_v1_',
      'pw_quiz_seed_template_',
      'pw_quiz_attempt:',
      'pw_quiz_submission:',
      'pw_quiz_feedback:',
      'pw_quiz_response_queue_v2:',
      'pw2_',
      'pw_v2:',
      'completed_quiz_',
    ];
    Object.keys(localStorage).forEach((key) => {
      if (
        key !== 'pw_quiz_template_v1' &&
        cachePrefixes.some((prefix) => key.startsWith(prefix))
      )
        localStorage.removeItem(key);
    });
  },
  async clearQuizLocalData(
    quizId: string,
    options?: { removeCompletionMarker?: boolean },
  ) {
    const scope = await resolveStorageOwnerScope();
    if (!scope) return false;
    await clearScopedCache(
      quizId,
      Boolean(options?.removeCompletionMarker),
      'quiz',
      scope.ownerId,
    );
    return isCurrentStorageOwner(scope.ownerId, scope.revision);
  },
  async clearQuizResponseCache(quizId: string) {
    const scope = await resolveStorageOwnerScope();
    if (!scope) return false;
    await clearQuizResponsePageCache(quizId, scope.ownerId);
    return isCurrentStorageOwner(scope.ownerId, scope.revision);
  },
  // Add dedicated post helpers
  async savePost(postData: any) {
    return this.save(postData.id || `post_${Date.now()}`, postData, 'post');
  },

  async getPosts(onUpdate?: (items: any[]) => void) {
    return this.getAll('post', onUpdate);
  },

  async deletePost(id: string) {
    return this.delete(id, 'post');
  },

  async saveQuizDraft(quizId: string, content: Quiz) {
    return this.save(`draft-${quizId}`, content, 'draft');
  },

  async saveTemplatePreviewResponse(
    quizId: string,
    response: Record<string, any>,
  ) {
    const scope = await resolveStorageOwnerScope();
    if (!scope)
      throw new Error('The active account changed before the preview response could be saved.');
    const key = createStorageTemplateResponseKey(scope.ownerId, quizId);
    const existing = (await readCacheValue<any[]>(key)) || [];
    if (!isCurrentStorageOwner(scope.ownerId, scope.revision))
      throw new Error('The active account changed while loading preview responses.');
    const responseId = String(
      response.id || response.timestamp || createUuid(),
    );
    const next = [
      response,
      ...existing.filter(
        (item) => String(item?.id || item?.timestamp || '') !== responseId,
      ),
    ].slice(0, 100);
    if (!(await writeCacheValue(key, next))) {
      throw new Error('Preview response could not be saved in IndexedDB.');
    }
    if (!isCurrentStorageOwner(scope.ownerId, scope.revision))
      throw new Error('The active account changed while saving preview responses.');
  },

  async getTemplatePreviewResponse(quizId: string) {
    const scope = await resolveStorageOwnerScope();
    if (!scope) return [];
    const key = createStorageTemplateResponseKey(scope.ownerId, quizId);
    const existing = await readCacheValue<any[]>(key);
    if (!isCurrentStorageOwner(scope.ownerId, scope.revision)) return [];
    if (existing) return existing;
    throw new Error(
      'Preview response could not be fetched from the IndexedDB.',
    );
  },

  async clearTemplatePreviewResponses(quizId: string) {
    const scope = await resolveStorageOwnerScope();
    if (!scope) return false;
    const key = createStorageTemplateResponseKey(scope.ownerId, quizId);
    if (!(await deleteCacheValue(key))) {
      throw new Error(
        'Could not clear template preview responses from IndexedDB.',
      );
    }
    if (!isCurrentStorageOwner(scope.ownerId, scope.revision)) return false;
    await clearQuizResponsePageCache(quizId, scope.ownerId);
    return isCurrentStorageOwner(scope.ownerId, scope.revision);
  },

  async getQuizDraft(quizId: string): Promise<Quiz | null> {
    const scope = await resolveStorageOwnerScope();
    if (!scope) return null;
    const drafts = await readLocal('draft', scope.ownerId);
    if (!isCurrentStorageOwner(scope.ownerId, scope.revision)) return null;
    return (
      (drafts.find((item) => item.id === `draft-${quizId}`)?.content as Quiz) ||
      null
    );
  },

  async deleteQuizDraft(quizId: string) {
    const scope = await resolveStorageOwnerScope();
    if (!scope) return false;
    const removed = await this.delete(`draft-${quizId}`, 'draft', scope.ownerId);
    if (!isCurrentStorageOwner(scope.ownerId, scope.revision)) return removed;
    try {
      for (const key of Object.keys(localStorage)) {
        if (
          !key.startsWith('pw_quiz_drafts_') ||
          !key.includes(encodeURIComponent(scope.ownerId))
        )
          continue;
        try {
          const parsed = JSON.parse(localStorage.getItem(key) || 'null');
          if (
            parsed?.id === quizId ||
            parsed?.quizId === quizId ||
            parsed?.id === `draft-${quizId}`
          )
            localStorage.removeItem(key);
        } catch {
          /* Keep unreadable legacy data rather than risk deleting another draft. */
        }
      }
    } catch {}
    return removed;
  },

  async saveQuizAttemptDraft(
    quizId: string,
    draft: Record<string, unknown>,
    ownerHint?: string,
  ) {
    const scope = await resolveStorageOwnerScope(ownerHint);
    if (!scope) throw new Error('The active account changed before the attempt draft could be saved.');
    const key = `quiz_attempt:${encodeURIComponent(scope.ownerId)}:${getAttemptSessionId()}:${encodeURIComponent(quizId)}`;
    if (!(await writeCacheValue(key, { ...draft, updatedAt: Date.now() }))) {
      throw new Error(
        'Assessment progress could not be saved to IndexedDB on this device.',
      );
    }
    if (!isCurrentStorageOwner(scope.ownerId, scope.revision))
      throw new Error('The active account changed while saving the attempt draft.');
  },

  async getQuizAttemptDraft(
    quizId: string,
    ownerHint?: string,
  ): Promise<Record<string, any> | null> {
    const scope = await resolveStorageOwnerScope(ownerHint);
    if (!scope) return null;
    const key = `quiz_attempt:${encodeURIComponent(scope.ownerId)}:${getAttemptSessionId()}:${encodeURIComponent(quizId)}`;
    const draft = await readCacheValue<Record<string, any>>(key);
    return isCurrentStorageOwner(scope.ownerId, scope.revision) ? draft : null;
  },

  async deleteQuizAttemptDraft(quizId: string, ownerHint?: string) {
    const scope = await resolveStorageOwnerScope(ownerHint);
    if (!scope) return false;
    const key = `quiz_attempt:${encodeURIComponent(scope.ownerId)}:${getAttemptSessionId()}:${encodeURIComponent(quizId)}`;
    if (!(await deleteCacheValue(key)))
      throw new Error(
        'Assessment attempt cache could not be cleared from IndexedDB.',
      );
    return isCurrentStorageOwner(scope.ownerId, scope.revision);
  },

  async prepareQuizAttemptSnapshot(
    quizId: string,
    snapshot: Record<string, any>,
  ) {
    const answers =
      snapshot.answers && typeof snapshot.answers === 'object' ?
        snapshot.answers
      : {};
    const items = Object.values(answers);
    if (
      !items.some(
        (answer: any) =>
          typeof answer?.fileUrl === 'string' &&
          (
            unpackPingWorldMediaUrl(answer.fileUrl).url || answer.fileUrl
          ).startsWith('data:'),
      )
    )
      return snapshot;
    const externalized = await externalizeResponseMedia(quizId, {
      submissionId: snapshot.attemptId,
      attemptId: snapshot.attemptId,
      attemptToken: snapshot.attemptToken,
      answers: items,
    });
    return {
      ...snapshot,
      answers: Object.fromEntries(
        externalized
          .filter((answer: any) => answer?.questionId)
          .map((answer: any) => [String(answer.questionId), answer]),
      ),
    };
  },

  async storeAttemptResponseDraft(
    quizId: string,
    response: Record<string, any>,
    ownerHint?: string,
  ) {
    const scope = await resolveStorageOwnerScope(ownerHint);
    if (!scope) throw new Error('The active account changed before the response draft could be saved.');
    const answers = await externalizeResponseMedia(quizId, response);
    if (!isCurrentStorageOwner(scope.ownerId, scope.revision))
      throw new Error('The active account changed while preparing the response draft.');
    const compactResponse = {
      ...response,
      answers,
      responseMediaExternalized: true,
    };
    const key = `quiz_submission:${encodeURIComponent(scope.ownerId)}:${getAttemptSessionId()}:${encodeURIComponent(quizId)}:${encodeURIComponent(String(response.attemptId || response.submissionId || 'pending'))}`;
    if (!(await writeCacheValue(key, compactResponse))) {
      throw new Error(
        'The response could not be cached in IndexedDB on this device.',
      );
    }
    if (!isCurrentStorageOwner(scope.ownerId, scope.revision))
      throw new Error('The active account changed while saving the response draft.');
    return compactResponse;
  },

  async getAttemptResponseDraft(
    quizId: string,
    attemptId: string,
    ownerHint?: string,
  ) {
    const scope = await resolveStorageOwnerScope(ownerHint);
    if (!scope) return null;
    const key = `quiz_submission:${encodeURIComponent(scope.ownerId)}:${getAttemptSessionId()}:${encodeURIComponent(quizId)}:${encodeURIComponent(attemptId)}`;
    const draft = await readCacheValue<Record<string, any>>(key);
    return isCurrentStorageOwner(scope.ownerId, scope.revision) ? draft : null;
  },

  async deleteAttemptResponseDraft(
    quizId: string,
    attemptId: string,
    ownerHint?: string,
  ) {
    const scope = await resolveStorageOwnerScope(ownerHint);
    if (!scope) return false;
    const key = `quiz_submission:${encodeURIComponent(scope.ownerId)}:${getAttemptSessionId()}:${encodeURIComponent(quizId)}:${encodeURIComponent(attemptId)}`;
    if (!(await deleteCacheValue(key)))
      throw new Error(
        'Assessment response cache could not be cleared from IndexedDB.',
      );
    return isCurrentStorageOwner(scope.ownerId, scope.revision);
  },

  async getQuizResponses(
    quizId: string,
    offsetOrCursor: number | string = 0,
    fallbackQuiz?: any,
  ): Promise<{
    responses: any[];
    nextOffset: number | null;
    nextCursor?: string | null;
    totalCount?: number;
    submittedCount?: number;
    activeCount?: number;
    attemptsUnavailable?: boolean;
    pollResults?: Array<{
      questionId: string;
      text: string;
      category: string;
      totalVotes: number;
      options: Array<{ label: string; votes: number }>;
    }>;
    pollTruncated?: boolean;
    responsesPublicId?: string | null;
    isLocalOnly?: boolean;
    isCached?: boolean;
  }> {
    const currentUserId = await getActiveUserId();
    const cacheOwner = currentUserId || storageOwner.ownerId;
    if (cacheOwner !== storageOwner.ownerId)
      await setActiveStorageUser(cacheOwner);
    const ownerRevision = storageOwner.revision;
    let session = null;
    try {
      const { data } = await supabase.auth.getSession();
      session = data?.session;
      if (!isCurrentStorageOwner(cacheOwner, ownerRevision))
        return { responses: [], nextOffset: null, isLocalOnly: true };
      if (!session?.access_token) {
        const { data: refreshed } = await supabase.auth.refreshSession();
        if (refreshed?.session) session = refreshed.session;
      }
    } catch {}

    const pageKey =
      typeof offsetOrCursor === 'string' ?
        `cursor:${offsetOrCursor}`
      : `offset:${Math.max(0, Math.floor(offsetOrCursor))}`;
    const responseCacheKey = `quiz_responses:${encodeURIComponent(cacheOwner)}:${encodeURIComponent(quizId)}:${encodeURIComponent(pageKey)}`;
    const readCachedPage = () =>
      readCacheValue<{
        responses: any[];
        nextOffset: number | null;
        nextCursor?: string | null;
        totalCount?: number;
        pollResults?: Array<{
          questionId: string;
          text: string;
          category: string;
          totalVotes: number;
          options: Array<{ label: string; votes: number }>;
        }>;
        pollTruncated?: boolean;
      }>(responseCacheKey);

    const loadLocalResponses = async () => {
      if (!isCurrentStorageOwner(cacheOwner, ownerRevision))
        return { responses: [], nextOffset: null, isLocalOnly: true };
      const cachedPage = await readCacheValue<{
        responses: any[];
        nextOffset: number | null;
        nextCursor?: string | null;
        totalCount?: number;
        pollResults?: Array<{
          questionId: string;
          text: string;
          category: string;
          totalVotes: number;
          options: Array<{ label: string; votes: number }>;
        }>;
        pollTruncated?: boolean;
      }>(responseCacheKey);
      if (!isCurrentStorageOwner(cacheOwner, ownerRevision))
        return { responses: [], nextOffset: null, isLocalOnly: true };
      if (cachedPage && Array.isArray(cachedPage.responses)) {
        return { ...cachedPage, isLocalOnly: true, isCached: true };
      }

      const localQuizzes = await readLocal('quiz', cacheOwner);
      const guestQuizzes =
        cacheOwner !== 'guest' ? await readLocal('quiz', 'guest') : [];
      const allLocal = [
        ...flattenItems(localQuizzes),
        ...flattenItems(guestQuizzes),
      ];
      const targetQuiz = fallbackQuiz || allLocal.find((q) => q.id === quizId);
      let localResponses =
        Array.isArray(targetQuiz?.responses) ? [...targetQuiz.responses] : [];

      if (
        quizId === 'pingworld-mastery-showcase' ||
        quizId === 'pingworld-showcase-assessment'
      ) {
        try {
          const templateStored =
            (await readCacheValue<any[]>(
              `template_responses:${encodeURIComponent(quizId)}`,
            )) || [];
          if (Array.isArray(templateStored) && templateStored.length > 0) {
            localResponses = [...templateStored, ...localResponses];
          }
        } catch {}
      }

      try {
        const queueOwner = cacheOwner;
        const queueKey = pendingResponsesKey(queueOwner);
        const pending =
          (await readCacheValue<Array<{ quizId: string; response: any }>>(
            queueKey,
          )) || [];
        const matchingPending = pending
          .filter((item) => item.quizId === quizId)
          .map((item) => item.response);
        if (matchingPending.length > 0) {
          localResponses = [...matchingPending, ...localResponses];
        }
      } catch {}

      // Deduplicate responses by id
      const seenIds = new Set<string>();
      localResponses = localResponses.filter((item) => {
        const key = item?.id || `${item?.timestamp}-${item?.score}`;
        if (seenIds.has(key)) return false;
        seenIds.add(key);
        return true;
      });

      localResponses.sort(
        (a, b) =>
          new Date(
            b?.timestamp || b?.submittedAt || b?.startedAt || 0,
          ).getTime() -
          new Date(
            a?.timestamp || a?.submittedAt || a?.startedAt || 0,
          ).getTime(),
      );
      return {
        responses: localResponses,
        nextOffset: null,
        nextCursor: null,
        totalCount: localResponses.length,
        isLocalOnly: true,
      };
    };

    const cachedPage = await readCachedPage();

    if (session?.user?.id && session.user.id !== cacheOwner)
      return { responses: [], nextOffset: null, isLocalOnly: true };
    if (!session?.access_token || cacheOwner === 'guest' || !isOnline()) {
      const local = await loadLocalResponses();
      if (local.responses.length > 0) return local;
      return cachedPage && Array.isArray(cachedPage.responses) ?
          { ...cachedPage, isLocalOnly: true, isCached: true }
        : local;
    }

    try {
      const responseResult = await fetch(
        `/api/quizzes/${encodeURIComponent(quizId)}/responses?${typeof offsetOrCursor === 'string' ? `cursor=${encodeURIComponent(offsetOrCursor)}` : 'limit=50'}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accessToken: session.access_token }),
          cache: 'no-store',
        },
      );
      if (!isCurrentStorageOwner(cacheOwner, ownerRevision))
        return { responses: [], nextOffset: null, isLocalOnly: true };
      if (!responseResult.ok) {
        const failure = await responseResult.json().catch(() => ({}));
        console.error('[Quiz feedback] Cloud response refresh failed:', {
          status: responseResult.status,
          error:
            typeof failure?.error === 'string' ?
              failure.error
            : 'Unknown response loading error.',
          diagnostic:
            (
              process.env.NODE_ENV !== 'production' &&
              typeof failure?.diagnostic === 'string'
            ) ?
              failure.diagnostic
            : undefined,
        });
        const local = await loadLocalResponses();
        if (local.responses.length > 0) return local;
        return cachedPage && Array.isArray(cachedPage.responses) ?
            { ...cachedPage, isLocalOnly: true, isCached: true }
          : local;
      }
      const {
        responses: data = [],
        nextOffset = null,
        nextCursor = null,
        totalCount,
        submittedCount,
        activeCount,
        attemptsUnavailable = false,
        pollResults,
        pollTruncated = false,
        responsesPublicId,
      } = (await responseResult.json()) as {
        responses?: any[];
        nextOffset?: number | null;
        nextCursor?: string | null;
        totalCount?: number;
        submittedCount?: number;
        activeCount?: number;
        attemptsUnavailable?: boolean;
        pollResults?: Array<{
          questionId: string;
          text: string;
          category: string;
          totalVotes: number;
          options: Array<{ label: string; votes: number }>;
        }>;
        pollTruncated?: boolean;
        responsesPublicId?: string | null;
      };
      const mapped = (data || []).map((row: any) => {
        const metadata = row.userData || {};
        const userData = { ...metadata };
        delete userData.country;
        delete userData.continent;
        delete userData.timezone;
        delete userData.submissionReason;
        delete userData.assessmentType;
        delete userData.categoryScores;
        delete userData.answeredQuestions;
        delete userData.scorePossible;
        delete userData.currentPathQuestionIds;
        delete userData.pathQuestionSnapshots;
        delete userData.branchHistory;
        delete userData.startedAt;
        delete userData.durationSeconds;
        delete userData.isSignedUser;
        delete userData.signedUser;
        delete userData.responseMediaExternalized;
        delete userData.attemptTokenHash;
        delete userData.deviceKeyHash;
        delete userData.attemptId;
        delete userData.attemptToken;
        delete userData.deviceKey;
        const answers = Array.isArray(row.answers) ? row.answers : [];
        return {
          id: row.id,
          takerNumber: row.takerNumber,
          timestamp: row.timestamp,
          score: row.score || 0,
          totalQuestions: row.totalQuestions || 0,
          userData,
          answers,
          ...(row.status ? { status: row.status } : {}),
          startedAt: metadata.startedAt || row.startedAt || null,
          submittedAt: row.timestamp,
          durationSeconds:
            metadata.durationSeconds ?? row.durationSeconds ?? null,
          country: metadata.country,
          continent: metadata.continent,
          submissionReason: metadata.submissionReason || row.submissionReason,
          assessmentType: metadata.assessmentType,
          categoryScores: metadata.categoryScores,
          answeredQuestions:
            metadata.answeredQuestions ?? row.answeredQuestions,
          scorePossible: metadata.scorePossible ?? row.scorePossible,
          currentPathQuestionIds:
            metadata.currentPathQuestionIds ?? row.currentPathQuestionIds,
          pathQuestionSnapshots:
            metadata.pathQuestionSnapshots ?? row.pathQuestionSnapshots,
          branchHistory: metadata.branchHistory || row.branchHistory || [],
          isSignedUser: Boolean(metadata.isSignedUser ?? row.isSignedUser),
          signedUser: metadata.signedUser || row.signedUser || null,
        };
      });

      if (!isCurrentStorageOwner(cacheOwner, ownerRevision))
        return { responses: [], nextOffset: null, isLocalOnly: true };
      await writeCacheValue(responseCacheKey, {
        responses: mapped,
        nextOffset,
        nextCursor,
        totalCount,
        pollResults,
        pollTruncated,
      });
      return {
        responses: mapped,
        nextOffset,
        nextCursor,
        totalCount,
        submittedCount,
        activeCount,
        attemptsUnavailable,
        pollResults,
        pollTruncated,
        responsesPublicId,
        isLocalOnly: false,
      };
    } catch {
      if (!isCurrentStorageOwner(cacheOwner, ownerRevision))
        return { responses: [], nextOffset: null, isLocalOnly: true };
      return cachedPage && Array.isArray(cachedPage.responses) ?
          { ...cachedPage, isLocalOnly: true, isCached: true }
        : loadLocalResponses();
    }
  },

  async clearQuizResponses(quizId: string) {
    const scope = await resolveStorageOwnerScope();
    if (!scope) throw new Error('Sign in to clear assessment responses.');
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (
      !session?.access_token ||
      session.user?.id !== scope.ownerId ||
      !isCurrentStorageOwner(scope.ownerId, scope.revision)
    )
      throw new Error('Sign in to clear assessment responses.');
    const result = await fetch(
      `/api/quizzes/${encodeURIComponent(quizId)}/responses?all=1`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: 'no-store',
      },
    );
    const payload = await result.json();
    if (!result.ok || payload.success !== true)
      throw new Error(payload.error || 'Could not clear assessment responses.');
    if (!isCurrentStorageOwner(scope.ownerId, scope.revision)) return false;
    await clearQuizResponsePageCache(quizId, scope.ownerId);
    return isCurrentStorageOwner(scope.ownerId, scope.revision);
  },

  /**
   * Save a resource.
   * 1. Writes to local cache IMMEDIATELY (no network wait).
   * 2. Pushes to Supabase in the background if online.
   */
  async save(
    key: string,
    content: any,
    type: StorageItem['type'],
    options: { requireRemote?: boolean } = {},
  ) {
    const currentUserId = await getActiveUserId();
    const saveOwner = currentUserId || storageOwner.ownerId;
    if (saveOwner !== storageOwner.ownerId)
      await setActiveStorageUser(saveOwner);
    const saveRevision = storageOwner.revision;
    if (!isCurrentStorageOwner(saveOwner, saveRevision))
      throw new Error('The active account changed before the save could begin.');
    const timestamp = new Date().toISOString();

    const item: StorageItem = {
      id: type === 'draft' ? key : content.id || key || createUuid(),
      ownerId: saveOwner,
      type,
      content,
      updated_at: timestamp,
      is_synced: false,
    };

    // 1. Write to local immediately
    const local = await readLocal(type, saveOwner);
    if (!isCurrentStorageOwner(saveOwner, saveRevision)) return item;
    const idx = local.findIndex((i) => i.id === item.id);
    if (idx >= 0) local[idx] = item;
    else local.unshift(item);
    const savedLocally = await writeLocal(type, local, saveOwner, saveRevision);
    if (!savedLocally)
      throw new Error(
        'Could not save this item on this device. Free up storage and try again.',
      );

    // 2. Push to remote in background (non-blocking)
    const validQuizUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        item.id,
      );
    if (
      options.requireRemote &&
      saveOwner !== 'guest' &&
      !LOCAL_ONLY_TYPES.includes(type) &&
      (type !== 'quiz' || validQuizUuid) &&
      isOnline()
    ) {
      try {
        const userId = await getActiveUserId();
        if (
          !userId ||
          userId !== saveOwner ||
          !isCurrentStorageOwner(saveOwner, saveRevision)
        ) {
          throw new Error(
            'Your sign-in session changed before the save completed. Sign in again and retry.',
          );
        }
        if (type === 'games') {
          const { db } = await import('@/lib/firebase');
          const { doc, setDoc } = await import('firebase/firestore');
          await setDoc(doc(db, 'tournaments', item.id), {
            id: item.id,
            user_id: userId,
            name: content.name || 'Tournament Standings',
            teams: content.teams || [],
            updated_at: timestamp,
          });
        } else {
          const payload = await buildSupabasePayload(
            type,
            content,
            userId,
            timestamp,
          );
          let error: { code?: string; message?: string } | null = null;
          if (type === 'quiz') {
            await saveQuizPayloadThroughApi(payload);
          } else {
            ({ error } = await supabase.from(tableName(type)).upsert(payload));
          }
          if (error?.code === '23503' && error.message?.includes('profiles')) {
            await supabase.from('profiles').upsert({
              id: userId,
              username: 'user_' + userId.substring(0, 8),
              display_name: 'User',
            });
            error = (await supabase.from(tableName(type)).upsert(payload))
              .error;
          }
          if (error) throw error;
        }
        if (!isCurrentStorageOwner(saveOwner, saveRevision))
          throw new Error(
            'The active account changed before the save completed.',
          );
        const refreshed = await readLocal(type, saveOwner);
        const savedItem = refreshed.find((entry) => entry.id === item.id);
        if (savedItem) savedItem.is_synced = true;
        await writeLocal(type, refreshed, saveOwner, saveRevision);
        item.is_synced = true;
        if (typeof window !== 'undefined')
          window.dispatchEvent(
            new CustomEvent('pw_sync_status', {
              detail: { type, id: item.id, is_synced: true },
            }),
          );
      } catch (error) {
        reportSyncFailure(
          type,
          item.id,
          error,
          content?.title || content?.name,
        );
        throw error;
      }
    }
    if (
      !options.requireRemote &&
      isOnline() &&
      saveOwner !== 'guest' &&
      !LOCAL_ONLY_TYPES.includes(type) &&
      (type !== 'quiz' || validQuizUuid)
    ) {
      (async () => {
        try {
          const userId = await getActiveUserId();
          if (
            !userId ||
            userId !== saveOwner ||
            !isCurrentStorageOwner(saveOwner, saveRevision)
          )
            return;

          // Route 'games' (Tournament Standings) background save to Firebase Firestore
          if (type === 'games') {
            const { db } = await import('@/lib/firebase');
            const { doc, setDoc } = await import('firebase/firestore');

            await setDoc(doc(db, 'tournaments', item.id), {
              id: item.id,
              user_id: userId,
              name: content.name || 'Tournament Standings',
              teams: content.teams || [],
              updated_at: timestamp,
            });

            if (!isCurrentStorageOwner(saveOwner, saveRevision)) return;
            // Mark as synced locally
            const refreshed = await readLocal(type, saveOwner);
            const i = refreshed.findIndex((r) => r.id === item.id);
            if (i >= 0) refreshed[i].is_synced = true;
            await writeLocal(type, refreshed, saveOwner, saveRevision);
            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('pw_sync_status', {
                  detail: { type, id: item.id, is_synced: true },
                }),
              );
            }
          } else {
            const payload = await buildSupabasePayload(
              type,
              content,
              userId,
              timestamp,
            );

            let error: { code?: string; message?: string } | null = null;
            if (type === 'quiz') {
              await saveQuizPayloadThroughApi(payload);
            } else {
              ({ error } = await supabase.from(tableName(type)).upsert(payload));
            }

            if (!isCurrentStorageOwner(saveOwner, saveRevision)) return;

            // Auto-heal missing profile if trigger failed
            if (error?.code === '23503' && error.message?.includes('profiles')) {
              await supabase.from('profiles').upsert({
                id: userId,
                username: 'user_' + userId.substring(0, 8),
                display_name: 'User',
              });
              // Retry original upsert
              const retry = await supabase
                .from(tableName(type))
                .upsert(payload);
              error = retry.error;
            }

            if (!error) {
              if (!isCurrentStorageOwner(saveOwner, saveRevision)) return;
              // Mark as synced locally
              const refreshed = await readLocal(type, saveOwner);
              const i = refreshed.findIndex((r) => r.id === item.id);
              if (i >= 0) refreshed[i].is_synced = true;
              await writeLocal(type, refreshed, saveOwner, saveRevision);
              if (typeof window !== 'undefined') {
                window.dispatchEvent(
                  new CustomEvent('pw_sync_status', {
                    detail: { type, id: item.id, is_synced: true },
                  }),
                );
              }
            } else throw error;
          }
        } catch (e) {
          reportSyncFailure(type, item.id, e);
          console.warn('[HybridStorage] Background push failed:', e);
        }
      })();
    }

    return item;
  },

  /**
   * Retrieve all items of a type.
   *
   * Strategy:
   *  • Returns local cache INSTANTLY (0 ms latency, works offline).
   *  • Fires a background fetch from Supabase if online.
   *  • Calls `onUpdate(freshItems)` once remote data arrives so the caller
   *    can re-render with fresh data without blocking the initial load.
   *
   * @param type      - Resource type
   * @param onUpdate  - Optional callback fired when remote data is ready
   */
  async getAll(
    type: StorageItem['type'],
    onUpdate?: (items: any[]) => void,
  ): Promise<any[]> {
    const currentUserId = await getActiveUserId();
    const cacheOwner = currentUserId || storageOwner.ownerId;
    if (cacheOwner !== storageOwner.ownerId)
      await setActiveStorageUser(cacheOwner);
    const ownerRevision = storageOwner.revision;
    if (!isCurrentStorageOwner(cacheOwner, ownerRevision)) return [];
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => false);
    }

    // 1. Return local immediately filtered by user_id rule
    const local = await readLocal(type, cacheOwner);
    if (!isCurrentStorageOwner(cacheOwner, ownerRevision)) return [];
    const localFlat = flattenItems(local);

    if (!isOnline() && localFlat) {
      return localFlat;
    } else if (isOnline() && !LOCAL_ONLY_TYPES.includes(type)) {
      // 2. Background sync if online
      syncFromRemote(type, onUpdate, cacheOwner);
    }

    return localFlat;
  },

  /** Update a cached record after its remote mutation has already succeeded. */
  async updateLocal(
    id: string,
    type: StorageItem['type'],
    updates: Record<string, unknown>,
  ): Promise<boolean> {
    const scope = await resolveStorageOwnerScope();
    if (!scope) return false;
    const rows = await readLocal(type, scope.ownerId);
    const item = rows.find((entry) => entry.id === id);
    if (!item || !isCurrentStorageOwner(scope.ownerId, scope.revision)) return false;
    item.content = {
      ...(item.content && typeof item.content === 'object' ? item.content : {}),
      ...updates,
    };
    item.updated_at = new Date().toISOString();
    item.is_synced = true;
    return writeLocal(type, rows, scope.ownerId, scope.revision);
  },

  /** Remove a cached record after its remote deletion has already succeeded. */
  async removeLocal(
    id: string,
    type: StorageItem['type'],
  ): Promise<boolean> {
    const scope = await resolveStorageOwnerScope();
    if (!scope) return false;
    const rows = await readLocal(type, scope.ownerId);
    if (!isCurrentStorageOwner(scope.ownerId, scope.revision)) return false;
    return writeLocal(
      type,
      rows.filter((entry) => entry.id !== id),
      scope.ownerId,
      scope.revision,
    );
  },

  /* A way to get an exact quiz by it's id without reading an entire collection from it */
  async getQuiz(
    id?: string,
    columns?: string,
    ownerUsername?: string,
  ): Promise<Quiz | null> {
    if (!id) return null;
    const currentUserId = await getActiveUserId();
    const cacheOwner = currentUserId || storageOwner.ownerId;
    if (cacheOwner !== storageOwner.ownerId)
      await setActiveStorageUser(cacheOwner);
    const ownerRevision = storageOwner.revision;
    if (!isCurrentStorageOwner(cacheOwner, ownerRevision)) return null;
    const local = await readLocal('quiz', cacheOwner);
    if (!isCurrentStorageOwner(cacheOwner, ownerRevision)) return null;
    const localFlat = flattenItems(local);
    let exactQuiz = localFlat.find(
      (i) =>
        i.id === id ||
        (!ownerUsername && (i.customUrl === id || i.custom_id === id)),
    );

    // If not found in active user's cache, check 'guest' cache
    if (!exactQuiz && cacheOwner !== 'guest') {
      const guestLocal = await readLocal('quiz', 'guest');
      exactQuiz = flattenItems(guestLocal).find(
        (i) =>
          i.id === id ||
          (!ownerUsername && (i.customUrl === id || i.custom_id === id)),
      );
    }

    // Check seed template cache if needed
    if (!exactQuiz && typeof window !== 'undefined') {
      try {
        const seedStr = localStorage.getItem('pw_quiz_template_v1');
        if (seedStr) {
          const seedQuiz = JSON.parse(seedStr);
          if (
            seedQuiz?.id === id ||
            seedQuiz?.customUrl === id ||
            seedQuiz?.custom_id === id
          ) {
            exactQuiz = seedQuiz;
          }
        }
      } catch {}
    }

    if (!isCurrentStorageOwner(cacheOwner, ownerRevision)) return null;
    if (exactQuiz && !isOnline()) return exactQuiz;
    if (!isOnline()) return exactQuiz ?? null;
    try {
      const headers: Record<string, string> = {};
      // Public quiz reads are intentionally unauthenticated; omitting the session
      // avoids sending a large Supabase JWT in a request header.
      const response = await fetch(
        `/api/quizzes/${encodeURIComponent(id)}${ownerUsername ? `?owner=${encodeURIComponent(ownerUsername)}` : ''}`,
        {
          headers,
          cache: 'no-store',
          signal: AbortSignal.timeout(5000),
        },
      );
      if (!response.ok) return exactQuiz ?? null;
      const payload = (await response.json()) as { quiz?: any };
      if (!payload.quiz) return exactQuiz ?? null;
      const remoteQuiz = normalizeQuizRow(payload.quiz) as Quiz;
      if (!ownerUsername && remoteQuiz.id) {
        const owner = cacheOwner;
        const rows = await readLocal('quiz', owner);
        if (isCurrentStorageOwner(owner, ownerRevision)) {
          await writeLocal(
            'quiz',
            [
              ...rows.filter((item) => item.id !== remoteQuiz.id),
              {
                id: remoteQuiz.id,
                ownerId: owner,
                type: 'quiz',
                content: remoteQuiz,
                updated_at:
                  (remoteQuiz as any).updated_at || new Date().toISOString(),
                is_synced: true,
              },
            ],
            owner,
            ownerRevision,
          );
        }
      }
      return isCurrentStorageOwner(cacheOwner, ownerRevision) ? remoteQuiz : null;
    } catch {
      return isCurrentStorageOwner(cacheOwner, ownerRevision) ? exactQuiz ?? null : null;
    }
  },

  async saveResponse(
    quizId: string,
    response: any,
    options?: { requireRemote?: boolean },
  ) {
    const currentUserId = await getActiveUserId();
    const responseOwner = currentUserId || storageOwner.ownerId;
    if (responseOwner !== storageOwner.ownerId)
      await setActiveStorageUser(responseOwner);
    const responseRevision = storageOwner.revision;
    if (!isCurrentStorageOwner(responseOwner, responseRevision)) return null;
    if (options?.requireRemote && !isOnline()) {
      throw new Error(
        'You are offline. Reconnect to the internet and try submitting again.',
      );
    }
    const submissionId =
      (
        typeof response.submissionId === 'string' &&
        /^[0-9a-f-]{36}$/i.test(response.submissionId)
      ) ?
        response.submissionId
      : createUuid();
    let responseToSave: any = {
      ...response,
      submissionId,
      timestamp: response.timestamp || new Date().toISOString(),
    };
    if (isOnline()) {
      if (!options?.requireRemote) await flushPendingResponses(responseOwner);
      try {
        responseToSave = {
          ...responseToSave,
          answers: await externalizeResponseMedia(quizId, responseToSave),
          responseMediaExternalized: true,
        };
        if (!isCurrentStorageOwner(responseOwner, responseRevision)) return null;
        const saved = await insertQuizResponse(quizId, responseToSave, responseOwner, responseRevision);
        if (saved) {
          if (responseToSave.attemptId)
            await this.deleteAttemptResponseDraft(
              quizId,
              responseToSave.attemptId,
              responseOwner,
            ).catch(() => {});
          await clearScopedCache(quizId, false, 'quiz', responseOwner);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('pw_responses_updated', { detail: { quizId } }),
            );
          }
          return saved;
        }
        if (options?.requireRemote)
          throw new Error(
            'The assessment response was not confirmed by the server. Please retry submission.',
          );
      } catch (error) {
        reportResponseSyncFailure(error);
        if (options?.requireRemote) throw error;
        console.warn(
          '[HybridStorage] Response insert failed; queueing locally:',
          error,
        );
      }
    }
    if (options?.requireRemote) {
      throw new Error(
        'You are offline. Reconnect to the internet and try submitting again.',
      );
    }
    const queued = { quizId, response: responseToSave };
    try {
      const queueOwner = responseOwner;
      const queueKey = pendingResponsesKey(queueOwner);
      if (!isCurrentStorageOwner(queueOwner, responseRevision)) return null;
      const current =
        (await readCacheValue<Array<{ quizId: string; response: any }>>(
          queueKey,
        )) || [];
      if (!isCurrentStorageOwner(queueOwner, responseRevision)) return null;
      if (!(await writeCacheValue(queueKey, [...current, queued])))
        throw new Error('IndexedDB could not save the pending response.');
      if (!isCurrentStorageOwner(queueOwner, responseRevision)) return null;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('pw_responses_updated', { detail: { quizId } }),
        );
      }
    } catch (error) {
      console.error(
        '[HybridStorage] Could not queue quiz response locally:',
        error,
      );
      return null;
    }
    return { success: true, queued: true, attemptId: responseToSave.attemptId };
  },

  /**
   * Delete an item from local and remote.
   */
  async delete(
    id: string,
    type: StorageItem['type'],
    ownerHint?: string,
  ) {
    const scope = await resolveStorageOwnerScope(ownerHint);
    if (!scope) return false;
    const owner = scope.ownerId;
    const ownerRevision = scope.revision;
    if (type === 'quiz') {
      const rows = await readLocal(type, owner);
      const retained = rows.filter((item) => item.id !== id);
      const validQuizUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          id,
        );
      if (validQuizUuid && isOnline()) {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!isCurrentStorageOwner(owner, ownerRevision)) return false;
        if (session && session.user?.id !== owner) return false;
        if (session?.access_token) {
          const response = await fetch(
            `/api/quizzes/${encodeURIComponent(id)}`,
            {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${session.access_token}` },
              cache: 'no-store',
            },
          );
          const payload = await response.json().catch(() => ({}));
          if (!response.ok && response.status !== 404)
            throw new Error(
              payload.error ||
                `Assessment deletion failed (HTTP ${response.status}).`,
            );
        } else {
          const queueKey = pendingQuizDeletesKey(owner);
          const pending = (await readCacheValue<string[]>(queueKey)) || [];
          if (!isCurrentStorageOwner(owner, ownerRevision)) return false;
          if (!pending.includes(id) &&
            !(await writeCacheValue(queueKey, [...pending, id])))
            throw new Error('Assessment deletion could not be queued locally.');
        }
      } else if (validQuizUuid) {
        const queueKey = pendingQuizDeletesKey(owner);
        const pending = (await readCacheValue<string[]>(queueKey)) || [];
        if (!isCurrentStorageOwner(owner, ownerRevision)) return false;
        if (!pending.includes(id) &&
          !(await writeCacheValue(queueKey, [...pending, id])))
          throw new Error('Assessment deletion could not be queued locally.');
      }
      if (!isCurrentStorageOwner(owner, ownerRevision)) return false;
      await writeLocal(type, retained, owner, ownerRevision);
      await clearScopedCache(id, true, type, owner);
      return true;
    }
    // Non-quiz records are removed locally first and then synced remotely.
    const local = (await readLocal(type, owner)).filter((i) => i.id !== id);
    if (!isCurrentStorageOwner(owner, ownerRevision)) return false;
    await writeLocal(type, local, owner, ownerRevision);
    // Background remote delete for non-quiz records.
    if (isOnline() && !LOCAL_ONLY_TYPES.includes(type)) {
      (async () => {
        try {
          // Route 'games' (Tournament Standings) remote delete to Firebase Firestore
          if (type === 'games') {
            const userId = await getActiveUserId();
            if (!userId || userId !== owner || !isCurrentStorageOwner(owner, ownerRevision))
              return;
            const { db } = await import('@/lib/firebase');
            const { doc, deleteDoc } = await import('firebase/firestore');
            await deleteDoc(doc(db, 'tournaments', id));
          } else {
            const {
              data: { session },
            } = await supabase.auth.getSession();
            if (!session || session.user?.id !== owner || !isCurrentStorageOwner(owner, ownerRevision))
              return;
            await supabase.from(tableName(type)).delete().eq('id', id);
          }
        } catch (e) {
          console.error('[HybridStorage] Remote delete failed:', e);
        }
      })();
    }

    return true;
  },

  /**
   * Manually trigger a push of all unsynced local items across all categories.
   */
  async syncPending() {
    const types: StorageItem['type'][] = ['quiz', 'message', 'link', 'games'];
    if (!isOnline())
      throw new Error(
        'Connect to the internet before syncing your offline changes.',
      );
    const scope = await resolveStorageOwnerScope();
    if (!scope) throw new Error('The active account changed before sync could start.');
    const syncOwner = scope.ownerId;
    const syncRevision = scope.revision;
    if (!isCurrentStorageOwner(syncOwner, syncRevision))
      throw new Error('The signed-in account changed during sync.');
    await flushPendingResponses(syncOwner);
    const pendingResponses =
      (await readCacheValue<Array<{ quizId: string; response: any }>>(
        pendingResponsesKey(syncOwner),
      )) || [];
    if (!isCurrentStorageOwner(syncOwner, syncRevision))
      throw new Error('The signed-in account changed during sync.');
    if (pendingResponses.length)
      throw new Error(
        `${pendingResponses.length} assessment response(s) are still waiting to sync. Your data remains saved on this device.`,
      );
    for (const t of types) {
      if (!isCurrentStorageOwner(syncOwner, syncRevision))
        throw new Error('The signed-in account changed during sync.');
      try {
        await pushUnsyncedItems(t, syncOwner);
      } catch (err) {
        console.warn(`[HybridStorage] Sync failed for type ${t}:`, err);
      }
    }
    if (!isCurrentStorageOwner(syncOwner, syncRevision))
      throw new Error(
        'The signed-in account changed during sync. Sign in again before syncing.',
      );
    for (const type of types) {
      const remaining = (await readLocal(type, syncOwner)).filter(
        (item) => !item.is_synced,
      );
      if (remaining.length)
        throw new Error(
          `${remaining.length} ${type} item(s) are still waiting to sync. Your data remains saved on this device.`,
        );
    }
  },

  /**
   * Manually trigger a push of all unsynced local items to remote.
   * Call this after detecting connectivity is available.
   */
  async syncLocalToRemote(type: StorageItem['type']) {
    const scope = await resolveStorageOwnerScope();
    if (!scope) return;
    return pushUnsyncedItems(type, scope.ownerId);
  },

  /**
   * Clean up any expired quizzes or messages from local storage to align with database expirations.
   */
  async cleanupExpiredItems() {
    if (typeof window === 'undefined') return;
    try {
      const scope = await resolveStorageOwnerScope();
      if (!scope) return;
      const types: ('quiz' | 'message')[] = ['quiz', 'message'];
      for (const t of types) {
        if (!isCurrentStorageOwner(scope.ownerId, scope.revision)) return;
        const list = await readLocal(t, scope.ownerId);
        const filtered = list.filter((item) => {
          const expiresAt =
            item.content?.expires_at || (item as any).expires_at;
          if (!expiresAt) return true;
          const gracePeriod = t === 'quiz' ? 48 * 60 * 60 * 1000 : 0;
          return new Date(expiresAt).getTime() + gracePeriod > Date.now();
        });

        if (
          filtered.length !== list.length &&
          isCurrentStorageOwner(scope.ownerId, scope.revision)
        ) {
          await writeLocal(t, filtered, scope.ownerId, scope.revision);
        }
      }
    } catch (e) {
      console.warn('[HybridStorage] Failed to cleanup expired local items:', e);
    }
  },
};
