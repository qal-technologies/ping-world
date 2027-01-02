/**
 * Pure account-scope generation helpers for local-first storage.
 *
 * A generation changes whenever the active owner changes, including A→B→A
 * transitions. This prevents stale asynchronous work from becoming valid
 * again merely because the same account is selected later.
 */
export type StorageOwnerScope = {
  ownerId: string;
  revision: number;
};

/** Create the next owner scope, incrementing its generation only on a change. */
export function transitionStorageOwner(
  currentOwner: string,
  currentRevision: number,
  nextOwner: string,
): StorageOwnerScope {
  return {
    ownerId: nextOwner,
    revision: currentOwner === nextOwner ? currentRevision : currentRevision + 1,
  };
}

/** Check whether an asynchronous operation still belongs to the active scope. */
export function isStorageOwnerScopeCurrent(
  currentOwner: string,
  currentRevision: number,
  scope: StorageOwnerScope,
): boolean {
  return (
    currentOwner === scope.ownerId &&
    currentRevision === scope.revision
  );
}

/** Build owner-specific IndexedDB queue keys without reading global auth state. */
export function createStorageQueueKeys(ownerId: string) {
  const encodedOwner = encodeURIComponent(ownerId);
  return {
    responses: `queue:${encodedOwner}`,
    attemptQuits: `quiz_attempt_quits:${encodedOwner}`,
    quizDeletes: `quiz_deletes:${encodedOwner}`,
  };
}
