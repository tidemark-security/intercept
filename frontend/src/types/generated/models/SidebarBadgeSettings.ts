/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { AlertStatus } from './AlertStatus';
import type { CaseStatus } from './CaseStatus';
import type { TaskStatus } from './TaskStatus';
export type SidebarBadgeSettings = {
    include_assigned: boolean;
    alerts: Array<AlertStatus>;
    cases: Array<CaseStatus>;
    tasks: Array<TaskStatus>;
};

