/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { AttachmentStatusUpdate } from '../models/AttachmentStatusUpdate';
import type { BulkUpdateResult } from '../models/BulkUpdateResult';
import type { Page_TaskRead_ } from '../models/Page_TaskRead_';
import type { PresignedDownloadResponse } from '../models/PresignedDownloadResponse';
import type { PresignedUploadRequest } from '../models/PresignedUploadRequest';
import type { PresignedUploadResponse } from '../models/PresignedUploadResponse';
import type { Priority } from '../models/Priority';
import type { TaskBulkUpdate } from '../models/TaskBulkUpdate';
import type { TaskCreate } from '../models/TaskCreate';
import type { TaskRead } from '../models/TaskRead';
import type { TaskStatus } from '../models/TaskStatus';
import type { TaskUpdate } from '../models/TaskUpdate';
import type { TimelineGraphPatch } from '../models/TimelineGraphPatch';
import type { TimelineGraphRead } from '../models/TimelineGraphRead';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class TasksService {
    /**
     * Create Task
     * Create a new task.
     *
     * If no assignee is specified, the task will be assigned to the creator (per spec requirement).
     * Tasks can optionally be linked to a case via case_id.
     * @returns TaskRead Successful Response
     * @throws ApiError
     */
    public static createTaskApiV1TasksPost({
        requestBody,
        migration = false,
    }: {
        requestBody: TaskCreate,
        /**
         * Allow authorized NHI migration clients to provide created_at
         */
        migration?: boolean,
    }): CancelablePromise<TaskRead> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/tasks',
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
     * Get Tasks
     * Get tasks with optional filtering and pagination.
     *
     * Returns a paginated response with items, total count, page information.
     * Search parameter matches against task title or description using case-insensitive partial matching.
     * Date filtering expects UTC ISO8601 strings with 'Z' suffix (e.g., "2025-10-20T14:30:00Z").
     * Tasks are filtered by created_at timestamp.
     * @returns Page_TaskRead_ Successful Response
     * @throws ApiError
     */
    public static getTasksApiV1TasksGet({
        status,
        priority,
        assignee,
        caseId,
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
         * Filter by multiple task statuses
         */
        status?: (Array<TaskStatus> | null),
        /**
         * Filter by multiple priorities
         */
        priority?: (Array<Priority> | null),
        /**
         * Match any selected username or __unassigned__
         */
        assignee?: (Array<string> | null),
        /**
         * Filter by case ID
         */
        caseId?: (number | null),
        /**
         * Require tasks to include all of these tags
         */
        includeTags?: (Array<string> | null),
        /**
         * Require tasks to exclude all of these tags
         */
        excludeTags?: (Array<string> | null),
        /**
         * Search tasks by title or description (case-insensitive partial match)
         */
        search?: (string | null),
        /**
         * Filter tasks created after this date (ISO8601 or rolling, e.g. -7d)
         */
        startDate?: (string | null),
        /**
         * Filter tasks created before this date (ISO8601 or rolling, e.g. -3d or now)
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
    }): CancelablePromise<Page_TaskRead_> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/tasks',
            query: {
                'status': status,
                'priority': priority,
                'assignee': assignee,
                'case_id': caseId,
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
     * Get Task
     * Get a specific task by ID or human ID (TSK-0000001).
     *
     * When include_linked_timelines=true, case and alert timeline items will include
     * a source_timeline_items field containing the timeline from the linked entity.
     * @returns TaskRead Successful Response
     * @throws ApiError
     */
    public static getTaskApiV1TasksTaskIdGet({
        taskId,
        includeLinkedTimelines = false,
    }: {
        taskId: (number | string),
        /**
         * Include timeline items from linked cases and alerts as nested source_timeline_items
         */
        includeLinkedTimelines?: boolean,
    }): CancelablePromise<TaskRead> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/tasks/{task_id}',
            path: {
                'task_id': taskId,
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
     * Update Task
     * Update a task.
     *
     * The updated_at timestamp is automatically refreshed on any update (per spec requirement).
     * @returns TaskRead Successful Response
     * @throws ApiError
     */
    public static updateTaskApiV1TasksTaskIdPut({
        taskId,
        requestBody,
    }: {
        taskId: (number | string),
        requestBody: TaskUpdate,
    }): CancelablePromise<TaskRead> {
        return __request(OpenAPI, {
            method: 'PUT',
            url: '/api/v1/tasks/{task_id}',
            path: {
                'task_id': taskId,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Delete Task
     * Delete a task.
     * @returns any Successful Response
     * @throws ApiError
     */
    public static deleteTaskApiV1TasksTaskIdDelete({
        taskId,
    }: {
        taskId: (number | string),
    }): CancelablePromise<any> {
        return __request(OpenAPI, {
            method: 'DELETE',
            url: '/api/v1/tasks/{task_id}',
            path: {
                'task_id': taskId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Bulk Task Action
     * Apply a batch update to selected tasks.
     * @returns BulkUpdateResult Successful Response
     * @throws ApiError
     */
    public static bulkTaskActionApiV1TasksBulkActionsPost({
        requestBody,
    }: {
        requestBody: TaskBulkUpdate,
    }): CancelablePromise<BulkUpdateResult> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/tasks/bulk-actions',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Get Timeline Graph
     * Get the shared timeline graph document for a task.
     * @returns TimelineGraphRead Successful Response
     * @throws ApiError
     */
    public static getTimelineGraphApiV1TasksTaskIdTimelineGraphGet({
        taskId,
    }: {
        taskId: (number | string),
    }): CancelablePromise<TimelineGraphRead> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/tasks/{task_id}/timeline-graph',
            path: {
                'task_id': taskId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Patch Timeline Graph
     * Patch the shared timeline graph document for a task.
     * @returns TimelineGraphRead Successful Response
     * @throws ApiError
     */
    public static patchTimelineGraphApiV1TasksTaskIdTimelineGraphPatch({
        taskId,
        requestBody,
    }: {
        taskId: (number | string),
        requestBody: TimelineGraphPatch,
    }): CancelablePromise<TimelineGraphRead> {
        return __request(OpenAPI, {
            method: 'PATCH',
            url: '/api/v1/tasks/{task_id}/timeline-graph',
            path: {
                'task_id': taskId,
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
     * Add a timeline item to a task.
     * @returns TaskRead Successful Response
     * @throws ApiError
     */
    public static addTimelineItemApiV1TasksTaskIdTimelinePost({
        taskId,
        requestBody,
        migration = false,
    }: {
        taskId: (number | string),
        requestBody: Record<string, any>,
        /**
         * Allow authorized NHI migration clients to provide created_at
         */
        migration?: boolean,
    }): CancelablePromise<TaskRead> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/tasks/{task_id}/timeline',
            path: {
                'task_id': taskId,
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
     * Update a specific timeline item in a task.
     * @returns TaskRead Successful Response
     * @throws ApiError
     */
    public static updateTimelineItemApiV1TasksTaskIdTimelineItemIdPut({
        taskId,
        itemId,
        requestBody,
    }: {
        taskId: (number | string),
        itemId: string,
        requestBody: Record<string, any>,
    }): CancelablePromise<TaskRead> {
        return __request(OpenAPI, {
            method: 'PUT',
            url: '/api/v1/tasks/{task_id}/timeline/{item_id}',
            path: {
                'task_id': taskId,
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
     * Remove a specific timeline item from a task.
     * @returns TaskRead Successful Response
     * @throws ApiError
     */
    public static removeTimelineItemApiV1TasksTaskIdTimelineItemIdDelete({
        taskId,
        itemId,
    }: {
        taskId: (number | string),
        itemId: string,
    }): CancelablePromise<TaskRead> {
        return __request(OpenAPI, {
            method: 'DELETE',
            url: '/api/v1/tasks/{task_id}/timeline/{item_id}',
            path: {
                'task_id': taskId,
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
    public static generateUploadUrlApiV1TasksTaskIdTimelineAttachmentsUploadUrlPost({
        taskId,
        requestBody,
    }: {
        taskId: (number | string),
        requestBody: PresignedUploadRequest,
    }): CancelablePromise<PresignedUploadResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/tasks/{task_id}/timeline/attachments/upload-url',
            path: {
                'task_id': taskId,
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
     * @returns TaskRead Successful Response
     * @throws ApiError
     */
    public static updateAttachmentStatusApiV1TasksTaskIdTimelineItemsItemIdStatusPatch({
        taskId,
        itemId,
        requestBody,
    }: {
        taskId: (number | string),
        itemId: string,
        requestBody: AttachmentStatusUpdate,
    }): CancelablePromise<TaskRead> {
        return __request(OpenAPI, {
            method: 'PATCH',
            url: '/api/v1/tasks/{task_id}/timeline/items/{item_id}/status',
            path: {
                'task_id': taskId,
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
    public static generateDownloadUrlApiV1TasksTaskIdTimelineItemsItemIdDownloadUrlGet({
        taskId,
        itemId,
        download = false,
    }: {
        taskId: (number | string),
        itemId: string,
        /**
         * Generate a forced-download URL
         */
        download?: boolean,
    }): CancelablePromise<PresignedDownloadResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/tasks/{task_id}/timeline/items/{item_id}/download-url',
            path: {
                'task_id': taskId,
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
}
