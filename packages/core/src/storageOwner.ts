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

/**
 * Create an isolated owner controller for one runtime context (for example,
 * one browser tab). Each account transition invalidates previously captured
 * scopes, including when the user later returns to the same account.
 */
export function createStorageOwnerController(initialOwner = 'guest') {
  let ownerId = initialOwner;
  let revision = 0;

  return {
    get ownerId() {
      return ownerId;
    },
    get revision() {
      return revision;
    },
    /** Activate an owner and return the new immutable scope. */
    activate(nextOwner: string): StorageOwnerScope {
      const next = transitionStorageOwner(ownerId, revision, nextOwner);
      ownerId = next.ownerId;
      revision = next.revision;
      return next;
    },
    /** Capture the current owner and generation for asynchronous work. */
    capture(): StorageOwnerScope {
      return { ownerId, revision };
    },
    /** Check that a captured operation still belongs to this runtime scope. */
    isCurrent(scope: StorageOwnerScope): boolean {
      return isStorageOwnerScopeCurrent(ownerId, revision, scope);
    },
  };
}

/** Build a preview-response cache key scoped to one owner and quiz. */
export function createStorageTemplateResponseKey(
  ownerId: string,
  quizId: string,
) {
  return `template_responses:${encodeURIComponent(ownerId)}:${encodeURIComponent(quizId)}`;
}
