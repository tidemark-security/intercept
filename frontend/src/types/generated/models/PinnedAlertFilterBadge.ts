/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { SavedFilterRead } from './SavedFilterRead';
import type { SidebarBadgeCount } from './SidebarBadgeCount';
/**
 * Legacy alerts-only representation used by existing clients.
 */
export type PinnedAlertFilterBadge = {
    filter: SavedFilterRead;
    counts: SidebarBadgeCount;
};

