/**
 * Navigo - The Universal Zero-Dependency Navigation & Routing Engine
 * Export index
 */

export * from './types';
export * from './core';
export * from './react';
export { Navigo, default } from './router';


/**
 * New isolated engine API. The existing Navigo facade remains exported for
 * compatibility while application routes migrate to the tested adapter model.
 */
export { NavigationEngine } from '@ping-world/navigo/engine';
export { createNextNavigationAdapter } from './nextAdapter';
export type { NextAppRouterLike, NextNavigationAdapter } from './nextAdapter';
export {
  createBrowserStoragePort,
  createHistoryAdapter,
  createLocationAdapter,
} from '@ping-world/navigo/browser';
export {
  applyWebSecurityHeaders,
  classifyUserAgent,
  createWebSecurityHandler,
  getWebSecurityHeaders,
  isPathWithinPrefix,
  withNavigoServer,
} from '@ping-world/navigo/server';
export type {
  NavigationAdapter,
  NavigationContext,
  NavigationEngineOptions,
  NavigationFailureReason,
  NavigationResult,
  NavigationSnapshot,
  NavigateOptions,
  RouteRule,
  StoragePort,
} from '@ping-world/navigo/types';
