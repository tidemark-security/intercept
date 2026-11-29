/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { PinnedAlertFilterBadge } from './PinnedAlertFilterBadge';
import type { PinnedSharedFilterBadge } from './PinnedSharedFilterBadge';
import type { SidebarBadgeCount } from './SidebarBadgeCount';
import type { SidebarBadgeSettings } from './SidebarBadgeSettings';
/**
 * Response model for sidebar badge counts.
 */
export type SidebarBadgeCountsResponse = {
    settings: SidebarBadgeSettings;
    alerts: SidebarBadgeCount;
    cases: SidebarBadgeCount;
    tasks: SidebarBadgeCount;
    pinned_alert_filters: Array<PinnedAlertFilterBadge>;
    pinned_shared_filters: Array<PinnedSharedFilterBadge>;
};

