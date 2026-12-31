/**
 * File Upload Hook
 * 
 * Custom hook for handling file uploads to MinIO object storage via presigned URLs.
 * Implements the complete upload flow:
 * 1. Request presigned upload URL from backend
 * 2. Upload file directly to storage
 * 3. Confirm upload completion with backend
 * 
 * Features:
 * - Progress tracking
 * - Error handling with retry capability
 * - Automatic status updates
 * - File validation (size, type)
 */

import { useState, useCallback, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertsService } from '@/types/generated/services/AlertsService';
import { CasesService } from '@/types/generated/services/CasesService';
import { TasksService } from '@/types/generated/services/TasksService';
import type { PresignedUploadRequest, UploadStatus } from '@/types/generated';
import { ApiError } from '@/types/generated/core/ApiError';
import { getApiErrorMessage } from '@/services/apiRequestError';
import { queryKeys } from './queryKeys';
import { useAttachmentLimits } from './useAttachmentLimits';
import { magikaLabelToMime } from '@/utils/magikaMimeMap';

// The authorization gate rejects these requests before running the endpoint.
// Never retry an ambiguous POST or replay the storage PUT.
function authenticationBusy(error: unknown) {
  return error instanceof ApiError && error.status === 503 &&
    error.body?.detail === 'Authentication state is busy; retry the request';
}

const uploadRetry = {
  retry: (attempt: number, error: unknown) => attempt < 3 && authenticationBusy(error),
  retryDelay: (attempt: number) => 1000 * 2 ** attempt,
};

type MagikaBrowser = {
  identifyBytes: (data: Uint8Array) => Promise<{ prediction?: { output?: { label?: string } } }>;
};

let magikaInstancePromise: Promise<MagikaBrowser> | null = null;

async function detectMimeType(file: File): Promise<string> {
  if (!magikaInstancePromise) {
    const base = '/vendor/magika/standard_v3_3';
    magikaInstancePromise = import('magika').then(({ Magika }) => Magika.create({
      modelURL: base + '/model.json',
      modelConfigURL: base + '/config.min.json',
    }));
  }
  try {
    const magika = await magikaInstancePromise;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await magika.identifyBytes(bytes);
    const detected = magikaLabelToMime(result.prediction?.output?.label);
    if (detected) {
      return detected;
    }
  } catch (error) {
    // Model load or inference failure — fall back to the browser-reported type.
    magikaInstancePromise = null;
    console.warn('Magika content detection failed, falling back to browser MIME type', error);
  }
  return file.type || 'application/octet-stream';
}

export interface FileUploadProgress {
  /** Upload progress percentage (0-100) */
  percentage: number;
  /** Bytes uploaded */
  loaded: number;
  /** Total bytes */
  total: number;
  /** Upload speed in bytes per second */
  speed?: number;
}

export interface FileUploadState {
  /** Current upload progress */
  progress: FileUploadProgress | null;
  /** Whether upload is in progress */
  isUploading: boolean;
  /** Error if upload failed */
  error: Error | null;
  /** Timeline item ID created for this upload */
  itemId: string | null;
}

export type AttachmentUploadMetadata = Pick<
  PresignedUploadRequest,
  'description' | 'timestamp' | 'tags'
>;

interface UseFileUploadOptions {
  /** Alert ID to upload to (optional if caseId is provided) */
  alertId?: number;
  /** Case ID to upload to (optional if alertId is provided) */
  caseId?: number;
  /** Task ID to upload to (optional if alertId or caseId is provided) */
  taskId?: number;
  /** Callback when upload succeeds */
  onSuccess?: (itemId: string) => void;
  /** Callback when upload fails */
  onError?: (error: Error) => void;
  /** Maximum file size in MB (default: 50) */
  maxSizeMB?: number;
  /** Allowed MIME types (default: from backend config) */
  allowedTypes?: string[];
}

/**
 * Hook for uploading files to alert, case, or task timeline
 */
