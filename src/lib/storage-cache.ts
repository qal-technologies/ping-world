/**
 * IndexedDB cache primitives used by HybridStorage.
 *
 * Account ownership is supplied by callers. This module never selects an
 * active account or reads authentication state.
 */

const CACHE_DB_NAME = 'pingworld-local-cache-v1';
export const CACHE_STORE_NAME = 'records';
let cacheDbPromise: Promise<IDBDatabase | null> | null = null;
let cacheStoreUpgradePromise: Promise<IDBDatabase | null> | null = null;
let persistenceRequested = false;
export let abandonedNamespaceCleanup: Promise<void> | null = null;
let localDurableCopiesCleaned = false;

export function removeLocalDurableCopies() {
  if (typeof localStorage === 'undefined' || localDurableCopiesCleaned) return;
  localDurableCopiesCleaned = true;
  const durablePrefixes = [
    'pw_quizzes_',
    'pw_messages_',
    'pw_links_',
    'pw_games_',
    'pw_posts_',
    'pw_documents_',
    'pw_composer_history_',
    'pw_quiz_drafts_',
    'pw_quiz_attempt:',
    'pw_quiz_submission:',
    'pw_quiz_responses:',
    'pw_quiz_feedback:',
    'pw_queue:',
    'pw_quiz_response_queue_',
  ];
  for (const key of Object.keys(localStorage)) {
    if (
      durablePrefixes.some((prefix) => key.startsWith(prefix)) ||
      key === 'pw_template_v1_responses' ||
      key === 'pw_template_responses'
    ) {
      try {
        localStorage.removeItem(key);
      } catch {}
    }
  }
}

function attachCacheDb(db: IDBDatabase) {
  removeLocalDurableCopies();
  db.onversionchange = () => {
    db.close();
    cacheDbPromise = null;
  };
  if (!abandonedNamespaceCleanup) {
    abandonedNamespaceCleanup = new Promise<void>((done) => {
      try {
        if (!db.objectStoreNames.contains(CACHE_STORE_NAME)) {
          done();
          return;
        }
        const transaction = db.transaction(CACHE_STORE_NAME, 'readwrite');
        const store = transaction.objectStore(CACHE_STORE_NAME);
        const keys = store.getAllKeys();
        keys.onsuccess = () =>
          keys.result.forEach((key) => {
            if (String(key).startsWith('v2:')) store.delete(key);
          });
        transaction.oncomplete = () => done();
        transaction.onerror = () => done();
        transaction.onabort = () => done();
      } catch {
        done();
      }
    });
  }
}

