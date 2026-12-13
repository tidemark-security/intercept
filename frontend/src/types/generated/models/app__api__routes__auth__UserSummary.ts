/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { UserRole } from './UserRole';
import type { UserStatus } from './UserStatus';
export type app__api__routes__auth__UserSummary = {
    id: string;
    username: string;
    role: UserRole;
    status: UserStatus;
    default_timeline_density?: 'row' | 'compact' | 'full';
};

