import type { NavigationAdapter } from "./types.js";
/** Creates a tab-scoped browser storage adapter with a bounded memory fallback. */
export declare function createBrowserStoragePort(): import("./types.js").StoragePort;
export interface HistoryNavigationAdapter extends NavigationAdapter {
    /** Delegates to the native browser history back operation. */
    back(): void;
    /** Subscribes to back/forward changes and Navigo transitions. */
    listen(listener: (url: string) => void): () => void;
}
/**
 * Creates a same-document History API adapter for vanilla SPA integrations.
 * It emits a dedicated event after pushState/replaceState; popstate remains
 * reserved for actual browser history traversal.
 */
export declare function createHistoryAdapter(targetWindow?: Window): HistoryNavigationAdapter;
/**
 * Creates a full-document navigation adapter for static sites and simple pages.
 * Use only after a NavigationEngine has validated the destination.
 */
export declare function createLocationAdapter(targetWindow?: Window): NavigationAdapter;
//# sourceMappingURL=browser.d.ts.map