export function openCacheDb(createStore = false): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (!cacheDbPromise && cacheStoreUpgradePromise)
    return cacheStoreUpgradePromise;
  if (!cacheDbPromise) {
    if (
      !persistenceRequested &&
      typeof navigator !== 'undefined' &&
      navigator.storage?.persist
    ) {
      persistenceRequested = true;
      void navigator.storage.persist().catch(() => false);
    }
    cacheDbPromise = new Promise((resolve) => {
      let settled = false;
      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, 1500);

      const safeResolve = (val: IDBDatabase | null) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          resolve(val);
        }
      };

      let request: IDBOpenDBRequest;
      try {
        // Opening for reads must not create an object store. The store is
        // created lazily only when a real item is written.
        request = indexedDB.open(CACHE_DB_NAME);
      } catch {
        safeResolve(null);
        return;
      }
      request.onupgradeneeded = () => {
        try {
          // A brand new database remains store-free until the first write.
        } catch {
          safeResolve(null);
        }
      };
      request.onsuccess = () => {
        try {
          const db = request.result;
          attachCacheDb(db);
          // If a slow open crossed the short caller timeout, retain the
          // successful connection for subsequent IndexedDB operations.
          cacheDbPromise = Promise.resolve(db);
          safeResolve(db);
        } catch {
          safeResolve(null);
        }
      };
      request.onerror = () => {
        cacheDbPromise = null;
        safeResolve(null);
      };
      request.onblocked = () => {
        safeResolve(null);
      };
    });
  }
  return cacheDbPromise.then(async (db) => {
    if (!db || !createStore || db.objectStoreNames.contains(CACHE_STORE_NAME))
      return db;
    if (cacheStoreUpgradePromise) return cacheStoreUpgradePromise;
    cacheStoreUpgradePromise = new Promise<IDBDatabase | null>((resolve) => {
      const nextVersion = Math.max(1, db.version + 1);
      db.close();
      cacheDbPromise = null;
      let request: IDBOpenDBRequest;
      try {
        request = indexedDB.open(CACHE_DB_NAME, nextVersion);
      } catch {
        cacheStoreUpgradePromise = null;
        resolve(null);
        return;
      }
      request.onupgradeneeded = () => {
        try {
          if (!request.result.objectStoreNames.contains(CACHE_STORE_NAME)) {
            request.result.createObjectStore(CACHE_STORE_NAME, {
              keyPath: 'key',
            });
          }
        } catch {
          /* surfaced as an unavailable cache below */
        }
      };
      request.onsuccess = () => {
        const upgraded = request.result;
        if (!upgraded.objectStoreNames.contains(CACHE_STORE_NAME)) {
          upgraded.close();
          cacheStoreUpgradePromise = null;
          resolve(null);
          return;
        }
        attachCacheDb(upgraded);
        cacheDbPromise = Promise.resolve(upgraded);
        cacheStoreUpgradePromise = null;
        resolve(upgraded);
      };
      request.onerror = () => {
        cacheStoreUpgradePromise = null;
        resolve(null);
      };
      request.onblocked = () => {
        // Existing tabs close their connections on versionchange. Keep this
        // single upgrade promise pending so no competing version request starts.
      };
    });
    return cacheStoreUpgradePromise;
  });
}

export async function pruneEmptyCacheStore(db: IDBDatabase) {
  if (!db.objectStoreNames.contains(CACHE_STORE_NAME)) return;
  const count = await new Promise<number>((resolve) => {
    try {
      const transaction = db.transaction(CACHE_STORE_NAME, 'readonly');
      const request = transaction.objectStore(CACHE_STORE_NAME).count();
      request.onsuccess = () => resolve(Number(request.result) || 0);
      request.onerror = () => resolve(1);
      transaction.onerror = () => resolve(1);
    } catch {
      resolve(1);
    }
  });
  if (count !== 0 || cacheStoreUpgradePromise) return;

  cacheStoreUpgradePromise = new Promise<IDBDatabase | null>((resolve) => {
    db.close();
    cacheDbPromise = null;
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(CACHE_DB_NAME, db.version + 1);
    } catch {
      cacheStoreUpgradePromise = null;
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      const upgradeDb = request.result;
      if (!upgradeDb.objectStoreNames.contains(CACHE_STORE_NAME)) return;
      // Recount in the version-change transaction to avoid deleting a store
      // another tab populated after the initial empty check.
      const transaction = request.transaction;
      if (!transaction) return;
      const recount = transaction.objectStore(CACHE_STORE_NAME).count();
      recount.onsuccess = () => {
        if (
          recount.result === 0 &&
          upgradeDb.objectStoreNames.contains(CACHE_STORE_NAME)
        ) {
          upgradeDb.deleteObjectStore(CACHE_STORE_NAME);
        }
      };
    };
    request.onsuccess = () => {
      const nextDb = request.result;
      attachCacheDb(nextDb);
      cacheDbPromise = Promise.resolve(nextDb);
      cacheStoreUpgradePromise = null;
      resolve(nextDb);
    };
    request.onerror = () => {
      cacheStoreUpgradePromise = null;
      resolve(null);
    };
    request.onblocked = () => {
      // Other tabs close their connection on versionchange; the request will
      // continue when they do. Keep callers from trying to create parallel DBs.
    };
  });
  await cacheStoreUpgradePromise;
}

export const cacheRecordKey = (
  type: string,
  userId: string,
) => `${encodeURIComponent(userId)}:${type}`;

