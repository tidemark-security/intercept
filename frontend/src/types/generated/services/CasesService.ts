/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { AlertBulkActionResponse } from '../models/AlertBulkActionResponse';
import type { AttachmentStatusUpdate } from '../models/AttachmentStatusUpdate';
import type { Body_bulk_update_cases_api_v1_cases_bulk_update_post } from '../models/Body_bulk_update_cases_api_v1_cases_bulk_update_post';
import type { BulkUpdateResult } from '../models/BulkUpdateResult';
import type { CaseBulkUpdate } from '../models/CaseBulkUpdate';
import type { CaseCreate } from '../models/CaseCreate';
import type { CaseLinkedAlertResolutionRequest } from '../models/CaseLinkedAlertResolutionRequest';
import type { CaseRead } from '../models/CaseRead';
import type { CaseReadWithAlerts } from '../models/CaseReadWithAlerts';
import type { CaseStatus } from '../models/CaseStatus';
import type { CaseUpdate } from '../models/CaseUpdate';
import type { Page_CaseRead_ } from '../models/Page_CaseRead_';
import type { PresignedDownloadResponse } from '../models/PresignedDownloadResponse';
import type { PresignedUploadRequest } from '../models/PresignedUploadRequest';
import type { PresignedUploadResponse } from '../models/PresignedUploadResponse';
import type { Priority } from '../models/Priority';
import type { TimelineGraphPatch } from '../models/TimelineGraphPatch';
import type { TimelineGraphRead } from '../models/TimelineGraphRead';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class CasesService {
    /**
     * Create Case
     * Create a new case.
     * @returns CaseRead Successful Response
     * @throws ApiError
     */
    public static createCaseApiV1CasesPost({
        requestBody,
        migration = false,
    }: {
        requestBody: CaseCreate,
        /**
         * Allow authorized NHI migration clients to provide created_at
         */
        migration?: boolean,
    }): CancelablePromise<CaseRead> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/cases',
            query: {
                'migration': migration,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Get Cases
     * Get cases with optional filtering and pagination.
     *
     * Returns a paginated response with items, total count, page information.
     * Search parameter matches against case ID, human ID, title, or description using case-insensitive partial matching.
     * Date filtering expects UTC ISO8601 strings with 'Z' suffix (e.g., "2025-10-20T14:30:00Z").
     * Cases are filtered by created_at timestamp.
     * @returns Page_CaseRead_ Successful Response
     * @throws ApiError
     */
    public static getCasesApiV1CasesGet({
        status,
        priority,
        assignee,
        includeTags,
        excludeTags,
        search,
        startDate,
        endDate,
        sortBy = 'created_at',
        sortOrder = 'desc',
        page = 1,
        size = 50,
    }: {
        /**
         * Filter by multiple case statuses
         */
        status?: (Array<CaseStatus> | null),
        /**
         * Filter by multiple priorities
         */
        priority?: (Array<Priority> | null),
        /**
         * Match any selected username or __unassigned__
         */
        assignee?: (Array<string> | null),
        /**
         * Require cases to include all of these tags
         */
        includeTags?: (Array<string> | null),
        /**
         * Require cases to exclude all of these tags
         */
        excludeTags?: (Array<string> | null),
        /**
         * Search cases by ID, human ID, title, or description (case-insensitive partial match)
         */
        search?: (string | null),
        /**
         * Filter cases created after this date (ISO8601 or rolling, e.g. -7d)
         */
        startDate?: (string | null),
        /**
         * Filter cases created before this date (ISO8601 or rolling, e.g. -3d or now)
         */
        endDate?: (string | null),
        /**
         * Field to sort by
         */
        sortBy?: string,
        /**
         * Sort order
         */
        sortOrder?: string,
        /**
         * Page number
         */
        page?: number,
        /**
         * Page size
         */
        size?: number,
    }): CancelablePromise<Page_CaseRead_> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/cases',
            query: {
                'status': status,
                'priority': priority,
                'assignee': assignee,
                'include_tags': includeTags,
                'exclude_tags': excludeTags,
                'search': search,
                'start_date': startDate,
                'end_date': endDate,
                'sort_by': sortBy,
                'sort_order': sortOrder,
                'page': page,
                'size': size,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Get Case
     * Get a specific case with alerts and audit logs.
     *
     * When include_linked_timelines=true, alert and task timeline items will include
     * a source_timeline_items field containing the timeline from the linked entity.
     * @returns CaseReadWithAlerts Successful Response
     * @throws ApiError
     */
    public static getCaseApiV1CasesCaseIdGet({
        caseId,
        includeLinkedTimelines = false,
    }: {
        caseId: (number | string),
        /**
         * Include timeline items from linked alerts and tasks as nested source_timeline_items
         */
        includeLinkedTimelines?: boolean,
    }): CancelablePromise<CaseReadWithAlerts> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/cases/{case_id}',
            path: {
                'case_id': caseId,
            },
            query: {
                'include_linked_timelines': includeLinkedTimelines,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Update Case
     * Update a case.
     * @returns CaseRead Successful Response
     * @throws ApiError
     */
    public static updateCaseApiV1CasesCaseIdPut({
        caseId,
        requestBody,
        migration = false,
    }: {
        caseId: (number | string),
        requestBody: CaseUpdate,
        /**
         * Allow authorized NHI migration clients to provide closed_at
         */
        migration?: boolean,
    }): CancelablePromise<CaseRead> {
        return __request(OpenAPI, {
            method: 'PUT',
            url: '/api/v1/cases/{case_id}',
            path: {
                'case_id': caseId,
            },
            query: {
                'migration': migration,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Delete Case
     * Permanently delete a case. Restricted to admins.
     * @returns any Successful Response
     * @throws ApiError
     */
    public static deleteCaseApiV1CasesCaseIdDelete({
        caseId,
    }: {
        caseId: (number | string),
    }): CancelablePromise<any> {
        return __request(OpenAPI, {
            method: 'DELETE',
            url: '/api/v1/cases/{case_id}',
            path: {
                'case_id': caseId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Get Timeline Graph
     * Get the shared timeline graph document for a case.
     * @returns TimelineGraphRead Successful Response
     * @throws ApiError
     */
    public static getTimelineGraphApiV1CasesCaseIdTimelineGraphGet({
        caseId,
    }: {
        caseId: (number | string),
    }): CancelablePromise<TimelineGraphRead> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/cases/{case_id}/timeline-graph',
            path: {
                'case_id': caseId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Patch Timeline Graph
     * Patch the shared timeline graph document for a case.
     * @returns TimelineGraphRead Successful Response
     * @throws ApiError
     */
    public static patchTimelineGraphApiV1CasesCaseIdTimelineGraphPatch({
        caseId,
        requestBody,
    }: {
        caseId: (number | string),
        requestBody: TimelineGraphPatch,
    }): CancelablePromise<TimelineGraphRead> {
        return __request(OpenAPI, {
            method: 'PATCH',
            url: '/api/v1/cases/{case_id}/timeline-graph',
            path: {
                'case_id': caseId,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Resolve Linked Alerts
     * Apply selected resolutions to open alerts linked to a case.
     * @returns AlertBulkActionResponse Successful Response
     * @throws ApiError
     */
    public static resolveLinkedAlertsApiV1CasesCaseIdResolveLinkedAlertsPost({
        caseId,
        requestBody,
    }: {
        caseId: (number | string),
        requestBody: CaseLinkedAlertResolutionRequest,
    }): CancelablePromise<AlertBulkActionResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/cases/{case_id}/resolve-linked-alerts',
            path: {
                'case_id': caseId,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Add Timeline Item
     * Add a timeline item to a case.
     * @returns CaseRead Successful Response
     * @throws ApiError
     */
    public static addTimelineItemApiV1CasesCaseIdTimelinePost({
        caseId,
        requestBody,
        migration = false,
    }: {
        caseId: (number | string),
        requestBody: Record<string, any>,
        /**
         * Allow authorized NHI migration clients to provide created_at
         */
        migration?: boolean,
    }): CancelablePromise<CaseRead> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/cases/{case_id}/timeline',
            path: {
                'case_id': caseId,
            },
            query: {
                'migration': migration,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Update Timeline Item
     * Update a timeline item in a case.
     * @returns CaseRead Successful Response
     * @throws ApiError
     */
    public static updateTimelineItemApiV1CasesCaseIdTimelineItemIdPut({
        caseId,
        itemId,
        requestBody,
    }: {
        caseId: (number | string),
        itemId: string,
        requestBody: Record<string, any>,
    }): CancelablePromise<CaseRead> {
        return __request(OpenAPI, {
            method: 'PUT',
            url: '/api/v1/cases/{case_id}/timeline/{item_id}',
            path: {
                'case_id': caseId,
                'item_id': itemId,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Remove Timeline Item
     * Remove a timeline item from a case.
     * @returns CaseRead Successful Response
     * @throws ApiError
     */
    public static removeTimelineItemApiV1CasesCaseIdTimelineItemIdDelete({
        caseId,
        itemId,
    }: {
        caseId: (number | string),
        itemId: string,
    }): CancelablePromise<CaseRead> {
        return __request(OpenAPI, {
            method: 'DELETE',
            url: '/api/v1/cases/{case_id}/timeline/{item_id}',
            path: {
                'case_id': caseId,
                'item_id': itemId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Generate Upload Url
     * Generate presigned upload URL and create timeline attachment item.
     * @returns PresignedUploadResponse Successful Response
     * @throws ApiError
     */
    public static generateUploadUrlApiV1CasesCaseIdTimelineAttachmentsUploadUrlPost({
        caseId,
        requestBody,
    }: {
        caseId: (number | string),
        requestBody: PresignedUploadRequest,
    }): CancelablePromise<PresignedUploadResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/cases/{case_id}/timeline/attachments/upload-url',
            path: {
                'case_id': caseId,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Update Attachment Status
     * Update attachment upload status.
     * @returns CaseRead Successful Response
     * @throws ApiError
     */
    public static updateAttachmentStatusApiV1CasesCaseIdTimelineItemsItemIdStatusPatch({
        caseId,
        itemId,
        requestBody,
    }: {
        caseId: (number | string),
        itemId: string,
        requestBody: AttachmentStatusUpdate,
    }): CancelablePromise<CaseRead> {
        return __request(OpenAPI, {
            method: 'PATCH',
            url: '/api/v1/cases/{case_id}/timeline/items/{item_id}/status',
            path: {
                'case_id': caseId,
                'item_id': itemId,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Generate Download Url
     * Generate presigned download URL for an attachment.
     * @returns PresignedDownloadResponse Successful Response
     * @throws ApiError
     */
    public static generateDownloadUrlApiV1CasesCaseIdTimelineItemsItemIdDownloadUrlGet({
        caseId,
        itemId,
        download = false,
    }: {
        caseId: (number | string),
        itemId: string,
        /**
         * Generate a forced-download URL
         */
        download?: boolean,
    }): CancelablePromise<PresignedDownloadResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/cases/{case_id}/timeline/items/{item_id}/download-url',
            path: {
                'case_id': caseId,
                'item_id': itemId,
            },
            query: {
                'download': download,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Bulk Case Action
     * Apply a batch update to selected cases.
     * @returns BulkUpdateResult Successful Response
     * @throws ApiError
     */
    public static bulkCaseActionApiV1CasesBulkActionsPost({
        requestBody,
    }: {
        requestBody: CaseBulkUpdate,
    }): CancelablePromise<BulkUpdateResult> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/cases/bulk-actions',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Bulk Update Cases
     * Bulk update multiple cases.
     * @returns CaseRead Successful Response
     * @throws ApiError
     */
    public static bulkUpdateCasesApiV1CasesBulkUpdatePost({
        requestBody,
    }: {
        requestBody: Body_bulk_update_cases_api_v1_cases_bulk_update_post,
    }): CancelablePromise<Array<CaseRead>> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/cases/bulk-update',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
}