export function useFileUpload({
  alertId,
  caseId,
  taskId,
  onSuccess,
  onError,
  maxSizeMB = 50,
  allowedTypes,
}: UseFileUploadOptions) {
  const queryClient = useQueryClient();
  const { data: attachmentLimits, limits } = useAttachmentLimits();
  const [uploadState, setUploadState] = useState<FileUploadState>({
    progress: null,
    isUploading: false,
    error: null,
    itemId: null,
  });

  // If all completion attempts were refused, Retry should confirm the bytes
  // already in storage. Scope this to the selected file and its owning entity.
  const staged = useRef<{ file: File; owner: string; itemId: string } | null>(null);
  const owner = alertId ? `alert:${alertId}` : caseId ? `case:${caseId}` : `task:${taskId}`;

  // Mutation to get presigned upload URL
  const getUploadUrlMutation = useMutation({
    ...uploadRetry,
    mutationFn: async (request: PresignedUploadRequest) => {
      if (alertId) {
        return AlertsService.generateUploadUrlApiV1AlertsAlertIdTimelineAttachmentsUploadUrlPost({
          alertId,
          requestBody: request,
        });
      } else if (caseId) {
        return CasesService.generateUploadUrlApiV1CasesCaseIdTimelineAttachmentsUploadUrlPost({
          caseId,
          requestBody: request,
        });
      } else if (taskId) {
        return TasksService.generateUploadUrlApiV1TasksTaskIdTimelineAttachmentsUploadUrlPost({
          taskId,
          requestBody: request,
        });
      }
      throw new Error('One of alertId, caseId, or taskId must be provided');
    },
  });

  // Mutation to update upload status
  const updateStatusMutation = useMutation({
    ...uploadRetry,
    mutationFn: async ({ itemId, status }: {
      itemId: string; 
      status: UploadStatus;
    }) => {
      if (alertId) {
        return AlertsService.updateAttachmentStatusApiV1AlertsAlertIdTimelineItemsItemIdStatusPatch({
          alertId,
          itemId,
          requestBody: { status },
        });
      } else if (caseId) {
        return CasesService.updateAttachmentStatusApiV1CasesCaseIdTimelineItemsItemIdStatusPatch({
          caseId,
          itemId,
          requestBody: { status },
        });
      } else if (taskId) {
        return TasksService.updateAttachmentStatusApiV1TasksTaskIdTimelineItemsItemIdStatusPatch({
          taskId,
          itemId,
          requestBody: { status },
        });
      }
      throw new Error('One of alertId, caseId, or taskId must be provided');
    },
    onSuccess: (entity) => {
      // Replace the in-progress card on both success and failure.
      const queryKey = alertId ? queryKeys.alert.detailBase(alertId)
        : caseId ? queryKeys.case.detailBase(caseId) : queryKeys.task.detailBase(taskId!);
      queryClient.setQueriesData({ queryKey }, entity);
    },
  });

  /**
   * Validate file before upload
   */
  const validateFile = useCallback((file: File, detectedMimeType: string): string | null => {
    // Check file size
    if (attachmentLimits) {
      const maxSizeBytes = limits.max_upload_size_bytes;
      const maxSizeLabel = limits.max_upload_size_mb;
      if (file.size > maxSizeBytes) {
        return `File size ${(file.size / 1024 / 1024).toFixed(1)}MB exceeds limit of ${maxSizeLabel}MB`;
      }
    } else if (maxSizeMB > 0) {
      const fallbackMaxSizeBytes = maxSizeMB * 1024 * 1024;
      if (file.size > fallbackMaxSizeBytes) {
        return `File size ${(file.size / 1024 / 1024).toFixed(1)}MB exceeds limit of ${maxSizeMB}MB`;
      }
    }

    // Check file type if allowedTypes is specified
    if (allowedTypes && allowedTypes.length > 0) {
      if (!allowedTypes.includes(detectedMimeType)) {
        return `File type ${detectedMimeType || 'unknown'} is not allowed`;
      }
    }

    return null;
  }, [allowedTypes, attachmentLimits, limits.max_upload_size_bytes, limits.max_upload_size_mb, maxSizeMB]);

  /**
   * Upload file directly to storage using presigned URL
   */
  const uploadToStorage = async (
    file: File,
    uploadUrl: string,
    contentType: string,
    onProgress?: (progress: FileUploadProgress) => void
  ): Promise<void> => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const startTime = Date.now();
      let lastLoaded = 0;
      let lastTime = startTime;

      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable) {
          const now = Date.now();
          const timeDiff = (now - lastTime) / 1000; // seconds
          const loadedDiff = event.loaded - lastLoaded;
          const speed = timeDiff > 0 ? loadedDiff / timeDiff : 0;

          const progress: FileUploadProgress = {
            percentage: Math.round((event.loaded / event.total) * 100),
            loaded: event.loaded,
            total: event.total,
            speed,
          };

          lastLoaded = event.loaded;
          lastTime = now;

          onProgress?.(progress);
        }
      });

      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve();
        } else {
          reject(new Error(`Upload failed with status ${xhr.status}`));
        }
      });

      xhr.addEventListener('error', () => {
        reject(new Error('Network error during upload'));
      });

      xhr.addEventListener('abort', () => {
        reject(new Error('Upload aborted'));
      });

      xhr.open('PUT', uploadUrl);
      xhr.setRequestHeader('Content-Type', contentType || 'application/octet-stream');
      xhr.send(file);
    });
  };

  /**
   * Main upload function
   */
  const uploadFile = useCallback(async (
    file: File,
    metadata: AttachmentUploadMetadata = {},
  ) => {
    let currentItemId: string | null = null;

    // Reset state
    setUploadState({
      progress: null,
      isUploading: true,
      error: null,
      itemId: null,
    });

    try {
      if (staged.current?.file === file && staged.current.owner === owner) {
        currentItemId = staged.current.itemId;
      } else {
        const detectedMimeType = await detectMimeType(file);

        // Validate file
        const validationError = validateFile(file, detectedMimeType);
        if (validationError) {
          throw new Error(validationError);
        }

        // Step 1: Get presigned upload URL
        const uploadResponse = await getUploadUrlMutation.mutateAsync({
          filename: file.name,
          file_size: file.size,
          mime_type: detectedMimeType,
          ...metadata,
        });

        currentItemId = uploadResponse.item_id;

        setUploadState(prev => ({
          ...prev,
          itemId: uploadResponse.item_id,
        }));

        // Step 2: Upload file to storage
        await uploadToStorage(file, uploadResponse.upload_url, detectedMimeType, (progress) => {
          setUploadState(prev => ({
            ...prev,
            progress,
          }));
        });
        staged.current = { file, owner, itemId: currentItemId };
      }

      await updateStatusMutation.mutateAsync({ itemId: currentItemId, status: 'COMPLETE' });
      staged.current = null;

      // Success!
      setUploadState({
        progress: { percentage: 100, loaded: file.size, total: file.size },
        isUploading: false,
        error: null,
        itemId: currentItemId,
      });

      onSuccess?.(currentItemId);

    } catch (error) {
      const canResume = currentItemId && staged.current?.itemId === currentItemId && authenticationBusy(error);
      const err = new Error(canResume
        ? 'File transferred. Retry to finish saving it to the timeline.'
        : getApiErrorMessage(error, 'Upload failed'));
      
      setUploadState(prev => ({
        ...prev,
        isUploading: false,
        error: err,
      }));

      if (currentItemId && !canResume) {
        staged.current = null;
        try {
          await updateStatusMutation.mutateAsync({
            itemId: currentItemId,
            status: 'FAILED',
          });
        } catch (statusError) {
          console.error('Failed to update status to failed:', statusError);
        }
      }

      onError?.(err);
    }
  }, [
    validateFile,
    getUploadUrlMutation,
    updateStatusMutation,
    onSuccess,
    onError,
    owner,
  ]);

  /**
   * Reset upload state
   */
  const reset = useCallback(() => {
    const pending = staged.current;
    if (pending?.owner === owner && uploadState.error && !uploadState.isUploading) {
      // The user dismissed a resumable confirmation. Close that same item
      // instead of leaving it marked Uploading after the form is gone.
      updateStatusMutation.mutate({ itemId: pending.itemId, status: 'FAILED' });
    }
    staged.current = null;
    setUploadState({
      progress: null,
      isUploading: false,
      error: null,
      itemId: null,
    });
  }, [owner, updateStatusMutation, uploadState.error, uploadState.isUploading]);

  return {
    uploadFile,
    reset,
    ...uploadState,
  };
}