export async function readCacheValue<T>(key: string): Promise<T | null> {
  removeLocalDurableCopies();
  const currentKey = key;
  try {
    const db = await openCacheDb();
    if (!db || !db.objectStoreNames.contains(CACHE_STORE_NAME)) return null;
    const cached = await new Promise<T | null>((resolve) => {
      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          resolve(null);
        }
      }, 1000);
      try {
        const tx = db.transaction(CACHE_STORE_NAME, 'readonly');
        const req = tx.objectStore(CACHE_STORE_NAME).get(currentKey);
        req.onsuccess = () => {
          if (!done) {
            done = true;
            clearTimeout(timer);
            resolve((req.result?.value as T) ?? null);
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
    if (cached === null) await pruneEmptyCacheStore(db);
    return cached;
  } catch {
    return null;
  }
}

/** Count this tab's cached attempt records by key only, without reading answers. */
export async function countCachedAttempts(
  owner: string,
  quizId: string | undefined,
  sessionId: string,
): Promise<number> {
  try {
    const db = await openCacheDb();
    if (!db || !db.objectStoreNames.contains(CACHE_STORE_NAME)) return 0;
    const currentSessionId = sessionId;
    const prefix = `quiz_attempt:${encodeURIComponent(owner)}:${currentSessionId}:`;
    const exactKey = quizId ? `${prefix}${encodeURIComponent(quizId)}` : null;
    return await new Promise<number>((resolve) => {
      try {
        const request = db
          .transaction(CACHE_STORE_NAME, 'readonly')
          .objectStore(CACHE_STORE_NAME)
          .getAllKeys();
        request.onsuccess = () => {
          const keys = Array.isArray(request.result) ? request.result : [];
          resolve(
            keys.filter(
              (key) =>
                typeof key === 'string' &&
                (exactKey ? key === exactKey : key.startsWith(prefix)),
            ).length,
          );
        };
        request.onerror = () => resolve(0);
      } catch {
        resolve(0);
      }
    });
  } catch {
    return 0;
  }
}

export async function writeCacheValue<T>(key: string, value: T): Promise<boolean> {
  const currentKey = key;
  if (
    value === null ||
    value === undefined ||
    (Array.isArray(value) && value.length === 0)
  ) {
    return deleteCacheValue(currentKey);
  }
  try {
    const db = await openCacheDb(true);
    if (!db || !db.objectStoreNames.contains(CACHE_STORE_NAME)) return false;
    return await new Promise<boolean>((resolve) => {
      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          resolve(false);
        }
      }, 5000);
      try {
        const transaction = db.transaction(CACHE_STORE_NAME, 'readwrite');
        transaction
          .objectStore(CACHE_STORE_NAME)
          .put({ key: currentKey, value, updatedAt: Date.now() });
        transaction.oncomplete = () => {
          if (!done) {
            done = true;
            clearTimeout(timer);
            resolve(true);
          }
        };
        transaction.onerror = () => {
          if (!done) {
            done = true;
            clearTimeout(timer);
            resolve(false);
          }
        };
        transaction.onabort = () => {
          if (!done) {
            done = true;
            clearTimeout(timer);
            resolve(false);
          }
        };
      } catch {
        if (!done) {
          done = true;
          clearTimeout(timer);
          resolve(false);
        }
      }
    });
  } catch {
    return false;
  }
}

export async function deleteCacheValue(key: string): Promise<boolean> {
  const currentKey = key;
  try {
    const db = await openCacheDb();
    if (!db || !db.objectStoreNames.contains(CACHE_STORE_NAME)) return true;
    const deleted = await new Promise<boolean>((resolve) => {
      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          resolve(false);
        }
      }, 5000);
      try {
        const transaction = db.transaction(CACHE_STORE_NAME, 'readwrite');
        transaction.objectStore(CACHE_STORE_NAME).delete(currentKey);
        transaction.oncomplete = () => {
          if (!done) {
            done = true;
            clearTimeout(timer);
            resolve(true);
          }
        };
        transaction.onerror = () => {
          if (!done) {
            done = true;
            clearTimeout(timer);
            resolve(false);
          }
        };
        transaction.onabort = () => {
          if (!done) {
            done = true;
            clearTimeout(timer);
            resolve(false);
          }
        };
      } catch {
        if (!done) {
          done = true;
          clearTimeout(timer);
          resolve(false);
        }
      }
    });
    if (deleted) await pruneEmptyCacheStore(db);
    return deleted;
  } catch {
    return false;
  }
}

